"""Aceptacion de T-WM-B11 (fase 1): el contexto del editor y el tope en la campana.

Criterio 18 (el contexto `whatsmkt.mensaje` con funciones, las variables de la cartera y el
enlace de WhatsApp, sin `clave_alcance`) en el constructor `ConstructorContextoMensaje`, con la
definicion en memoria. Criterio 19 (un mensaje con 6 macros distintas da `demasiadas_macros` en la
previsualización, y con 5 no) por `POST /whatsmkt/campanas/previsualizacion`, con los dobles de la
previa. Y que `crear` rechace esa campana (la misma regla de la previa), con los dobles de
`test_whatsmkt_crear.py`. Datos sinteticos (telefonos 900000xxx).
"""

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.api.whatsmkt_campanas import obtener_servicio_previa_whatsmkt
from app.core.entities.texto_enriquecido import NodoVariable
from app.core.entities.whatsmkt import CodigoWhatsmkt, ConfiguracionWhatsmkt
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.mapeo_campos.serializacion import definicion_a_dict
from app.core.services.plataformas.whatsmkt.contexto_texto import (
    VARIABLE_WHATSAPP,
    ConstructorContextoMensaje,
    nombre_de_macro,
)
from app.core.services.plataformas.whatsmkt.previa import MensajePedido
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    MOMENTO,
    RepositorioWhatsmktFalso,
    TextosFalsos,
    servicio_de_previa,
)
from tests.definiciones_memoria import RepositorioEnMemoria
from tests.test_whatsmkt_contacto_servicios_aceptacion import RepositorioContactoEnMemoria
from tests.test_whatsmkt_contactos import definicion as definicion_de_contactos
from tests.test_whatsmkt_contactos import producto
from tests.test_whatsmkt_crear import entorno as entorno_de_crear
from tests.test_whatsmkt_crear import pedido as pedido_de_crear
from tests.test_whatsmkt_crear import problemas_de as problemas_de_crear
from tests.test_whatsmkt_macros_aceptacion import columna_de_macro, columna_numero, definicion

RUTA = "/whatsmkt/campanas/previsualizacion"
MACROS_PERMITIDAS = 5
MACROS_DE_MAS = 6


# --- Criterio 18: el contexto del editor -------------------------------------------------------


class _ConfiguracionFalsa:
    def __init__(self, definicion_defecto_id: int | None) -> None:
        self.configuracion = replace(
            ConfiguracionWhatsmkt(actualizado_en=MOMENTO),
            definicion_defecto_id=definicion_defecto_id,
        )

    def obtener_configuracion(self):
        return self.configuracion


def _constructor(definicion_defecto_id: int | None, defs: RepositorioEnMemoria):
    return ConstructorContextoMensaje(_ConfiguracionFalsa(definicion_defecto_id), defs)


def _con_definicion_por_defecto() -> tuple[int, RepositorioEnMemoria]:
    defs = RepositorioEnMemoria()
    base = definicion(
        columna_numero(),
        columna_de_macro(1, NodoVariable("titular", (), False)),
        columna_de_macro(2, NodoVariable("telefono", (), False)),
    )
    guardada = defs.crear(
        "Contactos WhatsMKT", definicion_a_dict(base, con_nombre=False), "whatsmkt"
    )
    return guardada.id, defs


def test_criterio_18_con_definicion_admite_funciones_y_ofrece_macros_cartera_y_whatsapp() -> None:
    definicion_id, defs = _con_definicion_por_defecto()

    contexto = _constructor(definicion_id, defs)()

    nombres = {variable.nombre for variable in contexto.variables}
    cartera = {variable.nombre for variable in contexto_cartera(CatalogoCartera()).variables}
    assert contexto.admite_funciones is True
    assert nombre_de_macro(1) in nombres and nombre_de_macro(2) in nombres, "sus macros"
    assert cartera <= nombres, "las variables de la cartera, las mismas del contexto cartera"
    assert VARIABLE_WHATSAPP in nombres, "el enlace de WhatsApp"


