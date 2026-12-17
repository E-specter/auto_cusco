"""Aceptacion de T-WM-B10 (fase 1): las variables del mensaje como columnas de macro.

Criterios 1 a 9, 14, 15, 16 y 19 del corte, contra la interfaz publica: `resolver_macros` (modulo
`macros`), `validar_tope_macros` (modulo `mensaje`) y el enum de `CodigoWhatsmkt`. Las definiciones
se arman a mano con nombres reales del catalogo de cartera. Los criterios 10 a 13 (propiedades)
estan en `test_whatsmkt_macros_propiedades_aceptacion.py`; el 17 y el 18, en
`test_api_whatsmkt_macros_aceptacion.py`. Escrito desde el corte, sin leer la solucion. Datos
sinteticos.
"""

import pytest

from app.core.entities.mapeo import CampoSalida, DefinicionCarga, TipoSalida, VarianteCampo
from app.core.entities.texto_enriquecido import (
    CodigoTexto,
    Expresion,
    ExpresionInvalida,
    LlamadaFuncion,
    NodoTexto,
    NodoVariable,
)
from app.core.entities.whatsmkt import (
    MAXIMO_MACROS_POR_MENSAJE,
    CodigoWhatsmkt,
    ErrorWhatsmkt,
)
from app.core.services.mapeo_campos.serializacion import DefinicionLeida
from app.core.services.plataformas.whatsmkt.macros import ColumnaDeMacro, resolver_macros
from app.core.services.plataformas.whatsmkt.mensaje import validar_tope_macros
from app.core.services.plataformas.whatsmkt.plataforma import COLUMNA_NUMERO

# Cuantas macros tiene el tope de DU-WM-1: el criterio 15 pide 5 aceptadas y 6 rechazada.
MACROS_PERMITIDAS = 5
MACROS_DE_MAS = 6
MACRO_REPETIDA = 7


def txt(valor: str) -> NodoTexto:
    return NodoTexto(valor)


def var(nombre: str, *funciones: LlamadaFuncion, obligatoria: bool = False) -> NodoVariable:
    return NodoVariable(nombre, tuple(funciones), obligatoria)


def fn(nombre: str, *args: object) -> LlamadaFuncion:
    return LlamadaFuncion(nombre, tuple(args))


def expr(*nodos: NodoTexto | NodoVariable) -> Expresion:
    return Expresion(tuple(nodos))


def marcador(n: int) -> str:
    return f"[$MACRO{n}$]"


def columna_numero() -> CampoSalida:
    """La columna 1 de la definicion de WhatsMKT: `número`, con el prefijo y el telefono."""
    return CampoSalida(
        nombre=COLUMNA_NUMERO,
        plantilla="",
        expresion=expr(txt("51"), var("telefono")),
        celda_texto=True,
    )


def columna_de_macro(
    n: int,
    *nodos: NodoTexto | NodoVariable,
    valor_por_defecto: str | None = None,
    variantes: tuple[VarianteCampo, ...] = (),
) -> CampoSalida:
    return CampoSalida(
        nombre=f"[$MARCRO{n}$]",
        plantilla="",
        expresion=expr(*nodos),
        valor_por_defecto=valor_por_defecto,
        variantes=variantes,
    )


def definicion(*campos: CampoSalida) -> DefinicionLeida:
    """Una definicion leida como la devuelve el lector: columnas en su orden, orden 0, 1, 2..."""
    return DefinicionLeida(
        DefinicionCarga("Mensajes de prueba", tuple(campos)),
        tuple(range(len(campos))),
        tuple(range(len(campos))),
    )


def definicion_base() -> DefinicionLeida:
    """Numero, macro 1 = titular (sin funciones) y macro 2 = fecha de vencimiento con `primeros`."""
    return definicion(
        columna_numero(),
        columna_de_macro(1, var("titular")),
        columna_de_macro(2, var("fecha_vencimiento_cuota", fn("primeros", 8))),
    )


def campos_de(resultado) -> tuple[CampoSalida, ...]:
    return resultado.definicion.definicion.campos


# --- Conversion a texto plano -----------------------------------------------------------------


def test_criterio_01_expresion_de_solo_texto_devuelve_el_texto_sin_tocar_la_definicion() -> None:
    base = definicion_base()

    resultado = resolver_macros(base, expr(txt("Hola, gracias por tu pago.")))

    assert resultado.texto == "Hola, gracias por tu pago.", "el texto sale tal cual"
    assert resultado.definicion == base, "una expresion de solo texto no cambia la definicion"
    assert resultado.nuevas == (), "no hay columnas nuevas"
    assert resultado.reusadas == (), "no hay columnas reusadas"


