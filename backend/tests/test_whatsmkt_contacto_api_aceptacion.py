"""Criterios 1 a 3 y 5 de T-WM-B17: la API de WhatsMKT usa el WhatsApp de contacto compartido.

`TestClient` sobre la API real. Los servicios de WhatsMKT, de campanas, de configuracion y de
contacto (el que expone `PUT /contacto`) se sustituyen por los dobles de
`test_whatsmkt_contacto_servicios_aceptacion.py`. El criterio 4 (el `GET` y el cuerpo sin el campo,
y el contrato) va en `test_whatsmkt_contacto_contrato_aceptacion.py`.

Datos sinteticos: telefonos 900000xxx.
"""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.contacto import obtener_servicio_contacto
from app.api.whatsmkt import obtener_servicio_whatsmkt
from app.api.whatsmkt_campanas import (
    obtener_repositorio_campanas_whatsmkt,
    obtener_servicio_consulta_whatsmkt,
    obtener_servicio_creacion_whatsmkt,
    obtener_servicio_previa_whatsmkt,
)
from app.core.services.contacto.servicio import ContactoService
from app.core.services.plataformas.whatsmkt.administracion import ConfiguracionWhatsmktService
from app.main import app
from tests.ayudas.previa_whatsmkt_falsos import DEFINICION_ID, DefinicionesGuardadasFalsas
from tests.test_whatsmkt_contacto_servicios_aceptacion import (
    COMPARTIDO,
    ENLACE,
    MENSAJE_CON_ENLACE,
    MENSAJE_SIN_ENLACE,
    NUEVO,
    OTRO,
    Entorno,
    productos_de_prueba,
)
from tests.test_whatsmkt_contactos import definicion

PREVIA = "/whatsmkt/campanas/previsualizacion"
CAMPANAS = "/whatsmkt/campanas"
CONFIGURACION = "/whatsmkt/configuracion"
CONTACTO = "/contacto"
CAMPOS_CONFIGURACION = {
    "horario_1",
    "horario_2",
    "plantilla_nombre",
    "definicion_defecto_id",
    "tope_mensaje",
    "tope_video",
    "tope_audio",
    "tope_pdf",
    "actualizado_en",
    "variables_plantilla",
}


def cuerpo_previa(mensaje: int = MENSAJE_CON_ENLACE) -> dict:
    return {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-03",
        "cantidad": 1000,
        "filtros": ["dias_atraso:mayor_igual:0"],
        "orden": "-dias_atraso",
        "definicion": {"id": DEFINICION_ID},
        "modo": "global",
        "mensaje": {"texto_guardado_id": mensaje},
    }


def cuerpo_crear(mensaje: int = MENSAJE_CON_ENLACE) -> dict:
    return {**cuerpo_previa(mensaje), "horarios": ["horario_1"]}


def codigos(cuerpo: list[dict] | dict) -> list[str]:
    problemas = cuerpo["problemas"] if isinstance(cuerpo, dict) else cuerpo
    return [problema["codigo"] for problema in problemas]


@pytest.fixture
def entorno():
    e = Entorno(productos_de_prueba(), COMPARTIDO)
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = e.previa
    app.dependency_overrides[obtener_servicio_creacion_whatsmkt] = e.creacion
    app.dependency_overrides[obtener_repositorio_campanas_whatsmkt] = lambda: e.campanas
    app.dependency_overrides[obtener_servicio_consulta_whatsmkt] = e.consulta
    app.dependency_overrides[obtener_servicio_whatsmkt] = lambda: ConfiguracionWhatsmktService(
        e.whatsmkt, DefinicionesGuardadasFalsas(definicion()), e.textos
    )
    app.dependency_overrides[obtener_servicio_contacto] = lambda: ContactoService(e.contacto)
    try:
        yield SimpleNamespace(cliente=TestClient(app), e=e)
    finally:
        app.dependency_overrides.clear()


# --- Criterio 1: con un numero en `contacto`, la previa y la campana nueva lo usan ---


def test_la_previa_muestra_el_ejemplo_con_el_numero_de_contacto(entorno) -> None:
    respuesta = entorno.cliente.post(PREVIA, json=cuerpo_previa())

    assert respuesta.status_code == 200
    # `mensaje_ejemplo` va dentro de cada campana (`campanas[i]`), no en la raiz: contrato
    # PrevisualizacionCampanasWhatsmktRespuesta / CampanaPrevistaWhatsmktRespuesta.
    assert respuesta.json()["campanas"][0]["mensaje_ejemplo"].endswith(f"{ENLACE}{COMPARTIDO}")
    assert "sin_whatsapp" not in codigos(respuesta.json())


