"""Criterio 7 de T-HI-B11: el servicio `ContactoService` cumple 1 a 5 con un repositorio en memoria.

Sin base ni API: el repositorio es un doble que cumple `RepositorioContactoPort` y cuenta cada
escritura, para ver que un numero invalido no llega a `guardar_whatsapp`. Datos sinteticos.
"""

import pytest

from app.core.entities.contacto import WhatsappContactoInvalido
from app.core.services.contacto.servicio import ContactoService

NUMERO_VALIDO = "900000123"
INVALIDOS = [
    "90000012",
    "9000001234",
    "800000123",
    "9000001a3",
    "+900000123",
    "900-00123",
    "900 000123",
]


class RepositorioContactoEnMemoria:
    def __init__(self, valor: str | None = None, hay_fila: bool = False) -> None:
        self.valor = valor
        self.hay_fila = hay_fila
        self.escrituras: list[str | None] = []

    def obtener_whatsapp(self) -> str | None:
        return self.valor if self.hay_fila else None

    def guardar_whatsapp(self, numero: str | None) -> None:
        self.escrituras.append(numero)
        self.valor = numero
        self.hay_fila = True


def test_sin_fila_obtener_devuelve_none() -> None:
    servicio = ContactoService(RepositorioContactoEnMemoria())

    assert servicio.obtener_whatsapp() is None


def test_guardar_recorta_los_espacios_y_devuelve_el_numero_guardado() -> None:
    repositorio = RepositorioContactoEnMemoria()
    servicio = ContactoService(repositorio)

    devuelto = servicio.guardar_whatsapp(f" {NUMERO_VALIDO} ")

    assert devuelto == NUMERO_VALIDO
    assert servicio.obtener_whatsapp() == NUMERO_VALIDO


def test_guardar_nulo_vacio_o_solo_espacios_quita_el_numero_y_devuelve_none() -> None:
    for vacio in (None, "", "   "):
        repositorio = RepositorioContactoEnMemoria(valor=NUMERO_VALIDO, hay_fila=True)
        servicio = ContactoService(repositorio)

        devuelto = servicio.guardar_whatsapp(vacio)

        assert devuelto is None, vacio
        assert servicio.obtener_whatsapp() is None, vacio


@pytest.mark.parametrize("invalido", INVALIDOS)
def test_numero_invalido_lanza_la_excepcion_y_no_llama_a_guardar(invalido: str) -> None:
    repositorio = RepositorioContactoEnMemoria(valor=NUMERO_VALIDO, hay_fila=True)
    servicio = ContactoService(repositorio)

    with pytest.raises(WhatsappContactoInvalido):
        servicio.guardar_whatsapp(invalido)

    assert repositorio.escrituras == []
    assert servicio.obtener_whatsapp() == NUMERO_VALIDO
