"""Aceptacion de T-NUC-F4: las cabeceras que cambiaron (V-9).

Criterios 1 a 10 y 21 contra la API (`GET /cargas/{id}/cabeceras`) con el servicio real de
ingesta y del mapeador, sobre un repositorio en memoria. Los criterios 5 a 8 tienen ademas la
version `postgres`, que solo corre con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas (sufijo _test;
conftest.py se niega a correr contra otra).

Las versiones se crean por el flujo publico: una sabana sintetica pasa por el mapeador (borrador y
confirmacion) y el procesamiento corre al cerrar la respuesta. No se llama a ningun metodo interno
del servicio. Las fechas son de 2099-12 (fuera de rango operativo) y las pruebas borran lo
que crean.

Los criterios de pantalla (11 a 20) estan en frontend/e2e/cargas-cabeceras.spec.ts.
"""

import io
import itertools
import json
import os
import unicodedata
from collections.abc import Iterator
from datetime import UTC, date, datetime
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_mapeador_postgres import RepositorioMapeadorPostgres
from app.api.cargas import obtener_servicio
from app.api.mapeador import obtener_servicio_mapeador
from app.core.entities.sabana import ArchivoIlegible
from app.core.services.borradores_carga.servicio import MapeadorService
from app.core.services.ingesta_sabana.mapeable import CATALOGO_SABANA_MAPEABLE
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.main import app
from tests.mapeador_postgres_comun import sentencias_de_limpieza
from tests.test_ingesta_servicio import RepositorioEnMemoria
from tests.test_mapeador_ciclo import SABANA
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

AHORA = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
FECHA_A = date(2099, 12, 1)
FECHA_B = date(2099, 12, 2)
FECHA_C = date(2099, 12, 3)
FECHA_D = date(2099, 12, 4)
FECHAS_DE_PRUEBA = (FECHA_A, FECHA_B, FECHA_C, FECHA_D)
# Prefijo de los archivos de estas pruebas: su limpieza encuentra los borradores por el nombre.
PREFIJO = "f4-"
NOMBRE = f"{PREFIJO}sabana_sintetica.xlsx"
# La sabana base: la vigente con la que se compara. Sus cabeceras son las observadas (N-1).
H = CABECERAS_10_09
SINTETICO = "SINTETICO"  # valor de las columnas nuevas, que no se mapean
SIN_BASE = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)
BACKENDS = [
    "memoria",
    pytest.param("postgres", marks=[pytest.mark.postgres, SIN_BASE]),
]
# Los campos de una version en GET /cargas/{id} y en GET /cargas, tomados del contrato actual.
FORMA_VERSION = {
    "bloqueo",
    "creado_en",
    "estado",
    "fecha_corte",
    "filas_ingestadas",
    "filas_total",
    "hoja",
    "huella_formato",
    "id",
    "incidencias_advertencia",
    "incidencias_error",
    "incidencias_info",
    "motivo_fallo",
    "nombre_archivo",
    "parte",
    "procesado_en",
    "tamano_bytes",
    "version",
    "vigente",
}


class LectorConFallo(LectorTabla):
    """El lector real, que puede fingir un archivo ilegible: la version queda fallida."""

    def __init__(self) -> None:
        super().__init__()
        self.falla: ArchivoIlegible | None = None

    def leer(self, contenido, nombre_archivo, *args, **kwargs):
        if self.falla is not None:
            raise self.falla
        return super().leer(contenido, nombre_archivo, *args, **kwargs)


def _libro(cabeceras: list[str], fila: list) -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(cabeceras)
    hoja.append(fila)
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


def _alterada(cabecera: str) -> str:
    """La misma cabecera con otras tildes, mayusculas y espacios: misma identidad, otro texto."""
    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFD", cabecera) if unicodedata.category(c) != "Mn"
    )
    return f" {sin_tildes.swapcase()}  "


