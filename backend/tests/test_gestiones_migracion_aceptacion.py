"""Criterios 11 y 12 de T-GES-B2: la migracion de la vista `gestion` y sus indices.

Sin base (siempre): el arbol de revisiones, el DDL con `--sql` y que la migracion no importa `app`.
Con base (AUTO_CUSCO_DB_TESTS=1): la ida y vuelta con datos, y `alembic check`. Es un archivo
mixto, asi que el marcador va por prueba y no por modulo.

La migracion se baja y sube por el nombre de su revision, nunca con `-1`, y la prueba que mueve la
base la deja en `head` aunque falle. No supone que esta es la cabeza: otra migracion puede colgar
de la misma revision anterior, y leader_architec las ordena al fusionar.
"""

import io
import os
import re
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text

from app.adapters.persistence.db import get_engine
from tests.test_whatsmkt_campanas_postgres import Entorno

BACKEND = Path(__file__).resolve().parents[1]
REVISION = "b8e4f2d9a136"
REVISION_ANTERIOR = "d4f8b1e6a273"
TABLAS = ("mowa_mes_fila_cargada", "whatsmkt_fila_cargada", "whatsmkt_reporte_fila", "carga_fila")
INDICES_NUEVOS = {
    ("mowa_mes_fila_cargada", ("pagare",)),
    ("whatsmkt_fila_cargada", ("pagare",)),
    ("whatsmkt_reporte_fila", ("reporte_id", "numero")),
    ("carga_fila", ("documento_numero",)),
}
CON_BASE = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _ruta_de_la_migracion() -> Path:
    rutas = list((BACKEND / "migrations" / "versions").glob(f"{REVISION}_*.py"))
    assert len(rutas) == 1, "debe haber exactamente un archivo para la revision"
    return rutas[0]


def _sql(subir: bool) -> str:
    """El DDL que emite alembic sin conectarse, con los espacios colapsados."""
    configuracion = _configuracion()
    configuracion.output_buffer = io.StringIO()
    if subir:
        command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{REVISION}", sql=True)
    else:
        command.downgrade(configuracion, f"{REVISION}:{REVISION_ANTERIOR}", sql=True)
    return re.sub(r"\s+", " ", configuracion.output_buffer.getvalue())


def _indices(engine) -> set[tuple[str, tuple[str, ...]]]:
    """Cada indice por su tabla y sus columnas, sin depender de su nombre."""
    inspector = inspect(engine)
    return {
        (tabla, tuple(indice["column_names"]))
        for tabla in TABLAS
        for indice in inspector.get_indexes(tabla)
    }


def _vista(engine) -> list[tuple]:
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                "SELECT canal, plataforma, campana_id, posicion, campana, pagare, numero, fecha, "
                "estado FROM gestion ORDER BY canal, plataforma, campana_id, posicion"
            )
        ).all()
    return [tuple(fila) for fila in filas]


# --- Sin base ---------------------------------------------------------------------------------


def test_la_migracion_cuelga_de_la_anterior_y_no_importa_app() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())
    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR

    texto = _ruta_de_la_migracion().read_text(encoding="utf-8")
    assert "from app" not in texto
    assert "import app" not in texto

    # Sin suponer que es la cabeza: basta con que llegue a la base desde alguna cabeza del arbol.
    assert any(
        REVISION in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}
        for cabeza in directorio.get_heads()
    )


def test_con_sql_subir_crea_la_vista_y_los_cuatro_indices() -> None:
    sql = _sql(subir=True)
    assert re.search(r"CREATE (OR REPLACE )?VIEW gestion\b", sql)
    assert len(re.findall(r"CREATE (UNIQUE )?INDEX", sql)) == 4
    assert re.search(r"ON mowa_mes_fila_cargada \(\s*pagare\s*\)", sql)
    assert re.search(r"ON whatsmkt_fila_cargada \(\s*pagare\s*\)", sql)
    assert re.search(r"ON whatsmkt_reporte_fila \(\s*reporte_id\s*,\s*numero\s*\)", sql)
    assert re.search(r"ON carga_fila \(\s*documento_numero\s*\)", sql)


def test_con_sql_bajar_quita_la_vista_y_los_cuatro_indices() -> None:
    sql = _sql(subir=False)
    assert re.search(r"DROP VIEW gestion\b", sql)
    assert len(re.findall(r"DROP INDEX", sql)) == 4


# --- Con base ---------------------------------------------------------------------------------


@pytest.mark.postgres
@CON_BASE
def test_la_migracion_va_y_vuelve_con_datos_y_la_bajada_deja_el_esquema_de_antes() -> None:
    engine = get_engine()
    configuracion = _configuracion()
    datos = Entorno()
    try:
        command.upgrade(configuracion, REVISION)
        datos.crear()  # una campana con sus productos: la vista tiene filas que comparar
        antes = _vista(engine)
        assert antes, "la prueba necesita filas en la vista"

        command.downgrade(configuracion, REVISION_ANTERIOR)
        assert "gestion" not in inspect(engine).get_view_names()
        esquema_de_antes = _indices(engine)
        assert INDICES_NUEVOS.isdisjoint(esquema_de_antes)

        command.upgrade(configuracion, REVISION)
        assert INDICES_NUEVOS <= _indices(engine) - esquema_de_antes
        assert _vista(engine) == antes

        command.downgrade(configuracion, REVISION_ANTERIOR)
        assert _indices(engine) == esquema_de_antes
        assert "gestion" not in inspect(engine).get_view_names()

        command.upgrade(configuracion, REVISION)
        assert _vista(engine) == antes
    finally:
        command.upgrade(configuracion, "head")
        datos.limpiar()


@pytest.mark.postgres
@CON_BASE
def test_alembic_check_no_ve_cambios_entre_el_modelo_y_la_base() -> None:
    configuracion = _configuracion()
    try:
        command.upgrade(configuracion, "head")
        command.check(configuracion)  # lanza si el modelo y la base no coinciden
    finally:
        command.upgrade(configuracion, "head")
