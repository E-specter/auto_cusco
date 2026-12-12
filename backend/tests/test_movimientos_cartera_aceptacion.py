"""Aceptacion de T-NUC-F3: entradas y salidas entre cortes (RF-03).

Escrita en la fase 1 desde los criterios de docs/modulos/herramientas/cortes/T-NUC-F3.md, sin leer
la solucion. En la fase 2 se ajusto a los nombres reales: la dependencia
`obtener_servicio_movimientos` y los metodos `movimientos` y `listado_completo` de
`MovimientosCarteraService`.

- Criterios 5 a 8 por la API (`TestClient`) con el servicio sustituido: validaciones (422), errores
  (404) y el contrato del OpenAPI. No necesitan base de datos.
- Criterios 1 a 9 contra la cadena real (carga real, consulta real y PostgreSQL). Cada prueba lleva
  su marcador `postgres` y `SIN_BASE`: se saltan sin AUTO_CUSCO_DB_TESTS=1 y nunca con un
  `pytestmark` de modulo. Usan fechas de 2099 y datos sinteticos, y limpian lo que crean.
- Criterio 10 (rendimiento) no es de pytest: lo mide backend/scripts/medir_movimientos.py.
"""

import codecs
import csv
import io
import json
import logging
import os
from datetime import date
from decimal import Decimal
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.adapters.persistence.db import get_engine
from app.api.movimientos_cartera import obtener_servicio_movimientos
from app.core.entities.cartera import SinVersionVigente
from app.core.entities.movimientos_cartera import (
    FilaMovimiento,
    ListadoMovimientos,
    ListaMovimientos,
    PaginaMovimientos,
    SinCorteAnterior,
)
from app.main import app
from tests.mapeador_postgres_comun import sentencias_de_limpieza
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

RAIZ = Path(__file__).resolve().parents[2]
PREFIJO = "f3-"
SIN_BASE = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)

# Fechas de 2099, fuera del rango operativo y lejos de las de otras pruebas (F2 usa 2099-11).
ANTERIOR = date(2099, 12, 1)
INTERMEDIA = date(2099, 12, 2)  # sin versiones: la fecha no tiene vigente
ACTIVA = date(2099, 12, 3)
POSTERIOR = date(2099, 12, 4)  # posterior a la activa: nunca cuenta como anterior
VACIA = date(2099, 12, 5)  # mismos pagares que la posterior: ninguna lista
SIN_VERSIONES = date(2099, 12, 9)
FECHAS = (ANTERIOR, INTERMEDIA, ACTIVA, POSTERIOR, VACIA, SIN_VERSIONES)


def pagare(numero: int) -> str:
    return f"{numero:018d}"


COMUNES = [pagare(n) for n in range(1, 11)]  # en los dos cortes: no salen en ninguna lista
SOLO_ANTERIOR = [pagare(1000 + n) for n in range(1, 61)]  # 60 salidas
SOLO_ACTIVA = [pagare(2000 + n) for n in range(1, 121)]  # 120 entradas
EXTRA_ANTERIOR_V2 = pagare(5001)  # solo en la version no vigente de la anterior
EXTRA_ACTIVA_V2 = pagare(4001)  # solo en la version no vigente de la activa
TODOS = COMUNES + SOLO_ANTERIOR + SOLO_ACTIVA + [EXTRA_ANTERIOR_V2, EXTRA_ACTIVA_V2]


def _fila(numero_pagare: str, dias, saldo, monto) -> list:
    return _fila_sintetica(
        **{
            "Pagare": numero_pagare,
            "Dias Atraso Hoy": dias,
            "Saldo Capital Pendiente": saldo,
            "Monto Cuota": monto,
        }
    )


def _libro(filas: list[list]) -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(CABECERAS_10_09)
    for fila in filas:
        hoja.append(fila)
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


