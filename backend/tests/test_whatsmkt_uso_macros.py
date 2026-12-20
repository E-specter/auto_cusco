"""Que mensajes usan cada macro (T-WM-B15, RF-WM-50), sobre el servicio real de textos guardados con
un repositorio en memoria. Datos sinteticos."""

from app.core.services.plataformas.whatsmkt.contexto import (
    CLAVE_CONTEXTO_MENSAJE,
    contexto_mensaje,
)
from app.core.services.plataformas.whatsmkt.uso_macros import (
    MensajeQueUsaMacro,
    UsoDeMacro,
    uso_de_macros,
)
from app.core.services.textos_guardados.contextos import (
    ContextoGuardado,
    RegistroContextosGuardados,
    TipoContenido,
    validador_de_texto_plano,
)
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from tests.textos_memoria import RepositorioTextosEnMemoria

OTRO = "otro.contexto"


def servicio() -> TextosGuardadosService:
    otro = ContextoGuardado(OTRO, "Otro", TipoContenido.TEXTO_PLANO, validador_de_texto_plano(None))
    contextos = RegistroContextosGuardados([contexto_mensaje(lambda: 1000), otro])
    return TextosGuardadosService(RepositorioTextosEnMemoria(), contextos)


def crear(textos: TextosGuardadosService, nombre: str, contenido: str, contexto: str | None = None):
    return textos.crear(contexto or CLAVE_CONTEXTO_MENSAJE, nombre, {"texto": contenido}).texto


def test_cada_macro_trae_los_mensajes_que_la_usan_y_los_deshabilitados_van_marcados() -> None:
    textos = servicio()
    preventivo = crear(textos, "Preventivo", "Hola [$MACRO1$], pagas [$MACRO3$] [whatsapp]")
    tramo = crear(textos, "Tramo 1 a 8", "Aviso [$MACRO1$]")
    crear(textos, "Sin macros", "Escribe a [whatsapp]")
    textos.deshabilitar(tramo.id)

    uso = uso_de_macros(textos)

    assert uso == (
        UsoDeMacro(
            1,
            (
                MensajeQueUsaMacro(preventivo.id, "Preventivo", False),
                MensajeQueUsaMacro(tramo.id, "Tramo 1 a 8", True),
            ),
        ),
        UsoDeMacro(3, (MensajeQueUsaMacro(preventivo.id, "Preventivo", False),)),
    )


def test_solo_cuenta_la_version_vigente() -> None:
    textos = servicio()
    texto = crear(textos, "Preventivo", "Hola [$MACRO1$] [$MACRO2$]")
    textos.agregar_version(texto.id, {"texto": "Hola [$MACRO1$]"})

    assert [u.n for u in uso_de_macros(textos)] == [1]


def test_una_macro_repetida_en_un_mensaje_lo_lista_una_sola_vez() -> None:
    textos = servicio()
    texto = crear(textos, "Preventivo", "[$MACRO2$] y [$MACRO2$] de [$MACRO2$]")

    assert uso_de_macros(textos) == (
        UsoDeMacro(2, (MensajeQueUsaMacro(texto.id, texto.nombre, False),)),
    )


def test_las_macros_van_de_menor_a_mayor_y_los_mensajes_por_nombre() -> None:
    textos = servicio()
    # «alfa» se lee primero y nombra la 3 antes que la 1: sin ordenar, saldria [3, 1].
    crear(textos, "Zeta", "[$MACRO1$] [$MACRO3$]")
    crear(textos, "alfa", "[$MACRO3$] [$MACRO1$]")
    crear(textos, "Beta", "[$MACRO1$]")

    uso = uso_de_macros(textos)

    assert [u.n for u in uso] == [1, 3]
    assert [m.nombre for m in uso[0].mensajes] == ["alfa", "Beta", "Zeta"]


def test_sin_mensajes_no_hay_macros_y_los_textos_de_otros_contextos_no_cuentan() -> None:
    textos = servicio()
    assert uso_de_macros(textos) == ()

    crear(textos, "De otro", "[$MACRO1$]", OTRO)

    assert uso_de_macros(textos) == ()
