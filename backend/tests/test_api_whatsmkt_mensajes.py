"""La API del resumen y el guardado conjunto del mensaje de WhatsMKT (T-WM-B11; RF-WM-46 a 49).

`TestClient` sobre el servicio real con repositorios en memoria
(`tests/ayudas/guardado_whatsmkt.py`), sustituyendo la dependencia. Datos sinteticos.
"""

from dataclasses import replace

import pytest
from fastapi.testclient import TestClient

from app.api.whatsmkt_mensajes import obtener_servicio_guardado_de_mensaje
from app.core.entities.textos_guardados import TextoDeshabilitado
from app.main import app
from tests.ayudas.guardado_whatsmkt import Entorno, expresion, texto, variable

RESUMEN = "/whatsmkt/mensajes/resumen-guardado"
NUEVO = "/whatsmkt/mensajes/guardar-con-columnas"
AGENCIA = variable("agencia")


@pytest.fixture
def entorno():
    e = Entorno()
    app.dependency_overrides[obtener_servicio_guardado_de_mensaje] = lambda: e.guardado
    try:
        yield e
    finally:
        app.dependency_overrides.pop(obtener_servicio_guardado_de_mensaje, None)


@pytest.fixture
def cliente(entorno) -> TestClient:
    return TestClient(app)


def cuerpo(*nodos, **resto) -> dict:
    return {"expresion": expresion(*nodos), **resto}


def de_guardado(entorno, *nodos, **resto) -> dict:
    return cuerpo(
        *nodos,
        definicion_id=entorno.definicion.id,
        version_base=entorno.definicion.version,
        **resto,
    )


# --- El resumen -------------------------------------------------------------------------------


def test_el_resumen_trae_el_texto_las_versiones_y_las_columnas(cliente, entorno) -> None:
    mensaje = entorno.crear_mensaje()

    respuesta = cliente.post(
        RESUMEN,
        json=cuerpo(
            texto("Debes en "), AGENCIA, texto(" a "), variable("titular"),
            texto_id=mensaje, etiquetas={"1": "Agencia"},
        ),
    )  # fmt: skip

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json() == {
        "texto": "Debes en [$MACRO3$] a [$MACRO1$]",
        "mensaje": {"id": mensaje, "nombre": "Preventivo", "version_actual": 1, "version_nueva": 2},
        "definicion": {
            "id": 1,
            "nombre": "Contactos WhatsMKT",
            "version_actual": 1,
            "version_nueva": 2,
        },
        "nuevas": [{"macro": 3, "columna": 4, "etiqueta": "Agencia"}],
        "reusadas": [{"macro": 1, "columna": 2, "etiqueta": "Nombres del titular"}],
    }
    assert entorno.definicion.version == 1  # no escribio nada


def test_el_resumen_de_un_mensaje_nuevo_y_sin_columnas_nuevas(cliente) -> None:
    respuesta = cliente.post(RESUMEN, json=cuerpo(variable("titular"), nombre="Tramo 1"))

    cuerpo_ = respuesta.json()
    assert cuerpo_["mensaje"] == {
        "id": None,
        "nombre": "Tramo 1",
        "version_actual": None,
        "version_nueva": 1,
    }
    assert cuerpo_["definicion"]["version_nueva"] is None and cuerpo_["nuevas"] == []


def test_sin_definicion_por_defecto_la_definicion_es_nula() -> None:
    e = Entorno(con_definicion=False)
    app.dependency_overrides[obtener_servicio_guardado_de_mensaje] = lambda: e.guardado
    try:
        cliente = TestClient(app)
        sola = cliente.post(RESUMEN, json=cuerpo(texto("Hola "), variable("whatsapp"), nombre="X"))
        con_variable = cliente.post(RESUMEN, json=cuerpo(variable("titular"), nombre="X"))
    finally:
        app.dependency_overrides.pop(obtener_servicio_guardado_de_mensaje, None)

    assert sola.status_code == 200 and sola.json()["definicion"] is None
    assert con_variable.status_code == 400
    [problema] = con_variable.json()["problemas"]
    assert problema["codigo"] == "variable_desconocida"
    assert problema["ubicacion"] == {"nodo": 0, "funcion": None, "parametro": None}