def test_criterio_18_sin_definicion_solo_ofrece_el_enlace_de_whatsapp() -> None:
    _, defs = _con_definicion_por_defecto()

    contexto = _constructor(None, defs)()

    assert {variable.nombre for variable in contexto.variables} == {VARIABLE_WHATSAPP}
    assert contexto.admite_funciones is True


@pytest.mark.parametrize("definicion_id", [None, DEFINICION_ID])
def test_criterio_18_el_contexto_no_lleva_clave_de_alcance(definicion_id) -> None:
    _, defs = _con_definicion_por_defecto()

    assert _constructor(definicion_id, defs)().clave_alcance is None


# --- Criterio 19: el tope de macros en la previsualizacion de la campana ----------------------


@pytest.fixture
def cliente():
    # El WhatsApp de contacto es el compartido (T-WM-B17): no va en la configuracion.
    estado = {
        "productos": [],
        "textos": TextosFalsos(),
        "whatsmkt": RepositorioWhatsmktFalso(
            configuracion=ConfiguracionWhatsmkt(actualizado_en=MOMENTO)
        ),
        "contacto": RepositorioContactoEnMemoria("900000123"),
    }
    app.dependency_overrides[obtener_servicio_previa_whatsmkt] = lambda: servicio_de_previa(
        estado["productos"],
        definicion_de_contactos(),
        textos=estado["textos"],
        whatsmkt=estado["whatsmkt"],
        contacto=estado["contacto"],
    )
    try:
        yield TestClient(app), estado
    finally:
        app.dependency_overrides.clear()


def _pedir(cliente, productos, texto_id=10):
    client, estado = cliente
    estado["productos"] = productos
    cuerpo = {
        "fecha_corte": "2026-11-02",
        "fecha_envio": "2026-11-02",
        "cantidad": 1000,
        "definicion": {"id": DEFINICION_ID},
        "modo": "global",
        "mensaje": {"texto_guardado_id": texto_id},
    }
    return client.post(RUTA, json=cuerpo)


def _texto_con_macros(cantidad: int) -> str:
    return " ".join(f"[$MACRO{n}$]" for n in range(1, cantidad + 1))


def test_criterio_19_seis_macros_distintas_dan_demasiadas_macros_en_la_previsualizacion(
    cliente,
) -> None:
    _, estado = cliente
    estado["textos"].agregar(10, _texto_con_macros(MACROS_DE_MAS))

    respuesta = _pedir(cliente, [producto(1)])

    tope = [p for p in respuesta.json()["problemas"] if p["codigo"] == "demasiadas_macros"]
    [problema] = tope
    assert problema["parametros"] == {"n": MACROS_DE_MAS, "maximo": MACROS_PERMITIDAS}
    assert "segmento" in problema, "el problema lleva su segmento"


def test_criterio_19_cinco_macros_distintas_no_dan_el_problema(cliente) -> None:
    _, estado = cliente
    estado["textos"].agregar(10, _texto_con_macros(MACROS_PERMITIDAS))

    respuesta = _pedir(cliente, [producto(1)])

    assert not [p for p in respuesta.json()["problemas"] if p["codigo"] == "demasiadas_macros"]


def test_criterio_19_crear_una_campana_con_seis_macros_se_rechaza_y_no_crea_nada() -> None:
    # Los dobles de `test_whatsmkt_crear.py`: su mensaje 10 tiene dos macros; el 12 tiene seis.
    e = entorno_de_crear()
    e.textos.agregar(12, _texto_con_macros(MACROS_DE_MAS))

    codigos = problemas_de_crear(e, pedido_de_crear(mensaje=MensajePedido(12)))

    assert CodigoWhatsmkt.DEMASIADAS_MACROS in codigos
    assert e.campanas.lotes == [], "la creacion se rechaza y no queda ningun lote"
