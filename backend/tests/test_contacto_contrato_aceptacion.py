"""Criterio 13 de T-HI-B11: el contrato regenerado describe `/contacto` como dice el corte.

Lee los archivos que usa el frontend, `contratos/openapi.json` y
`frontend/src/lib/contrato-api.d.ts`, y no la API en memoria: la prueba que compara el archivo con
la API es `test_contrato_openapi.py`, que sigue en verde por su cuenta. Aqui se mira lo que el
corte promete que el contrato diga.

Resuelve `$ref` y lee la rama `anyOf`: exige la clave del esquema, no un texto de descripcion
(`feedback_contrato_maxlength`). Datos sinteticos.
"""

import json
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
CONTRATO = json.loads((RAIZ / "contratos" / "openapi.json").read_text("utf-8"))
ESQUEMAS = CONTRATO["components"]["schemas"]
TIPOS_FRONTEND = (RAIZ / "frontend" / "src" / "lib" / "contrato-api.d.ts").read_text("utf-8")


def _resolver(nodo: dict) -> dict:
    while "$ref" in nodo:
        nodo = ESQUEMAS[nodo["$ref"].rsplit("/", 1)[-1]]
    return nodo


def _valores_posibles(nodo: dict) -> set[str]:
    nodo = _resolver(nodo)
    if "enum" in nodo:
        return set(nodo["enum"])
    return set().union(*(_valores_posibles(opcion) for opcion in nodo.get("anyOf", [])))


def _acepta_null(nodo: dict) -> bool:
    nodo = _resolver(nodo)
    return any(_resolver(opcion).get("type") == "null" for opcion in nodo.get("anyOf", []))


def test_el_contrato_publica_get_y_put_de_contacto() -> None:
    ruta = CONTRATO["paths"]["/contacto"]

    assert "get" in ruta
    assert "put" in ruta


def test_get_responde_200_con_whatsapp_requerido_y_nulable() -> None:
    respuesta = CONTRATO["paths"]["/contacto"]["get"]["responses"]["200"]
    esquema = _resolver(respuesta["content"]["application/json"]["schema"])

    assert "whatsapp" in esquema["properties"]
    assert "whatsapp" in esquema.get("required", [])
    assert _acepta_null(esquema["properties"]["whatsapp"])


def test_put_exige_la_clave_whatsapp_y_admite_null() -> None:
    cuerpo = CONTRATO["paths"]["/contacto"]["put"]["requestBody"]["content"]["application/json"]
    esquema = _resolver(cuerpo["schema"])

    assert "whatsapp" in esquema["properties"]
    assert "whatsapp" in esquema.get("required", [])
    assert _acepta_null(esquema["properties"]["whatsapp"])


def test_put_declara_el_400_con_el_codigo_telefono_invalido() -> None:
    respuesta = CONTRATO["paths"]["/contacto"]["put"]["responses"]["400"]
    esquema = _resolver(respuesta["content"]["application/json"]["schema"])

    assert "detail" in esquema["properties"]
    assert "telefono_invalido" in _valores_posibles(esquema["properties"]["codigo"])


def test_los_modelos_se_llaman_contacto_entrada_y_contacto_respuesta() -> None:
    assert "ContactoEntrada" in ESQUEMAS
    assert "ContactoRespuesta" in ESQUEMAS


def test_los_tipos_del_frontend_incluyen_la_ruta_contacto() -> None:
    assert '"/contacto"' in TIPOS_FRONTEND