@pytest.mark.parametrize(
    ("nodos", "codigo", "nodo"),
    [
        ([variable("titular", ("no_existe",))], "funcion_desconocida", 0),
        ([texto("a"), variable("titular", ("primeros", "x"))], "parametro_invalido", 1),
        ([variable("macro1", ("mayusculas",))], "funcion_no_admitida", 0),
        ([variable("whatsapp", ("mayusculas",))], "funcion_no_admitida", 0),
    ],
)
def test_una_expresion_que_no_vale_es_400_con_el_problema_en_su_nodo(
    cliente, nodos, codigo, nodo
) -> None:
    respuesta = cliente.post(RESUMEN, json=cuerpo(*nodos, nombre="X"))

    assert respuesta.status_code == 400
    assert respuesta.json()["codigo"] == "texto_guardado_invalido"
    [problema] = respuesta.json()["problemas"]
    assert (problema["codigo"], problema["ubicacion"]["nodo"], problema["campo"]) == (
        codigo,
        nodo,
        "contenido",
    )


@pytest.mark.parametrize("ruta", [RESUMEN, NUEVO])
def test_mas_de_cinco_macros_es_400_con_la_regla_del_contexto(cliente, entorno, ruta) -> None:
    nombres = ("agencia", "region", "moneda", "pagare", "documento_numero", "analista_actual")

    respuesta = cliente.post(
        ruta, json=de_guardado(entorno, *[variable(n) for n in nombres], nombre="X")
    )

    assert respuesta.status_code == 400
    [problema] = respuesta.json()["problemas"]
    assert problema["codigo"] == "regla_del_contexto"
    assert problema["codigo_contexto"] == "demasiadas_macros"
    assert problema["parametros"] == {"n": 6, "maximo": 5}


@pytest.mark.parametrize("etiqueta", ["", "   ", "x" * 121])
def test_una_etiqueta_vacia_de_espacios_o_de_121_caracteres_es_422(cliente, etiqueta) -> None:
    respuesta = cliente.post(RESUMEN, json=cuerpo(AGENCIA, nombre="X", etiquetas={"0": etiqueta}))

    assert respuesta.status_code == 422


def test_una_etiqueta_de_120_caracteres_llega_a_la_columna_nueva(cliente) -> None:
    etiqueta = "x" * 120

    respuesta = cliente.post(RESUMEN, json=cuerpo(AGENCIA, nombre="X", etiquetas={"0": etiqueta}))

    assert respuesta.status_code == 200
    assert respuesta.json()["nuevas"][0]["etiqueta"] == etiqueta


def test_un_cuerpo_mal_formado_es_422(cliente) -> None:
    assert cliente.post(RESUMEN, json={"nombre": "X"}).status_code == 422
    assert (
        cliente.post(RESUMEN, json={"expresion": {"nodos": [{"nombre": "x"}]}}).status_code == 422
    )


# --- El guardado ------------------------------------------------------------------------------


def test_guardar_una_version_escribe_la_definicion_y_el_mensaje(cliente, entorno) -> None:
    mensaje = entorno.crear_mensaje()
    pedido = de_guardado(entorno, texto("En "), AGENCIA, etiquetas={"1": "Agencia"})

    previo = cliente.post(RESUMEN, json={**pedido, "texto_id": mensaje})
    respuesta = cliente.post(f"/whatsmkt/mensajes/{mensaje}/guardar-con-columnas", json=pedido)

    assert respuesta.status_code == 200, respuesta.text
    assert respuesta.json() == previo.json()
    assert entorno.definicion.version == 2
    assert entorno.repo_textos.textos[mensaje].vigente.contenido == {"texto": "En [$MACRO3$]"}


def test_guardar_un_mensaje_nuevo_lo_crea_con_version_1(cliente, entorno) -> None:
    respuesta = cliente.post(NUEVO, json=de_guardado(entorno, AGENCIA, nombre="Tramo 1"))

    assert respuesta.status_code == 200, respuesta.text
    [creado] = entorno.repo_textos.textos.values()
    assert respuesta.json()["mensaje"] == {
        "id": creado.id,
        "nombre": "Tramo 1",
        "version_actual": None,
        "version_nueva": 1,
    }


@pytest.mark.parametrize("nombre", [None, "  "])
def test_un_mensaje_nuevo_sin_nombre_es_400_y_no_escribe(cliente, entorno, nombre) -> None:
    respuesta = cliente.post(NUEVO, json=de_guardado(entorno, AGENCIA, nombre=nombre))

    assert respuesta.status_code == 400
    assert respuesta.json()["problemas"][0]["campo"] == "nombre"
    assert entorno.definicion.version == 1 and entorno.repo_textos.textos == {}


def test_un_nombre_repetido_es_409_nombre_repetido_y_no_escribe(cliente, entorno) -> None:
    entorno.crear_mensaje("Preventivo")

    respuesta = cliente.post(NUEVO, json=de_guardado(entorno, AGENCIA, nombre="preventivo"))

    assert (respuesta.status_code, respuesta.json()["codigo"]) == (409, "nombre_repetido")
    assert entorno.definicion.version == 1


