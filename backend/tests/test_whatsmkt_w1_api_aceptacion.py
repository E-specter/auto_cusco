"""Criterios 1 a 4 y 6 de W-1 en la API: `whatsapp` en la previsualizacion y en la creacion.

`TestClient` sobre la API real, con los dobles de `test_whatsmkt_contacto_servicios_aceptacion.py`
(el `Entorno`). El 6 mira el contrato: `contratos/openapi.json` trae `whatsapp` en las dos entradas
y coincide con `app.openapi()`.

Supuesto sobre la respuesta de error: el corte dice «400 con `codigo: telefono_invalido`», pero no
fija el sobre del cuerpo. La prueba busca ese `codigo` en cualquier nivel del JSON.

Datos sinteticos: telefonos 900000xxx.
"""

import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.whatsmkt_campanas import (
    obtener_repositorio_campanas_whatsmkt,
    obtener_servicio_consulta_whatsmkt,
    obtener_servicio_creacion_whatsmkt,
    obtener_servicio_previa_whatsmkt,
)
from app.main import app
from tests.ayudas.previa_whatsmkt_falsos import DEFINICION_ID
from tests.test_whatsmkt_contacto_servicios_aceptacion import (
    COMPARTIDO,
    ENLACE,
    MENSAJE_CON_ENLACE,
    MENSAJE_SIN_ENLACE,
    Entorno,
    productos_de_prueba,
)

RAIZ = Path(__file__).resolve().parents[2]
OPENAPI = RAIZ / "contratos" / "openapi.json"
PREVIA = "/whatsmkt/campanas/previsualizacion"
CAMPANAS = "/whatsmkt/campanas"
NUMERO_PROPIO = "900000444"
INVALIDOS = ["800000000", "9000000", "9000000012", "90000000a"]
DESCRIPCION_WHATSAPP = "Sin numero se usa el de Datos de contacto"


def cuerpo_previa(mensaje: int = MENSAJE_CON_ENLACE, **extra) -> dict:
    return {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-03",
        "cantidad": 1000,
        "filtros": ["dias_atraso:mayor_igual:0"],
        "orden": "-dias_atraso",
        "definicion": {"id": DEFINICION_ID},
        "modo": "global",
        "mensaje": {"texto_guardado_id": mensaje},
        **extra,
    }


def cuerpo_crear(mensaje: int = MENSAJE_CON_ENLACE, **extra) -> dict:
    return {**cuerpo_previa(mensaje, **extra), "horarios": ["horario_1"]}


def codigos(cuerpo: list[dict] | dict) -> list[str]:
    problemas = cuerpo["problemas"] if isinstance(cuerpo, dict) else cuerpo
    return [problema["codigo"] for problema in problemas]


def hay_codigo(cuerpo, codigo: str) -> bool:
    if isinstance(cuerpo, dict):
        return any(
            (clave == "codigo" and valor == codigo) or hay_codigo(valor, codigo)
            for clave, valor in cuerpo.items()
        )
    if isinstance(cuerpo, list):
        return any(hay_codigo(valor, codigo) for valor in cuerpo)
    return False


@pytest.fixture
def entorno():
    e = Entorno(productos_de_prueba(), COMPARTIDO)
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = e.previa
    app.dependency_overrides[obtener_servicio_creacion_whatsmkt] = e.creacion
    app.dependency_overrides[obtener_repositorio_campanas_whatsmkt] = lambda: e.campanas
    app.dependency_overrides[obtener_servicio_consulta_whatsmkt] = e.consulta
    try:
        yield SimpleNamespace(cliente=TestClient(app), e=e)
    finally:
        app.dependency_overrides.clear()


# --- Criterio 1: con un numero valido, la previsualizacion y la creacion lo usan (recortado) ---


def test_criterio_1_la_previa_y_la_creacion_usan_el_numero_propio_recortado(entorno) -> None:
    cliente = entorno.cliente

    previa = cliente.post(PREVIA, json=cuerpo_previa(whatsapp=f"  {NUMERO_PROPIO} "))
    creada = cliente.post(CAMPANAS, json=cuerpo_crear(whatsapp=f"  {NUMERO_PROPIO} "))

    assert previa.status_code == 200, previa.text
    assert previa.json()["campanas"][0]["mensaje_ejemplo"].endswith(f"{ENLACE}{NUMERO_PROPIO}")
    assert creada.status_code == 201, creada.text
    [campana] = creada.json()
    assert campana["ficha"]["mensaje"].endswith(f"{ENLACE}{NUMERO_PROPIO}")


# --- Criterio 2: sin numero propio (no viene, null, vacio o en blanco), vale el compartido ---


