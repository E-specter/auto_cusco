"""Aceptacion de T-NUC-F7 sin base de datos: varias vigentes por fecha, una por parte.

Criterios 1 (subida sin parte), 2 (nombre de la primera), 3 (validacion 422), 4 y 5 (lista de
partes y filtro), 6 (numeracion), 29 y 33 (contrato), y la ruta `/cargas/partes` frente a
`/{carga_id}`. Van por la API con el servicio real sobre el repositorio en memoria, sin PostgreSQL.
Las demas estan en `test_partes_aceptacion_postgres.py`.

Datos sinteticos. Las fechas son de 2099, y cada prueba arranca con un repositorio vacio.
"""

import io
from datetime import UTC, date, datetime
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.adapters.input.lector_tabla import LectorTabla
from app.api.cargas import obtener_servicio
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.main import app
from tests.test_ingesta_servicio import RepositorioEnMemoria
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

FECHA = date(2099, 12, 1)
AHORA = datetime(2026, 12, 1, 9, 0, tzinfo=UTC)
NOMBRE = "partes-sinteticas.xlsx"
ALFA, BETA = "Pg7 Alfa", "Pg7 Beta"
RAIZ = Path(__file__).resolve().parents[2]


def P(*numeros: int) -> list[str]:
    """Pagares sinteticos de 18 digitos, distintos por numero."""
    return [f"{n:018d}" for n in numeros]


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


@pytest.fixture
def cliente():
    servicio = IngestaSabanaService(RepositorioEnMemoria(), LectorTabla(), lambda: AHORA)
    app.dependency_overrides[obtener_servicio] = lambda: servicio
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.pop(obtener_servicio, None)


def _subir(cliente: TestClient, pagares: list[str], parte: str | None = None):
    datos = {"fecha_corte": FECHA.isoformat()}
    if parte is not None:
        datos["parte"] = parte
    return cliente.post("/cargas", data=datos, files={"archivo": (NOMBRE, _libro(pagares))})


def _version(cliente: TestClient, carga_id: int) -> dict:
    respuesta = cliente.get(f"/cargas/{carga_id}")
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def _partes_de_prueba(cliente: TestClient) -> list[dict]:
    respuesta = cliente.get("/cargas/partes")
    assert respuesta.status_code == 200, respuesta.text
    return [p for p in respuesta.json() if p["parte"].startswith("Pg7 ")]


# --- Criterio 1: sin parte, la version queda en «Completa» -------------------------------------


def test_subir_sin_parte_queda_en_completa_con_bloqueo_nulo(cliente) -> None:
    respuesta = _subir(cliente, P(1))
    assert respuesta.status_code == 202, respuesta.text

    detalle = _version(cliente, respuesta.json()["id"])

    assert (detalle["parte"], detalle["bloqueo"]) == ("Completa", None)


# --- Criterio 2: el nombre que se guarda es el de la primera version ---------------------------


def test_nombres_que_solo_difieren_en_mayusculas_tildes_o_espacios_guardan_el_primero(
    cliente,
) -> None:
    primera = _subir(cliente, P(1), parte="Pg7 Vencida").json()
    segunda = _subir(cliente, P(2), parte="  PG7 VENCIDA ").json()
    tercera = _subir(cliente, P(3), parte="pg7 véncida").json()

    partes = [_version(cliente, v["id"])["parte"] for v in (primera, segunda, tercera)]

    assert partes == ["Pg7 Vencida"] * 3


# --- Criterio 3: parte vacia o de mas de 40 caracteres es 422, y no crea nada -------------------


@pytest.mark.parametrize("parte", ["", "   ", "x" * 41, " " + "x" * 41, "́"])
def test_parte_vacia_o_de_mas_de_40_es_422_y_no_crea_nada(cliente, parte) -> None:
    respuesta = _subir(cliente, P(1), parte=parte)

    assert respuesta.status_code == 422, respuesta.text
    assert any("parte" in error["loc"] for error in respuesta.json()["detail"])
    assert cliente.get("/cargas").json() == []


