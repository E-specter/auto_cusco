"""Criterios 1 a 3 de T-WM-B17: WhatsMKT usa el WhatsApp de contacto compartido (servicios).

La previsualizacion recibe el compartido por `RepositorioContactoPort`, despues del repositorio de
WhatsMKT (la firma que fija el corte). Dobles en memoria: los de `tests/ayudas/` que ya existen, mas
un compartido propio que cambia `ContactoService`, como lo hace Herramientas. La configuracion de
WhatsMKT no recibe el puerto: su lectura y su escritura no tocan el numero.

`test_whatsmkt_contacto_api_aceptacion.py` reusa el `Entorno` de este archivo.

Datos sinteticos: telefonos 900000xxx.
"""

from datetime import date

import pytest

from app.adapters.output.plataformas.whatsmkt.exportador_contactos import exportar_contactos
from app.core.entities.whatsmkt import CodigoWhatsmkt, ModoCampana
from app.core.services.contacto.servicio import ContactoService
from app.core.services.generacion_cargas.servicio import GeneracionCargasService
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.biblioteca import BibliotecaWhatsmktService
from app.core.services.plataformas.whatsmkt.consulta import (
    ConsultaCampanasWhatsmktService,
    Paginacion,
)
from app.core.services.plataformas.whatsmkt.crear import (
    CreacionCampanasWhatsmktService,
    CreacionInvalida,
    PeticionCreacion,
)
from app.core.services.plataformas.whatsmkt.previa import (
    MensajePedido,
    PeticionPrevia,
    PrevisualizacionWhatsmktService,
)
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from tests.ayudas.calendario_falso import programacion_de_prueba
from tests.ayudas.campanas_whatsmkt_falsas import RepositorioCampanasFalso
from tests.ayudas.previa_whatsmkt_falsos import (
    DEFINICION_ID,
    DefinicionesGuardadasFalsas,
    RepositorioWhatsmktFalso,
    SupervisionFalsa,
    TextosFalsos,
)
from tests.ayudas.repositorio_whatsmkt_falso import RepositorioAdjuntosFalso
from tests.test_whatsmkt_contactos import CORTE, RepositorioCartera, definicion, producto

COMPARTIDO = "900000111"  # el WhatsApp de Datos de contacto
OTRO = "900000222"
NUEVO = "900000333"
ENLACE = "https://wa.me/+51"
ENVIO = date(2026, 11, 3)
HOLA = "Hola [$MACRO1$], tu pagare es [$MACRO2$]. INFO por [whatsapp]"
SIN_ENLACE = "Hola [$MACRO1$], tu pagare es [$MACRO2$]."
MENSAJE_CON_ENLACE = 10
MENSAJE_SIN_ENLACE = 11
PAGINA = Paginacion(50, 0)


def productos_de_prueba() -> list[dict]:
    return [producto(1, titular="Ana"), producto(2, titular="Bea")]


class RepositorioContactoEnMemoria:
    """El WhatsApp compartido: lo cambia `ContactoService`; WhatsMKT solo lo lee."""

    def __init__(self, numero: str | None) -> None:
        self.numero = numero

    def obtener_whatsapp(self) -> str | None:
        return self.numero

    def guardar_whatsapp(self, numero: str | None) -> None:
        self.numero = numero


class RepositorioWhatsmktEnMemoria(RepositorioWhatsmktFalso):
    """Los segmentos y la configuracion de WhatsMKT, y su escritura (la que hace la API)."""

    def guardar_configuracion(self, nueva):
        self.configuracion = nueva
        return nueva


class Entorno:
    """Todo lo que la previsualizacion y la creacion leen, con el compartido dado."""

    def __init__(self, productos: list[dict], compartido: str | None = COMPARTIDO) -> None:
        self.contacto = RepositorioContactoEnMemoria(compartido)
        self.whatsmkt = RepositorioWhatsmktEnMemoria()
        self.textos = TextosFalsos()
        self.textos.agregar(MENSAJE_CON_ENLACE, HOLA, nombre="Con enlace")
        self.textos.agregar(MENSAJE_SIN_ENLACE, SIN_ENLACE, nombre="Sin enlace")
        self.campanas = RepositorioCampanasFalso()
        self.adjuntos = RepositorioAdjuntosFalso(self.whatsmkt.configuracion)
        self.productos = productos

    def previa(self) -> PrevisualizacionWhatsmktService:
        generacion = GeneracionCargasService(
            ConsultaCarteraService(RepositorioCartera(self.productos))
        )
        return PrevisualizacionWhatsmktService(
            ArchivoContactosService(generacion),
            self.whatsmkt,
            self.contacto,
            DefinicionesGuardadasFalsas(definicion()),
            SupervisionFalsa(),
            self.textos,
            programacion_de_prueba(),
        )

    def creacion(self) -> CreacionCampanasWhatsmktService:
        return CreacionCampanasWhatsmktService(
            self.previa(),
            self.whatsmkt,
            self.campanas,
            BibliotecaWhatsmktService(self.adjuntos),
            exportar_contactos,
        )

    def consulta(self) -> ConsultaCampanasWhatsmktService:
        return ConsultaCampanasWhatsmktService(self.campanas)


