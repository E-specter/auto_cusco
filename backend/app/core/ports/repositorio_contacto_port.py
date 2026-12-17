"""Puerto de persistencia del WhatsApp de contacto compartido."""

from typing import Protocol


class RepositorioContactoPort(Protocol):
    def obtener_whatsapp(self) -> str | None:
        """Sin fila guardada, `None`."""
        ...

    def guardar_whatsapp(self, numero: str | None) -> None:
        """Deja una sola fila; `None` quita el numero."""
        ...
