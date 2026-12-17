"""Puerto de persistencia de las definiciones de columnas guardadas y sus versiones."""

from collections.abc import Callable, Mapping
from typing import Any, Protocol

from app.core.entities.definiciones_columnas import (
    DefinicionGuardada,
    ResumenDefinicion,
    VersionDefinicion,
)

# Lo que el servicio le pide al repositorio que corra bajo el bloqueo de la definicion (T-HI-B10):
# recibe la version base (la vigente de ese momento) y, si algo no vale, lanza una excepcion que
# cancela el guardado sin escribir nada. El repositorio no la interpreta ni la captura.
BajoBloqueo = Callable[[VersionDefinicion], None]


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
        self,
        definicion_id: int,
        contenido: Mapping[str, Any],
        version_base: int | None = None,
        bajo_bloqueo: BajoBloqueo | None = None,
    ) -> VersionDefinicion | None:
        """Crea la version siguiente y la deja vigente. None si la definicion no existe.

        Con `version_base`, la compara con la vigente dentro del mismo bloqueo de la definicion y
        lanza VersionVigenteCambio si no coincide, sin escribir nada.

        Con `bajo_bloqueo`, la llama ya con el bloqueo tomado y la version base comparada, con la
        vigente leida ahi (nunca antes de comparar `version_base`), y antes de insertar. Lo que
        lance cancela el guardado sin escribir nada y sale tal cual. Un llamador sin esa necesidad
        no la pasa: los dobles que solo aceptan `(definicion_id, contenido)` siguen sirviendo."""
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