# Cada libro se genera una sola vez: openpyxl guarda la fecha de creacion, y la huella de la version
# tiene que coincidir entre subidas del mismo libro. Los valores nulos viajan en las celdas vacias.
LIBROS = {
    "anterior_v1": _libro(
        [_fila(p, 5.0, 500.5, 50.5) for p in COMUNES]
        + [_fila(SOLO_ANTERIOR[0], None, 1111.1, 11.1)]
        + [_fila(p, 30.0, 1111.1, 11.1) for p in SOLO_ANTERIOR[1:]]
    ),
    "anterior_v2": _libro(
        [_fila(p, 5.0, 500.5, 50.5) for p in COMUNES]
        + [_fila(EXTRA_ANTERIOR_V2, 8.0, 5555.5, 55.5)]
    ),
    "activa_v1": _libro(
        [_fila(p, 5.0, 500.5, 50.5) for p in COMUNES]
        + [_fila(SOLO_ACTIVA[0], 40.0, 2222.2, None)]
        + [_fila(p, 40.0, 2222.2, 22.2) for p in SOLO_ACTIVA[1:]]
    ),
    "activa_v2": _libro(
        [_fila(p, 5.0, 500.5, 50.5) for p in COMUNES] + [_fila(EXTRA_ACTIVA_V2, 7.0, 4444.4, 44.4)]
    ),
    "posterior_v1": _libro([_fila(p, 41.0, 3333.3, 33.3) for p in COMUNES + SOLO_ACTIVA]),
    "vacia_v1": _libro([_fila(p, 42.0, 6666.6, 66.6) for p in COMUNES + SOLO_ACTIVA]),
}


def _catalogo_es() -> dict[str, str]:
    """El catalogo en espanol de la fuente de verdad: si no se encuentra, la prueba revienta."""
    ruta = RAIZ / "frontend" / "src" / "i18n" / "es.json"
    assert ruta.is_file(), f"No se encuentra el catalogo en espanol: {ruta}"
    return json.loads(ruta.read_text(encoding="utf-8"))


def _etiquetas_del_catalogo() -> list[str]:
    """Las cabeceras de pagare, dias_atraso, saldo_capital_pendiente y monto_cuota, de es.json."""
    es = _catalogo_es()
    claves = [
        "campo.pagare",
        "campo.dias_atraso",
        "campo.saldo_capital_pendiente",
        "campo.monto_cuota",
    ]
    for clave in claves:
        assert clave in es, f"Falta la etiqueta {clave} en es.json"
    return [es[clave] for clave in claves]


def _subir(cliente: TestClient, fecha: date, contenido: bytes, nombre: str) -> dict:
    respuesta = cliente.post(
        "/cargas",
        data={"fecha_corte": fecha.isoformat()},
        files={"archivo": (nombre, contenido)},
    )
    assert respuesta.status_code == 202, respuesta.text
    return respuesta.json()


def _versiones(cliente: TestClient, fecha: date) -> list[dict]:
    respuesta = cliente.get("/cargas", params={"fecha_corte": fecha.isoformat(), "limite": 50})
    assert respuesta.status_code == 200, respuesta.text
    return sorted(respuesta.json(), key=lambda v: v["version"])


def _sembrar(cliente: TestClient) -> dict[str, int]:
    """Las versiones del escenario. La primera de cada fecha queda vigente (V-3); el resto, no."""
    ids = {
        "anterior_v1": _subir(
            cliente, ANTERIOR, LIBROS["anterior_v1"], f"{PREFIJO}anterior-1.xlsx"
        )["id"],
        "anterior_v2": _subir(
            cliente, ANTERIOR, LIBROS["anterior_v2"], f"{PREFIJO}anterior-2.xlsx"
        )["id"],
        "activa_v1": _subir(cliente, ACTIVA, LIBROS["activa_v1"], f"{PREFIJO}activa-1.xlsx")["id"],
        "activa_v2": _subir(cliente, ACTIVA, LIBROS["activa_v2"], f"{PREFIJO}activa-2.xlsx")["id"],
        "posterior_v1": _subir(cliente, POSTERIOR, LIBROS["posterior_v1"], f"{PREFIJO}post-1.xlsx")[
            "id"
        ],
        "vacia_v1": _subir(cliente, VACIA, LIBROS["vacia_v1"], f"{PREFIJO}vacia-1.xlsx")["id"],
    }
    for fecha, esperada in ((ANTERIOR, "anterior_v1"), (ACTIVA, "activa_v1")):
        vigentes = [v["id"] for v in _versiones(cliente, fecha) if v["vigente"]]
        assert vigentes == [ids[esperada]], (
            f"Precondicion: vigente de {fecha} distinta de lo esperado"
        )
    return ids


