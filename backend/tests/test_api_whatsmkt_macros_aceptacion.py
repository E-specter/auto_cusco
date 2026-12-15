"""Aceptacion de T-WM-B10 (fase 1): el tope de macros al guardar un texto `whatsmkt.mensaje`.

Criterios 17 y 18 del corte, por el camino real: `POST /textos-guardados` con el servicio de textos
guardados sobre un repositorio en memoria y el contexto de WhatsMKT (el mismo montaje que
`test_api_whatsmkt_mensaje_contexto.py`). El tope de largo es fijo, de 100, para que la prueba del
criterio 18 pase el largo con seguridad. Escrito desde el corte. Datos sinteticos: no hay telefonos.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.textos_guardados import (
    obtener_registro_contextos_guardados,
    obtener_servicio_textos_guardados,
)
from app.core.services.plataformas.whatsmkt.contexto import (
    CLAVE_CONTEXTO_MENSAJE,
    contexto_mensaje,
)
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from app.main import app
from tests.textos_memoria import RepositorioTextosEnMemoria

TOPE_DE_PRUEBA = 100
MACROS_PERMITIDAS = 5
MACROS_DE_MAS = 6
LARGO_DE_MAS = 120  # por encima de TOPE_DE_PRUEBA, sin contar las macros de mas
EMOJI = "\U0001f600"  # una cara sonriente: la regla de emojis lo rechaza


@pytest.fixture
def cliente():
    registro = RegistroContextosGuardados([contexto_mensaje(lambda: TOPE_DE_PRUEBA)])
    servicio = TextosGuardadosService(RepositorioTextosEnMemoria(), registro)
    app.dependency_overrides[obtener_servicio_textos_guardados] = lambda: servicio
    app.dependency_overrides[obtener_registro_contextos_guardados] = lambda: registro
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def marcadores(cantidad: int) -> str:
    """Las macros `[$MACRO1$]` a `[$MACRO<cantidad>$]`, cada una distinta, separadas por espacio."""
    return " ".join(f"[$MACRO{n}$]" for n in range(1, cantidad + 1))


def guardar(http: TestClient, texto: str, nombre: str = "Mensaje de prueba"):
    return http.post(
        "/textos-guardados",
        json={"contexto": CLAVE_CONTEXTO_MENSAJE, "nombre": nombre, "contenido": {"texto": texto}},
    )


def problemas_de(respuesta) -> list[dict]:
    assert respuesta.status_code == 400, "un texto invalido no se guarda"
    assert respuesta.json()["codigo"] == "texto_guardado_invalido"
    return respuesta.json()["problemas"]


# --- Criterio 17 ------------------------------------------------------------------------------


def test_criterio_17_seis_macros_distintas_se_rechazan_con_regla_del_contexto(cliente) -> None:
    [problema] = problemas_de(guardar(cliente, marcadores(MACROS_DE_MAS)))

    assert problema["codigo"] == "regla_del_contexto"
    assert problema["codigo_contexto"] == "demasiadas_macros"
    assert problema["parametros"] == {"n": MACROS_DE_MAS, "maximo": MACROS_PERMITIDAS}
    assert problema["campo"] == "contenido"


def test_criterio_17_cinco_macros_distintas_se_guardan(cliente) -> None:
    respuesta = guardar(cliente, marcadores(MACROS_PERMITIDAS))

    assert respuesta.status_code == 201, "con 5 macros el mensaje se guarda"
    assert respuesta.json()["contexto"] == CLAVE_CONTEXTO_MENSAJE


# --- Criterio 18 ------------------------------------------------------------------------------


def test_criterio_18_emoji_largo_y_seis_macros_informan_las_tres_reglas_en_orden(cliente) -> None:
    texto = f"{EMOJI} " + "a" * LARGO_DE_MAS + " " + marcadores(MACROS_DE_MAS)

    problemas = problemas_de(guardar(cliente, texto))

    assert [p["codigo_contexto"] for p in problemas] == [
        "mensaje_con_emoji",
        "mensaje_largo",
        "demasiadas_macros",
    ], "las tres reglas se informan juntas, en el orden emoji, largo y macros"
    assert all(p["codigo"] == "regla_del_contexto" for p in problemas)
    assert problemas[2]["parametros"] == {"n": MACROS_DE_MAS, "maximo": MACROS_PERMITIDAS}