def test_la_campana_nueva_lleva_el_numero_de_contacto_en_su_ficha(entorno) -> None:
    respuesta = entorno.cliente.post(CAMPANAS, json=cuerpo_crear())

    assert respuesta.status_code == 201, respuesta.text
    [campana] = respuesta.json()
    assert campana["ficha"]["mensaje"].endswith(f"{ENLACE}{COMPARTIDO}")


def test_despues_de_cambiar_el_numero_la_campana_nueva_usa_el_nuevo(entorno) -> None:
    assert entorno.cliente.put(CONTACTO, json={"whatsapp": NUEVO}).status_code == 200

    respuesta = entorno.cliente.post(CAMPANAS, json=cuerpo_crear())

    assert respuesta.status_code == 201, respuesta.text
    [campana] = respuesta.json()
    assert campana["ficha"]["mensaje"].endswith(f"{ENLACE}{NUEVO}")


# --- Criterio 2: sin numero, `[whatsapp]` da `sin_whatsapp` y no se crea; sin `[whatsapp]`, si ---


def test_sin_numero_la_previa_da_sin_whatsapp_y_crear_responde_422(entorno) -> None:
    client = entorno.cliente
    assert client.put(CONTACTO, json={"whatsapp": None}).status_code == 200

    previa = client.post(PREVIA, json=cuerpo_previa())
    creada = client.post(CAMPANAS, json=cuerpo_crear())

    assert previa.status_code == 200
    assert "sin_whatsapp" in codigos(previa.json())
    assert creada.status_code == 422
    assert "sin_whatsapp" in codigos(creada.json())
    assert entorno.e.campanas.lotes == []


def test_sin_numero_un_mensaje_sin_whatsapp_se_crea(entorno) -> None:
    assert entorno.cliente.put(CONTACTO, json={"whatsapp": None}).status_code == 200

    respuesta = entorno.cliente.post(CAMPANAS, json=cuerpo_crear(MENSAJE_SIN_ENLACE))

    assert respuesta.status_code == 201, respuesta.text
    [campana] = respuesta.json()
    assert "wa.me" not in campana["ficha"]["mensaje"]


# --- Criterio 3: cambiar el numero no cambia una campana creada (ficha, detalle y archivo) ---


def test_cambiar_o_quitar_el_numero_no_cambia_la_ficha_ni_el_archivo(entorno) -> None:
    client = entorno.cliente
    [campana] = client.post(CAMPANAS, json=cuerpo_crear()).json()
    campana_id = campana["id"]
    detalle_antes = client.get(f"{CAMPANAS}/{campana_id}").json()
    archivo_antes = client.get(f"{CAMPANAS}/{campana_id}/archivo").content

    assert client.put(CONTACTO, json={"whatsapp": OTRO}).status_code == 200
    assert client.put(CONTACTO, json={"whatsapp": None}).status_code == 200

    assert client.get(f"{CAMPANAS}/{campana_id}").json() == detalle_antes
    assert client.get(f"{CAMPANAS}/{campana_id}/archivo").content == archivo_antes
    assert detalle_antes["ficha"]["mensaje"].endswith(f"{ENLACE}{COMPARTIDO}")


# --- Criterio 5: guardar la configuracion con `whatsapp_contacto` no cambia el compartido ---


def test_la_configuracion_no_trae_whatsapp_contacto_y_el_resto_sigue(entorno) -> None:
    respuesta = entorno.cliente.get(CONFIGURACION)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert "whatsapp_contacto" not in cuerpo
    assert set(cuerpo) == CAMPOS_CONFIGURACION


@pytest.mark.parametrize(
    "enviado",
    [
        pytest.param("900000777", id="valido"),
        pytest.param("800000000", id="ocho_digitos_invalido"),
        pytest.param("", id="vacio"),
        pytest.param(None, id="null"),
    ],
)
def test_guardar_la_configuracion_ignora_whatsapp_contacto(entorno, enviado) -> None:
    client = entorno.cliente

    respuesta = client.put(CONFIGURACION, json={"tope_mensaje": 5000, "whatsapp_contacto": enviado})

    assert respuesta.status_code == 200, respuesta.text
    assert "whatsapp_contacto" not in respuesta.json()
    assert respuesta.json()["tope_mensaje"] == 5000, "el resto del cuerpo si se guarda"
    assert client.get(CONTACTO).json() == {"whatsapp": COMPARTIDO}
