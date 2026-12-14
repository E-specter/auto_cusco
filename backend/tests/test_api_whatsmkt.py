"""Endpoints de configuracion y segmentos de WhatsMKT, sin base (T-WM-B1).

Sustituyen la dependencia del caso de uso por el servicio real sobre un repositorio en memoria:
se prueba la traduccion HTTP (parcial, 422 con codigo, forma de la respuesta), no la base.
"""

from dataclasses import replace
from datetime import UTC, datetime
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from app.api.whatsmkt import obtener_servicio_whatsmkt
from app.core.entities.whatsmkt import (
    SEGMENTOS_POR_DEFECTO,
    ConfiguracionWhatsmkt,
    DefinicionDefectoNoExiste,
)
from app.core.services.plataformas.whatsmkt.administracion import ConfiguracionWhatsmktService
from app.main import app

MOMENTO = datetime(2026, 11, 2, 12, 0, tzinfo=UTC)


class RepositorioWhatsmktFalso:
    def __init__(self) -> None:
        self.configuracion = ConfiguracionWhatsmkt(actualizado_en=MOMENTO)
        self.segmentos = list(SEGMENTOS_POR_DEFECTO)
        self.definiciones = {7}
        self.escrituras = 0

    def obtener_configuracion(self):
        return self.configuracion

    def guardar_configuracion(self, configuracion):
        id_ = configuracion.definicion_defecto_id
        if id_ is not None and id_ not in self.definiciones:
            raise DefinicionDefectoNoExiste(id_)
        self.escrituras += 1
        self.configuracion = replace(configuracion, actualizado_en=MOMENTO)
        return self.configuracion

    def listar_segmentos(self):
        return list(self.segmentos)

    def reemplazar_segmentos(self, segmentos):
        # Como el real: cambia el mensaje de los que vienen y devuelve los 6.
        self.escrituras += 1
        nuevos = {s.clave: s for s in segmentos}
        self.segmentos = [nuevos.get(s.clave, s) for s in self.segmentos]
        return list(self.segmentos)


class DefinicionesFalsas:
    """Las definiciones guardadas con su plataforma (RF-72): 7 es de WhatsMKT, 8 es libre y 9 es
    de otra plataforma."""

    def __init__(self) -> None:
        self.plataformas = {7: "whatsmkt", 8: None, 9: "mowa_mes"}

    def obtener(self, definicion_id):
        if definicion_id not in self.plataformas:
            return None
        return SimpleNamespace(
            nombre=f"Definicion {definicion_id}", plataforma=self.plataformas[definicion_id]
        )


class TextosFalsos:
    """Los textos guardados: el 10 es un mensaje de WhatsMKT y el 11, de otro contexto."""

    def __init__(self) -> None:
        self.contextos = {10: "whatsmkt.mensaje", 11: "otro.contexto", 12: "whatsmkt.mensaje"}

    def obtener(self, texto_id):
        if texto_id not in self.contextos:
            return None
        return SimpleNamespace(id=texto_id, contexto=self.contextos[texto_id])


@pytest.fixture
def cliente():
    repositorio = RepositorioWhatsmktFalso()
    app.dependency_overrides[obtener_servicio_whatsmkt] = lambda: ConfiguracionWhatsmktService(
        repositorio, DefinicionesFalsas(), TextosFalsos()
    )
    try:
        yield TestClient(app), repositorio
    finally:
        app.dependency_overrides.clear()


# --- GET /whatsmkt/configuracion ------------------------------------------------------------


def test_la_configuracion_se_lee_con_sus_valores_por_defecto(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/whatsmkt/configuracion")

    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "horario_1": {"inicio": "08:00", "fin": "14:00"},
        "horario_2": {"inicio": "14:00", "fin": "20:00"},
        "plantilla_nombre": "CUZCO_Vencida ({segmento}) whatsapp {fecha_corte}",
        "definicion_defecto_id": None,
        "tope_mensaje": 4096,
        "tope_video": 16_000_000,
        "tope_audio": 16_000_000,
        "tope_pdf": 16_000_000,
        "actualizado_en": "2026-11-02T12:00:00Z",
        "whatsapp_contacto": None,
        "variables_plantilla": ["fecha_corte", "segmento"],
    }


# --- PUT /whatsmkt/configuracion (parcial) --------------------------------------------------


def test_un_put_vacio_no_cambia_nada(cliente) -> None:
    client, repositorio = cliente
    antes = repositorio.configuracion

    respuesta = client.put("/whatsmkt/configuracion", json={})

    assert respuesta.status_code == 200
    assert repositorio.configuracion == antes


