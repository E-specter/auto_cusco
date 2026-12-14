"""Segmento de un producto: uno de los 6 rangos de Cartera (RF-WM-20)."""

from collections.abc import Iterable, Sequence
from dataclasses import replace
from decimal import Decimal

from app.core.entities.whatsmkt import (
    SEGMENTOS_POR_DEFECTO,
    MensajeDeSegmento,
    SegmentoWhatsmkt,
)
from app.core.services import segmentacion

_POR_CLAVE = {s.clave: s for s in SEGMENTOS_POR_DEFECTO}


def segmentos_con_mensaje(guardados: Iterable[MensajeDeSegmento]) -> list[SegmentoWhatsmkt]:
    """Los 6 rangos de Cartera, en orden, cada uno con el mensaje que guarda su fila."""
    mensajes = {g.clave: g.texto_guardado_id for g in guardados}
    return [replace(s, texto_guardado_id=mensajes.get(s.clave)) for s in SEGMENTOS_POR_DEFECTO]


def limites_de(clave: str | None) -> tuple[int | None, int | None]:
    """`(desde, hasta)` del rango que guarda una campana; `(None, None)` si es global o de una clave
    de antes de T-WM-F11 (`preventivo`, `tramo_2`, `mayores_2`). Preventiva es `(None, 0)`."""
    rango = _POR_CLAVE.get(clave or "")
    return (None, None) if rango is None else (rango.desde, rango.hasta)


def segmento_de(
    dias_ajustados: int | Decimal | None, segmentos: Sequence[SegmentoWhatsmkt]
) -> SegmentoWhatsmkt | None:
    """Segmento que cubre los dias; None si no hay dias o pasan de 120.

    Los dias ya vienen ajustados a la fecha de envio: quien llama los calcula con
    `segmentacion.dias_ajustados` (RF-55), que no se copia aqui.
    """
    return segmentacion.rango_de(dias_ajustados, segmentos)
