"""vista gestion

Revision ID: b8e4f2d9a136
Revises: d4f8b1e6a273
Create Date: 2026-12-17 12:00:00.000000

T-GES-B2 (docs/gestiones.md). La vista `gestion` junta, con las mismas columnas, un producto de
una campana activa por fila: MOWA MES (SMS) y WhatsMKT (WhatsApp). No guarda datos. Sin supervision
ni campanas descartadas. `numero` son 9 digitos; `fecha` es la fecha de envio de la campana.

- MOWA MES: el estado sale de `mowa_mes_fila_cargada.enviado` (nulo = `sin_reporte`).
- WhatsMKT: `sin_reporte` si la campana no tiene fila en `whatsmkt_reporte` (es unico por campana,
  asi que el LEFT JOIN no duplica); si la tiene, `realizada` cuando el numero COMPLETO esta en
  `whatsmkt_reporte_fila`, como `conciliar()`, y `no_realizada` si no. Solo al mostrarlo se quita
  el prefijo 51.

Los cuatro indices sirven al buscador: `pagare` en las filas cargadas de los dos canales,
`(reporte_id, numero)` en las filas del informe y `documento_numero` en `carga_fila`.

OJO: cambiar o quitar una columna que la vista usa (de las tablas de `mowa_mes_*` y `whatsmkt_*`
de abajo) obliga a quitar la vista y volver a crearla en esa migracion: PostgreSQL no deja
alterarla. Un canal nuevo agrega su SELECT con otra migracion que la recrea.

`downgrade` quita primero la vista y luego los indices. Autocontenida: no importa nada de `app`.
"""

from collections.abc import Sequence

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b8e4f2d9a136"
down_revision: str | Sequence[str] | None = "d4f8b1e6a273"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

INDICES = (
    ("ix_mowa_mes_fila_cargada_pagare", "mowa_mes_fila_cargada", ["pagare"]),
    ("ix_whatsmkt_fila_cargada_pagare", "whatsmkt_fila_cargada", ["pagare"]),
    (
        "ix_whatsmkt_reporte_fila_reporte_id_numero",
        "whatsmkt_reporte_fila",
        ["reporte_id", "numero"],
    ),
    ("ix_carga_fila_documento_numero", "carga_fila", ["documento_numero"]),
)

VISTA = """
CREATE VIEW gestion AS
SELECT 'sms'::text AS canal,
       'mowa_mes'::text AS plataforma,
       f.campana_id::bigint AS campana_id,
       f.posicion::integer AS posicion,
       c.descripcion::text AS campana,
       f.pagare::text AS pagare,
       f.numero::text AS numero,
       c.fecha_envio::date AS fecha,
       (CASE WHEN f.enviado IS NULL THEN 'sin_reporte'
             WHEN f.enviado THEN 'realizada'
             ELSE 'no_realizada' END)::text AS estado
FROM mowa_mes_fila_cargada f
JOIN mowa_mes_campana c ON c.id = f.campana_id
WHERE c.descartada_en IS NULL AND NOT f.supervision
UNION ALL
SELECT 'whatsapp'::text,
       'whatsmkt'::text,
       f.campana_id::bigint,
       f.posicion::integer,
       c.nombre::text,
       f.pagare::text,
       right(f.numero, 9)::text,
       c.fecha_envio::date,
       (CASE WHEN r.id IS NULL THEN 'sin_reporte'
             WHEN EXISTS (SELECT 1 FROM whatsmkt_reporte_fila rf
                          WHERE rf.reporte_id = r.id AND rf.numero = f.numero) THEN 'realizada'
             ELSE 'no_realizada' END)::text
FROM whatsmkt_fila_cargada f
JOIN whatsmkt_campana c ON c.id = f.campana_id
LEFT JOIN whatsmkt_reporte r ON r.campana_id = c.id
WHERE c.descartada_en IS NULL AND NOT f.supervision
"""


def upgrade() -> None:
    for nombre, tabla, columnas in INDICES:
        op.create_index(nombre, tabla, columnas)
    op.execute(VISTA)


def downgrade() -> None:
    op.execute("DROP VIEW gestion")
    for nombre, tabla, _ in reversed(INDICES):
        op.drop_index(nombre, table_name=tabla)
