"""Criterios 1 a 8 de T-MM-B19: la API de MOWA MES usa el WhatsApp de contacto compartido.

`TestClient` sobre la API real. Los servicios de MOWA MES, de campanas y de contacto (el que expone
`PUT /contacto`) se sustituyen por los dobles de `test_mowa_mes_contacto_servicios_aceptacion.py`.
El escritor de archivos es el real: los mensajes se leen del `.xlsx` que descarga la API.

Datos sinteticos: telefonos 900000xxx.
"""

import io
from types import SimpleNamespace

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.adapters.output.plataformas.mowa_mes.archivo_carga import escribir_archivo_carga
from app.api.contacto import obtener_servicio_contacto
from app.api.mowa_mes import obtener_servicio_mowa_mes
from app.api.mowa_mes_campanas import obtener_servicio_campanas
from app.core.services.contacto.servicio import ContactoService
from app.core.services.plataformas.mowa_mes.campana import CampanasMowaMesService
from app.core.services.plataformas.mowa_mes.configuracion import ConfiguracionMowaMesService
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.core.services.texto_enriquecido.serializacion import expresion_a_dict
from app.main import app
from tests.test_mowa_mes_contacto_servicios_aceptacion import (
    COMPARTIDO,
    ENLACE,
    MOMENTO,
    NUEVO,
    OTRO,
    PEDIDO,
    PRODUCTOS,
    RepositorioCampanasEnMemoria,
    RepositorioCarteraEnMemoria,
    RepositorioContactoEnMemoria,
    RepositorioMowaMesEnMemoria,
    RepositorioSupervisionEnMemoria,
    expresiones_con_enlace,
)

CUERPO_CAMPANA = {
    "fecha_corte": "2026-09-10",
    "cantidad": 100,
    "programacion": "hora_determinada",
    "envios": ["2026-09-14T09:00:00"],
}
PREVIA_CAMPANA = "/mowa-mes/campanas/previsualizacion"
CREAR_CAMPANA = "/mowa-mes/campanas"
PREVIA_SPEECH = "/mowa-mes/speech/previsualizacion"
CUERPO_SPEECH = {
    "expresiones": [
        {"segmento": e.segmento.value, "expresion": expresion_a_dict(e.expresion)}
        for e in expresiones_con_enlace()
    ]
}
SEGMENTOS = 6


@pytest.fixture
def entorno():
    mowa = RepositorioMowaMesEnMemoria()
    contacto = RepositorioContactoEnMemoria(COMPARTIDO)
    campanas = RepositorioCampanasEnMemoria()
    servicio_campanas = CampanasMowaMesService(
        ConsultaCarteraService(RepositorioCarteraEnMemoria(PRODUCTOS)),
        mowa,
        contacto,
        RepositorioSupervisionEnMemoria(),
        campanas,
        escribir_archivo_carga,  # el real, el mismo que cablea la API
        reloj=lambda: MOMENTO,
    )
    app.dependency_overrides[obtener_servicio_mowa_mes] = lambda: ConfiguracionMowaMesService(
        mowa, contacto
    )
    app.dependency_overrides[obtener_servicio_campanas] = lambda: servicio_campanas
    app.dependency_overrides[obtener_servicio_contacto] = lambda: ContactoService(contacto)
    try:
        yield SimpleNamespace(cliente=TestClient(app), contacto=contacto, campanas=campanas)
    finally:
        app.dependency_overrides.clear()


def _filas_xlsx(contenido: bytes) -> list[tuple]:
    """Las filas del archivo de carga, cabecera incluida. Se comparan filas y no bytes: openpyxl
    pone la fecha de creacion en cada archivo que escribe."""
    hoja = openpyxl.load_workbook(io.BytesIO(contenido))["Hoja1"]
    return [tuple(fila) for fila in hoja.iter_rows(values_only=True)]


def _mensajes(contenido: bytes) -> list[str]:
    """La columna `mensaje` del archivo de carga, sin la cabecera."""
    return [fila[1] for fila in _filas_xlsx(contenido)[1:]]


def _enlace(numero: str) -> str:
    return f"{ENLACE}{numero}"


# --- Criterio 1: la configuracion no trae el WhatsApp ---


