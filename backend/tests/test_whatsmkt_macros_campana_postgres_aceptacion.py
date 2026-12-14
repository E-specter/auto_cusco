"""La columna `macros_renumeradas` y su migracion, contra PostgreSQL real (criterio 18, T-WM-F12).

La corre leader_architec con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada, que
`conftest.py` exige). Sube, baja y vuelve a subir la migracion con una campana ya guardada: la
campana sigue en su sitio y su columna queda en falso. Datos sinteticos (telefonos 900000xxx).
"""

import os

import pytest
from alembic import command
from sqlalchemy import inspect, text

from tests.test_whatsmkt_campanas_postgres import Entorno
from tests.test_whatsmkt_macros_campana_aceptacion import (
    REVISION_ANTERIOR,
    _configuracion,
    _nueva_revision,
)

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

COLUMNA = "macros_renumeradas"


@pytest.fixture
def entorno():
    e = Entorno()
    try:
        yield e
    finally:
        e.limpiar()


def columnas(engine) -> dict:
    return {c["name"]: c for c in inspect(engine).get_columns("whatsmkt_campana")}


def test_la_campana_guardada_antes_queda_en_falso_al_subir_la_columna(entorno) -> None:
    [campana] = entorno.crear().campanas
    engine = entorno.engine
    try:
        command.downgrade(_configuracion(), REVISION_ANTERIOR)
        assert COLUMNA not in columnas(engine)
        assert entorno.contar("whatsmkt_campana", "id = :i", i=campana.id) == 1

        command.upgrade(_configuracion(), _nueva_revision())

        columna = columnas(engine)[COLUMNA]
        assert columna["nullable"] is False
        assert "false" in str(columna["default"]).lower()
        with engine.connect() as cx:
            valor = cx.execute(
                text("SELECT macros_renumeradas FROM whatsmkt_campana WHERE id = :i"),
                {"i": campana.id},
            ).scalar_one()
        assert valor is False
    finally:
        command.upgrade(_configuracion(), "head")


def test_la_migracion_va_y_vuelve_sin_perder_la_campana(entorno) -> None:
    [campana] = entorno.crear().campanas
    try:
        command.downgrade(_configuracion(), REVISION_ANTERIOR)
        command.upgrade(_configuracion(), "head")
        command.downgrade(_configuracion(), REVISION_ANTERIOR)
        command.upgrade(_configuracion(), "head")

        assert COLUMNA in columnas(entorno.engine)
        assert entorno.contar("whatsmkt_campana", "id = :i", i=campana.id) == 1
    finally:
        command.upgrade(_configuracion(), "head")