def variante(
    *,
    renombrar: dict[str, str] | None = None,
    quitar: tuple[str, ...] = (),
    primero: tuple[str, ...] = (),
    orden: list[str] | None = None,
    nuevas_al_inicio: tuple[str, ...] = (),
    nuevas_al_final: tuple[str, ...] = (),
) -> tuple[list[str], dict[str, str]]:
    """Cabeceras de una variante de la sabana base, y de cada una su cabecera original de H.

    `renombrar` cambia el texto de una cabecera original, `quitar` la saca, `primero` la pone al
    frente de las originales y `orden` reordena todas. Las nuevas no tienen original (no se mapean).
    """
    renombrar = renombrar or {}
    base = list(orden) if orden is not None else list(H)
    base = [*primero, *(h for h in base if h not in primero)]
    base = [h for h in base if h not in quitar]
    cabeceras = list(nuevas_al_inicio)
    origen: dict[str, str] = {}
    for original in base:
        nueva = renombrar.get(original, original)
        cabeceras.append(nueva)
        origen[nueva] = original
    cabeceras.extend(nuevas_al_final)
    return cabeceras, origen


def comparacion(
    carga_id: int,
    fecha: date,
    version: int,
    *,
    agregadas: list[str] | None = None,
    quitadas: list[str] | None = None,
    renombradas: list[tuple[str, str]] | None = None,
    solo_orden: bool = False,
) -> dict:
    """Una comparacion de la respuesta, con la forma del contrato (solo_orden siempre presente)."""
    return {
        "carga_id": carga_id,
        "fecha_corte": fecha.isoformat(),
        "version": version,
        "agregadas": agregadas or [],
        "quitadas": quitadas or [],
        "renombradas": [{"antes": antes, "ahora": ahora} for antes, ahora in renombradas or []],
        "solo_orden": solo_orden,
    }


class Entorno:
    """El servicio real de cada lado sobre su repositorio (en memoria o PostgreSQL)."""

    def __init__(self, repo_cargas, repo_mapeador) -> None:
        self.repo_mapeador = repo_mapeador
        self.lector = LectorConFallo()
        self.mapeador = MapeadorService(
            repo_mapeador, self.lector, [CATALOGO_SABANA_MAPEABLE], lambda: AHORA
        )
        self.ingesta = IngestaSabanaService(repo_cargas, self.lector, lambda: AHORA)
        self.cliente = TestClient(app)
        self._pagares = itertools.count(1)  # cada archivo tiene su fila: su contenido es distinto
        self._campo_de: dict[str, str | None] | None = None

    def _fila(self, cabeceras: list[str], origen: dict[str, str]) -> list:
        base = dict(zip(H, _fila_sintetica(Pagare=f"{next(self._pagares):018d}"), strict=True))
        return [base[origen[c]] if c in origen else SINTETICO for c in cabeceras]

    def analizar(self, contenido: bytes) -> dict:
        respuesta = self.cliente.post(
            f"/mapeador/{SABANA}/borradores", files={"archivo": (NOMBRE, contenido)}
        )
        assert respuesta.status_code == 201, respuesta.text
        return respuesta.json()

    def _campos_de_la_base(self) -> dict[str, str | None]:
        """El campo que el mapeador sugiere a cada cabecera de la sabana base (una sola vez)."""
        if self._campo_de is None:
            origen = {h: h for h in H}
            columnas = self.analizar(_libro(H, self._fila(H, origen)))["columnas"]
            assert [c["indice"] for c in columnas] == list(range(len(H)))
            self._campo_de = {H[c["indice"]]: c["sugerido"] for c in columnas}
        return self._campo_de

    def subir(
        self,
        fecha: date,
        cabeceras: list[str],
        origen: dict[str, str],
        *,
        fallar: bool = False,
    ) -> dict:
        """Sube la sabana con esas cabeceras por el mapeador, como lo haria la pantalla.

        Las cabeceras de la base mantienen el campo que sugiere el mapeador; las que no vienen
        de la base («No cargar») no se mapean. `fallar` hace ilegible el archivo al procesarlo.
        """
        campo_de = self._campos_de_la_base()
        analisis = self.analizar(_libro(cabeceras, self._fila(cabeceras, origen)))
        # El mapeador no lista la columna de cabecera vacia: cada columna se toma por su indice.
        asignaciones = []
        for columna in analisis["columnas"]:
            cabecera = cabeceras[columna["indice"]]
            campo = campo_de.get(origen[cabecera]) if cabecera in origen else None
            asignaciones.append({"indice": columna["indice"], "campo": campo, "origen": "manual"})
        if fallar:
            self.lector.falla = ArchivoIlegible("El archivo no es una hoja de calculo legible")
        try:
            respuesta = self.cliente.post(
                "/cargas/desde-borrador",
                json={
                    "borrador_id": analisis["borrador_id"],
                    "fecha_corte": fecha.isoformat(),
                    "asignaciones": asignaciones,
                },
            )
        finally:
            self.lector.falla = None
        assert respuesta.status_code == 202, respuesta.text
        return respuesta.json()

    def cabeceras(self, carga_id: int):
        return self.cliente.get(f"/cargas/{carga_id}/cabeceras")

    def cabeceras_json(self, carga_id: int) -> dict:
        respuesta = self.cabeceras(carga_id)
        assert respuesta.status_code == 200, respuesta.text
        return respuesta.json()

    def quitar_vigente(self, carga_id: int) -> None:
        """V-8: quita la vigente y deja la fecha sin vigente (la confirmacion explicita)."""
        respuesta = self.cliente.delete(
            f"/cargas/{carga_id}", params={"dejar_fecha_sin_vigente": "true"}
        )
        assert respuesta.status_code == 204, respuesta.text


