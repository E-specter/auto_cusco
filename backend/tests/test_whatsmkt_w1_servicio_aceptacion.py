"""Criterios 1 a 6 de W-1 en el servicio: el WhatsApp de la campana (`whatsapp`).

Escrito desde el corte `docs/modulos/whatsmkt/cortes/W-1.md`, sin leer
la solucion. Los dobles son los de `test_whatsmkt_contacto_servicios_aceptacion.py` (el `Entorno` y
los productos de prueba). El criterio 5 contra PostgreSQL va en
`test_whatsmkt_w1_postgres_aceptacion.py`;
aqui va la misma secuencia con los repositorios en memoria (`test_criterio_5_*`).

Supuesto sobre la interfaz: el corte nombra `WhatsappContactoInvalido` pero no su modulo, asi que la
prueba mira el nombre de la clase, no el `import`.

Datos sinteticos: telefonos 900000xxx.
"""

import inspect
from datetime import date

import pytest

from app.core.entities.whatsmkt import CodigoWhatsmkt, ModoCampana
from app.core.services.contacto.servicio import ContactoService
from app.core.services.plataformas.whatsmkt.archivo_contactos import SeleccionCampana
from app.core.services.plataformas.whatsmkt.consulta import Paginacion
from app.core.services.plataformas.whatsmkt.crear import (
    CreacionInvalida,
    PeticionCreacion,
)
from app.core.services.plataformas.whatsmkt.previa import MensajePedido, PeticionPrevia
from tests.ayudas.previa_whatsmkt_falsos import DEFINICION_ID
from tests.test_whatsmkt_contacto_servicios_aceptacion import (
    COMPARTIDO,
    ENLACE,
    MENSAJE_CON_ENLACE,
    MENSAJE_SIN_ENLACE,
    NUEVO,
    OTRO,
    Entorno,
    productos_de_prueba,
)
from tests.test_whatsmkt_contactos import CORTE

NUMERO_PROPIO = "900000444"
ENVIO = date(2026, 11, 3)
PAGINA = Paginacion(50, 0)
SIN_CAMPO = object()  # la clave `whatsapp` no viene en la peticion (distinto de `None`)

INVALIDOS = [
    pytest.param("800000000", id="empieza_por_8"),
    pytest.param("9000000", id="siete_digitos"),
    pytest.param("9000000012", id="diez_digitos"),
    pytest.param("90000000a", id="con_letra"),
]


def pedido(mensaje: int = MENSAJE_CON_ENLACE, whatsapp=SIN_CAMPO) -> PeticionPrevia:
    extra = {} if whatsapp is SIN_CAMPO else {"whatsapp": whatsapp}
    return PeticionPrevia(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=ENVIO, cantidad=1000),
        DEFINICION_ID,
        None,
        ModoCampana.GLOBAL,
        mensaje=MensajePedido(mensaje),
        mensajes_por_segmento={},
        **extra,
    )


def creacion(mensaje: int = MENSAJE_CON_ENLACE, whatsapp=SIN_CAMPO) -> PeticionCreacion:
    return PeticionCreacion(
        previa=pedido(mensaje, whatsapp),
        filtros=("dias_atraso:mayor_igual:0",),
        orden="-dias_atraso",
        horarios=("horario_1",),
    )


def codigos(problemas) -> list[CodigoWhatsmkt]:
    return [problema.codigo for problema in problemas]


def lanza_telefono_invalido(llamada) -> None:
    with pytest.raises(Exception) as error:  # noqa: B017
        llamada()
    assert type(error.value).__name__ == "WhatsappContactoInvalido"


# --- Criterio 1: con numero valido, el ejemplo lo lleva aunque el compartido sea otro ---


@pytest.mark.parametrize(
    "entrada",
    [
        pytest.param(NUMERO_PROPIO, id="tal_cual"),
        pytest.param(f"  {NUMERO_PROPIO}  ", id="con_espacios"),
        pytest.param(f"\t{NUMERO_PROPIO}\n", id="con_tabulador_y_salto"),
    ],
)
@pytest.mark.parametrize("compartido", [COMPARTIDO, None], ids=["con_compartido", "sin_compartido"])
def test_criterio_1_el_numero_propio_vale_para_el_ejemplo(entrada, compartido) -> None:
    entorno = Entorno(productos_de_prueba(), compartido)

    previa = entorno.previa().previsualizar(pedido(whatsapp=entrada))

    assert previa.whatsapp_contacto == NUMERO_PROPIO
    [campana] = previa.campanas
    assert campana.mensaje is not None
    assert campana.mensaje.ejemplo.endswith(f"{ENLACE}{NUMERO_PROPIO}")
    assert f"{ENLACE}{COMPARTIDO}" not in campana.mensaje.ejemplo
    assert CodigoWhatsmkt.SIN_WHATSAPP not in codigos(previa.problemas)


# --- Criterio 2: sin numero propio (no viene, null, vacio o en blanco), vale el compartido ---


