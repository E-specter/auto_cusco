"""El WhatsApp de contacto compartido (T-HI-B11, D-2): servicio y API, sin base de datos.

El repositorio es en memoria y la API sustituye `obtener_servicio_contacto`. Telefonos 900000xxx.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.contacto import obtener_servicio_contacto
from app.core.entities.contacto import WhatsappContactoInvalido
from app.core.services.contacto.servicio import ContactoService
from app.main import app

NUMERO = "900000123"
INVALIDOS = [
    "90000012",  # 8 digitos
    "9000001234",  # 10 digitos
    "800000123",  # no empieza con 9
    "9000001a3",  # letras
    "+900000123",
    "900-000-12",
    "900 000 12",  # espacios en medio
    "9000001２３",  # digitos de ancho completo
]


class RepositorioContactoEnMemoria:
    def __init__(self, numero: str | None = None) -> None:
        self.numero = numero
        self.escrituras = 0

    def obtener_whatsapp(self) -> str | None:
        return self.numero

    def guardar_whatsapp(self, numero: str | None) -> None:
        self.escrituras += 1
        self.numero = numero


@pytest.fixture
def repositorio() -> RepositorioContactoEnMemoria:
    return RepositorioContactoEnMemoria()


@pytest.fixture
def cliente(repositorio):
    app.dependency_overrides[obtener_servicio_contacto] = lambda: ContactoService(repositorio)
    yield TestClient(app)
    app.dependency_overrides.pop(obtener_servicio_contacto, None)


# --- Servicio ---


def test_sin_numero_guardado_el_servicio_devuelve_none(repositorio) -> None:
    assert ContactoService(repositorio).obtener_whatsapp() is None


def test_guarda_y_devuelve_el_numero_recortado(repositorio) -> None:
    servicio = ContactoService(repositorio)

    devuelto = servicio.guardar_whatsapp(f"  {NUMERO} ")

    assert devuelto == NUMERO
    assert repositorio.numero == NUMERO
    assert servicio.obtener_whatsapp() == NUMERO


@pytest.mark.parametrize("vacio", [None, "", "   "])
def test_nada_o_vacio_quita_el_numero(vacio) -> None:
    repositorio = RepositorioContactoEnMemoria(NUMERO)

    devuelto = ContactoService(repositorio).guardar_whatsapp(vacio)

    assert devuelto is None
    assert repositorio.numero is None


@pytest.mark.parametrize("invalido", INVALIDOS)
def test_un_numero_invalido_lanza_y_no_escribe(invalido) -> None:
    repositorio = RepositorioContactoEnMemoria(NUMERO)

    with pytest.raises(WhatsappContactoInvalido):
        ContactoService(repositorio).guardar_whatsapp(invalido)

    assert repositorio.escrituras == 0
    assert repositorio.numero == NUMERO


# --- API ---


def test_get_sin_numero_responde_null(cliente) -> None:
    respuesta = cliente.get("/contacto")

    assert respuesta.status_code == 200
    assert respuesta.json() == {"whatsapp": None}


def test_put_guarda_y_el_get_lo_devuelve(cliente) -> None:
    respuesta = cliente.put("/contacto", json={"whatsapp": NUMERO})

    assert respuesta.status_code == 200
    assert respuesta.json() == {"whatsapp": NUMERO}
    assert cliente.get("/contacto").json() == {"whatsapp": NUMERO}


def test_put_recorta_los_espacios(cliente) -> None:
    respuesta = cliente.put("/contacto", json={"whatsapp": f" {NUMERO} "})

    assert respuesta.json() == {"whatsapp": NUMERO}
    assert cliente.get("/contacto").json() == {"whatsapp": NUMERO}


@pytest.mark.parametrize("vacio", [None, "", "   "])
def test_put_vacio_quita_el_numero(cliente, vacio) -> None:
    cliente.put("/contacto", json={"whatsapp": NUMERO})

    respuesta = cliente.put("/contacto", json={"whatsapp": vacio})

    assert respuesta.status_code == 200
    assert respuesta.json() == {"whatsapp": None}
    assert cliente.get("/contacto").json() == {"whatsapp": None}


@pytest.mark.parametrize("invalido", INVALIDOS)
def test_put_invalido_responde_400_con_codigo_y_no_cambia_lo_guardado(cliente, invalido) -> None:
    cliente.put("/contacto", json={"whatsapp": NUMERO})

    respuesta = cliente.put("/contacto", json={"whatsapp": invalido})

    assert respuesta.status_code == 400
    assert respuesta.json()["codigo"] == "telefono_invalido"
    assert isinstance(respuesta.json()["detail"], str)
    assert cliente.get("/contacto").json() == {"whatsapp": NUMERO}


def test_put_sin_la_clave_whatsapp_es_422(cliente) -> None:
    assert cliente.put("/contacto", json={}).status_code == 422


def test_el_contrato_declara_el_400_con_codigo_y_la_clave_obligatoria() -> None:
    esquema = app.openapi()
    put = esquema["paths"]["/contacto"]["put"]
    entrada = esquema["components"]["schemas"]["ContactoEntrada"]

    assert put["responses"]["400"]["content"]["application/json"]["schema"] == {
        "$ref": "#/components/schemas/DetalleErrorConCodigo"
    }
    assert entrada["required"] == ["whatsapp"]
    assert esquema["components"]["schemas"]["ContactoRespuesta"]["required"] == ["whatsapp"]