def _limpiar(motor) -> None:
    with motor.begin() as cx:
        for fecha in FECHAS_DE_PRUEBA:
            for sentencia in sentencias_de_limpieza(fecha, PREFIJO, (SABANA,)):
                cx.execute(sentencia)


def _con_overrides(entorno: Entorno) -> Iterator[Entorno]:
    app.dependency_overrides[obtener_servicio] = lambda: entorno.ingesta
    app.dependency_overrides[obtener_servicio_mapeador] = lambda: entorno.mapeador
    try:
        yield entorno
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def engine():
    motor = get_engine()
    _limpiar(motor)
    try:
        yield motor
    finally:
        _limpiar(motor)


@pytest.fixture
def entorno_bd(engine):
    yield from _con_overrides(
        Entorno(RepositorioCargasPostgres(engine), RepositorioMapeadorPostgres(engine))
    )


@pytest.fixture
def api_memoria():
    repo = RepositorioEnMemoria()
    yield from _con_overrides(Entorno(repo, repo))


@pytest.fixture
def api(backend, request):
    if backend == "postgres":
        yield request.getfixturevalue("entorno_bd")
    else:
        repo = RepositorioEnMemoria()
        yield from _con_overrides(Entorno(repo, repo))


# --- Criterio 1: agregada, quitada y renombrada frente a la vigente del dia --------------------


