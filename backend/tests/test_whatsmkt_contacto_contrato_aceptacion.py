"""Criterio 4 de T-WM-B17: el contrato y los tipos del frontend ya no traen el WhatsApp de la
configuracion de WhatsMKT.

Que `contratos/openapi.json` coincide con la API ya lo prueba
`test_contrato_openapi.py::test_el_contrato_versionado_coincide_con_la_api`. Esta prueba mira lo que
el corte cambia: la respuesta y el cuerpo de `GET` y `PUT /whatsmkt/configuracion`, y los tipos del
frontend. Las rutas se buscan por path y metodo, no por el nombre del esquema, para que un renombre
del dev no cambie la prueba.

Lee el contrato y los tipos del arbol de trabajo, asi que corre despues de regenerarlos.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OPENAPI = ROOT / "contratos" / "openapi.json"
TIPOS = ROOT / "frontend" / "src" / "lib" / "contrato-api.d.ts"

CONFIGURACION = "/whatsmkt/configuracion"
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


def _documento() -> dict:
    return json.loads(OPENAPI.read_text(encoding="utf-8"))


def _resuelto(documento: dict, esquema: dict) -> dict:
    if "$ref" in esquema:
        return documento["components"]["schemas"][esquema["$ref"].rsplit("/", 1)[-1]]
    return esquema


def _campos_del_cuerpo(documento: dict, ruta: str, metodo: str) -> set[str]:
    cuerpo = documento["paths"][ruta][metodo]["requestBody"]["content"]["application/json"]
    return set(_resuelto(documento, cuerpo["schema"])["properties"])


def _campos_de_la_respuesta(documento: dict, ruta: str, metodo: str) -> set[str]:
    respuesta = documento["paths"][ruta][metodo]["responses"]["200"]["content"]["application/json"]
    return set(_resuelto(documento, respuesta["schema"])["properties"])


def _bloque_de_tipos(texto: str, nombre: str) -> str:
    """El cuerpo de un tipo del .d.ts: sus campos van con 12 espacios; el cierre, con 8."""
    coincidencia = re.search(
        rf"^        {nombre}: \{{\n(.*?)^        \}};", texto, re.MULTILINE | re.DOTALL
    )
    assert coincidencia is not None, nombre
    return coincidencia.group(1)


# --- El contrato de la API ---


def test_la_configuracion_no_trae_whatsapp_contacto_en_respuesta_ni_en_cuerpo() -> None:
    documento = _documento()

    respuesta = _campos_de_la_respuesta(documento, CONFIGURACION, "get")
    cuerpo = _campos_del_cuerpo(documento, CONFIGURACION, "put")

    assert "whatsapp_contacto" not in respuesta
    assert "whatsapp_contacto" not in cuerpo
    assert CAMPOS_CONFIGURACION <= respuesta
    assert "tope_mensaje" in cuerpo


# --- Los tipos del frontend ---


def test_los_tipos_de_configuracion_de_whatsmkt_no_traen_whatsapp_contacto() -> None:
    texto = TIPOS.read_text(encoding="utf-8")

    for nombre in ("ConfiguracionWhatsmktEntrada", "ConfiguracionWhatsmktRespuesta"):
        bloque = _bloque_de_tipos(texto, nombre)
        assert "tope_mensaje" in bloque, nombre
        assert "whatsapp_contacto" not in bloque, nombre
