"""Criterios 10 a 14 de T-WM-F11: la migracion de los seis rangos contra PostgreSQL real.

La corre `architec` con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada, que
`conftest.py` exige). Sube desde la cabeza anterior de `main`, con las tres filas viejas y sus
textos, y cubre: la subida (las seis claves, las copias con la ultima version), el nombre repetido,
el segmento sin mensaje, las campanas de antes y la ida y vuelta. Al terminar deja la base en la
cabeza, sin los textos ni las campanas que la prueba creo. Datos sinteticos (telefonos 900000xxx).
"""

import os
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text

from app.adapters.persistence.db import get_engine
from app.core.entities.nombres import normalizar_nombre

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

BACKEND = Path(__file__).resolve().parents[1]
# La cabeza de `main` antes de T-WM-F11: la migracion del corte cuelga de ella.
REVISION_ANTERIOR = "d3a9c5e1b742"
PREFIJO = "zz prueba rangos "
CONTEXTO = "whatsmkt.mensaje"
# Los rangos nuevos, con su etiqueta en espanol (la que lleva el nombre de la copia).
NUEVOS = {"31_a_60": "31 a 60 días", "61_a_90": "61 a 90 días", "91_a_120": "91 a 120 días"}
# Las copias de la migracion (y las de esta prueba) se reconocen por su rango en el nombre.
SQL_COPIAS = (
    "DELETE FROM texto_guardado WHERE contexto = :contexto AND ("
    + " OR ".join(f"nombre LIKE '%({e})%'" for e in NUEVOS.values())
    + ")"
)


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _revision_nueva() -> str:
    """La unica migracion que cuelga de la cabeza anterior: la del corte."""
    script = ScriptDirectory.from_config(_alembic())
    [nueva] = [r.revision for r in script.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    return nueva


class Base:
    """Lecturas de la base y los textos que la prueba crea (para limpiarlos al terminar)."""

    def __init__(self, engine, nueva: str) -> None:
        self.engine = engine
        self.nueva = nueva
        self.lotes: list[int] = []

    def filas(self) -> dict[str, dict]:
        with self.engine.connect() as cx:
            filas = cx.execute(
                text(
                    "SELECT s.clave, s.texto_guardado_id, t.nombre, t.contexto, "
                    "t.nombre_normalizado, t.deshabilitado_en "
                    "FROM whatsmkt_segmento s "
                    "LEFT JOIN texto_guardado t ON t.id = s.texto_guardado_id"
                )
            ).mappings()
            return {f["clave"]: dict(f) for f in filas}

    def versiones(self, texto_id: int) -> list[tuple[int, dict]]:
        with self.engine.connect() as cx:
            return [
                (f.numero, f.contenido)
                for f in cx.execute(
                    text(
                        "SELECT numero, contenido FROM texto_guardado_version "
                        "WHERE texto_id = :t ORDER BY numero"
                    ),
                    {"t": texto_id},
                )
            ]

    def contar_textos(self) -> int:
        with self.engine.connect() as cx:
            return cx.execute(
                text("SELECT count(*) FROM texto_guardado WHERE contexto = :c"), {"c": CONTEXTO}
            ).scalar_one()

    def columnas_segmento(self) -> set[str]:
        return {c["name"] for c in inspect(self.engine).get_columns("whatsmkt_segmento")}

    def ejecutar(self, sql: str, **parametros) -> None:
        with self.engine.begin() as cx:
            cx.execute(text(sql), parametros)


@pytest.fixture
def base():
    """La base en la cabeza anterior: se quitan las copias que dejo la subida de la prueba de
    `main`, para que los nombres salgan sin « (2)». Al terminar, deshace lo que la prueba cambio
    (el mensaje de cada segmento, las versiones que agrego, las campanas y los textos que creo) y
    vuelve a la cabeza (head), con sus copias nuevas."""
    engine = get_engine()
    nueva = _revision_nueva()
    command.downgrade(_alembic(), REVISION_ANTERIOR)
    estado = Base(engine, nueva)
    estado.ejecutar(SQL_COPIAS, contexto=CONTEXTO)
    originales = {
        c: f["texto_guardado_id"]
        for c, f in estado.filas().items()
        if c in ("preventivo", "tramo_2", "mayores_2")
    }
    try:
        yield estado
    finally:
        if estado.lotes:
            estado.ejecutar(
                "DELETE FROM whatsmkt_campana WHERE lote_id = ANY(:ids)", ids=estado.lotes
            )
            estado.ejecutar("DELETE FROM whatsmkt_lote WHERE id = ANY(:ids)", ids=estado.lotes)
        command.downgrade(_alembic(), REVISION_ANTERIOR)
        for clave, texto_id in originales.items():
            estado.ejecutar(
                "UPDATE whatsmkt_segmento SET texto_guardado_id = :t WHERE clave = :c",
                t=texto_id,
                c=clave,
            )
            estado.ejecutar(
                "DELETE FROM texto_guardado_version WHERE texto_id = :t AND numero > 1",
                t=texto_id,
            )
        estado.ejecutar(SQL_COPIAS, contexto=CONTEXTO)
        command.upgrade(_alembic(), "head")


def _segundo_texto_de(base: Base, texto_id: int, contenido: str) -> None:
    base.ejecutar(
        "INSERT INTO texto_guardado_version (texto_id, numero, contenido) "
        "VALUES (:t, 2, CAST(:c AS jsonb))",
        t=texto_id,
        c=contenido,
    )


# --- Criterio 10: la subida ----------------------------------------------------------------------


def test_la_subida_deja_las_seis_claves_con_sus_textos_y_las_copias_con_la_ultima_version(base):
    filas = base.filas()
    texto_mayores = filas["mayores_2"]["texto_guardado_id"]
    version_1 = base.versiones(texto_mayores)
    _segundo_texto_de(base, texto_mayores, '{"texto": "Version dos [$MACRO1$]"}')
    ultima = {"texto": "Version dos [$MACRO1$]"}
    nombre_original = filas["mayores_2"]["nombre"]
    antes = {c: filas[c]["texto_guardado_id"] for c in ("preventivo", "tramo_2", "mayores_2")}

    command.upgrade(_alembic(), base.nueva)

    despues = base.filas()
    assert set(despues) == {"preventiva", "1_a_8", "9_a_30", *NUEVOS}
    assert despues["preventiva"]["texto_guardado_id"] == antes["preventivo"]
    assert despues["1_a_8"]["texto_guardado_id"] == antes["tramo_2"]
    assert despues["9_a_30"]["texto_guardado_id"] == antes["mayores_2"]
    # El original no se toca: conserva sus dos versiones.
    assert base.versiones(texto_mayores) == [*version_1, (2, ultima)]
    assert len({despues[c]["texto_guardado_id"] for c in NUEVOS}) == 3
    for clave, etiqueta in NUEVOS.items():
        fila = despues[clave]
        assert fila["nombre"] == f"{nombre_original} ({etiqueta})"
        assert fila["contexto"] == CONTEXTO
        assert fila["nombre_normalizado"] == normalizar_nombre(fila["nombre"])
        assert fila["deshabilitado_en"] == filas["mayores_2"]["deshabilitado_en"]
        # Una sola version, la numero 1, con el contenido de la ultima del original.
        assert base.versiones(fila["texto_guardado_id"]) == [(1, ultima)]
    assert base.columnas_segmento() == {"clave", "texto_guardado_id"}


# --- Criterio 11: el nombre repetido ----------------------------------------------------------


def test_si_la_copia_ya_tiene_nombre_se_numera_con_dos_y_la_subida_no_falla(base):
    nombre = base.filas()["mayores_2"]["nombre"]
    base.ejecutar(
        "INSERT INTO texto_guardado (contexto, nombre, nombre_normalizado) VALUES (:c, :n, :nn)",
        c=CONTEXTO,
        n=f"{nombre} (31 a 60 días)",
        nn=normalizar_nombre(f"{nombre} (31 a 60 días)"),
    )

    command.upgrade(_alembic(), base.nueva)

    assert base.filas()["31_a_60"]["nombre"] == f"{nombre} (31 a 60 días) (2)"
    assert base.filas()["61_a_90"]["nombre"] == f"{nombre} (61 a 90 días)"


# --- Criterio 12: el segmento sin mensaje -----------------------------------------------------


def test_sin_mensaje_en_mayores_2_los_tres_nuevos_quedan_sin_texto_y_no_se_crea_ninguno(base):
    base.ejecutar("UPDATE whatsmkt_segmento SET texto_guardado_id = NULL WHERE clave = 'mayores_2'")
    antes = base.contar_textos()

    command.upgrade(_alembic(), base.nueva)

    despues = base.filas()
    assert {c: despues[c]["texto_guardado_id"] for c in ("9_a_30", *NUEVOS)} == {
        "9_a_30": None,
        "31_a_60": None,
        "61_a_90": None,
        "91_a_120": None,
    }
    assert base.contar_textos() == antes


# --- Criterio 13: las campanas existentes no cambian -----------------------------------------


def test_las_campanas_existentes_conservan_su_segmento_y_su_etiqueta(base):
    with base.engine.begin() as cx:
        lote = cx.execute(
            text("INSERT INTO whatsmkt_lote (modo) VALUES ('por_segmento') RETURNING id")
        ).scalar_one()
        campana = cx.execute(
            text(
                "INSERT INTO whatsmkt_campana (lote_id, nombre, segmento, segmento_etiqueta, "
                "definicion_nombre, definicion_version, texto_version, mensaje_texto, fecha_corte, "
                "filtros, cantidad_pedida, fecha_envio, horarios, tipo_envio, cantidad, productos, "
                "supervisores) VALUES (:lote, :n, 'mayores_2', 'Tramos mayores al 2', :dn, 1, 1, "
                "'Hola', DATE '2026-10-29', CAST('[]' AS jsonb), 1000, DATE '2026-10-30', "
                'CAST(\'[{"nombre": "horario_1", "inicio": "08:00", "fin": "14:00"}]\' '
                "AS jsonb), 'solo_texto', 1, 1, CAST('[]' AS jsonb)) RETURNING id"
            ),
            {"lote": lote, "n": PREFIJO + "campana", "dn": PREFIJO + "definicion"},
        ).scalar_one()
    base.lotes.append(lote)

    command.upgrade(_alembic(), base.nueva)

    with base.engine.connect() as cx:
        segmento, etiqueta = cx.execute(
            text("SELECT segmento, segmento_etiqueta FROM whatsmkt_campana WHERE id = :id"),
            {"id": campana},
        ).one()
    assert (segmento, etiqueta) == ("mayores_2", "Tramos mayores al 2")


# --- Criterio 14: la vuelta y la ida y vuelta -------------------------------------------------


def test_el_downgrade_repone_las_tres_filas_de_s_wm_1_y_no_borra_ningun_texto(base):
    filas = base.filas()
    antes = {c: filas[c]["texto_guardado_id"] for c in ("preventivo", "tramo_2", "mayores_2")}
    command.upgrade(_alembic(), base.nueva)
    textos_arriba = base.contar_textos()

    command.downgrade(_alembic(), REVISION_ANTERIOR)

    with base.engine.connect() as cx:
        filas_viejas = cx.execute(
            text(
                "SELECT clave, etiqueta, desde, hasta, orden, texto_guardado_id "
                "FROM whatsmkt_segmento ORDER BY orden"
            )
        ).all()
    assert [tuple(f) for f in filas_viejas] == [
        ("preventivo", "Preventivo", None, 0, 0, antes["preventivo"]),
        ("tramo_2", "Tramo 2", 1, 8, 1, antes["tramo_2"]),
        ("mayores_2", "Tramos mayores al 2", 9, None, 2, antes["mayores_2"]),
    ]
    assert base.contar_textos() == textos_arriba


def test_la_ida_y_vuelta_corre_sin_error_y_la_segunda_subida_numera_las_copias(base):
    nombre = base.filas()["mayores_2"]["nombre"]
    command.upgrade(_alembic(), base.nueva)
    command.downgrade(_alembic(), REVISION_ANTERIOR)

    command.upgrade(_alembic(), base.nueva)

    assert base.filas()["31_a_60"]["nombre"] == f"{nombre} (31 a 60 días) (2)"
    assert set(base.filas()) == {"preventiva", "1_a_8", "9_a_30", *NUEVOS}