def test_un_texto_que_no_existe_es_404_y_no_escribe_la_definicion(cliente, entorno) -> None:
    respuesta = cliente.post(
        "/whatsmkt/mensajes/999/guardar-con-columnas", json=de_guardado(entorno, AGENCIA)
    )

    assert (respuesta.status_code, respuesta.json()["codigo"]) == (
        404,
        "texto_guardado_no_encontrado",
    )
    assert entorno.definicion.version == 1


def test_un_texto_deshabilitado_es_409_y_no_escribe_la_definicion(cliente, entorno) -> None:
    mensaje = entorno.crear_mensaje()
    entorno.textos.deshabilitar(mensaje)

    respuesta = cliente.post(
        f"/whatsmkt/mensajes/{mensaje}/guardar-con-columnas", json=de_guardado(entorno, AGENCIA)
    )

    assert (respuesta.status_code, respuesta.json()["codigo"]) == (
        409,
        "texto_guardado_deshabilitado",
    )
    assert entorno.definicion.version == 1


def test_con_otra_version_base_es_409_definicion_desactualizada_y_no_escribe(
    cliente, entorno
) -> None:
    pedido = de_guardado(entorno, AGENCIA, nombre="Primero")
    otro = de_guardado(entorno, variable("region"), nombre="Segundo")
    assert cliente.post(NUEVO, json=pedido).status_code == 200  # la definicion pasa a la v2

    respuesta = cliente.post(NUEVO, json=otro)

    assert respuesta.status_code == 409
    assert respuesta.json() == {
        "detail": respuesta.json()["detail"],
        "codigo": "definicion_desactualizada",
        "definicion_id": 1,
        "nombre": "Contactos WhatsMKT",
        "version": 2,
    }
    assert entorno.definicion.version == 2
    assert [t.nombre for t in entorno.repo_textos.textos.values()] == ["Primero"]


def test_sin_definicion_por_defecto_ahora_el_409_lleva_los_tres_datos_nulos(
    cliente, entorno
) -> None:
    pedido = de_guardado(entorno, AGENCIA, nombre="X")
    entorno.whatsmkt.configuracion = replace(
        entorno.whatsmkt.configuracion, definicion_defecto_id=None
    )

    respuesta = cliente.post(NUEVO, json=pedido)

    assert respuesta.status_code == 409
    cuerpo_ = respuesta.json()
    assert (cuerpo_["definicion_id"], cuerpo_["nombre"], cuerpo_["version"]) == (None, None, None)


def test_si_el_mensaje_falla_despues_de_la_definicion_la_respuesta_lo_dice(
    cliente, entorno, monkeypatch
) -> None:
    mensaje = entorno.crear_mensaje()
    pedido = de_guardado(entorno, AGENCIA, etiquetas={"0": "Agencia"})
    monkeypatch.setattr(
        entorno.textos,
        "agregar_version",
        lambda *_: (_ for _ in ()).throw(TextoDeshabilitado(mensaje)),
    )

    respuesta = cliente.post(f"/whatsmkt/mensajes/{mensaje}/guardar-con-columnas", json=pedido)

    # El error del mensaje, con su estado y su cuerpo de siempre, mas lo que quedo de la definicion.
    assert respuesta.status_code == 409
    assert respuesta.json()["codigo"] == "texto_guardado_deshabilitado"
    assert respuesta.json()["definicion_guardada"] == {
        "id": 1,
        "nombre": "Contactos WhatsMKT",
        "version": 2,
    }
    # Un resumen nuevo sobre esa version muestra la columna como existente.
    monkeypatch.undo()
    de_nuevo = cliente.post(RESUMEN, json=cuerpo(AGENCIA, texto_id=mensaje)).json()
    assert de_nuevo["nuevas"] == []
    assert [(c["macro"], c["etiqueta"]) for c in de_nuevo["reusadas"]] == [(3, "Agencia")]


def test_el_contrato_declara_los_esquemas_con_whatsmkt_en_el_nombre() -> None:
    esquemas = app.openapi()["components"]["schemas"]

    nuevos = {
        "PeticionGuardadoWhatsmkt",
        "GuardarMensajeWhatsmktEntrada",
        "ResumenGuardadoWhatsmktRespuesta",
        "DefinicionGuardadaWhatsmktRespuesta",
        "DetalleErrorGuardadoWhatsmkt",
        "DetalleErrorGuardadoConCodigoWhatsmkt",
    }
    assert nuevos <= set(esquemas)
    assert all("Whatsmkt" in nombre for nombre in nuevos)