def _limpiar(motor) -> None:
    with motor.begin() as cx:
        for fecha in FECHAS:
            for sentencia in sentencias_de_limpieza(fecha, PREFIJO):
                cx.execute(sentencia)


@pytest.fixture
def escenario():
    motor = get_engine()
    _limpiar(motor)
    try:
        cliente = TestClient(app)
        ids = _sembrar(cliente)
        yield cliente, ids
    finally:
        _limpiar(motor)


def _movimientos(cliente: TestClient, fecha: date = ACTIVA, **params) -> dict:
    respuesta = cliente.get(
        "/cartera/movimientos", params={"fecha_corte": fecha.isoformat(), **params}
    )
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def _descarga(cliente: TestClient, fecha: date = ACTIVA, formato: str = "xlsx"):
    return cliente.get(
        "/cartera/movimientos/archivo",
        params={"fecha_corte": fecha.isoformat(), "formato": formato},
    )


def _pagares(cuerpo: dict) -> list[str]:
    return [fila["pagare"] for fila in cuerpo["filas"]]


def _esperada(numero_pagare: str, dias, saldo, monto) -> dict:
    return {
        "pagare": numero_pagare,
        "dias_atraso": dias,
        "saldo_capital_pendiente": saldo,
        "monto_cuota": monto,
    }


# --- Criterio 1: entraron y salieron son las diferencias entre las vigentes --------------------


@pytest.mark.postgres
@SIN_BASE
def test_entraron_y_salieron_son_las_diferencias_entre_las_vigentes(escenario) -> None:
    cliente, _ = escenario

    entraron = _movimientos(cliente, lista="entraron", limite=500)
    salieron = _movimientos(cliente, lista="salieron", limite=500)

    assert (entraron["entraron"], entraron["salieron"]) == (len(SOLO_ACTIVA), len(SOLO_ANTERIOR))
    assert _pagares(entraron) == SOLO_ACTIVA
    assert _pagares(salieron) == SOLO_ANTERIOR
    # Un pagare presente en las dos vigentes no aparece en ninguna lista.
    assert not set(COMUNES) & set(_pagares(entraron) + _pagares(salieron))


# --- Criterio 2: la fecha anterior es la ultima con vigente, y lo posterior no cuenta ----------


@pytest.mark.postgres
@SIN_BASE
def test_la_fecha_anterior_salta_la_fecha_sin_vigente(escenario) -> None:
    cliente, _ = escenario

    cuerpo = _movimientos(cliente)

    # INTERMEDIA no tiene versiones: la anterior de ACTIVA es ANTERIOR, aunque no sea el dia previo.
    assert cuerpo["fecha_anterior"] == ANTERIOR.isoformat()


@pytest.mark.postgres
@SIN_BASE
def test_una_fecha_posterior_a_la_activa_nunca_cuenta(escenario) -> None:
    cliente, _ = escenario

    cuerpo = _movimientos(cliente, lista="entraron")

    # POSTERIOR tiene los mismos pagares que ACTIVA: si contara, entraron seria 0.
    assert cuerpo["fecha_anterior"] == ANTERIOR.isoformat()
    assert cuerpo["entraron"] == len(SOLO_ACTIVA)


# --- Criterio 3: solo cuenta la vigente, y cambiarla cambia la respuesta -----------------------


@pytest.mark.postgres
@SIN_BASE
def test_cambiar_la_vigente_de_la_activa_o_de_la_anterior_cambia_la_respuesta(escenario) -> None:
    cliente, ids = escenario
    # Con las versiones no vigentes (anterior_v2, activa_v2) presentes, la respuesta sigue siendo
    # la de las vigentes: esto lo comprueba ya test_entraron_y_salieron..., y aqui se cambia.
    assert _movimientos(cliente, lista="entraron", limite=500)["entraron"] == len(SOLO_ACTIVA)

    respuesta = cliente.post(f"/cargas/{ids['activa_v2']}/vigente")
    assert respuesta.status_code == 200, respuesta.text
    tras_activa = _movimientos(cliente, lista="entraron", limite=500)
    assert _pagares(tras_activa) == [EXTRA_ACTIVA_V2]
    assert tras_activa["salieron"] == len(SOLO_ANTERIOR)  # la anterior no ha cambiado

    respuesta = cliente.post(f"/cargas/{ids['anterior_v2']}/vigente")
    assert respuesta.status_code == 200, respuesta.text
    tras_anterior = _movimientos(cliente, lista="salieron", limite=500)
    assert _pagares(tras_anterior) == [EXTRA_ANTERIOR_V2]
    assert (tras_anterior["entraron"], tras_anterior["salieron"]) == (1, 1)