@pytest.mark.parametrize(
    "entrada",
    [
        pytest.param(SIN_CAMPO, id="no_viene"),
        pytest.param(None, id="null"),
        pytest.param("", id="vacio"),
        pytest.param("   ", id="en_blanco"),
    ],
)
def test_criterio_2_sin_numero_propio_vale_el_compartido(entrada) -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)

    previa = entorno.previa().previsualizar(pedido(whatsapp=entrada))

    assert previa.whatsapp_contacto == COMPARTIDO
    [campana] = previa.campanas
    assert campana.mensaje.ejemplo.endswith(f"{ENLACE}{COMPARTIDO}")

    [creada] = entorno.creacion().crear(creacion(whatsapp=entrada)).campanas
    assert creada.whatsapp_contacto == COMPARTIDO


# --- Criterio 3: sin numero en ninguno, `sin_whatsapp`; con la excepcion, no ---


def test_criterio_3_sin_numero_en_ninguno_y_mensaje_con_enlace_da_sin_whatsapp_y_no_crea() -> None:
    entorno = Entorno(productos_de_prueba(), None)

    previa = entorno.previa().previsualizar(pedido(MENSAJE_CON_ENLACE))

    assert CodigoWhatsmkt.SIN_WHATSAPP in codigos(previa.problemas)
    with pytest.raises(CreacionInvalida) as error:
        entorno.creacion().crear(creacion(MENSAJE_CON_ENLACE))
    assert CodigoWhatsmkt.SIN_WHATSAPP in codigos(error.value.problemas)
    assert entorno.campanas.lotes == []


def test_criterio_3_con_la_excepcion_no_sale_sin_whatsapp_y_se_crea() -> None:
    entorno = Entorno(productos_de_prueba(), None)

    previa = entorno.previa().previsualizar(pedido(MENSAJE_CON_ENLACE, NUMERO_PROPIO))
    lote = entorno.creacion().crear(creacion(MENSAJE_CON_ENLACE, NUMERO_PROPIO))

    assert CodigoWhatsmkt.SIN_WHATSAPP not in codigos(previa.problemas)
    [campana] = lote.campanas
    assert campana.whatsapp_contacto == NUMERO_PROPIO


# --- Criterio 4: numero invalido, telefono_invalido al previsualizar y al crear ---


@pytest.mark.parametrize("numero", INVALIDOS)
@pytest.mark.parametrize(
    "mensaje", [MENSAJE_CON_ENLACE, MENSAJE_SIN_ENLACE], ids=["con_enlace", "sin_enlace"]
)
def test_criterio_4_numero_invalido_no_previsualiza_ni_crea_aunque_el_mensaje_no_lo_use(
    numero, mensaje
) -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)

    lanza_telefono_invalido(lambda: entorno.previa().previsualizar(pedido(mensaje, numero)))
    lanza_telefono_invalido(lambda: entorno.creacion().crear(creacion(mensaje, numero)))

    assert entorno.campanas.lotes == []
    assert entorno.contacto.obtener_whatsapp() == COMPARTIDO


# --- Criterio 5: crear congela el numero; cambiar o quitar el compartido no mueve la campana ---


def test_criterio_5_crear_con_excepcion_congela_ese_numero_y_no_toca_el_compartido() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)

    [campana] = entorno.creacion().crear(creacion(MENSAJE_CON_ENLACE, NUMERO_PROPIO)).campanas

    assert campana.whatsapp_contacto == NUMERO_PROPIO
    ficha = entorno.consulta().detalle(campana.id, PAGINA, PAGINA).ficha
    assert ficha.mensaje.endswith(f"{ENLACE}{NUMERO_PROPIO}")
    assert entorno.contacto.obtener_whatsapp() == COMPARTIDO


def test_criterio_5_cambiar_o_quitar_el_compartido_no_cambia_la_campana_con_excepcion() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)
    [campana] = entorno.creacion().crear(creacion(MENSAJE_CON_ENLACE, NUMERO_PROPIO)).campanas
    antes = entorno.consulta().detalle(campana.id, PAGINA, PAGINA)

    ContactoService(entorno.contacto).guardar_whatsapp(OTRO)
    ContactoService(entorno.contacto).guardar_whatsapp(None)

    despues = entorno.consulta().detalle(campana.id, PAGINA, PAGINA)
    assert despues == antes, "la campana, la ficha y el detalle son los de antes"
    assert despues.campana.whatsapp_contacto == NUMERO_PROPIO


def test_criterio_5_sin_excepcion_congela_el_compartido_y_cambiarlo_no_lo_mueve() -> None:
    entorno = Entorno(productos_de_prueba(), COMPARTIDO)
    [campana] = entorno.creacion().crear(creacion(MENSAJE_CON_ENLACE)).campanas
    assert campana.whatsapp_contacto == COMPARTIDO

    ContactoService(entorno.contacto).guardar_whatsapp(NUEVO)

    assert (
        entorno.consulta().detalle(campana.id, PAGINA, PAGINA).campana.whatsapp_contacto
        == COMPARTIDO
    )


# --- Criterio 6 (interfaz): `PeticionPrevia` suma `whatsapp` al final, con valor nulo ---


def test_criterio_6_peticion_previa_suma_whatsapp_al_final_con_valor_nulo() -> None:
    parametros = list(inspect.signature(PeticionPrevia).parameters.values())

    assert parametros[-1].name == "whatsapp"
    assert parametros[-1].default is None
