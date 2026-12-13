"""Aceptacion de T-NUC-F6: coherencia de los dias de atraso (regla N-8, RF-02).

Criterios 1 a 10 de docs/modulos/herramientas/cortes/T-NUC-F6.md (backend).

- Criterios 1 a 6 y 8: el servicio de ingesta real (`registrar_carga` y `procesar_carga`) sobre un
  repositorio en memoria y un lector que devuelve la hoja de cada version. No se llama a la
  normalizacion con su firma interna: la fecha de corte entra por la version.
- Criterio 7: GET /cartera por TestClient con el servicio de cartera real y un repositorio falso
  que guarda productos. El CASE real sobre `dias_atraso` lo prueba la parte @postgres.
- Criterio 9: CODIGOS_INCIDENCIA y las claves de texto en es.json y en.json.
- Criterio 10: GET /cargas/{id}/incidencias por TestClient sobre el servicio de ingesta real, y
  el contrato versionado declara `parametros`.
- La prueba @postgres (criterios 6 y 7 contra la base real) la corre solo leader_architec.

Solo datos sinteticos.
"""

import json
import os
import re
from datetime import date, timedelta
from decimal import Decimal
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_cartera_postgres import RepositorioCarteraPostgres
from app.api.cargas import obtener_servicio
from app.api.cartera import obtener_servicio_cartera
from app.core.entities.carga import EstadoCarga
from app.core.entities.incidencias import CODIGOS_INCIDENCIA
from app.core.entities.lectura_tabla import FormatoTabla, OpcionesLectura, TablaLeida
from app.core.entities.sabana import FilaCruda, HojaSabana, Severidad
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.main import app
from tests.test_ingesta_servicio import RepositorioEnMemoria
from tests.test_sabana_cabeceras import CABECERAS_10_09

RAIZ = Path(__file__).resolve().parents[2]
I18N = RAIZ / "frontend" / "src" / "i18n"
CONTRATO = RAIZ / "contratos" / "openapi.json"

CODIGO = "dias_atraso_no_cuadra"
CALCULADO = "@segmento_calculado"
FECHA = date(2026, 9, 10)
FECHA_TEXTO = "2026-09-10"
FECHA_PG = date(2099, 10, 5)
requiere_postgres = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)


# ---------- armado de sabanas sinteticas ----------


def _pagare(numero: int) -> str:
    return f"{numero:018d}"


def _venc(diferencia: int, fecha: date = FECHA) -> date:
    """Vencimiento tal que `fecha_corte - vencimiento == diferencia` (negativa: vence despues)."""
    return fecha - timedelta(days=diferencia)


def _fila(numero: int, dias, vencimiento, *, con_pagare: bool = True) -> list:
    """Una fila de la sabana, con las celdas alineadas a CABECERAS_10_09."""
    pagare = _pagare(numero) if con_pagare else None
    valores = {
        "Pagare": pagare,
        "PAGARE": pagare,
        "Dias Atraso Hoy": dias,
        "DÍAS SICMAC-C": dias,
        "Vencimiento Cuota": vencimiento,
        "Saldo Capital Pendiente": 1000.0,
        "Monto Cuota": 100.0,
    }
    return [valores.get(cabecera) for cabecera in CABECERAS_10_09]


class LectorPorContenido:
    """Lector falso: devuelve la hoja registrada para cada contenido de archivo."""

    def __init__(self) -> None:
        self.hojas: dict[bytes, HojaSabana] = {}

    def leer(
        self, contenido: bytes, nombre_archivo: str, opciones: OpcionesLectura = OpcionesLectura()
    ) -> TablaLeida:
        hoja = self.hojas[contenido]
        return TablaLeida(
            formato=FormatoTabla.XLSX,
            hojas=(hoja.nombre,),
            hoja=hoja.nombre,
            separador=None,
            codificacion=None,
            fila_cabecera=hoja.fila_cabecera,
            cabeceras=hoja.cabeceras,
            filas=hoja.filas,
        )


def _montar() -> tuple[IngestaSabanaService, RepositorioEnMemoria, LectorPorContenido]:
    repo = RepositorioEnMemoria()
    lector = LectorPorContenido()
    return IngestaSabanaService(repo, lector), repo, lector