# --- Criterio 4: entraron con los datos del corte activo; salieron con los del anterior --------


@pytest.mark.postgres
@SIN_BASE
def test_entraron_llevan_datos_de_la_activa_y_salieron_los_de_la_anterior(escenario) -> None:
    cliente, _ = escenario

    entraron = _movimientos(cliente, lista="entraron", limite=500)["filas"]
    salieron = _movimientos(cliente, lista="salieron", limite=500)["filas"]

    assert entraron[0] == _esperada(SOLO_ACTIVA[0], 40, 2222.2, None)  # monto nulo viaja como null
    assert entraron[1] == _esperada(SOLO_ACTIVA[1], 40, 2222.2, 22.2)
    assert salieron[0] == _esperada(SOLO_ANTERIOR[0], None, 1111.1, 11.1)  # dias nulo como null
    assert salieron[1] == _esperada(SOLO_ANTERIOR[1], 30, 1111.1, 11.1)


# --- Criterio 5: ordenada por pagare, paginada, con los conteos fijos --------------------------


@pytest.mark.postgres
@SIN_BASE
def test_filas_ordenadas_por_pagare_y_paginadas_sin_mover_los_conteos(escenario) -> None:
    cliente, _ = escenario

    paginas = [
        _movimientos(cliente, lista="entraron", limite=50, desplazamiento=desplazamiento)
        for desplazamiento in (0, 50, 100)
    ]

    assert [_pagares(p) for p in paginas] == [
        SOLO_ACTIVA[:50],
        SOLO_ACTIVA[50:100],
        SOLO_ACTIVA[100:],
    ]
    assert all((p["entraron"], p["salieron"]) == (120, 60) for p in paginas)
    fuera = _movimientos(cliente, lista="entraron", limite=50, desplazamiento=120)
    assert (fuera["filas"], fuera["entraron"]) == ([], 120)
    salieron = _movimientos(cliente, lista="salieron", limite=50, desplazamiento=50)
    assert _pagares(salieron) == SOLO_ANTERIOR[50:]
    assert (salieron["entraron"], salieron["salieron"]) == (120, 60)


@pytest.mark.postgres
@SIN_BASE
def test_por_defecto_es_entraron_con_limite_50_y_desplazamiento_0(escenario) -> None:
    cliente, _ = escenario

    cuerpo = _movimientos(cliente)

    assert (cuerpo["lista"], cuerpo["limite"], cuerpo["desplazamiento"]) == ("entraron", 50, 0)
    assert (cuerpo["fecha_corte"], cuerpo["fecha_anterior"]) == (
        ACTIVA.isoformat(),
        ANTERIOR.isoformat(),
    )
    assert _pagares(cuerpo) == SOLO_ACTIVA[:50]


@pytest.mark.postgres
@SIN_BASE
@pytest.mark.parametrize("limite", [1, 500])
def test_los_limites_de_los_extremos_son_validos(escenario, limite: int) -> None:
    cliente, _ = escenario

    cuerpo = _movimientos(cliente, lista="entraron", limite=limite)

    assert len(cuerpo["filas"]) == min(limite, len(SOLO_ACTIVA))
    assert cuerpo["entraron"] == len(SOLO_ACTIVA)


# --- Criterio 6: sin corte anterior, 200 con ceros; sin vigente, 404 con detail ----------------


@pytest.mark.postgres
@SIN_BASE
def test_sin_corte_anterior_es_200_con_conteos_en_cero(escenario) -> None:
    cliente, _ = escenario

    cuerpo = _movimientos(cliente, fecha=ANTERIOR, lista="salieron")

    assert cuerpo["fecha_anterior"] is None
    assert (cuerpo["entraron"], cuerpo["salieron"], cuerpo["filas"]) == (0, 0, [])


@pytest.mark.postgres
@SIN_BASE
@pytest.mark.parametrize("fecha", [INTERMEDIA, SIN_VERSIONES])
def test_una_fecha_sin_vigente_es_404_con_detail_en_la_consulta(escenario, fecha) -> None:
    cliente, _ = escenario

    respuesta = cliente.get("/cartera/movimientos", params={"fecha_corte": fecha.isoformat()})

    assert respuesta.status_code == 404, respuesta.text
    assert respuesta.json()["detail"]