def test_criterio_02_macro_y_whatsapp_sin_funciones_se_convierten_sin_tocar_la_definicion() -> None:
    base = definicion_base()
    expresion = expr(
        txt("Hola "),
        var("macro7"),  # la macro 7 no existe en la definicion: se convierte igual
        txt(" "),
        var("macro1"),  # esta si existe
        txt(" "),
        var("whatsapp"),
    )

    resultado = resolver_macros(base, expresion)

    assert resultado.texto == "Hola [$MACRO7$] [$MACRO1$] [whatsapp]"
    assert resultado.definicion == base, "las macros no agregan ni cambian columnas"
    assert resultado.nuevas == ()
    assert resultado.reusadas == ()


@pytest.mark.parametrize(
    "nombre",
    [
        pytest.param("macro0", id="cero"),
        pytest.param("macro01", id="cero_a_la_izquierda"),
        pytest.param("macro", id="sin_numero"),
        pytest.param("Macro1", id="mayuscula"),
        pytest.param("macro1x", id="con_letra"),
        pytest.param("macro1٢", id="digito_no_ascii_tras_el_primero"),  # ARABIC-INDIC DIGIT TWO
    ],
)
def test_criterio_02_borde_de_macro_n_no_es_macro_sino_variable_de_cartera(nombre: str) -> None:
    # A1: solo macro[1-9][0-9]* es una macro; el resto es variable de cartera (columna nueva).
    resultado = resolver_macros(definicion_base(), expr(var(nombre)))

    assert resultado.texto == "[$MACRO3$]", "no es macro: va a una columna nueva"
    assert resultado.nuevas == (ColumnaDeMacro(3, var(nombre)),)


def test_criterio_03_orden_y_contenido_se_conservan_sin_separadores_agregados() -> None:
    expresion = expr(
        txt("A"),
        var("titular"),  # reusa la macro 1
        txt("B"),
        var("macro2"),
        var("whatsapp"),
        var("monto_cuota"),  # columna nueva: la macro 3
        txt("C"),
    )

    resultado = resolver_macros(definicion_base(), expresion)

    assert resultado.texto == "A[$MACRO1$]B[$MACRO2$][whatsapp][$MACRO3$]C"


# --- Columnas nuevas y reusadas (RF-WM-46, RF-WM-49) ------------------------------------------


def test_criterio_04_variable_sin_columna_agrega_una_columna_al_final_con_su_forma() -> None:
    base = definicion_base()

    resultado = resolver_macros(
        base, expr(var("monto_cuota")), etiquetar=lambda nodo: "Monto de la cuota"
    )

    assert resultado.texto == "[$MACRO3$]"
    campos = campos_de(resultado)
    assert len(campos) == 4, "la columna nueva va al final"
    assert campos[:3] == base.definicion.campos, "las tres existentes siguen iguales"
    nueva = campos[3]
    assert nueva.nombre == "[$MARCRO3$]", "encabezado del spec, con la errata MARCRO"
    assert nueva.tipo == TipoSalida.TEXTO
    assert nueva.celda_texto is True
    assert nueva.plantilla == ""
    assert nueva.expresion == expr(var("monto_cuota")), "un unico nodo: la variable"
    assert nueva.etiqueta == "Monto de la cuota", "la etiqueta la da etiquetar"
    assert resultado.definicion.ordenes == (0, 1, 2, 3), "orden: el mayor de ordenes mas 1"
    assert resultado.nuevas == (ColumnaDeMacro(3, var("monto_cuota")),)


@pytest.mark.parametrize(
    "columna_existente, nodo",
    [
        pytest.param(
            columna_de_macro(1, var("titular", fn("primeros", 8))),
            var("titular", fn("mayusculas")),
            id="otra_funcion",
        ),
        pytest.param(
            columna_de_macro(1, var("titular", fn("primeros", 8), fn("mayusculas"))),
            var("titular", fn("mayusculas"), fn("primeros", 8)),
            id="mismas_funciones_en_otro_orden",
        ),
        pytest.param(
            columna_de_macro(1, var("titular", fn("primeros", 8))),
            var("titular", fn("primeros", 7)),
            id="otro_parametro",
        ),
        pytest.param(
            columna_de_macro(1, txt("Hola "), var("titular")),
            var("titular"),
            id="texto_fijo_ademas_de_la_variable",
        ),
        pytest.param(
            columna_de_macro(1, var("titular"), var("telefono")),
            var("titular"),
            id="otra_variable_ademas",
        ),
        pytest.param(
            columna_de_macro(1, var("titular"), valor_por_defecto="Cliente"),
            var("titular"),
            id="valor_por_defecto",
        ),
        pytest.param(
            columna_de_macro(
                1,
                var("titular"),
                variantes=(VarianteCampo("1_a_8", expresion=expr(txt("Sr. "))),),
            ),
            var("titular"),
            id="variantes_por_segmento",
        ),
        pytest.param(
            columna_de_macro(1, var("titular", obligatoria=True)),
            var("titular"),
            id="otro_valor_de_obligatoria",
        ),
        pytest.param(
            CampoSalida(nombre="[$MARCRO1$]", plantilla="[@titular]"),  # sin `expresion`
            var("titular"),
            id="sin_expresion",
        ),
    ],
)
def test_criterio_06_columna_que_no_es_identica_no_se_reusa_y_se_agrega_una_nueva(
    columna_existente: CampoSalida, nodo: NodoVariable
) -> None:
    base = definicion(columna_numero(), columna_existente)

    resultado = resolver_macros(base, expr(nodo))

    assert resultado.texto == "[$MACRO2$]", "la variable va a una columna nueva"
    assert resultado.reusadas == (), "la existente no es identica: no se reusa"
    assert resultado.nuevas == (ColumnaDeMacro(2, nodo),)
    assert campos_de(resultado)[1] == columna_existente, "la columna existente no cambia"


