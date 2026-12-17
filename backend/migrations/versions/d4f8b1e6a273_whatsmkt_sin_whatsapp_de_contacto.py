"""whatsmkt sin whatsapp de contacto

Revision ID: d4f8b1e6a273
Revises: a7d3e1c8f025
Create Date: 2026-12-16 21:00:00.000000

T-WM-B17 (D-2). WhatsMKT deja de guardar su WhatsApp de contacto: lee el compartido de `contacto`
(T-HI-B11), y la columna `whatsmkt_configuracion.whatsapp_contacto` se va con su CHECK. La columna
`whatsmkt_campana.whatsapp_contacto` no se toca: la campana conserva el numero con que se creo.

`upgrade`: si la columna tiene un numero y no es el de `contacto` (tambien si `contacto` no tiene
numero o no tiene fila), falla antes de cambiar nada: quitarla perderia ese numero. El mensaje
nombra la configuracion de WhatsMKT y Datos de contacto, dice como resolverlo y no imprime ningun
numero. La regla es un solo bloque SQL, el mismo con conexion y con `--sql`.

`downgrade`: vuelve a crear la columna nula con su CHECK y la llena con el numero de `contacto`.

Autocontenida: no importa nada de `app`.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d4f8b1e6a273"
down_revision: str | Sequence[str] | None = "a7d3e1c8f025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Sin `%` ni `:` en el mensaje: RAISE usa `%` como marcador y `op.execute` lee `:nombre` como
# parametro. El numero nunca va en el mensaje.
_MENSAJE = (
    "No se puede quitar el WhatsApp de la configuracion de WhatsMKT, porque no es el de Datos "
    "de contacto. Guarda ese mismo numero en Herramientas, Datos de contacto, o quita el de "
    "WhatsMKT, y reintenta. No se cambio nada."
)
_COMPROBAR_NUMERO = f"""
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM whatsmkt_configuracion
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
    op.drop_column("whatsmkt_configuracion", "whatsapp_contacto")


def downgrade() -> None:
    op.add_column(
        "whatsmkt_configuracion",
        sa.Column("whatsapp_contacto", sa.String(length=9), nullable=True),
    )
    op.execute(
        "UPDATE whatsmkt_configuracion "
        "SET whatsapp_contacto = (SELECT whatsapp_contacto FROM contacto)"
    )
    op.create_check_constraint(
        op.f("ck_whatsmkt_configuracion_whatsapp_valido"), "whatsmkt_configuracion", _CHECK
    )
