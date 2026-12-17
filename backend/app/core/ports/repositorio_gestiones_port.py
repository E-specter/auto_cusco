"""Puerto de lectura del historial de gestiones (docs/gestiones.md)."""

from typing import Protocol

from app.core.entities.gestiones import FiltroGestiones, PaginaGestiones


class RepositorioGestionesPort(Protocol):
    def buscar(
        self, filtro: FiltroGestiones, limite: int, desplazamiento: int = 0
    ) -> PaginaGestiones:
        """Por `fecha` descendente y luego `plataforma`, `campana_id` y `posicion`. El total y la
        pagina salen de la misma foto de los datos; una pagina pasada del final conserva el
        total."""
        ...
