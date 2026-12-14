"""la campana de WhatsMKT guarda si sus macros se renumeraron

Revision ID: a8c3e7f1d052
Revises: f6a2c9e4b138
Create Date: 2026-12-13 14:00:00.000000

T-WM-F12 (RF-WM-53, decision del dueno del 2026-12-13). El archivo de cada campana lleva solo las
macros que usa su mensaje, numeradas desde 1. `macros_renumeradas` dice si el archivo dejo fuera
alguna macro de la definicion: la ficha y el detalle lo leen sin cargar la definicion.

`upgrade`: agrega `whatsmkt_campana.macros_renumeradas`, `boolean NOT NULL`, en falso. Las campanas
ya creadas conservan su archivo y su mensaje (RF-WM-16): no se toca ningun dato.

`downgrade`: quita la columna.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "a8c3e7f1d052"
down_revision: str | Sequence[str] | None = "f6a2c9e4b138"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "whatsmkt_campana",
        sa.Column("macros_renumeradas", sa.Boolean(), server_default=sa.false(), nullable=False),
    )


def downgrade() -> None:
    op.drop_column("whatsmkt_campana", "macros_renumeradas")