def test_parte_de_40_caracteres_despues_de_quitar_espacios_se_acepta(cliente) -> None:
    primera = _subir(cliente, P(1), parte="x" * 40)
    segunda = _subir(cliente, P(2), parte="  " + "y" * 40 + "  ")

    assert (primera.status_code, segunda.status_code) == (202, 202)


def test_desde_borrador_con_parte_vacia_o_larga_es_422_por_parte(cliente) -> None:
    cuerpo = {
        "borrador_id": 1,
        "fecha_corte": FECHA.isoformat(),
        "asignaciones": [],
    }
    for parte in ("   ", "x" * 41):
        respuesta = cliente.post("/cargas/desde-borrador", json=cuerpo | {"parte": parte})

        assert respuesta.status_code == 422, respuesta.text
        assert any("parte" in error["loc"] for error in respuesta.json()["detail"])


# --- Criterio 4: la lista de partes, de la mas reciente a la mas antigua -----------------------


def test_lista_de_partes_va_de_la_mas_reciente_con_su_cantidad_de_versiones(cliente) -> None:
    assert cliente.get("/cargas/partes").json() == []

    _subir(cliente, P(1), parte=ALFA)
    _subir(cliente, P(2), parte=BETA)
    _subir(cliente, P(3), parte=ALFA)
    assert cliente.get("/cargas/partes").json() == [
        {"parte": ALFA, "versiones": 2},
        {"parte": BETA, "versiones": 1},
    ]

    _subir(cliente, P(4), parte=BETA)
    assert cliente.get("/cargas/partes").json() == [
        {"parte": BETA, "versiones": 2},
        {"parte": ALFA, "versiones": 2},
    ]


def test_la_ruta_partes_no_se_lee_como_un_id_de_carga(cliente) -> None:
    _subir(cliente, P(1), parte=ALFA)

    assert cliente.get("/cargas/partes").status_code == 200
    assert cliente.get("/cargas/999999").status_code == 404


# --- Criterio 5: el filtro `parte` compara sin mayusculas, tildes ni espacios ------------------


def test_filtro_parte_trae_solo_esa_parte_sin_importar_mayusculas_tildes_ni_espacios(
    cliente,
) -> None:
    alfa = _subir(cliente, P(1), parte=ALFA).json()
    _subir(cliente, P(2), parte=BETA)
    alfa_otra_forma = _subir(cliente, P(3), parte="  PG7  álfa ").json()

    respuesta = cliente.get("/cargas", params={"parte": " pg7   ALFA "})

    assert respuesta.status_code == 200, respuesta.text
    assert sorted((v["id"], v["parte"]) for v in respuesta.json()) == sorted(
        [(alfa["id"], ALFA), (alfa_otra_forma["id"], ALFA)]
    )


# --- Criterio 6: la numeracion sigue siendo correlativa por fecha ------------------------------


def test_el_numero_de_version_es_correlativo_por_fecha_sin_importar_la_parte(cliente) -> None:
    _subir(cliente, P(1), parte=ALFA)
    _subir(cliente, P(2), parte=BETA)
    _subir(cliente, P(3), parte=ALFA)

    versiones = sorted(cliente.get("/cargas").json(), key=lambda v: v["version"])

    assert [(v["version"], v["parte"]) for v in versiones] == [(1, ALFA), (2, BETA), (3, ALFA)]


# --- Vigencia por parte y V-13, sobre el repositorio en memoria (la base va en _postgres) ------


def _fijar(cliente: TestClient, carga_id: int):
    return cliente.post(f"/cargas/{carga_id}/vigente")


def _vigentes(cliente: TestClient) -> dict[str, int]:
    """La asignacion de la fecha: nombre de la parte -> id de su version vigente."""
    versiones = cliente.get("/cargas", params={"fecha_corte": FECHA.isoformat()}).json()
    return {v["parte"]: v["id"] for v in versiones if v["vigente"]}