# --- Criterio 7: la descarga trae las dos listas, con Movimiento y las cabeceras del catalogo ---


@pytest.mark.postgres
@SIN_BASE
def test_la_descarga_xlsx_trae_las_dos_listas_con_movimiento_y_cabeceras_del_catalogo(
    escenario,
) -> None:
    cliente, _ = escenario

    respuesta = _descarga(cliente, formato="xlsx")

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.headers["content-disposition"] == (
        f'attachment; filename="entradas-salidas-{ACTIVA.isoformat()}-frente-'
        f'{ANTERIOR.isoformat()}.xlsx"'
    )
    hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
    filas = [list(fila) for fila in hoja.iter_rows(values_only=True)]
    assert filas[0] == ["Movimiento", *_etiquetas_del_catalogo()]
    assert len(filas) == 1 + len(SOLO_ACTIVA) + len(SOLO_ANTERIOR)
    entradas = filas[1 : 1 + len(SOLO_ACTIVA)]
    salidas = filas[1 + len(SOLO_ACTIVA) :]
    assert all(fila[0] == "Entró" for fila in entradas)
    assert all(fila[0] == "Salió" for fila in salidas)
    assert [fila[1] for fila in entradas] == SOLO_ACTIVA
    assert [fila[1] for fila in salidas] == SOLO_ANTERIOR
    # Las salidas llevan los datos del corte anterior; los nulos son celdas vacias.
    assert salidas[0] == ["Salió", SOLO_ANTERIOR[0], None, 1111.1, 11.1]
    assert entradas[0] == ["Entró", SOLO_ACTIVA[0], 40, 2222.2, None]


@pytest.mark.postgres
@SIN_BASE
def test_la_descarga_csv_trae_las_mismas_dos_listas(escenario) -> None:
    cliente, _ = escenario

    respuesta = _descarga(cliente, formato="csv")

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.headers["content-disposition"] == (
        f'attachment; filename="entradas-salidas-{ACTIVA.isoformat()}-frente-'
        f'{ANTERIOR.isoformat()}.csv"'
    )
    # Decision del coordinator: el CSV sale en UTF-8 sin BOM, como los demas exportes.
    assert not respuesta.content.startswith(codecs.BOM_UTF8)
    filas = list(csv.reader(io.StringIO(respuesta.content.decode("utf-8"))))
    assert filas[0] == ["Movimiento", *_etiquetas_del_catalogo()]
    assert len(filas) == 1 + len(SOLO_ACTIVA) + len(SOLO_ANTERIOR)
    assert filas[1][:2] == ["Entró", SOLO_ACTIVA[0]]
    assert filas[1][4] == ""  # monto nulo: celda vacia
    assert filas[1 + len(SOLO_ACTIVA)][:2] == ["Salió", SOLO_ANTERIOR[0]]


@pytest.mark.postgres
@SIN_BASE
def test_con_las_dos_listas_vacias_la_descarga_trae_solo_la_cabecera(escenario) -> None:
    cliente, _ = escenario
    # VACIA tiene los mismos pagares que POSTERIOR, que es su anterior: ninguna lista.

    cuerpo = _movimientos(cliente, fecha=VACIA)
    respuesta = _descarga(cliente, fecha=VACIA, formato="xlsx")

    assert (cuerpo["fecha_anterior"], cuerpo["entraron"], cuerpo["salieron"]) == (
        POSTERIOR.isoformat(),
        0,
        0,
    )
    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.headers["content-disposition"] == (
        f'attachment; filename="entradas-salidas-{VACIA.isoformat()}-frente-'
        f'{POSTERIOR.isoformat()}.xlsx"'
    )
    hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
    filas = [list(fila) for fila in hoja.iter_rows(values_only=True)]
    assert filas == [["Movimiento", *_etiquetas_del_catalogo()]]


# --- Criterio 8: la descarga es 404 sin vigente o sin corte anterior ---------------------------


