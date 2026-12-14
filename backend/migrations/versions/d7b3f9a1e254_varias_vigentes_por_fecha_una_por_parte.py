"""varias vigentes por fecha, una por parte

Revision ID: d7b3f9a1e254
Revises: c4e8a1d7f362
Create Date: 2026-12-14 12:00:00.000000

T-NUC-F7 (V-11 a V-14, RF-75 a RF-77). La asignacion de una fecha puede llegar en varias sabanas,
cada una de una parte con nombre: cada parte tiene como maximo una vigente.

`upgrade`: agrega `carga.parte` (el nombre como se escribio la primera vez) y `carga.parte_clave`
(el nombre normalizado), `NOT NULL`, con todas las versiones existentes en «Completa» /
«completa»; y `carga.bloqueo_vigencia` (`jsonb`, nulo: la foto de V-13 al terminar de procesar).
El indice unico parcial `uq_carga_vigente_por_fecha` pasa de `(fecha_corte)` a
`(fecha_corte, parte_clave)`, ambos `WHERE vigente`. La vigencia de lo existente no cambia.

`downgrade`: solo si ninguna fecha tiene dos vigentes (si la hay, falla con un mensaje y no cambia
nada). Si no, vuelve al indice por fecha y quita las tres columnas.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "d7b3f9a1e254"
down_revision: str | Sequence[str] | None = "c4e8a1d7f362"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDICE = "uq_carga_vigente_por_fecha"


def upgrade() -> None:
    op.add_column("carga", sa.Column("parte", sa.Text(), server_default="Completa", nullable=False))
    op.add_column(
        "carga", sa.Column("parte_clave", sa.Text(), server_default="completa", nullable=False)
    )
    # Sin valor por defecto permanente: cada alta trae su parte.
    op.alter_column("carga", "parte", server_default=None)
    op.alter_column("carga", "parte_clave", server_default=None)
    op.add_column("carga", sa.Column("bloqueo_vigencia", postgresql.JSONB(none_as_null=True)))
    op.drop_index(INDICE, table_name="carga", postgresql_where="vigente")
    op.create_index(
        INDICE,
        "carga",
        ["fecha_corte", "parte_clave"],
        unique=True,
        postgresql_where="vigente",
    )


def downgrade() -> None:
    # Con `--sql` no hay conexion que consultar: la comprobacion corre en la bajada real.
    fechas = (
        []
        if context.is_offline_mode()
        else op.get_bind()
        .execute(
            sa.text(
                "SELECT fecha_corte FROM carga WHERE vigente "
                "GROUP BY fecha_corte HAVING count(*) > 1 ORDER BY fecha_corte"
            )
        )
        .scalars()
        .all()
    )
    if fechas:
        raise RuntimeError(
            "No se puede volver al esquema de una vigente por fecha: estas fechas tienen mas de "
            f"una version vigente ({', '.join(str(f) for f in fechas)}). Deja una sola vigente "
            "en cada una y reintenta; no se cambio nada."
        )
    op.drop_index(INDICE, table_name="carga", postgresql_where="vigente")
    op.create_index(INDICE, "carga", ["fecha_corte"], unique=True, postgresql_where="vigente")
    op.drop_column("carga", "bloqueo_vigencia")
    op.drop_column("carga", "parte_clave")
    op.drop_column("carga", "parte")
