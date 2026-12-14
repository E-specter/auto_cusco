"""Puerto de consulta de cartera sobre las versiones vigentes de una fecha (suma de sus partes)."""

from collections.abc import Sequence
from datetime import date
from typing import Any, Protocol

from app.core.entities.cartera import (
    Filtro,
    Grupo,
    Indicador,
    MetricasCartera,
    Orden,
    Recorte,
    ValorDeFiltro,
)


class RepositorioCarteraPort(Protocol):
    """Los filtros llegan ya validados por el caso de uso."""

    def hay_version_vigente(self, fecha_corte: date) -> bool: ...

    def versiones_vigentes(self, fecha_corte: date) -> tuple[int, ...]:
        """Los ids de las cargas vigentes de la fecha (una por parte, V-11), de menor a mayor; vacio
        si no tiene. Se busca por indice (es barato) y es la clave de lo que se guarda en memoria
        de la asignacion de esa fecha."""
        ...

    def consultar(
        self,
        fecha_corte: date,
        filtros: Sequence[Filtro],
        orden: Orden | None,
        limite: int,
        desplazamiento: int,
    ) -> tuple[int, list[dict[str, Any]]]:
        """Total de productos que cumplen los filtros y la pagina pedida."""
        ...

    def metricas(
        self,
        fecha_corte: date,
        filtros: Sequence[Filtro],
        indicadores: Sequence[Indicador],
        recorte: Recorte | None = None,
    ) -> MetricasCartera:
        """Sobre todos los que cumplen los filtros o, con recorte, sobre sus primeros n.

        Los primeros n deben salir con el mismo orden y desempate que `consultar`.
        """
        ...

    def segmentar(
        self,
        fecha_corte: date,
        campo: str,
        filtros: Sequence[Filtro],
        recorte: Recorte | None = None,
    ) -> list[Grupo]: ...

    def distintos_hasta(self, fecha_corte: date, campo: str, tope: int) -> int:
        """Cuantos valores distintos NO nulos tiene el campo en la fecha ENTERA (sin filtros),
        contando como mucho hasta `tope`: no recorre todos los distintos de un campo como un
        documento. Un resultado igual a `tope` quiere decir «`tope` o mas»."""
        ...

    def valores_de(
        self, fecha_corte: date, campo: str, filtros: Sequence[Filtro]
    ) -> list[ValorDeFiltro]:
        """Los valores del campo entre los productos que cumplen los filtros, con cuantos productos
        tiene cada uno y el grupo sin valor (None). Sin orden garantizado: lo pone el caso de
        uso."""
        ...
