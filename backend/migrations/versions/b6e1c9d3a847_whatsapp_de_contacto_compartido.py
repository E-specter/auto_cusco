"""whatsapp de contacto compartido

Revision ID: b6e1c9d3a847
Revises: d7b3f9a1e254
Create Date: 2026-12-16 12:00:00.000000

T-HI-B11 (D-2). Hay un solo WhatsApp de contacto para todos los canales: la tabla `contacto`, de
una sola fila (`id = 1`), con el CHECK de RF-02 de las configuraciones.

`upgrade`: crea `contacto` y le pone el numero de hoy de `mowa_mes_configuracion` y
`whatsmkt_configuracion` (una configuracion sin fila cuenta como sin numero): el mismo en las dos,
el unico que haya, o `NULL`. Si las dos tienen numeros distintos falla antes de cambiar nada, con
un mensaje que nombra las dos configuraciones y no imprime ningun numero.
Las columnas viejas de las dos configuraciones no se tocan.
Con `--sql` (sin conexion) el script hace lo mismo con una subconsulta escalar con `UNION`: con
numeros distintos PostgreSQL corta el INSERT, tambien sin imprimir ningun numero.

`downgrade`: borra `contacto`.

Autocontenida: no importa nada de `app`.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op

# revision identifiers, used by Alembic.
revision: str = "b6e1c9d3a847"
down_revision: str | Sequence[str] | None = "d7b3f9a1e254"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def whatsapp_unico(mowa_mes: str | None, whatsmkt: str | None) -> str | None:
    """El numero que queda en `contacto`; lanza si las dos configuraciones traen uno distinto."""
    if mowa_mes is not None and whatsmkt is not None and mowa_mes != whatsmkt:
        raise RuntimeError(
            "No se puede unificar el WhatsApp de contacto: las configuraciones de MOWA MES y de "
            "WhatsMKT tienen numeros distintos. Deja el mismo numero en las dos, o quita el de "
            "una, y reintenta; no se cambio nada."
        )
    return mowa_mes if mowa_mes is not None else whatsmkt


def _numero(tabla: str) -> str | None:
    consulta = sa.text(f"SELECT whatsapp_contacto FROM {tabla}")
    return op.get_bind().execute(consulta).scalar_one_or_none()


def upgrade() -> None:
    # Con `--sql` no hay conexion que consultar: la regla va dentro del propio SQL generado.
    offline = context.is_offline_mode()
    numero = (
        None
        if offline
        else whatsapp_unico(_numero("mowa_mes_configuracion"), _numero("whatsmkt_configuracion"))
    )
    contacto = op.create_table(
        "contacto",
        sa.Column("id", sa.SmallInteger(), autoincrement=False, nullable=False),
        sa.Column("whatsapp_contacto", sa.String(length=9), nullable=True),
        sa.CheckConstraint("id = 1", name=op.f("ck_contacto_fila_unica")),
        sa.CheckConstraint(
            "whatsapp_contacto IS NULL OR whatsapp_contacto ~ '^9[0-9]{8}$'",
            name=op.f("ck_contacto_whatsapp_valido"),
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_contacto")),
    )
    if offline:
        # UNION quita repetidos: 0 filas dan NULL, 1 el numero, y 2 distintos hacen fallar a
        # PostgreSQL ("more than one row returned by a subquery") sin imprimir ningun numero.
        op.execute(
            "INSERT INTO contacto (id, whatsapp_contacto) SELECT 1, ("
            "SELECT whatsapp_contacto FROM mowa_mes_configuracion "
            "WHERE whatsapp_contacto IS NOT NULL "
            "UNION "
            "SELECT whatsapp_contacto FROM whatsmkt_configuracion "
            "WHERE whatsapp_contacto IS NOT NULL)"
        )
    else:
        op.bulk_insert(contacto, [{"id": 1, "whatsapp_contacto": numero}])


def downgrade() -> None:
    op.drop_table("contacto")