def test_agregada_quitada_y_renombrada_frente_a_la_vigente_del_dia(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(
        FECHA_A,
        *variante(
            renombrar={"Dias Atraso Hoy": "DIAS DE ATRASO"},
            quitar=("Moneda",),
            nuevas_al_final=("Teléfono Alterno",),
        ),
    )

    cuerpo = api.cabeceras_json(nueva["id"])

    assert cuerpo == {
        "frente_dia": comparacion(
            vigente["id"],
            FECHA_A,
            vigente["version"],
            agregadas=["Teléfono Alterno"],
            quitadas=["Moneda"],
            renombradas=[("Dias Atraso Hoy", "DIAS DE ATRASO")],
        ),
        "frente_anterior": None,
    }


# --- Criterio 2: las cabeceras vuelven con el texto del archivo --------------------------------


def test_las_cabeceras_vuelven_con_el_texto_del_archivo_y_no_normalizado(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(
        FECHA_A,
        *variante(
            renombrar={"Dias Atraso Hoy": "Días  De Atraso"},
            quitar=("Moneda",),
            nuevas_al_final=("Teléfono  Alterno",),
        ),
    )

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    assert frente == comparacion(
        vigente["id"],
        FECHA_A,
        vigente["version"],
        agregadas=["Teléfono  Alterno"],
        quitadas=["Moneda"],
        renombradas=[("Dias Atraso Hoy", "Días  De Atraso")],
    )


# --- Criterio 3: solo tildes, mayusculas o espacios no cuentan --------------------------------


def test_solo_tildes_mayusculas_y_espacios_dejan_los_tres_grupos_vacios_y_solo_orden_falso(
    api_memoria,
) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(FECHA_A, *variante(renombrar={h: _alterada(h) for h in H}))

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    assert frente == comparacion(vigente["id"], FECHA_A, vigente["version"], solo_orden=False)


# --- Criterio 3 con orden (regla 21): tildes y mayusculas mas otro orden dan solo_orden verdadero -


def test_solo_tildes_mayusculas_y_orden_dejan_los_tres_grupos_vacios_y_solo_orden_verdadero(
    api_memoria,
) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(
        FECHA_A,
        *variante(renombrar={h: _alterada(h) for h in H}, orden=list(reversed(H))),
    )

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    assert frente == comparacion(vigente["id"], FECHA_A, vigente["version"], solo_orden=True)


# --- Criterio 21: solo_orden es verdadero solo si las mismas cabeceras cambiaron de orden ------


@pytest.mark.parametrize("backend", BACKENDS)
def test_solo_orden_es_verdadero_si_las_mismas_cabeceras_estan_en_otro_orden(backend, api) -> None:
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(FECHA_A, *variante(orden=list(reversed(H))))

    assert api.cabeceras_json(nueva["id"])["frente_dia"] == comparacion(
        vigente["id"], FECHA_A, vigente["version"], solo_orden=True
    )


@pytest.mark.parametrize("backend", BACKENDS)
def test_solo_orden_verdadero_tambien_en_la_comparacion_con_la_fecha_anterior(backend, api) -> None:
    vigente_a = api.subir(FECHA_A, *variante())
    consultada = api.subir(FECHA_B, *variante(orden=list(reversed(H))))

    assert api.cabeceras_json(consultada["id"])["frente_anterior"] == comparacion(
        vigente_a["id"], FECHA_A, vigente_a["version"], solo_orden=True
    )


@pytest.mark.parametrize("backend", BACKENDS)
def test_solo_orden_es_falso_si_las_cabeceras_son_identicas_tambien_en_el_orden(
    backend, api
) -> None:
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(FECHA_A, *variante())

    assert api.cabeceras_json(nueva["id"])["frente_dia"] == comparacion(
        vigente["id"], FECHA_A, vigente["version"], solo_orden=False
    )


@pytest.mark.parametrize("backend", BACKENDS)
def test_solo_orden_es_falso_si_hay_grupos_aunque_ademas_cambie_el_orden(backend, api) -> None:
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(FECHA_A, *variante(quitar=("Moneda",), orden=list(reversed(H))))

    assert api.cabeceras_json(nueva["id"])["frente_dia"] == comparacion(
        vigente["id"],
        FECHA_A,
        vigente["version"],
        quitadas=["Moneda"],
        solo_orden=False,
    )


# --- Criterio 4: la nueva sin mapear es agregada; la que desaparece, quitada -------------------


def test_cabecera_nueva_sin_mapear_es_agregada_aunque_otra_parezca_su_cambio(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    # «Moneda Extranjera» se parece a «Moneda», pero no ocupa su columna destino: no es un par.
    nueva = api.subir(
        FECHA_A,
        *variante(quitar=("Moneda",), nuevas_al_inicio=("Moneda Extranjera",)),
    )

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    assert frente == comparacion(
        vigente["id"],
        FECHA_A,
        vigente["version"],
        agregadas=["Moneda Extranjera"],
        quitadas=["Moneda"],
    )


# --- Vacias y repetidas: una vacia no cuenta; una repetida cuenta una vez -----------------------


def test_cabecera_vacia_intercalada_no_aparece_ni_cambia_solo_orden(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    cabeceras, origen = variante()
    cabeceras.insert(3, "")  # una columna sin cabecera en medio de la fila
    nueva = api.subir(FECHA_A, cabeceras, origen)

    assert api.cabeceras_json(nueva["id"])["frente_dia"] == comparacion(
        vigente["id"], FECHA_A, vigente["version"], solo_orden=False
    )


def test_cabecera_repetida_aparece_una_vez_en_la_lista(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(
        FECHA_A,
        *variante(nuevas_al_final=("Teléfono Alterno", "Teléfono Alterno")),
    )

    assert api.cabeceras_json(nueva["id"])["frente_dia"] == comparacion(
        vigente["id"], FECHA_A, vigente["version"], agregadas=["Teléfono Alterno"]
    )


# --- Criterio 5 (memoria y PostgreSQL): frente_dia es null si es la vigente o no hay vigente ---


@pytest.mark.parametrize("backend", BACKENDS)
def test_frente_dia_es_null_si_la_version_es_la_vigente_o_la_fecha_no_tiene_vigente(
    backend, api
) -> None:
    vigente = api.subir(FECHA_A, *variante())
    assert api.cabeceras_json(vigente["id"])["frente_dia"] is None

    primera = api.subir(FECHA_B, *variante())
    no_vigente = api.subir(FECHA_B, *variante(quitar=("Moneda",)))
    assert api.cabeceras_json(no_vigente["id"])["frente_dia"] is not None  # el control

    api.quitar_vigente(primera["id"])  # la fecha queda sin vigente

    assert api.cabeceras_json(no_vigente["id"])["frente_dia"] is None


# --- Criterio 6 (memoria y PostgreSQL): frente_anterior salta fechas sin vigente y no mira las
# posteriores; null si no hay ninguna fecha anterior con vigente -----------------------------------


@pytest.mark.parametrize("backend", BACKENDS)
def test_frente_anterior_salta_fechas_sin_vigente_y_no_mira_las_posteriores(backend, api) -> None:
    vigente_a = api.subir(FECHA_A, *variante())
    vigente_b = api.subir(FECHA_B, *variante())
    api.subir(FECHA_B, *variante(nuevas_al_final=("Nota Interna",)))  # B queda con una no vigente
    api.quitar_vigente(vigente_b["id"])  # ahora B no tiene vigente
    consultada = api.subir(FECHA_C, *variante(nuevas_al_inicio=("Columna Nueva",)))
    api.subir(FECHA_D, *variante(quitar=("Moneda",)))  # posterior y vigente: no debe contar

    cuerpo = api.cabeceras_json(consultada["id"])

    assert cuerpo["frente_dia"] is None
    assert cuerpo["frente_anterior"] == comparacion(
        vigente_a["id"],
        FECHA_A,
        vigente_a["version"],
        agregadas=["Columna Nueva"],
    )


@pytest.mark.parametrize("backend", BACKENDS)
def test_frente_anterior_es_null_si_no_hay_fecha_anterior_con_vigente(backend, api) -> None:
    primera = api.subir(FECHA_A, *variante())

    cuerpo = api.cabeceras_json(primera["id"])

    assert cuerpo == {"frente_dia": None, "frente_anterior": None}


# --- Criterio 7 (memoria y PostgreSQL): la primera version de una fecha compara con la anterior -


@pytest.mark.parametrize("backend", BACKENDS)
def test_la_primera_version_de_una_fecha_compara_solo_con_la_fecha_anterior(backend, api) -> None:
    anterior = api.subir(FECHA_A, *variante())

    primera = api.subir(FECHA_B, *variante(nuevas_al_final=("Teléfono Alterno",)))

    assert api.cabeceras_json(primera["id"]) == {
        "frente_dia": None,
        "frente_anterior": comparacion(
            anterior["id"],
            FECHA_A,
            anterior["version"],
            agregadas=["Teléfono Alterno"],
        ),
    }


# --- Criterio 8 (memoria y PostgreSQL): sin cabeceras leidas, 200 con null; id inexistente, 404 --


@pytest.mark.parametrize("backend", BACKENDS)
def test_version_sin_cabeceras_leidas_responde_200_con_los_dos_campos_null(backend, api) -> None:
    api.subir(FECHA_A, *variante())  # hay una vigente anterior que sí daría comparación
    fallida = api.subir(FECHA_B, *variante(), fallar=True)  # falla antes de leer el archivo

    assert api.cabeceras_json(fallida["id"]) == {"frente_dia": None, "frente_anterior": None}


@pytest.mark.parametrize("backend", BACKENDS)
def test_version_inexistente_es_404_con_el_mismo_cuerpo_que_el_detalle(backend, api) -> None:
    detalle = api.cliente.get("/cargas/999999")

    cabeceras = api.cabeceras(999999)

    assert (cabeceras.status_code, detalle.status_code) == (404, 404)
    assert cabeceras.json() == detalle.json()


# --- Criterio 9: agregadas y renombradas siguen la consultada; quitadas, la comparada -----------


def test_agregadas_y_renombradas_siguen_la_version_consultada_y_quitadas_la_comparada(
    api_memoria,
) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(
        FECHA_A,
        *variante(
            renombrar={"Dias Atraso Hoy": "DIAS DE ATRASO", "Monto Cuota": "MONTO DE CUOTA"},
            quitar=("Titular", "Teléfono"),
            primero=("Monto Cuota",),
            nuevas_al_inicio=("Zeta Nueva",),
            nuevas_al_final=("Alfa Nueva",),
        ),
    )

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    # Alfabetico seria «Alfa», «Zeta», «Dias» antes que «Monto», y «Teléfono» antes que «Titular».
    assert frente == comparacion(
        vigente["id"],
        FECHA_A,
        vigente["version"],
        agregadas=["Zeta Nueva", "Alfa Nueva"],
        quitadas=["Titular", "Teléfono"],
        renombradas=[
            ("Monto Cuota", "MONTO DE CUOTA"),
            ("Dias Atraso Hoy", "DIAS DE ATRASO"),
        ],
    )


# --- Renombrada: la cabecera de antes sigue en el archivo, o la de ahora ya estaba en la vigente -


def test_renombrada_no_cuenta_si_la_cabecera_de_antes_sigue_en_la_version(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante())
    nueva = api.subir(
        FECHA_A,
        *variante(
            renombrar={"Dias Atraso Hoy": "DIAS DE ATRASO"},
            nuevas_al_final=("Dias Atraso Hoy",),
        ),
    )

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    # La columna destino cambio de origen, pero «Dias Atraso Hoy» sigue en el archivo: no es un par.
    assert frente == comparacion(
        vigente["id"], FECHA_A, vigente["version"], agregadas=["DIAS DE ATRASO"]
    )


def test_renombrada_no_cuenta_si_la_cabecera_de_ahora_ya_estaba_en_la_vigente(api_memoria) -> None:
    api = api_memoria
    vigente = api.subir(FECHA_A, *variante(nuevas_al_final=("Nombre Ocupado",)))
    nueva = api.subir(FECHA_A, *variante(renombrar={"Dias Atraso Hoy": "Nombre Ocupado"}))

    frente = api.cabeceras_json(nueva["id"])["frente_dia"]

    # «Nombre Ocupado» ya estaba en la vigente, en otra columna: la columna destino no es un par.
    assert frente == comparacion(
        vigente["id"], FECHA_A, vigente["version"], quitadas=["Dias Atraso Hoy"]
    )


# --- Criterio 10: el contrato trae el endpoint y GET /cargas no cambia de forma ----------------


def test_el_contrato_trae_el_endpoint_con_su_200_y_su_404() -> None:
    ruta_contrato = Path(__file__).resolve().parents[2] / "contratos" / "openapi.json"
    contrato = json.loads(ruta_contrato.read_text(encoding="utf-8"))

    for esquema in (app.openapi(), contrato):
        operacion = esquema["paths"]["/cargas/{carga_id}/cabeceras"]["get"]
        respuestas = operacion["responses"]
        ref_200 = respuestas["200"]["content"]["application/json"]["schema"]["$ref"]
        ref_404 = respuestas["404"]["content"]["application/json"]["schema"]["$ref"]
        detalle_404 = esquema["paths"]["/cargas/{carga_id}"]["get"]["responses"]["404"]
        componentes = esquema["components"]["schemas"]

        assert ref_200.endswith("/CabecerasVersionRespuesta")
        assert ref_404 == detalle_404["content"]["application/json"]["schema"]["$ref"]
        assert {
            "CabecerasVersionRespuesta",
            "ComparacionCabecerasRespuesta",
            "CabeceraRenombradaRespuesta",
        } <= set(componentes)
        assert not [
            nombre
            for nombre in componentes
            if nombre.startswith(("CabecerasVersionRespuesta-", "ComparacionCabecerasRespuesta-"))
        ]
        # Criterio 21: solo_orden es un booleano requerido en cada comparacion.
        comparacion_schema = componentes["ComparacionCabecerasRespuesta"]
        assert comparacion_schema["properties"]["solo_orden"]["type"] == "boolean"
        assert "solo_orden" in comparacion_schema["required"]


def test_get_cargas_y_su_lista_mantienen_su_forma(api_memoria) -> None:
    api = api_memoria
    version = api.subir(FECHA_A, *variante())

    detalle = api.cliente.get(f"/cargas/{version['id']}")
    lista = api.cliente.get("/cargas", params={"fecha_corte": FECHA_A.isoformat()})

    assert detalle.status_code == 200
    assert set(detalle.json()) == FORMA_VERSION
    assert [set(v) for v in lista.json()] == [FORMA_VERSION]
