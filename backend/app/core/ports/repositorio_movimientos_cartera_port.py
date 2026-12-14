"""Puerto de las entradas y salidas de cuentas entre dos asignaciones: la union de las vigentes de
cada fecha (T-NUC-F3, T-NUC-F7)."""

from collections.abc import Sequence
from datetime import date
from typing import Protocol

from app.core.entities.movimientos_cartera import CorteAnterior, FilaMovimiento, ListaMovimientos


class RepositorioMovimientosCarteraPort(Protocol):
    def versiones_vigentes(self, fecha_corte: date) -> tuple[int, ...]:
        """Los ids de las cargas vigentes de la fecha, de menor a mayor; vacio si no tiene."""
        ...

    def corte_anterior(self, fecha_corte: date) -> CorteAnterior | None:
        """Las vigentes de la ultima fecha anterior que tenga alguna, o None si no hay."""
        ...

    def contar(self, actual: Sequence[int], anterior: Sequence[int]) -> tuple[int, int]:
        """`(entraron, salieron)` entre dos asignaciones (la union de las cargas de cada una), por
        pagare, en una sola consulta."""
        ...

    def listar(
        self,
        lista: ListaMovimientos,
        actual: Sequence[int],
        anterior: Sequence[int],
        limite: int | None,
        desplazamiento: int,
    ) -> list[FilaMovimiento]:
        """Una lista ordenada por pagare. Las de `entraron` salen de `actual`; las de `salieron`,
        de `anterior`. Sin `limite` salen todas."""
        ...
