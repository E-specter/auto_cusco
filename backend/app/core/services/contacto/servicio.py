"""El WhatsApp de contacto compartido por todos los canales (D-2)."""

from app.core.entities.contacto import WhatsappContactoInvalido
from app.core.entities.telefono import numero_valido
from app.core.ports.repositorio_contacto_port import RepositorioContactoPort


class ContactoService:
    def __init__(self, repositorio: RepositorioContactoPort) -> None:
        self._repositorio = repositorio

    def obtener_whatsapp(self) -> str | None:
        return self._repositorio.obtener_whatsapp()

    def guardar_whatsapp(self, numero: str | None) -> str | None:
        """Recorta; vacio o `None` quita el numero. Un numero invalido no escribe nada."""
        numero = (numero or "").strip() or None
        if numero is not None and not numero_valido(numero):
            raise WhatsappContactoInvalido
        self._repositorio.guardar_whatsapp(numero)
        return numero
