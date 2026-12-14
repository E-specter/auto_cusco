"""la campana de WhatsMKT guarda todos sus segmentos

Revision ID: c4e8a1d7f362
Revises: a8c3e7f1d052
Create Date: 2026-12-14 09:00:00.000000

T-WM-F13 (RF-WM-23 y RF-WM-54, decision del dueno del 2026-12-13). Los segmentos con el mismo
texto se unen en una sola campana, asi que una campana ya no tiene UN segmento sino una lista.

`upgrade`: agrega `whatsmkt_campana.segmentos`, `jsonb NOT NULL`, con la lista de
`{clave, etiqueta}` en el orden de los rangos, y borra `segmento` y `segmento_etiqueta`. Cada
campana existente queda con su unico segmento, con la clave y la etiqueta con que se creo (tambien
las de antes de T-WM-F11: `preventivo`, `tramo_2`, `mayores_2`); una campana global, con la lista
vacia. Tambien agrega `whatsmkt_exclusion.segmento` (texto, nulo): la clave del segmento de cada
exclusion, para mostrarla en una campana unida; las ya guardadas quedan en nulo.

`downgrade`: recrea las dos columnas con el PRIMER segmento de la lista (nulas si esta vacia). Una
campana unida conserva solo su primer segmento: es lo unico que cabe en el esquema anterior. Borra
`whatsmkt_exclusion.segmento`.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "c4e8a1d7f362"
down_revision: str | Sequence[str] | None = "a8c3e7f1d052"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

TABLA = "whatsmkt_campana"
EXCLUSION = "whatsmkt_exclusion"
CK_LISTA = "ck_whatsmkt_campana_segmentos_es_una_lista"


def upgrade() -> None:
    op.add_column(TABLA, sa.Column("segmentos", postgresql.JSONB(none_as_null=True)))
    op.execute(
        f"UPDATE {TABLA} SET segmentos = CASE WHEN segmento IS NULL THEN '[]'::jsonb "
        "ELSE jsonb_build_array(jsonb_build_object("
        "'clave', segmento, 'etiqueta', COALESCE(segmento_etiqueta, segmento))) END"
    )
    op.alter_column(TABLA, "segmentos", nullable=False)
    op.create_check_constraint(op.f(CK_LISTA), TABLA, "jsonb_typeof(segmentos) = 'array'")
    op.drop_column(TABLA, "segmento")
    op.drop_column(TABLA, "segmento_etiqueta")
    op.add_column(EXCLUSION, sa.Column("segmento", sa.Text()))


def downgrade() -> None:
    op.drop_column(EXCLUSION, "segmento")
    op.add_column(TABLA, sa.Column("segmento", sa.String(40)))
    op.add_column(TABLA, sa.Column("segmento_etiqueta", sa.Text()))
    op.execute(
        f"UPDATE {TABLA} SET segmento = segmentos -> 0 ->> 'clave', "
        "segmento_etiqueta = segmentos -> 0 ->> 'etiqueta'"
    )
    op.drop_constraint(op.f(CK_LISTA), TABLA, type_="check")
    op.drop_column(TABLA, "segmentos")
