"""Aceptacion de T-NUC-F2: el archivo identico se avisa antes de registrar (V-6).

Criterios 1 a 11 por la API (`TestClient`) con el servicio real, sobre un repositorio en memoria o
sobre PostgreSQL. Las pruebas `postgres` (criterios 1, 2, 4, 5, 6, 10
y la concurrencia de los 8 y 9) solo corren con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas
(sufijo _test; conftest.py se niega a correr contra otra). Usan una fecha de corte de 2099 y
datos sinteticos, y borran lo que crean.

Los criterios de pantalla (12 a 20) estan en frontend/e2e/cargas-archivo-identico.spec.ts.
"""

import io
import json
import os
import threading
from collections.abc import Callable, Iterator
from datetime import UTC, date, datetime
from functools import partial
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

FECHA = date(2099, 11, 3)
OTRA_FECHA = date(2099, 11, 2)
AHORA = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
# Prefijo de los archivos de estas pruebas: su limpieza encuentra los borradores por el nombre.
PREFIJO = "f2-"
NOMBRE = f"{PREFIJO}sabana_sintetica.xlsx"
RONDAS = 3  # la concurrencia se repite: una sola ronda puede no dar la carrera
ORIGENES = {
    "recordado": "recordado",
    "coincide": "coincide",
    "parecido": "parecido_aceptado",
    "sin_coincidencia": "manual",
}
SIN_BASE = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)
BACKENDS = [
    "memoria",
    pytest.param("postgres", marks=[pytest.mark.postgres, SIN_BASE]),
]


def _libro(pagares: list[str]) -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(CABECERAS_10_09)
    for pagare in pagares:
        hoja.append(_fila_sintetica(Pagare=pagare))
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


# Los bytes se generan una sola vez: openpyxl guarda la fecha de creacion, y la huella tiene que
# coincidir entre subidas. CONTENIDO_B es distinto a A en su contenido.
CONTENIDO_A = _libro(["000000000000000001", "000000000000000002"])
CONTENIDO_B = _libro(["000000000000000003"])


class LectorConFallo(LectorTabla):
    """El lector real, que puede fingir un archivo ilegible: la version queda fallida."""

    def __init__(self) -> None:
        super().__init__()
        self.falla: ArchivoIlegible | None = None

    def leer(self, contenido, nombre_archivo, *args, **kwargs):
        if self.falla is not None:
            raise self.falla
        return super().leer(contenido, nombre_archivo, *args, **kwargs)


def _datos_subida(fecha: date, confirmar: bool | None) -> dict[str, str]:
    datos = {"fecha_corte": fecha.isoformat()}
    if confirmar is not None:
        datos["confirmar_identico"] = "true" if confirmar else "false"
    return datos


def _cuerpo_confirmacion(
    borrador_id: int, asignaciones: list[dict], confirmar: bool | None, fecha: date = FECHA
) -> dict:
    cuerpo = {
        "borrador_id": borrador_id,
        "fecha_corte": fecha.isoformat(),
        "asignaciones": asignaciones,
    }
    if confirmar is not None:
        cuerpo["confirmar_identico"] = confirmar
    return cuerpo


def _subir_en_hilo(fecha: date, contenido: bytes, confirmar: bool | None):
    """Una subida con su propio cliente, para llamarla desde otro hilo."""
    return TestClient(app).post(
        "/cargas",
        data=_datos_subida(fecha, confirmar),
        files={"archivo": (NOMBRE, contenido)},
    )


def _confirmar_en_hilo(cuerpo: dict):
    return TestClient(app).post("/cargas/desde-borrador", json=cuerpo)


