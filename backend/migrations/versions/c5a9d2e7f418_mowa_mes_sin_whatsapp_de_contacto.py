"""mowa mes sin whatsapp de contacto

Revision ID: c5a9d2e7f418
Revises: b6e1c9d3a847
Create Date: 2026-12-16 15:00:00.000000

T-MM-B19 (D-2). MOWA MES deja de guardar su WhatsApp de contacto: lee el compartido de `contacto`
(T-HI-B11), y la columna `mowa_mes_configuracion.whatsapp_contacto` se va con su CHECK.

`upgrade`: si la columna tiene un numero y no es el de `contacto` (tambien si `contacto` no tiene
numero o no tiene fila), falla antes de cambiar nada: quitarla perderia ese numero. El mensaje
nombra la configuracion de MOWA MES y Datos de contacto, dice como resolverlo y no imprime ningun
numero. La regla es un solo bloque SQL, el mismo con conexion y con `--sql`.

`downgrade`: vuelve a crear la columna nula con su CHECK y la llena con el numero de `contacto`.

Autocontenida: no importa nada de `app`.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "c5a9d2e7f418"
down_revision: str | Sequence[str] | None = "b6e1c9d3a847"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Sin `%` ni `:` en el mensaje: RAISE usa `%` como marcador y `op.execute` lee `:nombre` como
# parametro. El numero nunca va en el mensaje.
_MENSAJE = (
    "No se puede quitar el WhatsApp de la configuracion de MOWA MES, porque no es el de Datos "
    "de contacto. Guarda ese mismo numero en Herramientas, Datos de contacto, o quita el de "
    "MOWA MES, y reintenta. No se cambio nada."
)
_COMPROBAR_NUMERO = f"""
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM mowa_mes_configuracion
        WHERE whatsapp_contacto IS NOT NULL
          AND whatsapp_contacto IS DISTINCT FROM (SELECT whatsapp_contacto FROM contacto)
    ) THEN
        RAISE EXCEPTION '{_MENSAJE}';
    END IF;
END
$$
"""

_CHECK = "whatsapp_contacto IS NULL OR whatsapp_contacto ~ '^9[0-9]{8}$'"


def upgrade() -> None:
    op.execute(_COMPROBAR_NUMERO)
    # PostgreSQL quita con la columna su CHECK, que solo la nombra a ella.
    op.drop_column("mowa_mes_configuracion", "whatsapp_contacto")


def downgrade() -> None:
    op.add_column(
        "mowa_mes_configuracion",
        sa.Column("whatsapp_contacto", sa.String(length=9), nullable=True),
    )
    op.execute(
        "UPDATE mowa_mes_configuracion "
        "SET whatsapp_contacto = (SELECT whatsapp_contacto FROM contacto)"
    )
    op.create_check_constraint(
        op.f("ck_mowa_mes_configuracion_whatsapp_valido"), "mowa_mes_configuracion", _CHECK
    )