@pytest.mark.postgres
@SIN_BASE
@pytest.mark.parametrize("fecha", [INTERMEDIA, SIN_VERSIONES, ANTERIOR])
def test_la_descarga_es_404_sin_vigente_o_sin_corte_anterior(escenario, fecha) -> None:
    cliente, _ = escenario

    respuesta = _descarga(cliente, fecha=fecha)

    assert respuesta.status_code == 404, respuesta.text
    assert respuesta.json()["detail"]


# --- Criterio 9: nada de lo anterior registra valores de la sabana en el log -------------------


@pytest.mark.postgres
@SIN_BASE
def test_la_consulta_y_la_descarga_no_registran_pagares_de_la_sabana_en_el_log(
    escenario, caplog
) -> None:
    cliente, _ = escenario
    caplog.set_level(logging.DEBUG)

    _movimientos(cliente, lista="entraron", limite=500)
    _movimientos(cliente, lista="salieron", limite=500)
    assert _descarga(cliente, formato="xlsx").status_code == 200
    assert _descarga(cliente, formato="csv").status_code == 200

    filtrados = [p for p in TODOS if p in caplog.text]
    assert filtrados == []


# --- Criterios 5 a 8 por la API: validaciones y errores, con el servicio sustituido -------------


class ServicioFalso:
    """Sustituto de MovimientosCarteraService, en la dependencia `obtener_servicio_movimientos`.

    Cada metodo registra la llamada y, si hay un error configurado, lo lanza; sin error, un metodo
    que la prueba no espera falla a proposito. Estas pruebas solo llegan a las formas de error y a
    las validaciones: la respuesta de exito la cubre la cadena real, arriba.
    """

    def __init__(
        self,
        error: Exception | None = None,
        respuesta: PaginaMovimientos | ListadoMovimientos | None = None,
    ) -> None:
        self.error = error
        self.respuesta = respuesta
        self.llamadas: list[str] = []
        self.argumentos: list[tuple] = []

    def movimientos(self, *args, **kwargs):
        return self._llamar("movimientos", args)

    def listado_completo(self, *args, **kwargs):
        return self._llamar("listado_completo", args)

    def _llamar(self, nombre: str, args: tuple):
        self.llamadas.append(nombre)
        self.argumentos.append(args)
        if self.error is not None:
            raise self.error
        if self.respuesta is not None:
            return self.respuesta
        raise AssertionError(f"la prueba de la API no esperaba una respuesta de {nombre}")


@pytest.fixture
def sustituir_servicio():
    """Pone el servicio falso en la dependencia del router, y la restablece al terminar."""

    def sustituir(servicio: ServicioFalso) -> TestClient:
        app.dependency_overrides[obtener_servicio_movimientos] = lambda: servicio
        return TestClient(app)

    yield sustituir
    app.dependency_overrides.clear()


FECHA_VALIDA = ACTIVA.isoformat()


@pytest.mark.parametrize(
    "params",
    [
        {"fecha_corte": FECHA_VALIDA, "lista": "otra"},
        {"fecha_corte": FECHA_VALIDA, "limite": 0},
        {"fecha_corte": FECHA_VALIDA, "limite": 501},
        {"fecha_corte": FECHA_VALIDA, "limite": "cien"},
        {"fecha_corte": FECHA_VALIDA, "desplazamiento": -1},
        {"fecha_corte": "2099-13-40"},
        {"fecha_corte": "manana"},
        {},
    ],
)
def test_parametros_invalidos_de_la_consulta_son_422_y_no_llegan_al_servicio(
    sustituir_servicio, params: dict
) -> None:
    servicio = ServicioFalso()
    cliente = sustituir_servicio(servicio)

    respuesta = cliente.get("/cartera/movimientos", params=params)

    assert respuesta.status_code == 422, respuesta.text
    assert servicio.llamadas == []


@pytest.mark.parametrize(
    "params",
    [
        {"fecha_corte": FECHA_VALIDA, "formato": "pdf"},
        {"fecha_corte": FECHA_VALIDA},  # formato obligatorio
        {"formato": "xlsx"},  # fecha obligatoria
    ],
)
def test_formato_invalido_o_faltante_de_la_descarga_es_422(
    sustituir_servicio, params: dict
) -> None:
    servicio = ServicioFalso()
    cliente = sustituir_servicio(servicio)

    respuesta = cliente.get("/cartera/movimientos/archivo", params=params)

    assert respuesta.status_code == 422, respuesta.text
    assert servicio.llamadas == []


