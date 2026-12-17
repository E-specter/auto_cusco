"""MOWA MES lee el WhatsApp de contacto compartido (T-MM-B19, D-2). Dobles, sin base.

De donde sale el numero en la previsualizacion del speech y en la campana, y que una campana ya
creada conserva el suyo. Numeros sinteticos 900000xxx.
"""

from app.core.services.plataformas.mowa_mes.configuracion import ConfiguracionMowaMesService
from tests.test_mowa_mes_campana import (
    armar_servicio,
    peticion,
    producto,
)
from tests.test_mowa_mes_speech import (
    ORIGINAL,
    WHATSAPP,
    ContactoFalso,
    RepositorioMowaMesFalso,
)

OTRO = "900000456"
TERCERO = "900000789"
# 44 dias de atraso: el segmento de 31 a 60 usa [whatsapp].
CON_ENLACE = [producto(1, dias_atraso=40)]


def _speech(contacto: ContactoFalso) -> ConfiguracionMowaMesService:
    return ConfiguracionMowaMesService(RepositorioMowaMesFalso(), contacto)


# --- Previsualizacion del speech ---


def test_la_previsualizacion_del_speech_lee_el_numero_compartido_en_cada_llamada() -> None:
    contacto = ContactoFalso(WHATSAPP)
    servicio = _speech(contacto)

    antes, *_ = servicio.previsualizar_speech_v2(ORIGINAL, None)
    contacto.guardar_whatsapp(OTRO)
    despues, *_ = servicio.previsualizar_speech_v2(ORIGINAL, None)

    assert (antes, despues) == (WHATSAPP, OTRO)


def test_la_previsualizacion_con_whatsapp_propio_usa_ese_y_no_toca_el_compartido() -> None:
    contacto = ContactoFalso(WHATSAPP)

    propio, *_ = _speech(contacto).previsualizar_speech_v2(ORIGINAL, TERCERO)

    assert propio == TERCERO
    assert contacto.whatsapp == WHATSAPP


def test_sin_numero_compartido_ni_propio_los_segmentos_con_enlace_no_traen_ejemplo() -> None:
    numero, _, largos, _ = _speech(ContactoFalso(None)).previsualizar_speech_v2(ORIGINAL, None)

    con_enlace = [largo for largo in largos if largo.usa_whatsapp]
    assert numero is None
    assert con_enlace and all(largo.ejemplo is None for largo in con_enlace)


# --- Campana ---


def test_la_campana_sin_whatsapp_usa_el_compartido_en_los_mensajes_y_lo_guarda() -> None:
    servicio, _, _ = armar_servicio(CON_ENLACE, whatsapp=OTRO)

    armada = servicio.previsualizar(peticion())
    creada = servicio.crear(peticion())

    assert armada.filas[-1].mensaje.endswith(f"https://wa.me/+51{OTRO}")
    assert (armada.whatsapp, creada.whatsapp) == (OTRO, OTRO)


def test_el_whatsapp_de_la_peticion_gana_y_el_compartido_no_cambia() -> None:
    contacto = ContactoFalso(WHATSAPP)
    servicio, _, _ = armar_servicio(CON_ENLACE, contacto=contacto)

    creada = servicio.crear(peticion(whatsapp=TERCERO))

    assert creada.whatsapp == TERCERO
    assert contacto.whatsapp == WHATSAPP


def test_una_campana_creada_conserva_su_numero_sus_filas_y_sus_archivos() -> None:
    contacto = ContactoFalso(WHATSAPP)
    servicio, campanas, _ = armar_servicio(CON_ENLACE, contacto=contacto)
    creada = servicio.crear(peticion())
    archivo, filas = campanas.archivo(creada.id, 1), campanas.filas_cargadas(creada.id)

    contacto.guardar_whatsapp(OTRO)
    cambiado = servicio.obtener(creada.id).whatsapp
    contacto.guardar_whatsapp(None)
    quitado = servicio.obtener(creada.id).whatsapp

    assert (creada.whatsapp, cambiado, quitado) == (WHATSAPP, WHATSAPP, WHATSAPP)
    assert campanas.archivo(creada.id, 1) == archivo
    assert campanas.filas_cargadas(creada.id) == filas