def test_un_campo_omitido_conserva_el_guardado_y_los_enviados_cambian(cliente) -> None:
    client, repositorio = cliente

    respuesta = client.put(
        "/whatsmkt/configuracion",
        json={
            "horario_1": {"inicio": "09:30", "fin": "13:00"},
            "tope_mensaje": 1000,
            "plantilla_nombre": "Cobranza {segmento} {fecha_corte}",
        },
    )

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["horario_1"] == {"inicio": "09:30", "fin": "13:00"}
    assert cuerpo["tope_mensaje"] == 1000
    assert cuerpo["plantilla_nombre"] == "Cobranza {segmento} {fecha_corte}"
    assert cuerpo["horario_2"] == {"inicio": "14:00", "fin": "20:00"}  # lo omitido se conserva
    assert cuerpo["tope_pdf"] == 16_000_000
    assert repositorio.escrituras == 1


def test_la_plantilla_vacia_vuelve_la_de_por_defecto(cliente) -> None:
    client, _ = cliente
    client.put("/whatsmkt/configuracion", json={"plantilla_nombre": "otra"})

    respuesta = client.put("/whatsmkt/configuracion", json={"plantilla_nombre": " "})

    assert (
        respuesta.json()["plantilla_nombre"] == "CUZCO_Vencida ({segmento}) whatsapp {fecha_corte}"
    )


@pytest.mark.parametrize(
    "campo",
    [
        "horario_1",
        "horario_2",
        "plantilla_nombre",
        "tope_mensaje",
        "tope_video",
        "tope_audio",
        "tope_pdf",
    ],
)
def test_un_null_en_un_campo_que_no_admite_vacio_responde_422_sin_guardar(
    cliente, campo: str
) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/configuracion", json={campo: None})

    assert respuesta.status_code == 422
    assert repositorio.escrituras == 0


def test_la_definicion_por_defecto_se_elige_y_se_quita_con_null(cliente) -> None:
    client, _ = cliente

    elegida = client.put("/whatsmkt/configuracion", json={"definicion_defecto_id": 7})
    quitada = client.put("/whatsmkt/configuracion", json={"definicion_defecto_id": None})

    assert elegida.json()["definicion_defecto_id"] == 7
    assert quitada.json()["definicion_defecto_id"] is None


@pytest.mark.parametrize("definicion_id", [8, 9])
def test_una_definicion_que_no_es_de_whatsmkt_responde_422_con_su_codigo_sin_guardar(
    cliente, definicion_id: int
) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/configuracion", json={"definicion_defecto_id": definicion_id})

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "definicion_no_whatsmkt"
    assert isinstance(respuesta.json()["detail"], str)
    assert repositorio.escrituras == 0
    assert repositorio.configuracion.definicion_defecto_id is None


def test_la_definicion_de_whatsmkt_se_acepta_y_un_put_posterior_la_conserva(cliente) -> None:
    client, _ = cliente
    client.put("/whatsmkt/configuracion", json={"definicion_defecto_id": 7})

    otro = client.put("/whatsmkt/configuracion", json={"tope_mensaje": 100})

    assert otro.status_code == 200
    assert otro.json()["definicion_defecto_id"] == 7


def test_una_definicion_que_no_existe_responde_404_sin_guardar(cliente) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/configuracion", json={"definicion_defecto_id": 99})

    assert respuesta.status_code == 404
    assert isinstance(respuesta.json()["detail"], str)
    assert repositorio.escrituras == 0


PARAMETROS_NULOS = {"horarios": None, "variable": None, "peso": None, "maximo": None}
PARAMETROS_NULOS |= {"tipo": None, "ancho": None, "alto": None}