@pytest.mark.parametrize(
    ("ruta", "params"),
    [
        ("/cartera/movimientos", {"fecha_corte": INTERMEDIA.isoformat()}),
        (
            "/cartera/movimientos/archivo",
            {"fecha_corte": INTERMEDIA.isoformat(), "formato": "xlsx"},
        ),
    ],
)
def test_sin_version_vigente_es_404_con_detail_en_consulta_y_descarga(
    sustituir_servicio, ruta: str, params: dict
) -> None:
    cliente = sustituir_servicio(ServicioFalso(error=SinVersionVigente(INTERMEDIA)))

    respuesta = cliente.get(ruta, params=params)

    assert respuesta.status_code == 404, respuesta.text
    assert respuesta.json()["detail"].strip()


# --- Sin base: cableado de la consulta y armado de la descarga, con el servicio sustituido -------
# Estas pruebas no leen la base: el servicio devuelve un resultado fijo y lo que se comprueba es
# lo que hace la API con el: los argumentos que recibe, la forma de la respuesta, y el archivo que
# sale (orden de las listas, cabeceras del catalogo, nombre, cabecera sola, UTF-8 sin BOM).

LISTADO_SINTETICO = ListadoMovimientos(
    ACTIVA,
    ANTERIOR,
    (FilaMovimiento(SOLO_ACTIVA[0], 40, Decimal("2222.2"), None),),
    (FilaMovimiento(SOLO_ANTERIOR[0], None, Decimal("1111.1"), Decimal("11.1")),),
)


def test_la_consulta_entrega_al_servicio_la_lista_el_limite_y_el_desplazamiento(
    sustituir_servicio,
) -> None:
    pagina = PaginaMovimientos(
        ACTIVA,
        ANTERIOR,
        1,
        1,
        ListaMovimientos.SALIERON,
        10,
        20,
        (FilaMovimiento(SOLO_ANTERIOR[0], None, Decimal("1111.1"), None),),
    )
    servicio = ServicioFalso(respuesta=pagina)
    cliente = sustituir_servicio(servicio)

    respuesta = cliente.get(
        "/cartera/movimientos",
        params={
            "fecha_corte": ACTIVA.isoformat(),
            "lista": "salieron",
            "limite": 10,
            "desplazamiento": 20,
        },
    )

    assert respuesta.status_code == 200, respuesta.text
    assert servicio.argumentos == [(ACTIVA, ListaMovimientos.SALIERON, 10, 20)]
    cuerpo = respuesta.json()
    assert (cuerpo["lista"], cuerpo["limite"], cuerpo["desplazamiento"]) == ("salieron", 10, 20)
    # Un monto nulo viaja como null; el numero, como numero.
    assert cuerpo["filas"] == [_esperada(SOLO_ANTERIOR[0], None, 1111.1, None)]


def test_por_defecto_el_servicio_recibe_entraron_con_limite_50_y_desplazamiento_0(
    sustituir_servicio,
) -> None:
    pagina = PaginaMovimientos(ACTIVA, ANTERIOR, 0, 0, ListaMovimientos.ENTRARON, 50, 0, ())
    servicio = ServicioFalso(respuesta=pagina)
    cliente = sustituir_servicio(servicio)

    respuesta = cliente.get("/cartera/movimientos", params={"fecha_corte": ACTIVA.isoformat()})

    assert respuesta.status_code == 200, respuesta.text
    assert servicio.argumentos == [(ACTIVA, ListaMovimientos.ENTRARON, 50, 0)]


def test_sin_corte_anterior_la_consulta_responde_200_con_fecha_anterior_nula(
    sustituir_servicio,
) -> None:
    pagina = PaginaMovimientos(ANTERIOR, None, 0, 0, ListaMovimientos.ENTRARON, 50, 0, ())
    cliente = sustituir_servicio(ServicioFalso(respuesta=pagina))

    respuesta = cliente.get("/cartera/movimientos", params={"fecha_corte": ANTERIOR.isoformat()})

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json() == {
        "fecha_corte": ANTERIOR.isoformat(),
        "fecha_anterior": None,
        "entraron": 0,
        "salieron": 0,
        "lista": "entraron",
        "limite": 50,
        "desplazamiento": 0,
        "filas": [],
    }


