"""Criterios 8 y 9 de T-HI-B11: el repositorio de `contacto` y su CHECK, contra PostgreSQL real.

La corre leader_architec con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada, que
`conftest.py` exige). Sin esa variable, todo el archivo se salta. Cada prueba deja la tabla como la
encontro: se guardan sus filas al empezar y se restituyen al terminar. Datos sinteticos (900000xxx).
"""

import os

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

NUMERO = "900000123"
OTRO_NUMERO = "900000456"


def _filas(engine) -> list[tuple]:
    with engine.connect() as cx:
        return [
            tuple(f)
            for f in cx.execute(
                text("SELECT id, whatsapp_contacto FROM contacto ORDER BY id")
            ).all()
        ]


@pytest.fixture
def engine():
    engine = get_engine()
    with engine.begin() as cx:
        guardadas = cx.execute(text("SELECT id, whatsapp_contacto FROM contacto ORDER BY id")).all()
        cx.execute(text("DELETE FROM contacto"))
    try:
        yield engine
    finally:
        with engine.begin() as cx:
            cx.execute(text("DELETE FROM contacto"))
            for id_, valor in guardadas:
                cx.execute(
                    text("INSERT INTO contacto (id, whatsapp_contacto) VALUES (:id, :valor)"),
                    {"id": id_, "valor": valor},
                )


# --- Criterio 8: el repositorio ------------------------------------------------------------------


def test_sin_fila_el_repositorio_lee_none(engine) -> None:
    repositorio = RepositorioContactoPostgres(engine)

    assert repositorio.obtener_whatsapp() is None
    assert _filas(engine) == []


def test_guardar_y_leer_devuelve_lo_guardado(engine) -> None:
    repositorio = RepositorioContactoPostgres(engine)

    repositorio.guardar_whatsapp(NUMERO)

    assert repositorio.obtener_whatsapp() == NUMERO
    assert _filas(engine) == [(1, NUMERO)]


def test_guardar_dos_veces_deja_una_sola_fila_con_el_ultimo_valor(engine) -> None:
    repositorio = RepositorioContactoPostgres(engine)

    repositorio.guardar_whatsapp(NUMERO)
    repositorio.guardar_whatsapp(OTRO_NUMERO)

    assert _filas(engine) == [(1, OTRO_NUMERO)]
    assert repositorio.obtener_whatsapp() == OTRO_NUMERO


def test_guardar_none_deja_null_en_la_unica_fila(engine) -> None:
    repositorio = RepositorioContactoPostgres(engine)

    repositorio.guardar_whatsapp(NUMERO)
    repositorio.guardar_whatsapp(None)

    assert _filas(engine) == [(1, None)]
    assert repositorio.obtener_whatsapp() is None


# --- Criterio 9: el CHECK de la base ------------------------------------------------------------


@pytest.mark.parametrize(
    ("sql", "restriccion"),
    [
        pytest.param(
            "INSERT INTO contacto (id, whatsapp_contacto) VALUES (1, '800000000')",
            "whatsapp_valido",
            id="nueve_digitos_sin_nueve_inicial",
        ),
        pytest.param(
            "INSERT INTO contacto (id, whatsapp_contacto) VALUES (1, '90000012')",
            "whatsapp_valido",
            id="ocho_digitos",
        ),
        pytest.param(
            "INSERT INTO contacto (id, whatsapp_contacto) VALUES (2, '900000123')",
            "fila_unica",
            id="segunda_fila",
        ),
    ],
)
def test_la_base_rechaza_lo_que_la_regla_no_admite(engine, sql: str, restriccion: str) -> None:
    with pytest.raises(IntegrityError) as error, engine.begin() as cx:
        cx.execute(text(sql))

    assert restriccion in str(error.value.orig)
    assert _filas(engine) == []