def peticion(mensaje: int = MENSAJE_CON_ENLACE) -> PeticionPrevia:
    return PeticionPrevia(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=ENVIO, cantidad=1000),
        DEFINICION_ID,
        None,
        ModoCampana.GLOBAL,
        mensaje=MensajePedido(mensaje),
        mensajes_por_segmento={},
    )


def creacion(mensaje: int = MENSAJE_CON_ENLACE) -> PeticionCreacion:
    return PeticionCreacion(
        previa=peticion(mensaje),
        filtros=("dias_atraso:mayor_igual:0",),
        orden="-dias_atraso",
        horarios=("horario_1",),
    )


def codigos(problemas) -> list[CodigoWhatsmkt]:
    return [problema.codigo for problema in problemas]


# --- Criterio 1: con un numero en `contacto`, la previa, el ejemplo y la campana nueva lo usan ---


def test_la_previa_y_su_ejemplo_usan_el_numero_de_contacto() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)

    previa = entorno.previa().previsualizar(peticion())

    assert previa.whatsapp_contacto == COMPARTIDO
    [campana] = previa.campanas
    assert campana.mensaje is not None
    assert campana.mensaje.ejemplo.endswith(f"{ENLACE}{COMPARTIDO}")
    assert "[whatsapp]" not in campana.mensaje.ejemplo


def test_la_campana_nueva_guarda_el_numero_de_contacto_y_su_ficha_lo_lleva() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)

    lote = entorno.creacion().crear(creacion())

    [campana] = lote.campanas
    assert campana.whatsapp_contacto == COMPARTIDO
    ficha = entorno.consulta().detalle(campana.id, PAGINA, PAGINA).ficha
    assert ficha.mensaje.endswith(f"{ENLACE}{COMPARTIDO}")


def test_una_campana_nueva_despues_de_cambiar_el_numero_usa_el_nuevo() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)
    ContactoService(entorno.contacto).guardar_whatsapp(NUEVO)

    previa = entorno.previa().previsualizar(peticion())
    lote = entorno.creacion().crear(creacion())

    assert previa.whatsapp_contacto == NUEVO
    [campana] = lote.campanas
    assert campana.whatsapp_contacto == NUEVO


# --- Criterio 2: sin numero, `[whatsapp]` da `sin_whatsapp` y no se crea; sin `[whatsapp]`, si ---


def test_sin_numero_un_mensaje_con_whatsapp_da_sin_whatsapp_y_no_crea_nada() -> None:
    entorno = Entorno(productos_de_prueba(), None)

    previa = entorno.previa().previsualizar(peticion(MENSAJE_CON_ENLACE))

    assert CodigoWhatsmkt.SIN_WHATSAPP in codigos(previa.problemas)
    with pytest.raises(CreacionInvalida) as error:
        entorno.creacion().crear(creacion(MENSAJE_CON_ENLACE))
    assert CodigoWhatsmkt.SIN_WHATSAPP in codigos(error.value.problemas)
    assert entorno.campanas.lotes == []


def test_sin_numero_un_mensaje_sin_whatsapp_se_crea_con_numero_nulo() -> None:
    entorno = Entorno(productos_de_prueba(), None)

    previa = entorno.previa().previsualizar(peticion(MENSAJE_SIN_ENLACE))
    lote = entorno.creacion().crear(creacion(MENSAJE_SIN_ENLACE))

    assert CodigoWhatsmkt.SIN_WHATSAPP not in codigos(previa.problemas)
    [campana] = lote.campanas
    assert campana.whatsapp_contacto is None


# --- Criterio 3: cambiar el numero de `contacto` no cambia una campana creada ---


def test_cambiar_o_quitar_el_numero_no_cambia_una_campana_creada() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)
    [campana] = entorno.creacion().crear(creacion()).campanas
    antes = entorno.consulta().detalle(campana.id, PAGINA, PAGINA)
    texto_antes = entorno.campanas.obtener(campana.id).mensaje_texto

    ContactoService(entorno.contacto).guardar_whatsapp(OTRO)
    ContactoService(entorno.contacto).guardar_whatsapp(None)

    despues = entorno.consulta().detalle(campana.id, PAGINA, PAGINA)
    assert despues.campana.whatsapp_contacto == COMPARTIDO
    assert despues.ficha.mensaje.endswith(f"{ENLACE}{COMPARTIDO}")
    assert despues.campana.mensaje_texto == texto_antes
    assert despues == antes, "la ficha, el detalle y las exclusiones son los de antes"
