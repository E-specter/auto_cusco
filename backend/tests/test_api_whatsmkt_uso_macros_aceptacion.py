"""Aceptacion de T-WM-B15 (fase 1): que mensajes usan cada macro (GET uso-macros).

Criterios 11 a 16 del corte, por HTTP con `TestClient`. Los textos viven en el repositorio en
memoria de `tests/textos_memoria.py` con el servicio real (`TextosGuardadosService`); solo se
sustituye la dependencia `obtener_servicio_textos_guardados`, que es la que usa el `GET`. El
contrato se mira en `contratos/openapi.json` a traves de `app.api.contrato`. Los tipos del frontend
(`npm run tipos` y `tsc`) se comprueban en la fase 2. Datos sinteticos: no hay telefonos.
"""

from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api import contrato
from app.api.textos_guardados import (
    obtener_registro_contextos_guardados,
    obtener_servicio_textos_guardados,
)
from app.core.services.plataformas.whatsmkt.contexto import CLAVE_CONTEXTO_MENSAJE, contexto_mensaje
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from app.main import app
from tests.textos_memoria import RepositorioTextosEnMemoria

RUTA = "/whatsmkt/mensajes/uso-macros"
TOPE_DE_PRUEBA = 100
CONTEXTO_AJENO = "otro.contexto"


def m(n: int) -> str:
    return f"[$MACRO{n}$]"


@pytest.fixture
def mundo():
    registro = RegistroContextosGuardados([contexto_mensaje(lambda: TOPE_DE_PRUEBA)])
    repositorio = RepositorioTextosEnMemoria()
    servicio = TextosGuardadosService(repositorio, registro)
    app.dependency_overrides[obtener_servicio_textos_guardados] = lambda: servicio
    app.dependency_overrides[obtener_registro_contextos_guardados] = lambda: registro
    try:
        yield SimpleNamespace(http=TestClient(app), textos=servicio, repo=repositorio)
    finally:
        app.dependency_overrides.clear()


def crear(mundo, nombre: str, texto: str) -> int:
    return mundo.textos.crear(CLAVE_CONTEXTO_MENSAJE, nombre, {"texto": texto}).texto.id


def uso(mundo) -> dict:
    respuesta = mundo.http.get(RUTA)
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def mensaje(id_: int, nombre: str, deshabilitado: bool = False) -> dict:
    return {"id": id_, "nombre": nombre, "deshabilitado": deshabilitado}


# --- Criterio 11: el ejemplo, con un deshabilitado y uno sin macros -------------------------------


def test_criterio_11_cada_macro_dice_que_mensajes_la_usan_y_los_deshabilitados_se_marcan(
    mundo,
) -> None:
    preventivo = crear(mundo, "Preventivo", f"Tu cuota {m(1)} vence {m(3)}")
    tramo = crear(mundo, "Tramo 1 a 8", f"Hola {m(1)}")
    crear(mundo, "Sin macros", "Hola [whatsapp]")
    mundo.textos.deshabilitar(tramo)

    assert uso(mundo) == {
        "macros": [
            {
                "n": 1,
                "mensajes": [
                    mensaje(preventivo, "Preventivo"),
                    mensaje(tramo, "Tramo 1 a 8", deshabilitado=True),
                ],
            },
            {"n": 3, "mensajes": [mensaje(preventivo, "Preventivo")]},
        ]
    }, "no aparecen n=2 ni «Sin macros»"


# --- Criterio 12: solo la version vigente ---------------------------------------------------------


def test_criterio_12_una_macro_que_solo_usaba_una_version_anterior_no_aparece(mundo) -> None:
    id_ = crear(mundo, "Preventivo", f"Hola {m(2)}")
    mundo.textos.agregar_version(id_, {"texto": f"Hola {m(4)}"})

    assert uso(mundo) == {"macros": [{"n": 4, "mensajes": [mensaje(id_, "Preventivo")]}]}


def test_criterio_12_una_version_vigente_sin_macros_quita_la_anterior(mundo) -> None:
    id_ = crear(mundo, "Preventivo", f"Hola {m(2)}")
    mundo.textos.agregar_version(id_, {"texto": "Hola"})

    assert uso(mundo) == {"macros": []}


# --- Criterio 13: una macro repetida en el mensaje cuenta una vez ---------------------------------


def test_criterio_13_un_mensaje_que_repite_una_macro_aparece_una_sola_vez(mundo) -> None:
    id_ = crear(mundo, "Preventivo", f"Hola {m(2)}, tu {m(2)} vence")

    assert uso(mundo) == {"macros": [{"n": 2, "mensajes": [mensaje(id_, "Preventivo")]}]}


# --- Criterio 14: el orden ------------------------------------------------------------------------


def test_criterio_14_macros_de_menor_a_mayor_y_mensajes_como_los_lista_el_servicio(mundo) -> None:
    crear(mundo, "Zeta", f"{m(5)} {m(1)}")
    crear(mundo, "Alfa", m(1))
    crear(mundo, "Beta", m(5))

    cuerpo = uso(mundo)

    assert [entrada["n"] for entrada in cuerpo["macros"]] == [1, 5]
    listado = [
        resumen.nombre
        for resumen in mundo.textos.listar(CLAVE_CONTEXTO_MENSAJE, incluir_deshabilitados=True)
    ]
    assert listado == ["Alfa", "Beta", "Zeta"], "el orden del servicio, que es el que usa el GET"
    assert [x["nombre"] for x in cuerpo["macros"][0]["mensajes"]] == ["Alfa", "Zeta"]
    assert [x["nombre"] for x in cuerpo["macros"][1]["mensajes"]] == ["Beta", "Zeta"]


# --- Criterio 15: vacio y otros contextos ---------------------------------------------------------


def test_criterio_15_sin_mensajes_el_uso_es_una_lista_vacia(mundo) -> None:
    assert uso(mundo) == {"macros": []}


def test_criterio_15_los_textos_de_otros_contextos_no_cuentan(mundo) -> None:
    mundo.repo.crear(CONTEXTO_AJENO, "Ajeno", {"texto": m(1)})

    assert uso(mundo) == {"macros": []}


# --- Criterio 16: el contrato ---------------------------------------------------------------------


def test_criterio_16_el_contrato_declara_el_get_y_sus_tres_modelos() -> None:
    esquema = contrato.generar()
    respuesta = esquema["paths"][RUTA]["get"]["responses"]["200"]["content"]["application/json"]
    esquemas = esquema["components"]["schemas"]

    assert respuesta["schema"] == {"$ref": "#/components/schemas/UsoMacrosWhatsmktRespuesta"}
    nombres = {n for n in esquemas if "UsoMacro" in n}
    assert nombres == {
        "UsoMacrosWhatsmktRespuesta",
        "UsoMacroWhatsmktRespuesta",
        "MensajeUsoMacroWhatsmktRespuesta",
    }, "nombres unicos, sin sufijos de colision"
    propiedades = {n: set(esquemas[n]["properties"]) for n in nombres}
    assert propiedades == {
        "UsoMacrosWhatsmktRespuesta": {"macros"},
        "UsoMacroWhatsmktRespuesta": {"n", "mensajes"},
        "MensajeUsoMacroWhatsmktRespuesta": {"id", "nombre", "deshabilitado"},
    }


def test_criterio_16_el_contrato_versionado_tiene_el_get() -> None:
    versionado = contrato.leer()

    assert versionado is not None, f"Falta {contrato.RUTA_CONTRATO}: {contrato.COMANDO_REGENERAR}"
    assert RUTA in versionado["paths"], "contratos/openapi.json no se regenero con el GET nuevo"