@pytest.mark.parametrize(
    ("cuerpo", "codigo", "parametros"),
    [
        (
            {"horario_1": {"inicio": "14:00", "fin": "08:00"}},
            "horario_invalido",
            {"horarios": ["horario_1"]},
        ),
        (
            {"horario_2": {"inicio": "10:00", "fin": "10:00"}},
            "horario_invalido",
            {"horarios": ["horario_2"]},
        ),
        (
            {
                "horario_1": {"inicio": "09:00", "fin": "08:00"},
                "horario_2": {"inicio": "21:00", "fin": "20:00"},
            },
            "horario_invalido",
            {"horarios": ["horario_1", "horario_2"]},
        ),
        (
            {"plantilla_nombre": "{segmento} {horario}"},
            "variable_inexistente",
            {"variable": "{horario}"},
        ),
        ({"plantilla_nombre": "{segmento"}, "variable_inexistente", {"variable": "{segmento"}),
    ],
)
def test_una_regla_rota_responde_422_con_su_codigo_y_parametros_sin_guardar(
    cliente, cuerpo: dict, codigo: str, parametros: dict
) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/configuracion", json=cuerpo)

    assert respuesta.status_code == 422
    cuerpo_error = respuesta.json()
    assert cuerpo_error["codigo"] == codigo
    assert isinstance(cuerpo_error["detail"], str)
    assert {k: v for k, v in cuerpo_error.items() if k not in ("detail", "codigo")} == {
        **PARAMETROS_NULOS,
        **parametros,
    }  # los parametros siempre viajan, nulos si el codigo no los usa
    assert repositorio.escrituras == 0


@pytest.mark.parametrize("campo", ["tope_mensaje", "tope_video", "tope_audio", "tope_pdf"])
@pytest.mark.parametrize("valor", [0, -1])
def test_un_tope_menor_o_igual_a_cero_responde_el_422_generico_sin_codigo(
    cliente, campo: str, valor: int
) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/configuracion", json={campo: valor})

    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], list)
    assert repositorio.escrituras == 0


@pytest.mark.parametrize("hora", ["8:00", "24:00", "08:60", "08:00:00", "ocho", ""])
def test_una_hora_que_no_es_hh_mm_responde_el_422_de_validacion(cliente, hora: str) -> None:
    client, _ = cliente

    respuesta = client.put(
        "/whatsmkt/configuracion", json={"horario_1": {"inicio": hora, "fin": "14:00"}}
    )

    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], list)  # la validacion de FastAPI, sin codigo


# --- GET y PUT /whatsmkt/segmentos ------------------------------------------------------------

LOS_SEIS = [
    ("preventiva", "Preventiva", None, 0),
    ("1_a_8", "1 a 8 días", 1, 8),
    ("9_a_30", "9 a 30 días", 9, 30),
    ("31_a_60", "31 a 60 días", 31, 60),
    ("61_a_90", "61 a 90 días", 61, 90),
    ("91_a_120", "91 a 120 días", 91, 120),
]


def _mensajes(respuesta) -> list[int | None]:
    return [s["texto_guardado_id"] for s in respuesta.json()]