def _version(servicio, lector, filas: list[list], fecha: date = FECHA) -> int:
    """Registra una version con esas filas (la cabecera es la fila 1) y devuelve su id."""
    n = len(lector.hojas) + 1
    contenido = f"sabana-sintetica-{n}".encode()
    lector.hojas[contenido] = HojaSabana(
        nombre="VENCIDA",
        fila_cabecera=1,
        cabeceras=list(CABECERAS_10_09),
        filas=[FilaCruda(numero_fila=i + 2, celdas=celdas) for i, celdas in enumerate(filas)],
    )
    return servicio.registrar_carga(fecha, f"sabana-sintetica-{n}.xlsb", contenido).carga.id


def _no_cuadra(repo: RepositorioEnMemoria, cid: int) -> list:
    return [i for i in repo.incidencias.get(cid, []) if i.codigo == CODIGO]


def _numeros(texto: str) -> set[str]:
    return set(re.findall(r"-?\d+", texto))


# ---------- criterio 1: cuadra, no lleva incidencia ----------


def test_fila_que_cuadra_no_lleva_la_incidencia() -> None:
    servicio, repo, lector = _montar()
    # La fila 3 no cuadra: es el control que prueba que la version se proceso con la regla.
    cid = _version(servicio, lector, [_fila(1, 5, _venc(5)), _fila(2, 7, _venc(5))])

    servicio.procesar_carga(cid)

    assert [i.fila for i in _no_cuadra(repo, cid)] == [3]


# ---------- criterio 2: no cuadra, una incidencia con sus valores ----------


def test_fila_que_no_cuadra_lleva_una_advertencia_con_sus_dos_valores() -> None:
    servicio, repo, lector = _montar()
    cid = _version(servicio, lector, [_fila(1, 5, _venc(6))])  # 5 en el archivo, 6 por fechas

    servicio.procesar_carga(cid)

    (incidencia,) = _no_cuadra(repo, cid)
    assert incidencia.fila == 2
    assert incidencia.columna == "dias_atraso"
    assert incidencia.severidad is Severidad.ADVERTENCIA
    assert incidencia.valor_original == "5"
    assert {"5", "6"} <= _numeros(incidencia.detalle)


# ---------- criterio 3: dias negativos ----------


def test_dias_negativos_cuadran_y_si_no_emiten_con_su_valor_negativo() -> None:
    servicio, repo, lector = _montar()
    # Vencimiento tres dias despues de la fecha de corte: la resta da -3.
    cid = _version(servicio, lector, [_fila(1, -3, _venc(-3)), _fila(2, -2, _venc(-3))])

    servicio.procesar_carga(cid)

    (incidencia,) = _no_cuadra(repo, cid)
    assert incidencia.fila == 3
    assert incidencia.valor_original == "-2"
    assert {"-2", "-3"} <= _numeros(incidencia.detalle)


# ---------- criterio 4: diferencia de un dia en cualquier sentido ----------


@pytest.mark.parametrize("dias", [6, 4], ids=["mas_uno", "menos_uno"])
def test_diferencia_de_un_dia_emite_en_cualquiera_de_los_dos_sentidos(dias: int) -> None:
    servicio, repo, lector = _montar()
    cid = _version(servicio, lector, [_fila(1, 5, _venc(5)), _fila(2, dias, _venc(5))])

    servicio.procesar_carga(cid)

    assert [i.fila for i in _no_cuadra(repo, cid)] == [3]


# ---------- criterio 5: sin uno de los dos valores, no se compara ----------


# Las columnas indicadas son las que hoy ya llevan su incidencia propia y deben seguir asi.
# Una celda vacia no tiene incidencia de columna hoy: ahi solo se mira que no se compare.
@pytest.mark.parametrize(
    "dias, vencimiento, columnas_que_siguen",
    [
        (None, _venc(5), []),
        ("cinco", _venc(5), ["dias_atraso"]),
        (5, None, []),
        (5, "no es fecha", ["fecha_vencimiento_cuota"]),
        (None, None, []),
    ],
    ids=["dias_vacio", "dias_no_entero", "vencimiento_vacio", "vencimiento_invalido", "ambos"],
)
def test_sin_uno_de_los_dos_valores_no_se_emite_y_las_demas_siguen(
    dias, vencimiento, columnas_que_siguen: list[str]
) -> None:
    servicio, repo, lector = _montar()
    # La fila 3 no cuadra: control de que la version si compara.
    cid = _version(servicio, lector, [_fila(1, dias, vencimiento), _fila(2, 7, _venc(5))])

    servicio.procesar_carga(cid)

    assert [i.fila for i in _no_cuadra(repo, cid)] == [3]
    columnas_de_la_fila = {i.columna for i in repo.incidencias.get(cid, []) if i.fila == 2}
    assert set(columnas_que_siguen) <= columnas_de_la_fila


