"""El WhatsApp de contacto, uno solo para todos los canales (D-2)."""


class WhatsappContactoInvalido(Exception):
    """El numero no es un telefono de RF-02 (9 digitos que empiezan con 9)."""

    def __init__(self) -> None:
        super().__init__("El WhatsApp de contacto debe tener 9 digitos y empezar con 9")
