"""El repositorio del WhatsApp de contacto contra PostgreSQL real (T-HI-B11, criterios 8 y 9).

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada. La tabla es de una sola fila: se
guarda su estado antes de cada prueba y se restituye al terminar. Telefonos 900000xxx.
"""

import os

import pytest
from sqlalchemy import delete, insert, select
from sqlalchemy.exc import IntegrityError

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Contacto
from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

_CONTACTO = Contacto.__table__
NUMERO = "900000123"
OTRO = "900000456"


@pytest.fixture
def engine():
    motor = get_engine()
    with motor.connect() as cx:
        antes = cx.execute(select(_CONTACTO)).mappings().all()
    yield motor
    with motor.begin() as cx:
        cx.execute(delete(_CONTACTO))
        if antes:
            cx.execute(insert(_CONTACTO), [dict(f) for f in antes])


@pytest.fixture
def repositorio(engine) -> RepositorioContactoPostgres:
    with engine.begin() as cx:
        cx.execute(delete(_CONTACTO))
    return RepositorioContactoPostgres(engine)


def _filas(engine) -> list:
    with engine.connect() as cx:
        return cx.execute(select(_CONTACTO)).all()


def test_sin_fila_lee_none(repositorio) -> None:
    assert repositorio.obtener_whatsapp() is None


def test_guarda_y_lee_lo_guardado(repositorio) -> None:
    repositorio.guardar_whatsapp(NUMERO)

    assert repositorio.obtener_whatsapp() == NUMERO


def test_guardar_dos_veces_deja_una_sola_fila_con_el_ultimo_valor(repositorio, engine) -> None:
    repositorio.guardar_whatsapp(NUMERO)
    repositorio.guardar_whatsapp(OTRO)

    assert repositorio.obtener_whatsapp() == OTRO
    assert [(f.id, f.whatsapp_contacto) for f in _filas(engine)] == [(1, OTRO)]


def test_guardar_none_lo_deja_en_null(repositorio, engine) -> None:
    repositorio.guardar_whatsapp(NUMERO)

    repositorio.guardar_whatsapp(None)

    assert repositorio.obtener_whatsapp() is None
    assert [(f.id, f.whatsapp_contacto) for f in _filas(engine)] == [(1, None)]


def test_guardar_none_sin_fila_crea_la_fila_en_null(repositorio, engine) -> None:
    repositorio.guardar_whatsapp(None)

    assert [(f.id, f.whatsapp_contacto) for f in _filas(engine)] == [(1, None)]


@pytest.mark.parametrize("invalido", ["800000000", "90000012"])
def test_la_base_rechaza_un_numero_invalido_escrito_directo(repositorio, engine, invalido) -> None:
    with pytest.raises(IntegrityError), engine.begin() as cx:
        cx.execute(insert(_CONTACTO).values(id=1, whatsapp_contacto=invalido))


def test_la_base_rechaza_una_segunda_fila(repositorio, engine) -> None:
    with pytest.raises(IntegrityError), engine.begin() as cx:
        cx.execute(insert(_CONTACTO).values(id=2, whatsapp_contacto=NUMERO))