@pytest.mark.parametrize(
    "extra",
    [
        pytest.param({}, id="no_viene"),
        pytest.param({"whatsapp": None}, id="null"),
        pytest.param({"whatsapp": ""}, id="vacio"),
        pytest.param({"whatsapp": "   "}, id="en_blanco"),
    ],
)
def test_criterio_2_sin_numero_propio_vale_el_compartido(entorno, extra) -> None:
    cliente = entorno.cliente

    previa = cliente.post(PREVIA, json=cuerpo_previa(**extra))
    creada = cliente.post(CAMPANAS, json=cuerpo_crear(**extra))

    assert previa.status_code == 200, previa.text
    assert previa.json()["campanas"][0]["mensaje_ejemplo"].endswith(f"{ENLACE}{COMPARTIDO}")
    assert creada.status_code == 201, creada.text
    [campana] = creada.json()
    assert campana["ficha"]["mensaje"].endswith(f"{ENLACE}{COMPARTIDO}")


# --- Criterio 3: sin numero, `sin_whatsapp` y crear responde 422; con la excepcion, no ---


def test_criterio_3_sin_numero_la_previa_da_sin_whatsapp_y_crear_responde_422(entorno) -> None:
    cliente = entorno.cliente
    entorno.e.contacto.guardar_whatsapp(None)

    previa = cliente.post(PREVIA, json=cuerpo_previa())
    creada = cliente.post(CAMPANAS, json=cuerpo_crear())

    assert previa.status_code == 200
    assert "sin_whatsapp" in codigos(previa.json())
    assert creada.status_code == 422
    assert "sin_whatsapp" in codigos(creada.json())
    assert entorno.e.campanas.lotes == []


def test_criterio_3_con_la_excepcion_la_previa_no_da_sin_whatsapp_y_crear_responde_201(
    entorno,
) -> None:
    cliente = entorno.cliente
    entorno.e.contacto.guardar_whatsapp(None)

    previa = cliente.post(PREVIA, json=cuerpo_previa(whatsapp=NUMERO_PROPIO))
    creada = cliente.post(CAMPANAS, json=cuerpo_crear(whatsapp=NUMERO_PROPIO))

    assert previa.status_code == 200
    assert "sin_whatsapp" not in codigos(previa.json())
    assert creada.status_code == 201, creada.text


# --- Criterio 4: numero invalido, 400 con telefono_invalido, aunque el mensaje no lo use ---


@pytest.mark.parametrize("numero", INVALIDOS)
@pytest.mark.parametrize(
    "mensaje", [MENSAJE_CON_ENLACE, MENSAJE_SIN_ENLACE], ids=["con_enlace", "sin_enlace"]
)
def test_criterio_4_numero_invalido_responde_400_al_previsualizar_y_al_crear(
    entorno, numero, mensaje
) -> None:
    cliente = entorno.cliente

    previa = cliente.post(PREVIA, json=cuerpo_previa(mensaje, whatsapp=numero))
    creada = cliente.post(CAMPANAS, json=cuerpo_crear(mensaje, whatsapp=numero))

    assert previa.status_code == 400, previa.text
    assert hay_codigo(previa.json(), "telefono_invalido")
    assert creada.status_code == 400, creada.text
    assert hay_codigo(creada.json(), "telefono_invalido")
    assert entorno.e.campanas.lotes == []
    assert entorno.e.contacto.obtener_whatsapp() == COMPARTIDO


# --- Criterio 6: el contrato trae `whatsapp` en las dos entradas, y coincide con la API ---


def _resuelto(documento: dict, esquema: dict) -> dict:
    if "$ref" in esquema:
        return documento["components"]["schemas"][esquema["$ref"].rsplit("/", 1)[-1]]
    return esquema


@pytest.mark.parametrize("ruta", [PREVIA, CAMPANAS], ids=["previsualizacion", "creacion"])
def test_criterio_6_el_contrato_trae_whatsapp_opcional_en_la_entrada(ruta) -> None:
    documento = json.loads(OPENAPI.read_text(encoding="utf-8"))
    cuerpo = documento["paths"][ruta]["post"]["requestBody"]["content"]["application/json"][
        "schema"
    ]
    esquema = _resuelto(documento, cuerpo)

    propiedad = esquema["properties"]["whatsapp"]
    texto = json.dumps(propiedad, ensure_ascii=False)
    assert '"maxLength": 20' in texto
    assert '"type": "null"' in texto
    assert DESCRIPCION_WHATSAPP in texto
    assert "whatsapp" not in esquema.get("required", [])


def test_criterio_6_openapi_json_coincide_con_la_api() -> None:
    assert json.loads(OPENAPI.read_text(encoding="utf-8")) == app.openapi()
