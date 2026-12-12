"""Entradas y salidas de cuentas entre dos versiones vigentes, sobre PostgreSQL (T-NUC-F3, RF-03).

Es un anti-join por pagare (`NOT EXISTS`) entre las filas de las dos versiones. Ambas lecturas van
por la llave primaria `(carga_id, pagare)` de `carga_fila`, asi que no hace falta un indice nuevo.
Los conteos de las dos listas salen en una sola consulta. Nada se guarda: se calcula en cada
pedido.
"""

from datetime import date

from sqlalchemy import Engine, exists, func, select

from app.adapters.persistence.modelos import Carga, CargaFila
from app.core.entities.movimientos_cartera import CorteAnterior, FilaMovimiento, ListaMovimientos
from app.core.ports.repositorio_movimientos_cartera_port import RepositorioMovimientosCarteraPort

_CARGA = Carga.__table__
_FILA = CargaFila.__table__


def _sin_par(lado: int, otro: int):
    """Las filas de la version `lado` cuyo pagare no esta en la version `otro`."""
    propia = _FILA.alias("propia")
    ajena = _FILA.alias("ajena")
    sin_par = ~exists().where(ajena.c.carga_id == otro, ajena.c.pagare == propia.c.pagare)
    return propia, [propia.c.carga_id == lado, sin_par]


class RepositorioMovimientosCarteraPostgres(RepositorioMovimientosCarteraPort):
    def __init__(self, engine: Engine) -> None:
        self._engine = engine

    def version_vigente(self, fecha_corte: date) -> int | None:
        with self._engine.connect() as cx:
            return cx.execute(
                select(_CARGA.c.id).where(_CARGA.c.fecha_corte == fecha_corte, _CARGA.c.vigente)
            ).scalar_one_or_none()

    def corte_anterior(self, fecha_corte: date) -> CorteAnterior | None:
        consulta = (
            select(_CARGA.c.fecha_corte, _CARGA.c.id)
            .where(_CARGA.c.vigente, _CARGA.c.fecha_corte < fecha_corte)
            .order_by(_CARGA.c.fecha_corte.desc())
            .limit(1)
        )
        with self._engine.connect() as cx:
            fila = cx.execute(consulta).one_or_none()
        return None if fila is None else CorteAnterior(fila.fecha_corte, fila.id)

    def contar(self, actual: int, anterior: int) -> tuple[int, int]:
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
        actual: int,
        anterior: int,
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