def en_paralelo(*peticiones: Callable[[], object]) -> list:
    """Lanza cada peticion en su hilo y las suelta a la vez (una barrera), en orden de llegada."""
    barrera = threading.Barrier(len(peticiones))
    respuestas: list = [None] * len(peticiones)
    errores: list[Exception] = []

    def correr(indice: int, peticion: Callable[[], object]) -> None:
        try:
            barrera.wait(timeout=30)
            respuestas[indice] = peticion()
        except Exception as error:
            errores.append(error)

    hilos = [
        threading.Thread(target=correr, args=(i, peticion)) for i, peticion in enumerate(peticiones)
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(timeout=60)
    assert not errores, errores
    return respuestas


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

    def subir(self, contenido: bytes = CONTENIDO_A, *, fecha: date = FECHA, confirmar=None):
        return self.cliente.post(
            "/cargas",
            data=_datos_subida(fecha, confirmar),
            files={"archivo": (NOMBRE, contenido)},
        )

    def analizar(self, contenido: bytes = CONTENIDO_A) -> dict:
        respuesta = self.cliente.post(
            f"/mapeador/{SABANA}/borradores", files={"archivo": (NOMBRE, contenido)}
        )
        assert respuesta.status_code == 201, respuesta.text
        return respuesta.json()

    def confirmar(self, borrador_id: int, asignaciones: list[dict], *, confirmar=None):
        return self.cliente.post(
            "/cargas/desde-borrador",
            json=_cuerpo_confirmacion(borrador_id, asignaciones, confirmar),
        )

    def versiones(self, fecha: date = FECHA) -> list[dict]:
        respuesta = self.cliente.get(
            "/cargas", params={"fecha_corte": fecha.isoformat(), "limite": 50}
        )
        assert respuesta.status_code == 200, respuesta.text
        return sorted(respuesta.json(), key=lambda v: v["version"])

    def recordados(self) -> dict:
        with self.repo_mapeador.transaccion() as sesion:
            return sesion.recordados(SABANA)

    def borrador_existe(self, borrador_id: int) -> bool:
        with self.repo_mapeador.transaccion() as sesion:
            return sesion.obtener_borrador(borrador_id) is not None

    @staticmethod
    def asignaciones(analisis: dict) -> list[dict]:
        """Lo que manda la pantalla sin tocar nada, con los parecidos aceptados."""
        return [
            {
                "indice": c["indice"],
                "campo": c["sugerido"],
                "origen": ORIGENES[c["estado"]],
            }
            for c in analisis["columnas"]
        ]


def afirmar_409(respuesta) -> dict:
    """El cuerpo del 409 `archivo_identico`, con su forma exacta."""
    assert respuesta.status_code == 409, respuesta.text
    cuerpo = respuesta.json()
    assert set(cuerpo) == {"detail", "codigo", "fecha_corte", "versiones_identicas"}
    assert cuerpo["detail"].strip()
    assert cuerpo["codigo"] == "archivo_identico"
    assert cuerpo["fecha_corte"] == FECHA.isoformat()
    assert cuerpo["versiones_identicas"]
    for version in cuerpo["versiones_identicas"]:
        assert set(version) == {
            "id",
            "version",
            "nombre_archivo",
            "creado_en",
            "vigente",
            "estado",
            "parte",
        }
        datetime.fromisoformat(version["creado_en"])
    return cuerpo


def _limpiar(motor) -> None:
    with motor.begin() as cx:
        for fecha in (FECHA, OTRA_FECHA):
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


# --- Criterio 1: el 409 con su cuerpo, y nada cambia --------------------------------------------


@pytest.mark.parametrize("backend", BACKENDS)
def test_subir_identico_sin_confirmar_es_409_y_no_crea_nada(backend, api) -> None:
    primera = api.subir()
    assert primera.status_code == 202
    antes = api.versiones()

    cuerpo = afirmar_409(api.subir())

    (version,) = cuerpo["versiones_identicas"]
    assert (version["id"], version["version"], version["nombre_archivo"]) == (
        primera.json()["id"],
        1,
        NOMBRE,
    )
    assert (version["vigente"], version["estado"]) == (True, "terminada")
    assert api.versiones() == antes  # ni versión nueva ni cambio en las que hay


# --- Criterio 2: con dos o mas, todas, en orden, con su estado ----------------------------------


@pytest.mark.parametrize("backend", BACKENDS)
def test_con_varias_identicas_las_trae_todas_en_orden_de_version(backend, api) -> None:
    api.subir()  # v1: terminada y vigente
    api.ingesta.registrar_carga(FECHA, NOMBRE, CONTENIDO_A, confirmar_identico=True)  # v2: en cola
    api.lector.falla = ArchivoIlegible("El archivo no es una hoja de calculo legible")
    registrada = api.subir(confirmar=True)  # v3: el procesamiento falla
    api.lector.falla = None
    assert (registrada.status_code, registrada.json()["version"]) == (202, 3)

    cuerpo = afirmar_409(api.subir())

    assert [(v["version"], v["estado"], v["vigente"]) for v in cuerpo["versiones_identicas"]] == [
        (1, "terminada", True),
        (2, "en_cola", False),
        (3, "fallida", False),
    ]


# --- Criterio 3: con confirmar_identico, una version nueva que se procesa ----------------------


def test_con_confirmar_identico_registra_una_version_nueva_y_la_procesa(api_memoria) -> None:
    api = api_memoria
    primera = api.subir().json()

    respuesta = api.subir(confirmar=True)

    cuerpo = respuesta.json()
    assert respuesta.status_code == 202
    assert set(cuerpo) >= {"id", "version", "estado", "versiones_identicas", "aviso"}
    assert (cuerpo["version"], cuerpo["versiones_identicas"]) == (2, [1])
    assert cuerpo["id"] != primera["id"]
    assert [(v["version"], v["estado"], v["vigente"]) for v in api.versiones()] == [
        (1, "terminada", True),
        (2, "terminada", False),
    ]


# --- Criterio 4: distinto, o identico a otra fecha, registra directo ---------------------------


@pytest.mark.parametrize("backend", BACKENDS)
@pytest.mark.parametrize(
    ("fecha", "contenido", "confirmar"),
    [
        (FECHA, CONTENIDO_B, None),  # distinto, de la misma fecha
        (OTRA_FECHA, CONTENIDO_A, None),  # identico, pero de otra fecha
        (OTRA_FECHA, CONTENIDO_A, True),  # igual, con la confirmacion
    ],
    ids=["distinto", "otra_fecha_sin_confirmar", "otra_fecha_confirmada"],
)
def test_distinto_o_de_otra_fecha_registra_directo(
    backend, api, fecha, contenido, confirmar
) -> None:
    # La fecha se compara en la consulta por huella: en PostgreSQL es el filtro de SQL.
    api.subir()  # v1 de FECHA con el contenido A

    respuesta = api.subir(contenido, fecha=fecha, confirmar=confirmar)

    assert respuesta.status_code == 202
    assert respuesta.json()["versiones_identicas"] == []
    assert respuesta.json()["aviso"] is None


# --- Criterio 5: desde el borrador, el mismo 409 y el borrador sigue ---------------------------


@pytest.mark.parametrize("backend", BACKENDS)
def test_desde_borrador_identico_sin_confirmar_es_409_con_el_mismo_cuerpo(backend, api) -> None:
    api.subir()
    cuerpo_de_la_subida = afirmar_409(api.subir())
    borrador = api.analizar()
    antes_de_confirmar = api.versiones()
    recordados_antes = api.recordados()

    cuerpo = afirmar_409(api.confirmar(borrador["borrador_id"], api.asignaciones(borrador)))

    assert cuerpo == cuerpo_de_la_subida
    assert api.versiones() == antes_de_confirmar  # no hay versión nueva
    assert api.recordados() == recordados_antes == {}  # no se guardaron los recordados
    assert api.borrador_existe(borrador["borrador_id"])  # el borrador sobrevive al 409


# --- Criterio 6: el reintento confirmado crea una version; el segundo es 404 -------------------


@pytest.mark.parametrize("backend", BACKENDS)
def test_reintentar_el_borrador_confirmado_crea_una_sola_version(backend, api) -> None:
    api.subir()  # v1
    borrador = api.analizar()
    asignaciones = api.asignaciones(borrador)

    primero = api.confirmar(borrador["borrador_id"], asignaciones, confirmar=True)
    segundo = api.confirmar(borrador["borrador_id"], asignaciones, confirmar=True)

    assert primero.status_code == 202
    assert (primero.json()["version"], primero.json()["versiones_identicas"]) == (2, [1])
    assert segundo.status_code == 404
    assert [v["version"] for v in api.versiones()] == [1, 2]


# --- Criterio 7: el 422 va antes que el 409, y el borrador inexistente es 404 ------------------


def test_mapeo_con_problemas_es_422_aunque_el_archivo_sea_identico(api_memoria) -> None:
    api = api_memoria
    api.subir()
    borrador = api.analizar()
    asignaciones = api.asignaciones(borrador)
    # Pagare es la unica columna obligatoria de la sabana (no es la 0): se queda sin columna.
    (pagare,) = [a for a in asignaciones if a["campo"] == "pagare"]
    pagare["campo"] = None

    respuesta = api.confirmar(borrador["borrador_id"], asignaciones)

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "mapeo_con_problemas"
    assert len(api.versiones()) == 1
    assert api.borrador_existe(borrador["borrador_id"])


def test_borrador_inexistente_es_404_aunque_el_archivo_sea_identico(api_memoria) -> None:
    api = api_memoria
    api.subir()

    assert api.confirmar(999999, []).status_code == 404


# --- Criterio 8 (PostgreSQL): dos subidas identicas a la vez ------------------------------------


def _subidas_simultaneas(fecha: date) -> list:
    return en_paralelo(
        partial(_subir_en_hilo, fecha, CONTENIDO_A, None),
        partial(_subir_en_hilo, fecha, CONTENIDO_A, None),
    )


@pytest.mark.postgres
@SIN_BASE
def test_dos_subidas_identicas_a_la_vez_registran_una_y_la_otra_es_409(entorno_bd, engine) -> None:
    for ronda in range(RONDAS):
        if ronda:
            _limpiar(engine)  # cada ronda empieza con la fecha sin versiones

        respuestas = _subidas_simultaneas(FECHA)

        assert sorted(r.status_code for r in respuestas) == [202, 409], [r.text for r in respuestas]
        aceptada = next(r for r in respuestas if r.status_code == 202).json()
        rechazada = afirmar_409(next(r for r in respuestas if r.status_code == 409))
        assert [v["id"] for v in rechazada["versiones_identicas"]] == [aceptada["id"]]
        assert [v["version"] for v in entorno_bd.versiones()] == [1]


# --- Criterio 9 (PostgreSQL): dos reintentos confirmados del mismo borrador ---------------------


@pytest.mark.postgres
@SIN_BASE
def test_dos_reintentos_confirmados_del_mismo_borrador_registran_una_sola_version(
    entorno_bd,
) -> None:
    entorno_bd.subir()  # v1: el archivo que el reintento repite

    for _ronda in range(RONDAS):
        borrador = entorno_bd.analizar()
        cuerpo = _cuerpo_confirmacion(
            borrador["borrador_id"], entorno_bd.asignaciones(borrador), True
        )
        antes = len(entorno_bd.versiones())

        respuestas = en_paralelo(
            partial(_confirmar_en_hilo, cuerpo),
            partial(_confirmar_en_hilo, cuerpo),
        )

        assert sorted(r.status_code for r in respuestas) == [202, 404], [r.text for r in respuestas]
        assert len(entorno_bd.versiones()) == antes + 1


# --- Criterio 10: C-1 intacta: la vigente no cambia sola ----------------------------------------


@pytest.mark.parametrize("backend", BACKENDS)
def test_confirmar_identico_a_la_vigente_no_cambia_la_vigente(backend, api) -> None:
    api.subir()  # v1, vigente
    respuesta = api.subir(confirmar=True)  # v2: identica, confirmada

    assert respuesta.status_code == 202
    assert [(v["version"], v["vigente"], v["estado"]) for v in api.versiones()] == [
        (1, True, "terminada"),
        (2, False, "terminada"),
    ]


# --- Criterio 11: el contrato trae el 409 y el campo nuevo ------------------------------------

CAMPOS_409 = {"detail", "codigo", "fecha_corte", "versiones_identicas"}
CAMPOS_VERSION = {"id", "version", "nombre_archivo", "creado_en", "vigente", "estado"}


def _resolver(esquema: dict, componentes: dict) -> dict:
    while "$ref" in esquema:
        esquema = componentes[esquema["$ref"].rsplit("/", 1)[-1]]
    return esquema


@pytest.mark.parametrize("ruta", ["/cargas", "/cargas/desde-borrador"])
def test_el_409_figura_en_los_dos_endpoints_con_su_modelo(ruta) -> None:
    esquema = app.openapi()
    componentes = esquema["components"]["schemas"]

    respuesta_409 = esquema["paths"][ruta]["post"]["responses"]["409"]["content"][
        "application/json"
    ]
    assert respuesta_409["schema"]["$ref"].endswith("/ArchivoIdenticoRespuesta")
    cuerpo = _resolver(respuesta_409["schema"], componentes)
    assert set(cuerpo["properties"]) >= CAMPOS_409
    version = _resolver(cuerpo["properties"]["versiones_identicas"]["items"], componentes)
    assert set(version["properties"]) >= CAMPOS_VERSION


def test_el_campo_confirmar_identico_figura_en_las_dos_entradas_con_defecto_falso() -> None:
    esquema = app.openapi()
    componentes = esquema["components"]["schemas"]
    operaciones = esquema["paths"]

    formulario = operaciones["/cargas"]["post"]["requestBody"]["content"]["multipart/form-data"]
    entrada_subida = _resolver(formulario["schema"], componentes)
    entrada_borrador = _resolver(
        operaciones["/cargas/desde-borrador"]["post"]["requestBody"]["content"]["application/json"][
            "schema"
        ],
        componentes,
    )

    for entrada in (entrada_subida, entrada_borrador):
        assert entrada["properties"]["confirmar_identico"].get("default") is False


def test_los_modelos_nuevos_no_repiten_otro_nombre_de_esquema() -> None:
    componentes = app.openapi()["components"]["schemas"]

    assert "ArchivoIdenticoRespuesta" in componentes
    assert "VersionIdenticaRespuesta" in componentes
    assert not [
        nombre
        for nombre in componentes
        if nombre.startswith(("ArchivoIdenticoRespuesta-", "VersionIdenticaRespuesta-"))
    ]


def test_el_archivo_del_contrato_trae_el_409_en_los_dos_endpoints() -> None:
    ruta = Path(__file__).resolve().parents[2] / "contratos" / "openapi.json"
    archivo = json.loads(ruta.read_text(encoding="utf-8"))

    for ruta_api in ("/cargas", "/cargas/desde-borrador"):
        assert "409" in archivo["paths"][ruta_api]["post"]["responses"]
    assert "ArchivoIdenticoRespuesta" in archivo["components"]["schemas"]
