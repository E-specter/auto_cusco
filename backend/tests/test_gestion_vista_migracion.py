"""La migracion de la vista `gestion` y sus indices, sin base (T-GES-B2).

Fija el arbol de revisiones, el DDL con `--sql` en los dos sentidos y que los indices de
`modelos.py` son los de la migracion. Los datos de la vista y del repositorio los corre el leader
con base (`test_gestion_vista_postgres.py`, `test_gestiones_repositorio_postgres.py`).
"""

import io
import re
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateIndex

from app.adapters.persistence.modelos import Base

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "d4f8b1e6a273"
REVISION = "b8e4f2d9a136"
COLUMNAS = ("canal", "plataforma", "campana_id", "posicion", "campana", "pagare", "numero")
COLUMNAS += ("fecha", "estado")
INDICES = {
    "ix_mowa_mes_fila_cargada_pagare": ("mowa_mes_fila_cargada", "pagare"),
    "ix_whatsmkt_fila_cargada_pagare": ("whatsmkt_fila_cargada", "pagare"),
    "ix_whatsmkt_reporte_fila_reporte_id_numero": (
        "whatsmkt_reporte_fila",
        "reporte_id, numero",
    ),
    "ix_carga_fila_documento_numero": ("carga_fila", "documento_numero"),
}
CREAR_INDICE = re.compile(r"CREATE INDEX (\w+) ON (\w+) \(([^)]*)\)")


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _sql(subir: bool) -> str:
    configuracion = _configuracion()
    configuracion.output_buffer = io.StringIO()
    if subir:
        command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{REVISION}", sql=True)
    else:
        command.downgrade(configuracion, f"{REVISION}:{REVISION_ANTERIOR}", sql=True)
    return re.sub(r"\s+", " ", configuracion.output_buffer.getvalue())


def test_cuelga_de_la_anterior_hay_una_sola_cabeza_y_no_importa_app() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())
    ruta = next((BACKEND / "migrations" / "versions").glob(f"{REVISION}_*.py"))
    codigo = ruta.read_text(encoding="utf-8")

    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR
    (cabeza,) = directorio.get_heads()
    assert REVISION in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}
    assert "from app" not in codigo
    assert "import app" not in codigo


def test_con_sql_la_subida_crea_los_cuatro_indices_y_la_vista() -> None:
    sql = _sql(subir=True)

    creados = {n: (t, c) for n, t, c in CREAR_INDICE.findall(sql)}
    assert creados == INDICES
    assert "CREATE VIEW gestion AS" in sql
    assert sql.count("UNION ALL") == 1


def test_la_vista_tiene_las_nueve_columnas_en_orden_en_su_primer_canal() -> None:
    sql = _sql(subir=True)

    primero = sql.split("UNION ALL")[0]
    assert tuple(re.findall(r" AS (?!SELECT)(\w+)", primero.split(" FROM ")[0])) == COLUMNAS


def test_con_sql_la_bajada_quita_la_vista_antes_que_los_indices() -> None:
    sql = _sql(subir=False)

    quitados = re.findall(r"DROP INDEX (\w+)", sql)
    assert sorted(quitados) == sorted(INDICES)
    assert sql.index("DROP VIEW gestion") < sql.index("DROP INDEX")
    assert "CREATE" not in sql


def test_los_indices_de_modelos_son_los_de_la_migracion() -> None:
    en_modelos = {}
    for tabla in Base.metadata.tables.values():
        for indice in tabla.indexes:
            ddl = str(CreateIndex(indice).compile(dialect=postgresql.dialect()))
            for nombre, destino, columnas in CREAR_INDICE.findall(re.sub(r"\s+", " ", ddl)):
                en_modelos[nombre] = (destino, columnas)

    en_migracion = {n: (t, c) for n, t, c in CREAR_INDICE.findall(_sql(subir=True))}

    assert {n: en_modelos.get(n) for n in INDICES} == en_migracion
