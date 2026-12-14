"""La migracion de T-WM-F13 (criterios 20 y 21): la campana guarda una lista de segmentos.

Sin base, el SQL de los dos sentidos con `--sql`. Con PostgreSQL real (`-ConBase`, que corre
`architec`), sube desde la cabeza anterior con campanas de antes y vuelve: cada una queda con su
unico segmento tal cual, la global con la lista vacia, y al bajar una campana unida conserva su
primer segmento. Deja la base en la cabeza. Datos sinteticos.
"""

import io
import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import inspect, text

from app.adapters.persistence.db import get_engine

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "a8c3e7f1d052"
REVISION = "c4e8a1d7f362"
PREFIJO = "zz prueba lote unido "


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
    return configuracion.output_buffer.getvalue()


def test_la_subida_llena_la_lista_desde_las_dos_columnas_y_las_borra() -> None:
    sql = _sql(subir=True)

    assert "ADD COLUMN segmentos JSONB" in sql
    assert "jsonb_build_object('clave', segmento, 'etiqueta'" in sql
    assert "ALTER COLUMN segmentos SET NOT NULL" in sql
    assert "DROP COLUMN segmento" in sql and "DROP COLUMN segmento_etiqueta" in sql
    assert sql.index("UPDATE whatsmkt_campana") < sql.index("DROP COLUMN segmento")
    assert "ALTER TABLE whatsmkt_exclusion ADD COLUMN segmento TEXT" in sql


def test_la_bajada_recrea_las_columnas_con_el_primer_segmento_y_borra_la_lista() -> None:
    sql = _sql(subir=False)

    assert "ADD COLUMN segmento VARCHAR(40)" in sql and "ADD COLUMN segmento_etiqueta TEXT" in sql
    assert "segmentos -> 0 ->> 'clave'" in sql and "segmentos -> 0 ->> 'etiqueta'" in sql
    assert sql.index("UPDATE whatsmkt_campana") < sql.index("DROP COLUMN segmentos")
    assert "ALTER TABLE whatsmkt_exclusion DROP COLUMN segmento" in sql


# --- Con PostgreSQL real ----------------------------------------------------------------------


def con_postgres(prueba):
    prueba = pytest.mark.postgres(prueba)
    return pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    )(prueba)


_INSERT = (
    "INSERT INTO whatsmkt_campana (lote_id, nombre, {columnas}, definicion_nombre, "
    "definicion_version, texto_version, mensaje_texto, fecha_corte, filtros, cantidad_pedida, "
    "fecha_envio, horarios, tipo_envio, cantidad, productos, supervisores) "
    "VALUES (:lote, :nombre, {valores}, :dn, 1, 1, 'Hola', DATE '2026-10-29', CAST('[]' AS jsonb), "
    "1000, DATE '2026-10-30', "
    'CAST(\'[{{"nombre": "horario_1", "inicio": "08:00", "fin": "14:00"}}]\' AS jsonb), '
    "'solo_texto', 1, 1, CAST('[]' AS jsonb)) RETURNING id"
)


class Base:
    def __init__(self, engine) -> None:
        self.engine = engine
        self.lotes: list[int] = []

    def lote(self) -> int:
        with self.engine.begin() as cx:
            lote = cx.execute(
                text("INSERT INTO whatsmkt_lote (modo) VALUES ('por_segmento') RETURNING id")
            ).scalar_one()
        self.lotes.append(lote)
        return lote

    def campana_vieja(self, lote: int, nombre: str, segmento, etiqueta) -> int:
        """Escrita como la dejaba el esquema anterior (`segmento` y `segmento_etiqueta`)."""
        sql = _INSERT.format(columnas="segmento, segmento_etiqueta", valores=":segmento, :etiqueta")
        return self._insertar(sql, lote, nombre, segmento=segmento, etiqueta=etiqueta)

    def campana_nueva(self, lote: int, nombre: str, segmentos: str) -> int:
        sql = _INSERT.format(columnas="segmentos", valores="CAST(:segmentos AS jsonb)")
        return self._insertar(sql, lote, nombre, segmentos=segmentos)

    def _insertar(self, sql: str, lote: int, nombre: str, **parametros) -> int:
        with self.engine.begin() as cx:
            return cx.execute(
                text(sql),
                {
                    "lote": lote,
                    "nombre": PREFIJO + nombre,
                    "dn": PREFIJO + "definicion",
                    **parametros,
                },
            ).scalar_one()

    def leer(self, columna: str, campana: int):
        with self.engine.connect() as cx:
            return cx.execute(
                text(f"SELECT {columna} FROM whatsmkt_campana WHERE id = :id"), {"id": campana}
            ).scalar_one()

    def columnas(self) -> set[str]:
        return {c["name"] for c in inspect(self.engine).get_columns("whatsmkt_campana")}


@pytest.fixture
def base():
    engine = get_engine()
    command.downgrade(_configuracion(), REVISION_ANTERIOR)
    estado = Base(engine)
    try:
        yield estado
    finally:
        command.upgrade(_configuracion(), "head")
        with engine.begin() as cx:
            cx.execute(
                text("DELETE FROM whatsmkt_campana WHERE lote_id = ANY(:ids)"),
                {"ids": estado.lotes},
            )
            cx.execute(
                text("DELETE FROM whatsmkt_lote WHERE id = ANY(:ids)"), {"ids": estado.lotes}
            )


@con_postgres
def test_cada_campana_de_antes_queda_con_su_unico_segmento_tal_cual_y_la_global_con_la_lista_vacia(
    base,
) -> None:
    lote = base.lote()
    vieja = base.campana_vieja(lote, "vieja", "tramo_2", "Tramo 2")
    nueva = base.campana_vieja(lote, "nueva", "1_a_8", "1 a 8 días")
    global_ = base.campana_vieja(lote, "global", None, None)

    command.upgrade(_configuracion(), REVISION)

    assert base.leer("segmentos", vieja) == [{"clave": "tramo_2", "etiqueta": "Tramo 2"}]
    assert base.leer("segmentos", nueva) == [{"clave": "1_a_8", "etiqueta": "1 a 8 días"}]
    assert base.leer("segmentos", global_) == []
    assert {"segmento", "segmento_etiqueta"}.isdisjoint(base.columnas())
    assert "segmentos" in base.columnas()


@con_postgres
def test_al_bajar_la_campana_unida_conserva_su_primer_segmento_y_la_ida_y_vuelta_corre(
    base,
) -> None:
    command.upgrade(_configuracion(), REVISION)
    lote = base.lote()
    unida = base.campana_nueva(
        lote,
        "unida",
        '[{"clave": "preventiva", "etiqueta": "Preventiva"}, '
        '{"clave": "31_a_60", "etiqueta": "31 a 60 días"}]',
    )
    global_ = base.campana_nueva(lote, "global", "[]")

    command.downgrade(_configuracion(), REVISION_ANTERIOR)

    assert (base.leer("segmento", unida), base.leer("segmento_etiqueta", unida)) == (
        "preventiva",
        "Preventiva",
    )
    assert base.leer("segmento", global_) is None
    assert "segmentos" not in base.columnas()

    command.upgrade(_configuracion(), REVISION)

    assert base.leer("segmentos", unida) == [{"clave": "preventiva", "etiqueta": "Preventiva"}]
    assert base.leer("segmentos", global_) == []
