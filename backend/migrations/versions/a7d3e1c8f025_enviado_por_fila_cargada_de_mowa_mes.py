"""enviado por fila cargada de mowa mes

Revision ID: a7d3e1c8f025
Revises: c5a9d2e7f418
Create Date: 2026-12-17 09:00:00.000000

T-GES-B1. Cada fila cargada de MOWA MES guarda si se envio (`enviado`, nula = la campana no tiene
reporte), para que la vista de gestiones (T-GES-B2) lo lea sin repetir en SQL el emparejamiento
de RF-MM-22. Es un valor DERIVADO, como `enviados_conciliados`.

`upgrade` crea la columna y la llena, en cada campana (activa o descartada) con filas de reporte,
con `filas_enviadas`: una copia congelada de la regla de `conciliar()` (numero, DNI y mensaje sin
tildes; cada fila del reporte cuenta para una sola fila cargada; enviado = estado `enviado`, sin
distinguir mayusculas ni espacios). No toca `enviados_conciliados`: en una campana con reporte
anterior a B8 el total sigue nulo y las filas si se llenan. Con `--sql` solo emite el DDL: los
datos necesitan conexion.

`downgrade` quita la columna.

Autocontenida: no importa nada de `app`.
"""

import unicodedata
from collections import defaultdict, deque
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import context, op
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "a7d3e1c8f025"
down_revision: str | Sequence[str] | None = "c5a9d2e7f418"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _sin_marcas(texto: str) -> str:
    return "".join(c for c in unicodedata.normalize("NFD", texto) if not unicodedata.combining(c))


def _clave(numero: str, dni: str, mensaje: str) -> tuple[str, str, str]:
    return numero.strip(), dni.strip(), _sin_marcas(mensaje).strip()


def filas_enviadas(
    cargadas: Sequence[tuple[str, str, str]], reporte: Sequence[tuple[str, str, str, str]]
) -> list[bool]:
    """Una marca por fila cargada `(numero, dni, mensaje)`, con el reporte
    `(celular, dni, mensaje, estado)` en su orden. Copia congelada de `conciliar().enviadas`."""
    pendientes: dict[tuple[str, str, str], deque[str]] = defaultdict(deque)
    for celular, dni, mensaje, estado in reporte:
        pendientes[_clave(celular, dni, mensaje)].append(estado)
    marcas = []
    for numero, dni, mensaje in cargadas:
        cola = pendientes.get(_clave(numero, dni, mensaje))
        marcas.append(bool(cola) and cola.popleft().strip().casefold() == "enviado")
    return marcas


def upgrade() -> None:
    op.add_column("mowa_mes_fila_cargada", sa.Column("enviado", sa.Boolean(), nullable=True))
    if context.is_offline_mode():
        return
    bind = op.get_bind()
    campanas = bind.execute(
        sa.text(
            "SELECT DISTINCT r.campana_id FROM mowa_mes_reporte r "
            "JOIN mowa_mes_reporte_fila f ON f.reporte_id = r.id ORDER BY r.campana_id"
        )
    ).scalars()
    for campana_id in list(campanas):
        filas = bind.execute(
            sa.text(
                "SELECT posicion, numero, dni, mensaje FROM mowa_mes_fila_cargada "
                "WHERE campana_id = :c ORDER BY posicion"
            ),
            {"c": campana_id},
        ).all()
        reporte = bind.execute(
            sa.text(
                "SELECT f.celular, f.dni, f.mensaje, f.estado FROM mowa_mes_reporte_fila f "
                "JOIN mowa_mes_reporte r ON r.id = f.reporte_id WHERE r.campana_id = :c "
                "ORDER BY r.mes_id, f.fila"
            ),
            {"c": campana_id},
        ).all()
        marcas = filas_enviadas([f[1:] for f in filas], [tuple(f) for f in reporte])
        bind.execute(
            sa.text(
                "UPDATE mowa_mes_fila_cargada SET enviado = (posicion = ANY(:enviadas)) "
                "WHERE campana_id = :c"
            ).bindparams(sa.bindparam("enviadas", type_=postgresql.ARRAY(sa.Integer()))),
            {"c": campana_id, "enviadas": [f[0] for f, m in zip(filas, marcas, strict=True) if m]},
        )


def downgrade() -> None:
    op.drop_column("mowa_mes_fila_cargada", "enviado")
