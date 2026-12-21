"""Puerto de persistencia de las definiciones de columnas guardadas y sus versiones."""

from collections.abc import Mapping
from typing import Any, Protocol

from app.core.entities.definiciones_columnas import (
    DefinicionGuardada,
    ResumenDefinicion,
    VersionDefinicion,
)


class RepositorioDefinicionesPort(Protocol):
    def listar(self) -> list[ResumenDefinicion]:
        """Todas, ordenadas por nombre."""
        ...

    def obtener(self, definicion_id: int) -> DefinicionGuardada | None:
        """La definicion con todas sus versiones, o None si no existe."""
        ...

    def crear(
        self, nombre: str, contenido: Mapping[str, Any], plataforma: str | None = None
    ) -> DefinicionGuardada:
        """Crea la definicion con su version 1 y su plataforma (RF-72: se fija aqui y ninguna otra
        operacion la cambia). Lanza NombreDeDefinicionRepetido si el nombre ya existe, sin
        distinguir mayusculas."""
        ...

    def agregar_version(
        self, definicion_id: int, contenido: Mapping[str, Any], version_base: int | None = None
    ) -> VersionDefinicion | None:
        """Crea la version siguiente y la deja vigente. None si la definicion no existe.

        Con `version_base`, la compara con la vigente dentro del mismo bloqueo de la definicion y
        lanza VersionVigenteCambio si no coincide, sin escribir nada."""
        ...

    def renombrar(self, definicion_id: int, nombre: str) -> DefinicionGuardada | None:
        """Cambia solo el nombre (RF-56): ninguna version se toca y `actualizado_en` se mueve.

        Si el nombre ya es exactamente el actual no escribe nada. Lanza
        NombreDeDefinicionRepetido si otra definicion tiene ese nombre sin distinguir mayusculas
        (el cambio de mayusculas de la propia definicion si se permite). None si no existe.
        """
        ...

    def marcar_version_usada(self, definicion_id: int, numero: int) -> bool:
        """Marca `usada_en` la primera vez y no la cambia despues. False si no existe."""
        ...
