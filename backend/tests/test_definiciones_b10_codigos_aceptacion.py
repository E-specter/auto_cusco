"""Aceptacion de T-HI-B10 (fase 1): los dos codigos nuevos de `CodigoTexto` y sus textos (criterio
  18).

Los espejos generales (`test_codigos_texto_enriquecido.py` y `test_i18n_texto_enriquecido.py`)
  siguen
siendo los que mandan; esta prueba fija solo lo que el corte nombra. Lee los diccionarios de verdad
(`frontend/src/i18n/es.json` y `en.json`), no una copia.

El texto de `version_desactualizada` no esta en la regla de interfaz (§17.3): la prueba exige que la
clave exista en los dos idiomas, porque el espejo la pide, pero el texto es provisional hasta que
leader_designer lo confirme.
"""

import json
from pathlib import Path

import pytest

from app.core.entities.texto_enriquecido import CodigoTexto

I18N = Path(__file__).resolve().parents[2] / "frontend" / "src" / "i18n"


def _diccionario(idioma: str) -> dict[str, str]:
    return json.loads((I18N / f"{idioma}.json").read_text(encoding="utf-8"))


def test_criterio_18_los_codigos_nuevos_estan_en_codigo_texto() -> None:
    assert CodigoTexto.VERSION_DESACTUALIZADA == "version_desactualizada"
    assert CodigoTexto.REGLA_DE_LA_PLATAFORMA == "regla_de_la_plataforma"


@pytest.mark.parametrize("idioma", ["es", "en"])
def test_criterio_18_regla_de_la_plataforma_tiene_texto_en_los_dos_idiomas(idioma: str) -> None:
    texto = _diccionario(idioma).get("textoEnriquecido.codigo.regla_de_la_plataforma", "")

    assert texto.strip(), f"Falta el texto de respaldo en {idioma}"


@pytest.mark.parametrize("idioma", ["es", "en"])
def test_criterio_18_version_desactualizada_tiene_clave_en_los_dos_idiomas(idioma: str) -> None:
    # Provisional: el texto lo confirma leader_designer (corte, seccion «Codigos nuevos»).
    assert "textoEnriquecido.codigo.version_desactualizada" in _diccionario(idioma)


def test_criterio_18_el_texto_de_respaldo_es_el_de_la_regla_de_interfaz() -> None:
    assert _diccionario("es")["textoEnriquecido.codigo.regla_de_la_plataforma"] == (
        "La plataforma de esta definición no permite este cambio."
    )
    assert _diccionario("en")["textoEnriquecido.codigo.regla_de_la_plataforma"] == (
        "This definition's platform does not allow this change."
    )
