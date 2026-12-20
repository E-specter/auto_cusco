"""El `GET /whatsmkt/mensajes/uso-macros` (T-WM-B15, RF-WM-50): `TestClient` sobre el servicio real
de textos guardados con repositorio en memoria, sustituyendo la dependencia. Datos sinteticos."""

import pytest
from fastapi.testclient import TestClient

from app.api.textos_guardados import obtener_servicio_textos_guardados
from app.main import app
from tests.ayudas.guardado_whatsmkt import Entorno

RUTA = "/whatsmkt/mensajes/uso-macros"


@pytest.fixture
def entorno():
    e = Entorno()
    app.dependency_overrides[obtener_servicio_textos_guardados] = lambda: e.textos
    try:
        yield e
    finally:
        app.dependency_overrides.pop(obtener_servicio_textos_guardados, None)


def test_sin_mensajes_no_hay_macros(entorno) -> None:
    respuesta = TestClient(app).get(RUTA)

    assert respuesta.status_code == 200
    assert respuesta.json() == {"macros": []}


def test_cada_macro_trae_sus_mensajes_con_el_estado(entorno) -> None:
    preventivo = entorno.crear_mensaje("Preventivo", "Hola [$MACRO1$] y [$MACRO3$]")
    tramo = entorno.crear_mensaje("Tramo 1 a 8", "Aviso [$MACRO1$]")
    entorno.crear_mensaje("Sin macros", "Escribe a [whatsapp]")
    entorno.textos.deshabilitar(tramo)

    respuesta = TestClient(app).get(RUTA)

    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "macros": [
            {
                "n": 1,
                "mensajes": [
                    {"id": preventivo, "nombre": "Preventivo", "deshabilitado": False},
                    {"id": tramo, "nombre": "Tramo 1 a 8", "deshabilitado": True},
                ],
            },
            {
                "n": 3,
                "mensajes": [{"id": preventivo, "nombre": "Preventivo", "deshabilitado": False}],
            },
        ]
    }