def test_la_descarga_xlsx_pone_entradas_primero_con_movimiento_y_cabeceras_del_catalogo(
    sustituir_servicio,
) -> None:
    cliente = sustituir_servicio(ServicioFalso(respuesta=LISTADO_SINTETICO))

    respuesta = _descarga(cliente, formato="xlsx")

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.headers["content-disposition"] == (
        f'attachment; filename="entradas-salidas-{ACTIVA.isoformat()}-frente-'
        f'{ANTERIOR.isoformat()}.xlsx"'
    )
    hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
    filas = [list(fila) for fila in hoja.iter_rows(values_only=True)]
    assert filas == [
        ["Movimiento", *_etiquetas_del_catalogo()],
        ["Entró", SOLO_ACTIVA[0], 40, 2222.2, None],
        ["Salió", SOLO_ANTERIOR[0], None, 1111.1, 11.1],
    ]


def test_la_descarga_csv_va_en_utf8_sin_bom_con_las_dos_listas(sustituir_servicio) -> None:
    cliente = sustituir_servicio(ServicioFalso(respuesta=LISTADO_SINTETICO))

    respuesta = _descarga(cliente, formato="csv")

    assert respuesta.status_code == 200, respuesta.text
    assert not respuesta.content.startswith(codecs.BOM_UTF8)
    filas = list(csv.reader(io.StringIO(respuesta.content.decode("utf-8"))))
    assert [fila[:2] for fila in filas] == [
        ["Movimiento", _etiquetas_del_catalogo()[0]],
        ["Entró", SOLO_ACTIVA[0]],
        ["Salió", SOLO_ANTERIOR[0]],
    ]
    assert filas[1][4] == ""  # monto nulo: celda vacia
    assert filas[2][2] == ""  # dias nulos: celda vacia


def test_sin_base_con_las_dos_listas_vacias_la_descarga_trae_solo_la_cabecera(
    sustituir_servicio,
) -> None:
    cliente = sustituir_servicio(
        ServicioFalso(respuesta=ListadoMovimientos(ACTIVA, ANTERIOR, (), ()))
    )

    respuesta = _descarga(cliente, formato="xlsx")

    assert respuesta.status_code == 200, respuesta.text
    hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
    assert [list(fila) for fila in hoja.iter_rows(values_only=True)] == [
        ["Movimiento", *_etiquetas_del_catalogo()]
    ]


def test_la_descarga_es_404_con_detail_sin_corte_anterior(sustituir_servicio) -> None:
    cliente = sustituir_servicio(ServicioFalso(error=SinCorteAnterior(ANTERIOR)))

    respuesta = _descarga(cliente, fecha=ANTERIOR)

    assert respuesta.status_code == 404, respuesta.text
    assert respuesta.json()["detail"].strip()


# --- Contrato: los dos endpoints y sus modelos, en el OpenAPI y en el archivo del contrato -----


CAMPOS_RESPUESTA = {
    "fecha_corte",
    "fecha_anterior",
    "entraron",
    "salieron",
    "lista",
    "limite",
    "desplazamiento",
    "filas",
}
CAMPOS_FILA = {"pagare", "dias_atraso", "saldo_capital_pendiente", "monto_cuota"}
RUTAS = ("/cartera/movimientos", "/cartera/movimientos/archivo")


def test_el_openapi_trae_los_dos_endpoints_y_sus_modelos() -> None:
    esquema = app.openapi()

    assert set(RUTAS) <= set(esquema["paths"])
    componentes = esquema["components"]["schemas"]
    assert set(componentes["MovimientosCarteraRespuesta"]["properties"]) >= CAMPOS_RESPUESTA
    assert set(componentes["FilaMovimientoCarteraRespuesta"]["properties"]) >= CAMPOS_FILA


def test_ningun_modelo_nuevo_repite_el_nombre_de_otro_esquema() -> None:
    componentes = app.openapi()["components"]["schemas"]

    assert not [
        nombre
        for nombre in componentes
        if nombre.startswith(("MovimientosCarteraRespuesta-", "FilaMovimientoCarteraRespuesta-"))
    ]


def test_el_archivo_del_contrato_trae_los_dos_endpoints() -> None:
    archivo = json.loads((RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8"))

    for ruta in RUTAS:
        assert ruta in archivo["paths"], f"{ruta} no esta en contratos/openapi.json"
    assert "MovimientosCarteraRespuesta" in archivo["components"]["schemas"]