def test_la_primera_de_una_parte_queda_vigente_aunque_otra_ya_tenga(cliente) -> None:
    alfa = _subir(cliente, P(1, 2), parte=ALFA).json()["id"]

    beta = _subir(cliente, P(3), parte=BETA).json()["id"]

    detalle = _version(cliente, beta)
    assert (detalle["vigente"], detalle["bloqueo"]) == (True, None)
    assert _vigentes(cliente) == {ALFA: alfa, BETA: beta}


def test_pagare_compartido_con_otra_parte_bloquea_y_fijarla_responde_409(cliente) -> None:
    alfa = _subir(cliente, P(1, 2, 3), parte=ALFA).json()["id"]

    beta = _subir(cliente, P(3, 4), parte=BETA).json()["id"]

    detalle = _version(cliente, beta)
    assert (detalle["vigente"], detalle["bloqueo"]) == (False, [{"parte": ALFA, "pagares": 1}])
    respuesta = _fijar(cliente, beta)
    assert respuesta.status_code == 409, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "pagare_en_otra_parte"
    assert cuerpo["partes"] == [{"parte": ALFA, "pagares": 1}]
    assert _vigentes(cliente) == {ALFA: alfa}


def test_la_vigente_de_la_propia_parte_no_cuenta_para_fijar(cliente) -> None:
    _subir(cliente, P(1, 2, 3), parte=ALFA)
    alfa_2 = _subir(cliente, P(1, 2, 4), parte=ALFA).json()["id"]  # V-4: comparte 1 y 2 con la suya

    assert _version(cliente, alfa_2)["bloqueo"] is None
    assert _fijar(cliente, alfa_2).status_code == 200
    assert _vigentes(cliente) == {ALFA: alfa_2}


def test_fijar_una_version_de_una_parte_no_toca_la_vigente_de_la_otra(cliente) -> None:
    alfa_1 = _subir(cliente, P(1), parte=ALFA).json()["id"]
    beta_1 = _subir(cliente, P(2), parte=BETA).json()["id"]
    alfa_2 = _subir(cliente, P(3), parte=ALFA).json()["id"]  # V-4: no vigente

    assert _fijar(cliente, alfa_2).status_code == 200
    assert _vigentes(cliente) == {ALFA: alfa_2, BETA: beta_1}
    assert _version(cliente, alfa_1)["vigente"] is False


def test_la_bloqueada_que_pasa_a_vigente_queda_sin_bloqueo(cliente) -> None:
    alfa = _subir(cliente, P(1, 2, 3), parte=ALFA).json()["id"]
    beta = _subir(cliente, P(3, 4), parte=BETA).json()["id"]
    assert (
        cliente.delete(f"/cargas/{alfa}", params={"dejar_fecha_sin_vigente": "true"}).status_code
        == 204
    )
    assert _version(cliente, beta)["bloqueo"] == [{"parte": ALFA, "pagares": 1}]  # la foto

    assert _fijar(cliente, beta).status_code == 200
    detalle = _version(cliente, beta)
    assert (detalle["vigente"], detalle["bloqueo"]) == (True, None)
    assert _vigentes(cliente) == {BETA: beta}


# --- Criterios 29 y 33: el contrato ----------------------------------------------------------


def _componentes() -> dict:
    return app.openapi()["components"]["schemas"]


def _resuelve(esquema: dict) -> dict:
    componentes = _componentes()
    while "$ref" in esquema:
        esquema = componentes[esquema["$ref"].rsplit("/", 1)[-1]]
    return esquema


def _tiene_maximo_40(esquema) -> bool:
    """`maxLength: 40` en cualquier rama (`anyOf` de un opcional). Una descripcion con un «40»
    no basta: el maximo tiene que estar en el esquema."""
    if isinstance(esquema, dict):
        if esquema.get("maxLength") == 40:
            return True
        return any(_tiene_maximo_40(valor) for valor in esquema.values())
    if isinstance(esquema, list):
        return any(_tiene_maximo_40(valor) for valor in esquema)
    return False