# ---------- criterio 6: la version termina y guarda los dias tal como vinieron ----------


def test_la_version_con_filas_que_no_cuadran_termina_y_guarda_sus_dias() -> None:
    servicio, repo, lector = _montar()
    cid = _version(servicio, lector, [_fila(1, 5, _venc(6)), _fila(2, 9, _venc(9))])

    resultado = servicio.procesar_carga(cid)

    assert resultado.estado is EstadoCarga.TERMINADA
    assert resultado.vigente
    assert (resultado.resumen.filas_total, resultado.resumen.filas_ingestadas) == (2, 2)
    assert [f.valores["dias_atraso"] for f in repo.filas[cid]] == [5, 9]
    assert len(_no_cuadra(repo, cid)) == 1


# ---------- criterio 7: el segmento sale de los dias del archivo (API) ----------


class RepositorioConClave:
    """Doble del puerto de cartera: guarda los productos tal cual y pagina sobre ellos."""

    def __init__(self, productos: list[dict]) -> None:
        self.productos = productos

    def hay_version_vigente(self, fecha_corte):
        return True

    def version_vigente(self, fecha_corte):
        return 1

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        return len(self.productos), self.productos[desplazamiento : desplazamiento + limite]


def test_el_producto_con_la_advertencia_llega_con_los_dias_del_archivo() -> None:
    # 5 dias en el archivo y 40 por fechas: la clave de rango de 5 es 1_a_8; la de 40, 31_a_60.
    servicio, repo, lector = _montar()
    cid = _version(servicio, lector, [_fila(1, 5, _venc(40))])
    servicio.procesar_carga(cid)
    (guardada,) = repo.filas[cid]
    # Prueba de paso: la clave la pone el repositorio de cartera; la ruta no la debe cambiar ni
    # perder los dias guardados. El CASE real sobre dias_atraso va en la parte @postgres.
    producto = {
        "pagare": guardada.valores["pagare"],
        "region": "CUSCO SUR",
        "segmento_financiero": "1. Preventiva",
        "dias_atraso": guardada.valores["dias_atraso"],
        "saldo_capital_pendiente": Decimal("1000.00"),
        "monto_cuota": Decimal("100.00"),
        CALCULADO: "1_a_8",
    }
    app.dependency_overrides[obtener_servicio_cartera] = lambda: ConsultaCarteraService(
        RepositorioConClave([producto])
    )
    try:
        respuesta = TestClient(app).get("/cartera", params={"fecha_corte": FECHA_TEXTO})
    finally:
        app.dependency_overrides.pop(obtener_servicio_cartera, None)

    assert respuesta.status_code == 200, respuesta.text
    (fila_api,) = respuesta.json()["productos"]
    assert fila_api["dias_atraso"] == 5
    assert fila_api[CALCULADO] == "1_a_8"


# ---------- criterio 8: la fecha de corte es la de la version ----------


def test_la_comparacion_usa_la_fecha_de_corte_de_la_version_y_no_la_de_hoy() -> None:
    servicio, repo, lector = _montar()
    fila = _fila(1, 5, _venc(5))  # vencimiento 2026-09-05
    cuadra = _version(servicio, lector, [fila], fecha=date(2026, 9, 10))
    no_cuadra = _version(servicio, lector, [fila], fecha=date(2026, 9, 12))

    servicio.procesar_carga(cuadra)
    servicio.procesar_carga(no_cuadra)

    assert _no_cuadra(repo, cuadra) == []
    assert [i.fila for i in _no_cuadra(repo, no_cuadra)] == [2]


# ---------- criterio 9: catalogo y textos ----------


def test_el_codigo_esta_en_el_catalogo_de_incidencias() -> None:
    assert CODIGO in CODIGOS_INCIDENCIA


@pytest.mark.parametrize("idioma", ["es", "en"])
def test_el_texto_del_codigo_existe_en_cada_idioma_con_su_marcador(idioma: str) -> None:
    textos = json.loads((I18N / f"{idioma}.json").read_text(encoding="utf-8"))
    clave = f"incidencia.{CODIGO}"

    assert textos.get(clave, "").strip(), f"falta {clave} en {idioma}.json"
    assert "{calculados}" in textos[clave]


