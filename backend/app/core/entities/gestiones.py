"""Gestiones: un contacto con un producto por un canal (docs/gestiones.md, T-GES-B2)."""

from dataclasses import dataclass
from datetime import date
from enum import StrEnum


class CanalGestion(StrEnum):
    SMS = "sms"
    WHATSAPP = "whatsapp"


class EstadoGestion(StrEnum):
    REALIZADA = "realizada"
    NO_REALIZADA = "no_realizada"
    SIN_REPORTE = "sin_reporte"  # la campana no tiene reporte: no se sabe si salio


@dataclass(frozen=True)
class Gestion:
    """Un producto de una campana activa. `plataforma`, `campana_id` y `posicion` la identifican."""

    canal: CanalGestion
    plataforma: str
    campana_id: int
    posicion: int
    campana: str
    pagare: str | None
    numero: str  # 9 digitos
    fecha: date  # la de envio de la campana
    estado: EstadoGestion


@dataclass(frozen=True)
class FiltroGestiones:
    """Los criterios se combinan con «y». `None` o `()` no filtra, salvo `pagares=()`, que no
    devuelve nada. `desde` y `hasta` se incluyen. `documento` se resuelve a los pagares de las
    cargas vigentes."""

    pagares: tuple[str, ...] | None = None
    documento: str | None = None
    numero: str | None = None
    canales: tuple[CanalGestion, ...] = ()
    desde: date | None = None
    hasta: date | None = None
    estados: tuple[EstadoGestion, ...] = ()


@dataclass(frozen=True)
class PaginaGestiones:
    total: int  # todo lo que cumple el filtro, no solo la pagina
    gestiones: tuple[Gestion, ...]
