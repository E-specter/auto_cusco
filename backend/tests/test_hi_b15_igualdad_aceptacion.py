"""T-HI-B15, criterios 1 a 4: la carga de hoy no cambia (la prueba que manda).

La referencia es `test_hi_b15_igualdad_referencia.json`, generada desde 143582b con
`hi_b15_igualdad_generador.py`. Aqui se compara celda por celda (XLSX: valor, tipo y formato de
numero) y byte por byte (CSV y JSON); el JSON de la previsualizacion, las cabeceras, las
definiciones y los rechazos, por igualdad.
"""

import json
from pathlib import Path

import pytest

import app as paquete_app
from tests.hi_b15_comun import BACKEND
from tests.hi_b15_igualdad_generador import capturar

REFERENCIA = BACKEND / "tests" / "test_hi_b15_igualdad_referencia.json"
REF = json.loads(REFERENCIA.read_text(encoding="utf-8"))
CASOS_REF: dict = REF["casos"]


@pytest.fixture(scope="module")
def actual() -> dict:
    """Lo que devuelve el worktree: los mismos escenarios, una sola vez."""
    return capturar()


def _claves(*partes: str, prefijo: str = "") -> list[str]:
    return sorted(
        clave
        for clave in CASOS_REF
        if clave.startswith(prefijo) and any(parte in clave for parte in partes)
    )


def test_la_referencia_es_la_de_143582b_y_la_copia_cargada_es_la_del_worktree() -> None:
    assert REF["commit"] == "143582b"
    cargado = Path(paquete_app.__file__).resolve()
    assert cargado.is_relative_to(BACKEND), f"la prueba carga {cargado}, no el worktree"


def test_la_referencia_cubre_los_escenarios_y_los_rechazos() -> None:
    """Ninguna categoria de la igualdad se queda vacia."""
    # 5 escenarios (la linea y las 4 guardadas): cabeceras y cuerpo de xlsx, csv y json.
    assert len(_claves("/descarga/")) == 5 * 6
    previsualizaciones = [c for c in _claves("/previsualizacion") if not c.startswith("rechazo/")]
    assert len(previsualizaciones) == 5
    assert len(_claves("/definicion/")) == 8  # POST y GET de las cuatro guardadas
    assert len(_claves("rechazo/")) == 8


def test_el_mismo_conjunto_de_claves_que_la_referencia(actual) -> None:
    assert sorted(actual) == sorted(CASOS_REF)


# --- Criterio 1: las descargas, celda por celda y byte por byte ----------------------------------


@pytest.mark.parametrize("clave", _claves("/descarga/xlsx/celdas", "/bytes"))
def test_1_las_descargas_son_iguales_a_143582b(clave: str, actual) -> None:
    assert actual[clave] == CASOS_REF[clave]


# --- Criterio 2: la previsualizacion completa y las cabeceras -------------------------------------


@pytest.mark.parametrize("clave", _claves("/previsualizacion", "/cabeceras"))
def test_2_la_previsualizacion_y_las_cabeceras_son_iguales_sin_claves_nuevas(
    clave: str, actual
) -> None:
    assert actual[clave] == CASOS_REF[clave]


# --- Criterio 3: la definicion canonica y los endpoints de lectura --------------------------------


@pytest.mark.parametrize("clave", _claves("/definicion/", prefijo=""))
def test_3_la_definicion_guardada_responde_igual_sin_bloques(clave: str, actual) -> None:
    assert actual[clave] == CASOS_REF[clave]
    assert "bloques" not in actual[clave]["version"]["contenido"]


def test_3_plataformas_responde_lo_mismo_para_whatsmkt(actual) -> None:
    assert actual["definicion/plataformas"] == CASOS_REF["definicion/plataformas"]
    whatsmkt = [p for p in actual["definicion/plataformas"] if p["clave"] == "whatsmkt"]
    assert len(whatsmkt) == 1
    assert "admite_bloques" not in whatsmkt[0]
    assert "speech" not in whatsmkt[0]


# --- Criterio 4: los rechazos de hoy responden igual ---------------------------------------------


@pytest.mark.parametrize("clave", _claves("rechazo/"))
def test_4_los_rechazos_de_hoy_responden_igual(clave: str, actual) -> None:
    assert actual[clave] == CASOS_REF[clave]