def test_el_texto_en_ingles_no_repite_el_espanol() -> None:
    es = json.loads((I18N / "es.json").read_text(encoding="utf-8"))
    en = json.loads((I18N / "en.json").read_text(encoding="utf-8"))
    clave = f"incidencia.{CODIGO}"

    assert en[clave] != es[clave]


# ---------- criterio 10: la API trae la forma y parametros ----------


def test_la_api_devuelve_parametros_en_la_incidencia_nueva_y_null_en_las_demas() -> None:
    servicio, repo, lector = _montar()
    # Fila 2: no cuadra (5 en el archivo, 6 por fechas). Fila 3: sin clave de pagare.
    cid = _version(
        servicio,
        lector,
        [_fila(1, 5, _venc(6)), _fila(2, 9, _venc(9), con_pagare=False)],
    )
    servicio.procesar_carga(cid)

    app.dependency_overrides[obtener_servicio] = lambda: servicio
    try:
        respuesta = TestClient(app).get(f"/cargas/{cid}/incidencias")
    finally:
        app.dependency_overrides.pop(obtener_servicio, None)

    assert respuesta.status_code == 200, respuesta.text
    incidencias = respuesta.json()["incidencias"]
    (nueva,) = [i for i in incidencias if i["codigo"] == CODIGO]
    assert nueva["fila"] == 2
    assert nueva["columna"] == "dias_atraso"
    assert nueva["severidad"] == "advertencia"
    assert nueva["valor_original"] == "5"
    assert nueva["parametros"] == {"calculados": 6}
    otras = [i for i in incidencias if i["codigo"] != CODIGO]
    assert otras, "la fila sin clave de pagare debe llevar su incidencia"
    assert all(i["parametros"] is None for i in otras)


def test_el_contrato_versionado_declara_parametros_en_la_incidencia() -> None:
    contrato = json.loads(CONTRATO.read_text(encoding="utf-8"))
    propiedades = contrato["components"]["schemas"]["IncidenciaRespuesta"]["properties"]

    assert "parametros" in propiedades


# ---------- parte @postgres: procesamiento y CASE reales (la corre leader_architec) ----------


CARGA, AUDITORIA = Carga.__table__, CargaAuditoria.__table__


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte == FECHA_PG))
        cx.execute(delete(AUDITORIA).where(AUDITORIA.c.fecha_corte == FECHA_PG))


@pytest.mark.postgres
@requiere_postgres
def test_en_base_real_la_version_termina_guarda_la_advertencia_y_segmenta_por_los_dias() -> None:
    # Fila 2: 5 dias en el archivo, 40 por fechas. Fila 3: 45 y 45, cuadra.
    # Si el segmento saliera de la diferencia, la fila 2 caeria en 31_a_60.
    engine = get_engine()
    _limpiar(engine)
    try:
        lector = LectorPorContenido()
        repo = RepositorioCargasPostgres(engine)
        servicio = IngestaSabanaService(repo, lector)
        contenido = b"sabana-sintetica-dias-pg"
        lector.hojas[contenido] = HojaSabana(
            nombre="VENCIDA",
            fila_cabecera=1,
            cabeceras=list(CABECERAS_10_09),
            filas=[
                FilaCruda(numero_fila=2, celdas=_fila(1, 5, _venc(40, FECHA_PG), con_pagare=True)),
                FilaCruda(numero_fila=3, celdas=_fila(2, 45, _venc(45, FECHA_PG), con_pagare=True)),
            ],
        )
        cid = servicio.registrar_carga(
            FECHA_PG, "sabana-sintetica-dias-pg.xlsb", contenido
        ).carga.id

        resultado = servicio.procesar_carga(cid)

        assert resultado.estado is EstadoCarga.TERMINADA
        assert resultado.vigente
        # listar_incidencias es un metodo de la sesion transaccional, no del repositorio.
        with repo.transaccion() as sesion:
            incidencias = [
                i for i in sesion.listar_incidencias(cid, limite=100) if i.codigo == CODIGO
            ]
        assert [(i.fila, i.valor_original) for i in incidencias] == [(2, "5")]
        cartera = ConsultaCarteraService(RepositorioCarteraPostgres(engine))
        segmentacion = cartera.segmentar(FECHA_PG, CALCULADO)
        assert {g.valor: g.cuentas for g in segmentacion.grupos if g.cuentas} == {
            "1_a_8": 1,
            "31_a_60": 1,
        }
    finally:
        _limpiar(engine)