def test_los_segmentos_son_los_seis_rangos_de_cartera_en_orden_y_sin_orden(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/whatsmkt/segmentos")

    assert respuesta.status_code == 200
    assert respuesta.json() == [
        {"clave": c, "etiqueta": e, "desde": d, "hasta": h, "texto_guardado_id": None}
        for c, e, d, h in LOS_SEIS
    ]


def test_el_put_cambia_solo_el_mensaje_de_los_que_vienen_y_devuelve_los_seis(cliente) -> None:
    client, repositorio = cliente

    respuesta = client.put(
        "/whatsmkt/segmentos", json=[{"clave": "31_a_60", "texto_guardado_id": 12}]
    )

    assert respuesta.status_code == 200
    assert _mensajes(respuesta) == [None, None, None, 12, None, None]
    assert [(s["clave"], s["desde"], s["hasta"]) for s in respuesta.json()] == [
        (c, d, h) for c, _, d, h in LOS_SEIS
    ]
    assert [s.texto_guardado_id for s in repositorio.segmentos] == [
        None,
        None,
        None,
        12,
        None,
        None,
    ]
    assert client.get("/whatsmkt/segmentos").json() == respuesta.json()


def test_una_entrada_con_etiqueta_desde_o_hasta_no_cambia_ningun_limite(cliente) -> None:
    client, _ = cliente

    respuesta = client.put(
        "/whatsmkt/segmentos",
        json=[
            {"clave": "1_a_8", "etiqueta": "Otra", "desde": 3, "hasta": 10, "texto_guardado_id": 10}
        ],
    )

    assert respuesta.status_code == 200
    assert [(s["clave"], s["etiqueta"], s["desde"], s["hasta"]) for s in respuesta.json()] == [
        (c, e, d, h) for c, e, d, h in LOS_SEIS
    ]


@pytest.mark.parametrize(
    "cuerpo",
    [
        [],
        [{"clave": "tramo_2", "texto_guardado_id": 10}],  # una clave de antes de T-WM-F11
        [{"clave": "otra", "texto_guardado_id": 10}],
        [{"clave": "1_a_8", "texto_guardado_id": 10}, {"clave": "1_a_8", "texto_guardado_id": 12}],
        [{"texto_guardado_id": 10}],
        {"segmentos": []},
    ],
)
def test_un_cuerpo_que_no_es_valido_responde_el_422_generico_y_no_cambia_nada(
    cliente, cuerpo
) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/segmentos", json=cuerpo)

    assert respuesta.status_code == 422
    assert isinstance(respuesta.json()["detail"], list)  # validacion de FastAPI, sin codigo
    assert repositorio.segmentos == list(SEGMENTOS_POR_DEFECTO)
    assert repositorio.escrituras == 0


def test_el_contrato_declara_el_422_con_codigo_en_el_put_de_la_configuracion() -> None:
    esquemas = app.openapi()
    ref = esquemas["paths"]["/whatsmkt/configuracion"]["put"]["responses"]["422"]["content"]
    assert ref["application/json"]["schema"]["$ref"].endswith("/ErrorWhatsmktRespuesta")
    error = esquemas["components"]["schemas"]["ErrorWhatsmktRespuesta"]
    assert set(error["required"]) == {"detail", "codigo", *PARAMETROS_NULOS}


# --- whatsapp_contacto (DU-WM-11) -------------------------------------------------------------


def test_el_whatsapp_de_contacto_se_guarda_se_conserva_y_se_borra_con_null(cliente) -> None:
    client, _ = cliente

    guardado = client.put("/whatsmkt/configuracion", json={"whatsapp_contacto": "900000123"})
    conservado = client.put("/whatsmkt/configuracion", json={"tope_mensaje": 100})
    borrado = client.put("/whatsmkt/configuracion", json={"whatsapp_contacto": None})

    assert guardado.json()["whatsapp_contacto"] == "900000123"
    assert conservado.json()["whatsapp_contacto"] == "900000123"
    assert borrado.json()["whatsapp_contacto"] is None


def test_un_whatsapp_en_blanco_queda_sin_numero_y_se_recorta(cliente) -> None:
    client, _ = cliente

    en_blanco = client.put("/whatsmkt/configuracion", json={"whatsapp_contacto": "   "})
    recortado = client.put("/whatsmkt/configuracion", json={"whatsapp_contacto": " 900000123 "})

    assert en_blanco.json()["whatsapp_contacto"] is None
    assert recortado.json()["whatsapp_contacto"] == "900000123"


@pytest.mark.parametrize("numero", ["812345678", "90000012", "9000001234", "abc", "9000 00123"])
def test_un_whatsapp_mal_escrito_responde_422_con_su_codigo_sin_guardar(cliente, numero) -> None:
    client, repositorio = cliente

    respuesta = client.put("/whatsmkt/configuracion", json={"whatsapp_contacto": numero})

    assert respuesta.status_code == 422
    assert respuesta.json()["codigo"] == "whatsapp_invalido"
    assert repositorio.escrituras == 0


# --- texto_guardado_id de los segmentos (RF-WM-19) --------------------------------------------


def test_el_texto_de_cada_segmento_se_elige_se_conserva_y_se_quita(cliente) -> None:
    client, _ = cliente
    con_texto = [
        {"clave": "preventiva", "texto_guardado_id": 10},
        {"clave": "1_a_8", "texto_guardado_id": 12},
    ]

    elegidos = client.put("/whatsmkt/segmentos", json=con_texto)
    sin_decir = client.put("/whatsmkt/segmentos", json=[{"clave": "preventiva"}])  # se conserva
    quitado = client.put(
        "/whatsmkt/segmentos", json=[{"clave": "preventiva", "texto_guardado_id": None}]
    )

    assert _mensajes(elegidos) == [10, 12, None, None, None, None]
    assert _mensajes(sin_decir) == [10, 12, None, None, None, None]
    assert _mensajes(quitado) == [None, 12, None, None, None, None]
    assert _mensajes(client.get("/whatsmkt/segmentos")) == [None, 12, None, None, None, None]


@pytest.mark.parametrize("texto_id", [11, 99])
def test_un_texto_que_no_existe_o_es_de_otro_contexto_responde_el_422_de_validacion(
    cliente, texto_id
) -> None:
    client, repositorio = cliente

    respuesta = client.put(
        "/whatsmkt/segmentos", json=[{"clave": "1_a_8", "texto_guardado_id": texto_id}]
    )

    assert respuesta.status_code == 422
    [error] = respuesta.json()["detail"]
    assert error["loc"][-1] == "texto_guardado_id"
    assert repositorio.segmentos == list(SEGMENTOS_POR_DEFECTO)
