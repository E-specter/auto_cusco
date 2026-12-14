"""los segmentos de WhatsMKT son los 6 rangos del Segmento Financiero

Revision ID: f6a2c9e4b138
Revises: d3a9c5e1b742
Create Date: 2026-12-13 10:00:00.000000

T-WM-F11 (RF-WM-20, decision del dueno del 2026-12-13). WhatsMKT deja su tabla propia de 3
segmentos y usa los 6 rangos de Cartera. Los rangos, sus etiquetas y su orden salen del codigo; la
tabla solo guarda el mensaje de cada uno.

`upgrade`:

- renombra las claves, sin tocar su `texto_guardado_id`: `preventivo` a `preventiva`, `tramo_2` a
  `1_a_8` y `mayores_2` a `9_a_30`;
- quita `etiqueta`, `desde`, `hasta` y `orden`, con sus CHECK;
- agrega `31_a_60`, `61_a_90` y `91_a_120`. Si `9_a_30` tiene mensaje, cada una apunta a una COPIA
  de ese texto: mismo contexto, nombre «{nombre} ({desde} a {hasta} dias)», mismo
  `deshabilitado_en`, una sola version (la 1) con el contenido de la ULTIMA version del original.
  El original no se toca. Si el nombre de la copia ya existe en el contexto (es unico por
  contexto y nombre normalizado), se prueba « (2)», « (3)»... al final. Sin mensaje, quedan sin
  mensaje y no se crea ningun texto.

`downgrade`: borra las 3 filas nuevas (las copias de texto NO se borran: son textos del analista,
que pudo editarlos o usarlos), devuelve las claves y repone las columnas con los valores de S-WM-1.
Lo que el analista edito de etiqueta o limites antes de subir no vuelve: la subida ya lo reemplazo.

Las campanas ya creadas no se tocan (`whatsmkt_campana.segmento` y `segmento_etiqueta`).

No asume ids ni nombres: lee el texto de `9_a_30`. La logica es de ESTA migracion (no importa
codigo de la aplicacion; `_normalizar` copia `normalizar_nombre`). Con `--sql` solo emite el
DDL y los renombres: copiar los textos necesita la base.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

# revision identifiers, used by Alembic.
revision: str = "f6a2c9e4b138"
down_revision: str | Sequence[str] | None = "d3a9c5e1b742"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLA = "whatsmkt_segmento"
CK_ETIQUETA = "ck_whatsmkt_segmento_etiqueta_no_vacia"
CK_RANGO = "ck_whatsmkt_segmento_rango_valido"
CLAVE_ORIGEN = "9_a_30"

# (clave de antes, clave de ahora)
RENOMBRES = (("preventivo", "preventiva"), ("tramo_2", "1_a_8"), ("mayores_2", "9_a_30"))
# (clave, desde, hasta) de los 3 rangos nuevos
NUEVOS = (("31_a_60", 31, 60), ("61_a_90", 61, 90), ("91_a_120", 91, 120))
# S-WM-1: (clave, etiqueta, desde, hasta, orden) para el downgrade
ANTIGUOS = (
    ("preventivo", "Preventivo", None, 0, 0),
    ("tramo_2", "Tramo 2", 1, 8, 1),
    ("mayores_2", "Tramos mayores al 2", 9, None, 2),
)

_ORIGINAL = sa.text(
    "SELECT t.id, t.contexto, t.nombre FROM whatsmkt_segmento s "
    "JOIN texto_guardado t ON t.id = s.texto_guardado_id "
    "WHERE s.clave = :clave "
    "AND EXISTS (SELECT 1 FROM texto_guardado_version v WHERE v.texto_id = t.id)"
)
_EXISTE = sa.text(
    "SELECT 1 FROM texto_guardado WHERE contexto = :contexto AND nombre_normalizado = :normalizado"
)
_COPIA = sa.text(
    "WITH t AS (INSERT INTO texto_guardado "
    "(contexto, nombre, nombre_normalizado, deshabilitado_en) "
    "SELECT contexto, CAST(:nombre AS text), CAST(:normalizado AS text), deshabilitado_en "
    "FROM texto_guardado "
    "WHERE id = :origen RETURNING id), "
    "v AS (INSERT INTO texto_guardado_version (texto_id, numero, contenido) "
    "SELECT t.id, 1, (SELECT contenido FROM texto_guardado_version WHERE texto_id = :origen "
    "ORDER BY numero DESC LIMIT 1) FROM t) "
    "SELECT id FROM t"
)


def _normalizar(nombre: str) -> str:
    """Copia de `normalizar_nombre`: sin espacios en los extremos y en minusculas."""
    return nombre.strip().casefold()


def _nombre_libre(bind: sa.Connection, contexto: str, base: str) -> str:
    candidato, n = base, 1
    while bind.execute(
        _EXISTE, {"contexto": contexto, "normalizado": _normalizar(candidato)}
    ).first():
        n += 1
        candidato = f"{base} ({n})"
    return candidato


def _agregar_rangos_nuevos(bind: sa.Connection) -> None:
    original = bind.execute(_ORIGINAL, {"clave": CLAVE_ORIGEN}).first()
    for clave, desde, hasta in NUEVOS:
        texto_id = None
        if original is not None:
            nombre = _nombre_libre(
                bind, original.contexto, f"{original.nombre} ({desde} a {hasta} días)"
            )
            texto_id = bind.execute(
                _COPIA,
                {"nombre": nombre, "normalizado": _normalizar(nombre), "origen": original.id},
            ).scalar_one()
        bind.execute(
            sa.text(f"INSERT INTO {TABLA} (clave, texto_guardado_id) VALUES (:clave, :texto)"),
            {"clave": clave, "texto": texto_id},
        )


def _renombrar(antes_ahora: Sequence[tuple[str, str]]) -> None:
    for antes, ahora in antes_ahora:
        op.execute(
            sa.text(f"UPDATE {TABLA} SET clave = :ahora WHERE clave = :antes").bindparams(
                ahora=ahora, antes=antes
            )
        )


def upgrade() -> None:
    _renombrar(RENOMBRES)
    op.drop_constraint(op.f(CK_RANGO), TABLA, type_="check")
    op.drop_constraint(op.f(CK_ETIQUETA), TABLA, type_="check")
    for columna in ("etiqueta", "desde", "hasta", "orden"):
        op.drop_column(TABLA, columna)
    if not context.is_offline_mode():
        _agregar_rangos_nuevos(op.get_bind())


def downgrade() -> None:
    op.execute(
        sa.text(f"DELETE FROM {TABLA} WHERE clave IN :claves").bindparams(
            sa.bindparam("claves", [c for c, _, _ in NUEVOS], expanding=True)
        )
    )
    _renombrar([(ahora, antes) for antes, ahora in RENOMBRES])
    op.add_column(TABLA, sa.Column("etiqueta", sa.Text(), nullable=True))
    op.add_column(TABLA, sa.Column("desde", sa.Integer(), nullable=True))
    op.add_column(TABLA, sa.Column("hasta", sa.Integer(), nullable=True))
    op.add_column(TABLA, sa.Column("orden", sa.Integer(), nullable=True))
    for clave, etiqueta, desde, hasta, orden in ANTIGUOS:
        op.execute(
            sa.text(
                f"UPDATE {TABLA} SET etiqueta = :etiqueta, desde = :desde, hasta = :hasta, "
                "orden = :orden WHERE clave = :clave"
            ).bindparams(etiqueta=etiqueta, desde=desde, hasta=hasta, orden=orden, clave=clave)
        )
    op.alter_column(TABLA, "etiqueta", nullable=False)
    op.alter_column(TABLA, "orden", nullable=False)
    op.create_check_constraint(op.f(CK_ETIQUETA), TABLA, "length(btrim(etiqueta)) > 0")
    op.create_check_constraint(
        op.f(CK_RANGO), TABLA, "desde IS NULL OR hasta IS NULL OR desde <= hasta"
    )
