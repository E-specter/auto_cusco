"""Entradas y salidas de cuentas entre dos cortes (T-NUC-F3, RF-03).

Se calculan sobre la marcha: no se guarda ningun listado. Un pagare entro si esta en la vigente de
la fecha y no en la vigente del corte anterior; salio si pasa al reves.
"""

from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from enum import StrEnum


class ListaMovimientos(StrEnum):
    ENTRARON = "entraron"
    SALIERON = "salieron"


@dataclass(frozen=True)
class FilaMovimiento:
    """Los datos de un pagare en el corte donde esta: el activo si entro, el anterior si salio."""

    pagare: str
    dias_atraso: int | None
    saldo_capital_pendiente: Decimal | None
    monto_cuota: Decimal | None


@dataclass(frozen=True)
class CorteAnterior:
    """La ultima fecha anterior a la pedida que tiene alguna version vigente, y esas versiones (una
    por parte, V-11)."""

    fecha_corte: date
    carga_ids: tuple[int, ...]


@dataclass(frozen=True)
class PaginaMovimientos:
    """`entraron` y `salieron` cuentan cada lista entera; `filas` es la pagina de `lista`."""

    fecha_corte: date
    fecha_anterior: date | None
    entraron: int
    salieron: int
    lista: ListaMovimientos
    limite: int
    desplazamiento: int
    filas: tuple[FilaMovimiento, ...]


@dataclass(frozen=True)
class ListadoMovimientos:
    """Las dos listas completas, cada una por pagare, para escribirlas en un archivo."""

    fecha_corte: date
    fecha_anterior: date
    entraron: tuple[FilaMovimiento, ...]
    salieron: tuple[FilaMovimiento, ...]


class SinCorteAnterior(Exception):
    def __init__(self, fecha_corte: date) -> None:
        super().__init__(f"La fecha {fecha_corte} no tiene un corte anterior con version vigente")
        self.fecha_corte = fecha_corte