def test_la_configuracion_no_trae_whatsapp_contacto_y_el_resto_sigue(entorno) -> None:
    respuesta = entorno.cliente.get("/mowa-mes/configuracion")

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert "whatsapp_contacto" not in cuerpo
    assert set(cuerpo) == {
        "limite_mensual",
        "actualizado_en",
        "registros_por_archivo",
        "bytes_por_archivo",
        "tarifa_sms",
        "plantilla_nombre_archivo",
        "variables_plantilla",
    }
    assert cuerpo["limite_mensual"] == 2_500_000
    assert cuerpo["registros_por_archivo"] == 50_000
    assert cuerpo["bytes_por_archivo"] == 2_000_000


# --- Criterio 2: el PUT ignora el campo y no toca el compartido ---


@pytest.mark.parametrize(
    "enviado",
    [
        pytest.param("800000000", id="ocho_digitos_invalido"),
        pytest.param("900000777", id="valido"),
        pytest.param("", id="vacio"),
        pytest.param(None, id="null"),
    ],
)
def test_el_put_de_la_configuracion_ignora_whatsapp_contacto(entorno, enviado) -> None:
    respuesta = entorno.cliente.put(
        "/mowa-mes/configuracion",
        json={"limite_mensual": 2_500_000, "whatsapp_contacto": enviado},
    )

    assert respuesta.status_code == 200
    assert "whatsapp_contacto" not in respuesta.json()
    assert entorno.contacto.obtener_whatsapp() == COMPARTIDO


# --- Criterio 3: la previsualizacion del speech ---


def test_la_previsualizacion_del_speech_sin_whatsapp_usa_el_compartido(entorno) -> None:
    respuesta = entorno.cliente.post(PREVIA_SPEECH, json=CUERPO_SPEECH)

    assert respuesta.status_code == 200
    cuerpo = respuesta.json()
    assert cuerpo["whatsapp"] == COMPARTIDO
    assert len(cuerpo["segmentos"]) == SEGMENTOS
    assert all(s["usa_whatsapp"] and not s["falta_whatsapp"] for s in cuerpo["segmentos"])
    assert all(s["ejemplo"] == f"Caja Cusco: {_enlace(COMPARTIDO)}" for s in cuerpo["segmentos"])


def test_la_previsualizacion_del_speech_con_whatsapp_usa_ese(entorno) -> None:
    respuesta = entorno.cliente.post(PREVIA_SPEECH, json={**CUERPO_SPEECH, "whatsapp": PEDIDO})

    cuerpo = respuesta.json()
    assert cuerpo["whatsapp"] == PEDIDO
    assert all(s["ejemplo"] == f"Caja Cusco: {_enlace(PEDIDO)}" for s in cuerpo["segmentos"])


def test_sin_ninguno_de_los_dos_los_segmentos_con_enlace_salen_con_falta_whatsapp(entorno) -> None:
    entorno.cliente.put("/contacto", json={"whatsapp": None})

    cuerpo = entorno.cliente.post(PREVIA_SPEECH, json=CUERPO_SPEECH).json()

    assert cuerpo["whatsapp"] is None
    assert all(s["falta_whatsapp"] and s["ejemplo"] is None for s in cuerpo["segmentos"])


# --- Criterio 4: el cambio del compartido llega a la siguiente previsualizacion ---


def test_al_cambiar_el_compartido_la_siguiente_previsualizacion_usa_el_nuevo(entorno) -> None:
    assert entorno.cliente.put("/contacto", json={"whatsapp": NUEVO}).status_code == 200

    cuerpo = entorno.cliente.post(PREVIA_SPEECH, json=CUERPO_SPEECH).json()

    assert cuerpo["whatsapp"] == NUEVO
    assert all(s["ejemplo"] == f"Caja Cusco: {_enlace(NUEVO)}" for s in cuerpo["segmentos"])


# --- Criterio 5: la campana sin whatsapp usa el compartido en mensajes y en lo guardado ---


