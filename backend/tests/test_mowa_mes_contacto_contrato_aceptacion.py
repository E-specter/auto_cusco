"""Criterio 14 de T-MM-B19: el contrato y los tipos del frontend ya no traen el WhatsApp de la
configuracion de MOWA MES, y los de la previsualizacion y la creacion de campanas siguen trayendo
`whatsapp` (el que se uso).

Que `contratos/openapi.json` coincide con la API ya lo prueba
`test_contrato_openapi.py::test_el_contrato_versionado_coincide_con_la_api`.
Esta prueba no lo repite: mira lo que el corte cambia. Las rutas del contrato se buscan por path y
metodo, no por el nombre de cada esquema, para que un renombre del dev no cambie la prueba.

Lee el contrato y los tipos del arbol de trabajo, asi que corre despues de regenerarlos.
"""

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OPENAPI = ROOT / "contratos" / "openapi.json"
TIPOS = ROOT / "frontend" / "src" / "lib" / "contrato-api.d.ts"

CONFIGURACION = "/mowa-mes/configuracion"
SPEECH_PREVIA = "/mowa-mes/speech/previsualizacion"
CAMPANA_PREVIA = "/mowa-mes/campanas/previsualizacion"
CAMPANAS = "/mowa-mes/campanas"
CAMPANA = "/mowa-mes/campanas/{campana_id}"
CAMPOS_CONFIGURACION = {
    "limite_mensual",
    "actualizado_en",
    "registros_por_archivo",
    "bytes_por_archivo",
    "tarifa_sms",
    "plantilla_nombre_archivo",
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


def test_la_configuracion_no_trae_whatsapp_contacto_ni_en_la_respuesta_ni_en_el_cuerpo() -> None:
    documento = _documento()

    respuesta = _campos_de_la_respuesta(documento, CONFIGURACION, "get")
    cuerpo = _campos_del_cuerpo(documento, CONFIGURACION, "put")

    assert "whatsapp_contacto" not in respuesta
    assert "whatsapp_contacto" not in cuerpo
    assert CAMPOS_CONFIGURACION <= respuesta
    assert "limite_mensual" in cuerpo


def test_la_previsualizacion_y_la_creacion_de_campanas_siguen_trayendo_whatsapp() -> None:
    documento = _documento()

    assert "whatsapp" in _campos_del_cuerpo(documento, SPEECH_PREVIA, "post")
    assert "whatsapp" in _campos_de_la_respuesta(documento, SPEECH_PREVIA, "post")
    assert "whatsapp" in _campos_del_cuerpo(documento, CAMPANA_PREVIA, "post")
    assert "whatsapp" in _campos_de_la_respuesta(documento, CAMPANA_PREVIA, "post")
    assert "whatsapp" in _campos_del_cuerpo(documento, CAMPANAS, "post")
    assert "whatsapp" in _campos_de_la_respuesta(documento, CAMPANA, "get")


def test_el_enum_de_campo_de_configuracion_no_tiene_whatsapp_contacto() -> None:
    valores = set(_documento()["components"]["schemas"]["CampoConfiguracion"]["enum"])

    assert "whatsapp_contacto" not in valores
    assert "limite_mensual" in valores


# --- Los tipos del frontend ---


def test_los_tipos_de_configuracion_no_traen_whatsapp_contacto() -> None:
    texto = TIPOS.read_text(encoding="utf-8")

    for nombre in ("ConfiguracionEntrada", "ConfiguracionRespuesta"):
        bloque = _bloque_de_tipos(texto, nombre)
        assert "limite_mensual" in bloque, nombre
        assert "whatsapp_contacto" not in bloque, nombre


def test_la_union_de_campo_configuracion_no_trae_whatsapp_contacto() -> None:
    texto = TIPOS.read_text(encoding="utf-8")

    union = re.search(r"^\s*CampoConfiguracion: ([^;]*);$", texto, re.MULTILINE)
    assert union is not None
    assert "whatsapp_contacto" not in union.group(1)
    assert '"limite_mensual"' in union.group(1)
