"""Entradas y salidas de cuentas entre dos asignaciones, sobre PostgreSQL (T-NUC-F3, RF-03).

Es un anti-join por pagare (`NOT EXISTS`) entre las filas de las dos asignaciones, cada una la
union de sus vigentes (una por parte): V-13 asegura que un pagare no esta en dos de ellas. Ambas
lecturas van por la llave primaria `(carga_id, pagare)` de `carga_fila`, asi que no hace falta un
indice nuevo.
Los conteos de las dos listas salen en una sola consulta. Nada se guarda: se calcula en cada
pedido.
"""

from collections.abc import Sequence
from datetime import date

from sqlalchemy import Engine, exists, func, select

from app.adapters.persistence.modelos import Carga, CargaFila
from app.core.entities.movimientos_cartera import CorteAnterior, FilaMovimiento, ListaMovimientos
from app.core.ports.repositorio_movimientos_cartera_port import RepositorioMovimientosCarteraPort

_CARGA = Carga.__table__
_FILA = CargaFila.__table__


def _sin_par(lado: Sequence[int], otro: Sequence[int]):
    """Las filas de las versiones `lado` cuyo pagare no esta en las versiones `otro`."""
    propia = _FILA.alias("propia")
    ajena = _FILA.alias("ajena")
    sin_par = ~exists().where(ajena.c.carga_id.in_(otro), ajena.c.pagare == propia.c.pagare)
    return propia, [propia.c.carga_id.in_(lado), sin_par]


class RepositorioMovimientosCarteraPostgres(RepositorioMovimientosCarteraPort):
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def versiones_vigentes(self, fecha_corte: date) -> tuple[int, ...]:
        with self._engine.connect() as cx:
            return tuple(
                cx.execute(
                    select(_CARGA.c.id)
                    .where(_CARGA.c.fecha_corte == fecha_corte, _CARGA.c.vigente)
                    .order_by(_CARGA.c.id)
                ).scalars()
            )

    def corte_anterior(self, fecha_corte: date) -> CorteAnterior | None:
        # Un alias, para que la subconsulta no se correlacione con la consulta de afuera.
        otra = _CARGA.alias("otra")
        ultima = (
            select(func.max(otra.c.fecha_corte))
            .where(otra.c.vigente, otra.c.fecha_corte < fecha_corte)
            .scalar_subquery()
        )
        consulta = (
            select(_CARGA.c.fecha_corte, _CARGA.c.id)
            .where(_CARGA.c.vigente, _CARGA.c.fecha_corte == ultima)
            .order_by(_CARGA.c.id)
        )
        with self._engine.connect() as cx:
            filas = cx.execute(consulta).all()
        if not filas:
            return None
        return CorteAnterior(filas[0].fecha_corte, tuple(f.id for f in filas))

    def contar(self, actual: Sequence[int], anterior: Sequence[int]) -> tuple[int, int]:
        cuentas = []
        for lado, otro in ((actual, anterior), (anterior, actual)):
            propia, condiciones = _sin_par(lado, otro)
            cuentas.append(
                select(func.count()).select_from(propia).where(*condiciones).scalar_subquery()
            )
        with self._engine.connect() as cx:
            entraron, salieron = cx.execute(select(*cuentas)).one()
        return entraron, salieron

    def listar(
        self,
        lista: ListaMovimientos,
        actual: Sequence[int],
        anterior: Sequence[int],
        limite: int | None,
        desplazamiento: int,
    ) -> list[FilaMovimiento]:
        lado, otro = (
            (actual, anterior) if lista is ListaMovimientos.ENTRARON else (anterior, actual)
        )
        propia, condiciones = _sin_par(lado, otro)
        consulta = (
            select(
                propia.c.pagare,
                propia.c.dias_atraso,
                propia.c.saldo_capital_pendiente,
                propia.c.monto_cuota,
            )
            .where(*condiciones)
            .order_by(propia.c.pagare)
            .offset(desplazamiento)
        )
        if limite is not None:
            consulta = consulta.limit(limite)
        with self._engine.connect() as cx:
            return [FilaMovimiento(*fila) for fila in cx.execute(consulta)]
