"""Criterios 1 a 6 de T-HI-B11: la API de `/contacto`, con TestClient.

Sustituye la dependencia `obtener_servicio_contacto` por `ContactoService` sobre un repositorio en
memoria de esta prueba: se prueba la traduccion HTTP, no la base (la base la cubren
`test_contacto_postgres_aceptacion.py` y `test_contacto_migracion_aceptacion.py`). Datos sinteticos.

"""

import pytest
from fastapi.testclient import TestClient

from app.api.contacto import obtener_servicio_contacto
from app.core.services.contacto.servicio import ContactoService
from app.main import app

NUMERO_VALIDO = "900000123"
NUMERO_OTRO = "900000456"
CODIGO_TELEFONO_INVALIDO = "telefono_invalido"
# Ocho dígitos, diez, nueve que no empiezan con 9, letras, `+`, guiones y espacios en medio.
INVALIDOS = [
    "90000012",
    "9000001234",
    "800000123",
    "9000001a3",
    "+900000123",
    "900-00123",
    "900 000123",
]


class RepositorioContactoFalso:
    """El puerto `RepositorioContactoPort` en memoria; `escrituras` cuenta las llamadas."""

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


@pytest.fixture(autouse=True)
def _sin_sustituciones_al_terminar():
    # La sustitucion es de esta prueba: no debe sobrevivir a ella en la sesion de la API.
    yield
    app.dependency_overrides.clear()


def _cliente(repositorio: RepositorioContactoFalso) -> TestClient:
    app.dependency_overrides[obtener_servicio_contacto] = lambda: ContactoService(repositorio)
    return TestClient(app)


def test_get_sin_fila_responde_200_con_whatsapp_nulo() -> None:
    cliente = _cliente(RepositorioContactoFalso())

    respuesta = cliente.get("/contacto")

    assert respuesta.status_code == 200
    assert respuesta.json() == {"whatsapp": None}


def test_put_guarda_el_numero_y_el_get_posterior_devuelve_lo_mismo() -> None:
    repositorio = RepositorioContactoFalso()
    cliente = _cliente(repositorio)

    respuesta = cliente.put("/contacto", json={"whatsapp": NUMERO_VALIDO})

    assert respuesta.status_code == 200
    assert respuesta.json() == {"whatsapp": NUMERO_VALIDO}
    assert repositorio.valor == NUMERO_VALIDO
    assert cliente.get("/contacto").json() == {"whatsapp": NUMERO_VALIDO}


def test_put_recorta_los_espacios_del_numero_y_guarda_el_recortado() -> None:
    repositorio = RepositorioContactoFalso()
    cliente = _cliente(repositorio)

    respuesta = cliente.put("/contacto", json={"whatsapp": f" {NUMERO_VALIDO} "})

    assert respuesta.status_code == 200
    assert respuesta.json() == {"whatsapp": NUMERO_VALIDO}
    assert repositorio.valor == NUMERO_VALIDO
    assert cliente.get("/contacto").json() == {"whatsapp": NUMERO_VALIDO}


def test_put_nulo_vacio_o_solo_espacios_quita_el_numero() -> None:
    for vacio in (None, "", "   "):
        repositorio = RepositorioContactoFalso(valor=NUMERO_VALIDO, hay_fila=True)
        cliente = _cliente(repositorio)

        respuesta = cliente.put("/contacto", json={"whatsapp": vacio})

        assert respuesta.status_code == 200, vacio
        assert respuesta.json() == {"whatsapp": None}, vacio
        assert cliente.get("/contacto").json() == {"whatsapp": None}, vacio


def test_put_con_numero_invalido_responde_400_y_no_cambia_lo_guardado() -> None:
    for invalido in INVALIDOS:
        repositorio = RepositorioContactoFalso(valor=NUMERO_VALIDO, hay_fila=True)
        cliente = _cliente(repositorio)

        respuesta = cliente.put("/contacto", json={"whatsapp": invalido})

        assert respuesta.status_code == 400, invalido
        cuerpo = respuesta.json()
        assert isinstance(cuerpo["detail"], str), invalido
        assert cuerpo["codigo"] == CODIGO_TELEFONO_INVALIDO, invalido
        assert repositorio.escrituras == [], invalido
        assert cliente.get("/contacto").json() == {"whatsapp": NUMERO_VALIDO}, invalido


def test_put_sin_la_clave_whatsapp_responde_422_y_no_escribe() -> None:
    repositorio = RepositorioContactoFalso(valor=NUMERO_VALIDO, hay_fila=True)
    cliente = _cliente(repositorio)

    sin_clave = cliente.put("/contacto", json={})
    clave_equivocada = cliente.put("/contacto", json={"numero": NUMERO_OTRO})

    assert sin_clave.status_code == 422
    assert clave_equivocada.status_code == 422
    assert repositorio.escrituras == []
    assert repositorio.valor == NUMERO_VALIDO