def _textos(esquema) -> str:
    if isinstance(esquema, dict):
        return " ".join(
            [str(esquema.get("description", ""))] + [_textos(v) for v in esquema.values()]
        )
    if isinstance(esquema, list):
        return " ".join(_textos(v) for v in esquema)
    return ""


def test_version_y_version_identica_traen_parte_y_la_version_bloqueo() -> None:
    componentes = _componentes()

    assert {"parte", "bloqueo"} <= set(componentes["VersionRespuesta"]["properties"])
    assert "parte" in componentes["VersionIdenticaRespuesta"]["properties"]


def test_parte_carga_respuesta_y_la_ruta_partes_van_con_su_esquema() -> None:
    esquema = app.openapi()
    componentes = esquema["components"]["schemas"]

    assert set(componentes["ParteCargaRespuesta"]["properties"]) >= {"parte", "versiones"}
    ruta = esquema["paths"]["/cargas/partes"]["get"]["responses"]["200"]["content"][
        "application/json"
    ]["schema"]
    assert ruta["type"] == "array"
    assert ruta["items"]["$ref"].endswith("/ParteCargaRespuesta")


def test_el_409_de_pagare_en_otra_parte_figura_en_el_vigente_con_su_modelo() -> None:
    esquema = app.openapi()
    componentes = esquema["components"]["schemas"]

    respuesta_409 = esquema["paths"]["/cargas/{carga_id}/vigente"]["post"]["responses"]["409"]
    assert "PagareEnOtraParteRespuesta" in str(respuesta_409)
    assert set(componentes["PagareEnOtraParteRespuesta"]["properties"]) >= {
        "detail",
        "codigo",
        "fecha_corte",
        "partes",
    }
    # El valor nuevo vive en el enum del codigo de error, no dentro del modelo.
    assert "pagare_en_otra_parte" in str(componentes["CodigoErrorCarga"])


def test_get_cargas_trae_el_filtro_parte_de_consulta() -> None:
    parametros = app.openapi()["paths"]["/cargas"]["get"]["parameters"]

    assert {"name": "parte", "in": "query"}.items() <= next(
        p for p in parametros if p["name"] == "parte"
    ).items()


def test_el_maximo_de_40_figura_en_las_dos_entradas_de_parte() -> None:
    esquema = app.openapi()
    operaciones = esquema["paths"]

    formulario = operaciones["/cargas"]["post"]["requestBody"]["content"]["multipart/form-data"]
    campo_subida = _resuelve(formulario["schema"])["properties"]["parte"]
    entrada_borrador = _resuelve(
        operaciones["/cargas/desde-borrador"]["post"]["requestBody"]["content"]["application/json"][
            "schema"
        ]
    )["properties"]["parte"]

    assert _tiene_maximo_40(campo_subida)
    assert _tiene_maximo_40(entrada_borrador)


def test_la_descripcion_de_bloqueo_dice_que_es_la_foto_del_procesamiento() -> None:
    texto = _textos(_componentes()["VersionRespuesta"]["properties"]["bloqueo"])

    assert "terminar" in texto
    assert "hoy" in texto


def test_el_contrato_en_el_repo_trae_partes_y_el_codigo_nuevo() -> None:
    contrato = (RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8")

    assert "/cargas/partes" in contrato
    assert "ParteCargaRespuesta" in contrato
    assert "pagare_en_otra_parte" in contrato


def test_los_tipos_del_frontend_traen_partes_y_el_codigo_nuevo() -> None:
    tipos = (RAIZ / "frontend" / "src" / "lib" / "contrato-api.d.ts").read_text(encoding="utf-8")

    assert "ParteCargaRespuesta" in tipos
    assert "pagare_en_otra_parte" in tipos


def test_los_modelos_nuevos_no_repiten_otro_nombre_de_esquema() -> None:
    nombres = _componentes()

    assert not [
        nombre
        for nombre in nombres
        if nombre.startswith(("ParteCargaRespuesta-", "PagareEnOtraParteRespuesta-"))
    ]