def test_criterio_04_el_orden_de_la_columna_nueva_es_el_mayor_mas_uno_aunque_haya_huecos() -> None:
    base = definicion(
        columna_numero(),
        columna_de_macro(1, var("titular")),
        columna_de_macro(2, var("fecha_vencimiento_cuota", fn("primeros", 8))),
    )
    base = base._replace(ordenes=(0, 7, 9), posiciones=(0, 2, 1))

    resultado = resolver_macros(base, expr(var("monto_cuota")))

    assert resultado.definicion.ordenes == (0, 7, 9, 10), "el mayor de ordenes mas 1, no la cuenta"
    assert resultado.definicion.posiciones[3] > max(base.posiciones), (
        "posiciones: mayor y creciente"
    )


def test_la_columna_numero_no_se_reusa_aunque_su_unica_expresion_sea_la_variable() -> None:
    numero_variable = CampoSalida(
        nombre=COLUMNA_NUMERO, plantilla="", expresion=expr(var("telefono")), celda_texto=True
    )

    resultado = resolver_macros(definicion(numero_variable), expr(var("telefono")))

    assert resultado.texto == "[$MACRO1$]", "la columna numero no es de macro: no se reusa"
    assert resultado.reusadas == ()
    assert resultado.nuevas == (ColumnaDeMacro(1, var("telefono")),)


def test_criterio_05_variable_con_columna_identica_la_reusa_sin_cambiar_la_definicion() -> None:
    base = definicion_base()

    resultado_1 = resolver_macros(base, expr(var("titular")))
    resultado_2 = resolver_macros(base, expr(var("fecha_vencimiento_cuota", fn("primeros", 8))))

    assert resultado_1.texto == "[$MACRO1$]"
    assert resultado_1.definicion == base, "reusar no cambia la definicion"
    assert resultado_1.nuevas == ()
    assert resultado_1.reusadas == (ColumnaDeMacro(1, var("titular")),)
    assert resultado_2.texto == "[$MACRO2$]"
    assert resultado_2.definicion == base
    assert resultado_2.reusadas == (
        ColumnaDeMacro(2, var("fecha_vencimiento_cuota", fn("primeros", 8))),
    )


def test_criterio_05_una_columna_reusada_dos_veces_sale_una_sola_vez_en_reusadas() -> None:
    resultado = resolver_macros(definicion_base(), expr(var("titular"), txt(" y "), var("titular")))

    assert resultado.texto == "[$MACRO1$] y [$MACRO1$]"
    assert resultado.reusadas == (ColumnaDeMacro(1, var("titular")),)


def test_criterio_07_con_varias_columnas_identicas_se_reusa_la_de_menor_numero() -> None:
    base = definicion(
        columna_numero(),
        columna_de_macro(1, var("titular")),
        columna_de_macro(2, var("titular")),
        columna_de_macro(3, var("titular")),
    )

    resultado = resolver_macros(base, expr(var("titular")))

    assert resultado.texto == "[$MACRO1$]"
    assert resultado.reusadas == (ColumnaDeMacro(1, var("titular")),)


def test_criterio_07_la_de_menor_numero_no_identica_se_salta_y_se_reusa_la_siguiente() -> None:
    base = definicion(
        columna_numero(),
        columna_de_macro(1, var("titular"), valor_por_defecto="Cliente"),  # no es reusable
        columna_de_macro(2, var("titular")),
        columna_de_macro(3, var("titular")),
    )

    resultado = resolver_macros(base, expr(var("titular")))

    assert resultado.texto == "[$MACRO2$]"
    assert resultado.reusadas == (ColumnaDeMacro(2, var("titular")),)


def test_criterio_08_la_misma_variable_repetida_agrega_una_sola_columna() -> None:
    resultado = resolver_macros(
        definicion_base(), expr(var("monto_cuota"), txt(" y "), var("monto_cuota"))
    )

    assert resultado.texto == "[$MACRO3$] y [$MACRO3$]", "las dos apariciones comparten la macro"
    assert len(campos_de(resultado)) == 4, "una sola columna nueva"
    assert resultado.nuevas == (ColumnaDeMacro(3, var("monto_cuota")),)