def test_la_campana_sin_whatsapp_usa_el_compartido_en_mensajes_y_en_lo_guardado(entorno) -> None:
    cliente = entorno.cliente
    previa = cliente.post(PREVIA_CAMPANA, json=CUERPO_CAMPANA).json()

    creada = cliente.post(
        CREAR_CAMPANA, json={**CUERPO_CAMPANA, "speech_huella": previa["speech"]["huella"]}
    )

    assert previa["whatsapp"] == COMPARTIDO
    assert previa["errores"] == []
    assert creada.status_code == 201, creada.text
    assert creada.json()["whatsapp"] == COMPARTIDO
    archivo = cliente.get(f"/mowa-mes/campanas/{creada.json()['id']}/archivos/1")
    # Las filas de supervision no llevan enlace: se miran las que si.
    con_enlace = [m for m in _mensajes(archivo.content) if "wa.me/" in m]
    assert con_enlace
    assert all(mensaje.endswith(_enlace(COMPARTIDO)) for mensaje in con_enlace)


# --- Criterio 6: con whatsapp en la peticion, la campana usa ese y el compartido no cambia ---


def test_con_whatsapp_en_la_peticion_la_campana_usa_ese_y_el_compartido_no_cambia(entorno) -> None:
    cliente = entorno.cliente
    previa = cliente.post(PREVIA_CAMPANA, json={**CUERPO_CAMPANA, "whatsapp": PEDIDO}).json()

    creada = cliente.post(
        CREAR_CAMPANA,
        json={**CUERPO_CAMPANA, "whatsapp": PEDIDO, "speech_huella": previa["speech"]["huella"]},
    )

    assert previa["whatsapp"] == PEDIDO
    assert creada.status_code == 201, creada.text
    assert creada.json()["whatsapp"] == PEDIDO
    archivo = cliente.get(f"/mowa-mes/campanas/{creada.json()['id']}/archivos/1")
    con_enlace = [m for m in _mensajes(archivo.content) if "wa.me/" in m]
    assert con_enlace
    assert all(mensaje.endswith(_enlace(PEDIDO)) for mensaje in con_enlace)
    assert cliente.get("/contacto").json() == {"whatsapp": COMPARTIDO}


# --- Criterio 7: sin numero en ninguno, con productos en un segmento con enlace ---


def test_sin_numero_en_ninguno_la_previa_trae_falta_whatsapp_y_no_crea(entorno) -> None:
    cliente = entorno.cliente
    cliente.put("/contacto", json={"whatsapp": None})

    previa = cliente.post(PREVIA_CAMPANA, json=CUERPO_CAMPANA).json()
    creada = cliente.post(
        CREAR_CAMPANA, json={**CUERPO_CAMPANA, "speech_huella": previa["speech"]["huella"]}
    )

    assert previa["whatsapp"] is None
    assert previa["puede_crear"] is False
    assert "falta_whatsapp" in [aviso["codigo"] for aviso in previa["errores"]]
    assert creada.status_code == 400
    assert entorno.campanas.campanas == {}


# --- Criterio 8: una campana creada conserva su numero (con dobles) ---


def test_una_campana_creada_conserva_su_numero_sus_filas_y_sus_archivos(entorno) -> None:
    cliente = entorno.cliente
    previa = cliente.post(PREVIA_CAMPANA, json=CUERPO_CAMPANA).json()
    creada = cliente.post(
        CREAR_CAMPANA, json={**CUERPO_CAMPANA, "speech_huella": previa["speech"]["huella"]}
    )
    assert creada.status_code == 201, creada.text
    campana_id = creada.json()["id"]
    antes = cliente.get(f"/mowa-mes/campanas/{campana_id}").json()
    archivo_antes = _filas_xlsx(cliente.get(f"/mowa-mes/campanas/{campana_id}/archivos/1").content)
    filas_antes = entorno.campanas.filas_cargadas(campana_id)
    assert antes["whatsapp"] == COMPARTIDO

    cliente.put("/contacto", json={"whatsapp": OTRO})
    cliente.put("/contacto", json={"whatsapp": None})

    assert cliente.get(f"/mowa-mes/campanas/{campana_id}").json() == antes
    despues = cliente.get(f"/mowa-mes/campanas/{campana_id}/archivos/1").content
    assert _filas_xlsx(despues) == archivo_antes
    assert entorno.campanas.filas_cargadas(campana_id) == filas_antes
