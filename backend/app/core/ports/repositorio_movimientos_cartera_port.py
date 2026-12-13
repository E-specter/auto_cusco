"""Puerto de las entradas y salidas de cuentas entre dos versiones vigentes (T-NUC-F3)."""

from datetime import date
from typing import Protocol

from app.core.entities.movimientos_cartera import CorteAnterior, FilaMovimiento, ListaMovimientos


class RepositorioMovimientosCarteraPort(Protocol):
    def version_vigente(self, fecha_corte: date) -> int | None:
        """El id de la carga vigente de la fecha, o None si no tiene."""
        ...

    def corte_anterior(self, fecha_corte: date) -> CorteAnterior | None:
        """La vigente de la ultima fecha anterior que tenga una, o None si no hay."""
        ...

    def contar(self, actual: int, anterior: int) -> tuple[int, int]:
        """`(entraron, salieron)` entre dos versiones, por pagare, en una sola consulta."""
        ...

    def listar(
        self,
        lista: ListaMovimientos,
        actual: int,
        anterior: int,
        limite: int | None,
        desplazamiento: int,
    ) -> list[FilaMovimiento]:
        """Una lista ordenada por pagare. Las de `entraron` salen de `actual`; las de `salieron`,
        de `anterior`. Sin `limite` salen todas."""
        ...