def test_criterio_08_dos_variables_sin_columna_agregan_dos_en_el_orden_del_texto() -> None:
    resultado = resolver_macros(
        definicion_base(), expr(var("saldo_capital_pendiente"), var("monto_cuota"))
    )

    assert resultado.texto == "[$MACRO3$][$MACRO4$]"
    assert resultado.nuevas == (
        ColumnaDeMacro(3, var("saldo_capital_pendiente")),
        ColumnaDeMacro(4, var("monto_cuota")),
    )
    nombres = [campo.nombre for campo in campos_de(resultado)[3:]]
    assert nombres == ["[$MARCRO3$]", "[$MARCRO4$]"]


def test_criterio_09_columna_nueva_de_un_nodo_anterior_se_reusa_y_sale_solo_en_nuevas() -> None:
    resultado = resolver_macros(
        definicion_base(), expr(var("monto_cuota"), txt(" / "), var("monto_cuota"))
    )

    assert resultado.nuevas == (ColumnaDeMacro(3, var("monto_cuota")),)
    assert resultado.reusadas == (), "la nueva del mismo mensaje no sale en reusadas"
    assert len(campos_de(resultado)) == 4


# --- Errores (funcion_no_admitida) ------------------------------------------------------------


def test_criterio_14_funciones_en_una_macro_lanzan_una_por_funcion_en_su_nodo() -> None:
    expresion = expr(txt("Hola "), var("macro2", fn("mayusculas"), fn("primeros", 3)))

    with pytest.raises(ExpresionInvalida) as error:
        resolver_macros(definicion_base(), expresion)

    problemas = [(p.codigo, p.nodo, p.funcion, p.nombre) for p in error.value.problemas]
    assert problemas == [
        (CodigoTexto.FUNCION_NO_ADMITIDA, 1, 0, "mayusculas"),
        (CodigoTexto.FUNCION_NO_ADMITIDA, 1, 1, "primeros"),
    ]


def test_criterio_14_una_funcion_en_whatsapp_lanza_funcion_no_admitida_en_su_nodo() -> None:
    with pytest.raises(ExpresionInvalida) as error:
        resolver_macros(definicion_base(), expr(var("whatsapp", fn("mayusculas"))))

    problemas = [(p.codigo, p.nodo, p.funcion, p.nombre) for p in error.value.problemas]
    assert problemas == [(CodigoTexto.FUNCION_NO_ADMITIDA, 0, 0, "mayusculas")]


def test_criterio_14_una_funcion_en_una_variable_de_cartera_no_es_error() -> None:
    resultado = resolver_macros(definicion_base(), expr(var("monto_cuota", fn("primeros", 3))))

    assert resultado.texto == "[$MACRO3$]", "solo macroN y whatsapp no admiten funciones"


# --- Tope de 5 macros (RF-WM-47) --------------------------------------------------------------


def test_criterio_15_cinco_macros_pasan_y_seis_se_rechazan_con_su_codigo_y_parametros() -> None:
    assert MAXIMO_MACROS_POR_MENSAJE == MACROS_PERMITIDAS, "DU-WM-1: el tope es 5"
    validar_tope_macros(" ".join(marcador(n) for n in range(1, MACROS_PERMITIDAS + 1)))

    with pytest.raises(ErrorWhatsmkt) as error:
        validar_tope_macros(" ".join(marcador(n) for n in range(1, MACROS_DE_MAS + 1)))

    assert error.value.codigo == CodigoWhatsmkt.DEMASIADAS_MACROS
    assert error.value.parametros == {"n": MACROS_DE_MAS, "maximo": MACROS_PERMITIDAS}


def test_criterio_16_una_macro_repetida_cuenta_una_vez() -> None:
    validar_tope_macros("".join(marcador(1) for _ in range(MACRO_REPETIDA)))


def test_criterio_16_whatsapp_no_cuenta_para_el_tope() -> None:
    texto = " ".join(marcador(n) for n in range(1, MACROS_PERMITIDAS + 1)) + " [whatsapp]"

    validar_tope_macros(texto)


# --- El codigo nuevo (criterio 19) ------------------------------------------------------------


def test_criterio_19_el_enum_tiene_31_codigos_y_el_nuevo_esta_entre_ellos() -> None:
    # 32 antes de T-WM-B17: sale whatsapp_invalido, que nadie emite (el numero es el de contacto).
    assert len(CodigoWhatsmkt) == 31
    assert CodigoWhatsmkt.DEMASIADAS_MACROS in CodigoWhatsmkt
    assert CodigoWhatsmkt.DEMASIADAS_MACROS.value == "demasiadas_macros"
