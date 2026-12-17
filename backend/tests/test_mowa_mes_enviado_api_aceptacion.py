"""Criterio 13 de T-GES-B1: el contrato no cambia y ninguna respuesta trae `enviado` ni `enviadas`.

Que `contratos/openapi.json` coincide con la API ya lo prueba
`test_contrato_openapi.py::test_el_contrato_versionado_coincide_con_la_api`. Esta prueba mira lo
que el corte podria filtrar: la marca por fila es interna, y solo `enviados_conciliados` y
`total.enviados` (que ya existian) pueden salir en la API.

Las respuestas salen de los servicios reales sobre repositorios en memoria, como en
`test_api_mowa_mes_campanas.py`. Datos sinteticos.
"""

import json
from pathlib import Path

import pytest

from app.main import app
from tests.test_api_mowa_mes_campanas import Entorno, _cliente, _crear, _reporte

ROOT = Path(__file__).resolve().parents[2]
OPENAPI = ROOT / "contratos" / "openapi.json"
PROHIBIDAS = {"enviado", "enviadas"}


@pytest.fixture(autouse=True)
def _limpiar_dependencias():
    yield
    app.dependency_overrides.clear()


def _claves(valor) -> set[str]:
    """Todas las claves de un JSON, a cualquier profundidad."""
    if isinstance(valor, dict):
        return set(valor) | {clave for v in valor.values() for clave in _claves(v)}
    if isinstance(valor, list):
        return {clave for v in valor for clave in _claves(v)}
    return set()


def test_el_contrato_no_declara_enviado_ni_enviadas() -> None:
    documento = json.loads(OPENAPI.read_text(encoding="utf-8"))

    assert not (_claves(documento) & PROHIBIDAS)


def test_ninguna_respuesta_de_campanas_trae_enviado_ni_enviadas() -> None:
    entorno = Entorno()
    client = _cliente(entorno)
    campana_id = _crear(client).json()["id"]
    lecturas_antes = [
        client.get("/mowa-mes/campanas"),
        client.get(f"/mowa-mes/campanas/{campana_id}/conciliacion"),
    ]
    importado = client.post(
        f"/mowa-mes/campanas/{campana_id}/reportes",
        files={
            "archivo": (
                "reporte.xlsx",
                _reporte(entorno.campanas.filas_cargadas(campana_id), 990001),
            )
        },
    )
    lecturas_despues = [
        client.get(f"/mowa-mes/campanas/{campana_id}"),
        client.get(f"/mowa-mes/campanas/{campana_id}/conciliacion"),
    ]

    assert importado.status_code == 201, importado.text
    assert all(r.status_code == 200 for r in [*lecturas_antes, *lecturas_despues])
    for respuesta in [*lecturas_antes, importado, *lecturas_despues]:
        assert not (_claves(respuesta.json()) & PROHIBIDAS), respuesta.request.url
