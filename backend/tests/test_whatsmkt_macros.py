"""Nucleo de T-WM-B10: `resolver_macros` y el tope de 5 macros por mensaje (RF-WM-46 a RF-WM-50).

Las propiedades 10 a 13 usan un generador propio con semilla fija (el proyecto no tiene
Hypothesis). Todo es sintetico.
"""

import dataclasses
import random
from dataclasses import replace

import pytest

from app.core.entities.mapeo import CampoSalida, DefinicionCarga, TipoSalida, VarianteCampo
from app.core.entities.segmentacion import TABLA_RANGOS_POR_DEFECTO, VARIABLE_DIAS_AJUSTADOS
from app.core.entities.texto_enriquecido import (
    CodigoTexto,
    Expresion,
    ExpresionInvalida,
    LlamadaFuncion,
    NodoTexto,
    NodoVariable,
)
from app.core.entities.whatsmkt import CodigoWhatsmkt, ErrorWhatsmkt
from app.core.services.mapeo_campos.serializacion import (
    DefinicionLeida,
    definicion_a_dict,
    definicion_desde_dict,
)
from app.core.services.plataformas.whatsmkt import mensaje
from app.core.services.plataformas.whatsmkt.contexto import contexto_mensaje
from app.core.services.plataformas.whatsmkt.macros import resolver_macros


def var(nombre: str, *funciones: LlamadaFuncion, obligatoria: bool = False) -> NodoVariable:
    return NodoVariable(nombre, tuple(funciones), obligatoria)


def fn(nombre: str, *args) -> LlamadaFuncion:
    return LlamadaFuncion(nombre, tuple(args))


def expr(*nodos) -> Expresion:
    return Expresion(tuple(NodoTexto(n) if isinstance(n, str) else n for n in nodos))


def columna(nombre: str, expresion: Expresion | None, **extra) -> CampoSalida:
    return CampoSalida(nombre, "", TipoSalida.TEXTO, expresion=expresion, **extra)


def definicion(*columnas_macro: CampoSalida) -> DefinicionLeida:
    numero = columna("número", expr("51", var("telefono")), celda_texto=True)
    campos = (
        numero,
        *(replace(c, nombre=f"[$MARCRO{i}$]") for i, c in enumerate(columnas_macro, 1)),
    )
    n = len(campos)
    return DefinicionLeida(DefinicionCarga("WhatsMKT", campos), tuple(range(n)), tuple(range(n)))


def macro(expresion: Expresion | None, **extra) -> CampoSalida:
    return columna("[$MARCRO1$]", expresion, **extra)


TITULAR = var("titular")
TITULAR_MAYUS = var("titular", fn("mayusculas"))


# --- Conversion a texto plano (criterios 1 a 3) -----------------------------------------------


def test_un_texto_sin_variables_sale_igual_y_la_definicion_no_cambia() -> None:
    base = definicion(macro(expr(TITULAR)))

    resuelto = resolver_macros(base, expr("Hola, pague hoy."))

    assert resuelto.texto == "Hola, pague hoy."
    assert resuelto.definicion is base
    assert resuelto.nuevas == () and resuelto.reusadas == ()


def test_macroN_y_whatsapp_pasan_a_sus_marcadores_aunque_la_macro_no_exista() -> None:
    base = definicion()

    resuelto = resolver_macros(base, expr(var("macro3"), " ", var("whatsapp")))

    assert resuelto.texto == "[$MACRO3$] [whatsapp]"
    assert resuelto.definicion is base
    assert resuelto.nuevas == () and resuelto.reusadas == ()


def test_el_orden_y_el_contenido_se_conservan_sin_separadores() -> None:
    base = definicion(macro(expr(TITULAR)))

    resuelto = resolver_macros(
        base, expr("A", var("macro1"), "B", var("whatsapp"), var("saldo"), "C")
    )

    assert resuelto.texto == "A[$MACRO1$]B[whatsapp][$MACRO2$]C"


# --- Columnas nuevas y reusadas (criterios 4 a 9) ---------------------------------------------


def test_una_variable_sin_columna_idéntica_agrega_una_al_final_con_su_etiqueta() -> None:
    base = definicion(macro(expr(TITULAR)))
    nodo = var("saldo", fn("moneda"))

    resuelto = resolver_macros(base, expr("Debe ", nodo), etiquetar=lambda n: f"E {n.nombre}")

    assert resuelto.texto == "Debe [$MACRO2$]"
    [nueva] = resuelto.nuevas
    assert (nueva.numero, nueva.variable) == (2, nodo)
    assert resuelto.reusadas == ()
    campos = resuelto.definicion.definicion.campos
    assert campos[:2] == base.definicion.campos
    assert campos[2] == CampoSalida(
        "[$MARCRO2$]",
        "",
        TipoSalida.TEXTO,
        expresion=Expresion((nodo,)),
        celda_texto=True,
        etiqueta="E saldo",
    )
    assert resuelto.definicion.ordenes == (0, 1, 2)
    assert resuelto.definicion.posiciones == (0, 1, 2)
    assert resuelto.definicion.plataforma == base.plataforma


def test_el_orden_de_la_columna_nueva_es_el_mayor_mas_uno() -> None:
    base = definicion(macro(expr(TITULAR)))
    base = base._replace(ordenes=(0, 7), posiciones=(0, 4))

    resuelto = resolver_macros(base, expr(var("saldo")))

    assert resuelto.definicion.ordenes == (0, 7, 8)
    assert resuelto.definicion.posiciones == (0, 4, 5)


def test_por_defecto_la_columna_nueva_va_sin_etiqueta() -> None:
    resuelto = resolver_macros(definicion(), expr(var("saldo")))

    assert resuelto.definicion.definicion.campos[1].etiqueta is None


def test_una_columna_identica_se_reusa_sin_cambiar_la_definicion() -> None:
    base = definicion(macro(expr(var("saldo"))), macro(expr(TITULAR_MAYUS)))

    resuelto = resolver_macros(base, expr("Sr. ", TITULAR_MAYUS))

    assert resuelto.texto == "Sr. [$MACRO2$]"
    assert resuelto.definicion is base
    assert resuelto.nuevas == ()
    assert [(c.numero, c.variable) for c in resuelto.reusadas] == [(2, TITULAR_MAYUS)]


NO_IDENTICAS = {
    "otra funcion": expr(var("titular", fn("minusculas"))),
    "funciones en otro orden": expr(var("titular", fn("mayusculas"), fn("minusculas"))),
    "otro parametro": expr(var("titular", fn("primeros", 5))),
    "texto fijo ademas": expr("Sr. ", var("titular", fn("minusculas"), fn("mayusculas"))),
    "otra variable ademas": expr(var("titular", fn("minusculas"), fn("mayusculas")), var("saldo")),
    "obligatoria distinta": expr(
        var("titular", fn("minusculas"), fn("mayusculas"), obligatoria=True)
    ),
}


@pytest.mark.parametrize("nombre", NO_IDENTICAS)
def test_una_columna_parecida_pero_no_identica_no_se_reusa(nombre: str) -> None:
    buscada = var("titular", fn("minusculas"), fn("mayusculas"))
    base = definicion(macro(NO_IDENTICAS[nombre]))

    resuelto = resolver_macros(base, expr(buscada))

    assert resuelto.texto == "[$MACRO2$]"
    assert [c.numero for c in resuelto.nuevas] == [2]
    assert resuelto.reusadas == ()


def test_una_columna_con_valor_por_defecto_variantes_o_sin_expresion_no_se_reusa() -> None:
    malas = (
        macro(expr(TITULAR), valor_por_defecto="-"),
        macro(expr(TITULAR), variantes=(VarianteCampo("1_a_8", expresion=expr("x")),)),
        macro(None),
        macro(Expresion()),
    )
    base = definicion(*malas)

    resuelto = resolver_macros(base, expr(TITULAR))

    assert resuelto.texto == f"[$MACRO{len(malas) + 1}$]"
    assert len(resuelto.nuevas) == 1 and resuelto.reusadas == ()


def test_la_columna_numero_nunca_se_reusa() -> None:
    base = definicion()
    solo_variable = dataclasses.replace(base.definicion.campos[0], expresion=expr(var("telefono")))
    base = base._replace(definicion=dataclasses.replace(base.definicion, campos=(solo_variable,)))

    resuelto = resolver_macros(base, expr(var("telefono")))

    assert resuelto.texto == "[$MACRO1$]"
    assert len(resuelto.nuevas) == 1


def test_con_varias_identicas_se_reusa_la_de_menor_numero() -> None:
    base = definicion(macro(expr(var("saldo"))), macro(expr(TITULAR)), macro(expr(TITULAR)))

    resuelto = resolver_macros(base, expr(TITULAR))

    assert resuelto.texto == "[$MACRO2$]"
    assert [c.numero for c in resuelto.reusadas] == [2]


def test_la_misma_variable_repetida_agrega_una_sola_columna() -> None:
    resuelto = resolver_macros(definicion(), expr(TITULAR, " y ", TITULAR, " y ", var("saldo")))

    assert resuelto.texto == "[$MACRO1$] y [$MACRO1$] y [$MACRO2$]"
    assert [(c.numero, c.variable.nombre) for c in resuelto.nuevas] == [
        (1, "titular"),
        (2, "saldo"),
    ]
    assert resuelto.reusadas == ()


def test_una_columna_reusada_dos_veces_sale_una_vez_en_el_orden_del_texto() -> None:
    base = definicion(macro(expr(var("saldo"))), macro(expr(TITULAR)))

    resuelto = resolver_macros(base, expr(TITULAR, var("saldo"), TITULAR))

    assert [c.numero for c in resuelto.reusadas] == [2, 1]


# --- Errores (criterio 14) --------------------------------------------------------------------


@pytest.mark.parametrize("nombre", ["macro1", "whatsapp"])
def test_macro_o_whatsapp_con_funciones_lanza_funcion_no_admitida_por_funcion(nombre: str) -> None:
    mala = expr("a", var(nombre, fn("mayusculas"), fn("minusculas")), var("macro2", fn("x")))

    with pytest.raises(ExpresionInvalida) as error:
        resolver_macros(definicion(), mala)

    ubicaciones = [(p.codigo, p.nodo, p.funcion, p.nombre) for p in error.value.problemas]
    assert ubicaciones == [
        (CodigoTexto.FUNCION_NO_ADMITIDA, 1, 0, "mayusculas"),
        (CodigoTexto.FUNCION_NO_ADMITIDA, 1, 1, "minusculas"),
        (CodigoTexto.FUNCION_NO_ADMITIDA, 2, 0, "x"),
    ]


# --- Propiedades 10 a 13 ----------------------------------------------------------------------

_NOMBRES = ("titular", "saldo", "dias", "producto", "documento")
_FUNCIONES = (("mayusculas",), ("minusculas",), ("primeros", 3), ("primeros", 5), ("moneda",))


def _variable_al_azar(azar: random.Random) -> NodoVariable:
    funciones = tuple(
        fn(f[0], *f[1:]) for f in (azar.choice(_FUNCIONES) for _ in range(azar.randint(0, 2)))
    )
    return var(azar.choice(_NOMBRES), *funciones, obligatoria=azar.random() < 0.2)


def _expresion_al_azar(azar: random.Random) -> Expresion:
    nodos: list = []
    for _ in range(azar.randint(0, 8)):
        tipo = azar.random()
        if tipo < 0.3:
            nodos.append(NodoTexto(azar.choice(("Hola ", " - ", "pague ", "\n"))))
        elif tipo < 0.4:
            nodos.append(var(f"macro{azar.randint(1, 6)}"))
        elif tipo < 0.5:
            nodos.append(var("whatsapp"))
        else:
            nodos.append(_variable_al_azar(azar))
    return Expresion(tuple(nodos))


def _definicion_al_azar(azar: random.Random) -> DefinicionLeida:
    columnas = []
    for _ in range(azar.randint(0, 5)):
        forma = azar.random()
        if forma < 0.5:
            columnas.append(macro(Expresion((_variable_al_azar(azar),))))
        elif forma < 0.7:
            columnas.append(macro(Expresion((_variable_al_azar(azar), NodoTexto("!")))))
        elif forma < 0.85:
            columnas.append(macro(Expresion((_variable_al_azar(azar),)), valor_por_defecto="-"))
        else:
            columnas.append(macro(Expresion()))  # None no hace ida y vuelta: sale vacia
    base = definicion(*columnas)
    # Los orden y las posiciones no tienen por que ser contiguos.
    ordenes = tuple(sorted(azar.sample(range(40), len(base.ordenes))))
    return base._replace(ordenes=ordenes, posiciones=tuple(range(len(ordenes))))


def _casos():
    azar = random.Random(20261215)
    for _ in range(300):
        yield _definicion_al_azar(azar), _expresion_al_azar(azar)


def test_las_propiedades_de_resolver_macros_valen_en_300_casos_al_azar() -> None:
    total = 0
    for base, expresion in _casos():
        resuelto = resolver_macros(base, expresion)
        campos, salida = base.definicion.campos, resuelto.definicion.definicion.campos

        # 10: solo agrega al final; la entrada no cambia.
        assert salida[: len(campos)] == campos
        assert resuelto.definicion.ordenes[: len(base.ordenes)] == base.ordenes
        assert resuelto.definicion.posiciones[: len(base.posiciones)] == base.posiciones
        assert len(salida) == len(campos) + len(resuelto.nuevas)

        # 11: idempotencia.
        otra = resolver_macros(resuelto.definicion, expresion)
        assert otra.nuevas == () and otra.texto == resuelto.texto
        assert otra.definicion.definicion == resuelto.definicion.definicion

        # 12: ida y vuelta de cada marcador que viene de una variable de la cartera.
        cartera = [
            n for n in expresion.nodos if isinstance(n, NodoVariable) and not _es_marcador(n)
        ]
        ks = _marcadores_de_cartera(resuelto.texto, expresion)
        assert len(ks) == len(cartera)
        for k, nodo in zip(ks, cartera, strict=True):
            assert salida[k].expresion == Expresion((nodo,))

        # 13: serializable.
        dato = definicion_a_dict(resuelto.definicion)
        leida = definicion_desde_dict(dato, TABLA_RANGOS_POR_DEFECTO, VARIABLE_DIAS_AJUSTADOS)
        assert leida.definicion.campos == resuelto.definicion.definicion.campos
        assert leida.ordenes == resuelto.definicion.ordenes
        total += 1
    assert total == 300


def _es_marcador(nodo: NodoVariable) -> bool:
    return nodo.nombre == "whatsapp" or (
        nodo.nombre.startswith("macro") and nodo.nombre[5:].isdigit()
    )


def _marcadores_de_cartera(texto: str, expresion: Expresion) -> list[int]:
    """Los n de los `[$MACROn$]` del texto que no vienen de un `macroN` escrito en la expresion."""
    resultado, posicion = [], 0
    for nodo in expresion.nodos:
        if isinstance(nodo, NodoTexto):
            posicion += len(nodo.valor)
            continue
        if nodo.nombre == "whatsapp":
            posicion += len(mensaje.MARCADOR_WHATSAPP)
            continue
        encontrado = mensaje._MACRO.match(texto, posicion)
        assert encontrado is not None
        posicion = encontrado.end()
        if not _es_marcador(nodo):
            resultado.append(int(encontrado.group(1)))
    return resultado


# --- El tope de 5 macros (criterios 15 a 19) --------------------------------------------------


def macros_distintas(n: int) -> str:
    return " ".join(f"[$MACRO{i}$]" for i in range(1, n + 1))


def test_cinco_macros_distintas_pasan_y_seis_se_rechazan_con_n_y_maximo() -> None:
    mensaje.validar_tope_macros(macros_distintas(5))

    with pytest.raises(ErrorWhatsmkt) as error:
        mensaje.validar_tope_macros(macros_distintas(6))

    assert error.value.codigo is CodigoWhatsmkt.DEMASIADAS_MACROS
    assert dict(error.value.parametros) == {"n": 6, "maximo": 5}


def test_una_macro_repetida_cuenta_una_vez_y_whatsapp_no_cuenta() -> None:
    mensaje.validar_tope_macros(" ".join(["[$MACRO1$]"] * 7))
    mensaje.validar_tope_macros(macros_distintas(5) + " [whatsapp]")


def test_el_maximo_se_puede_dar() -> None:
    with pytest.raises(ErrorWhatsmkt):
        mensaje.validar_tope_macros(macros_distintas(3), maximo=2)


def test_el_contexto_guardado_rechaza_seis_macros_y_acepta_cinco() -> None:
    validar = contexto_mensaje(lambda: 4096).validar

    assert validar({"texto": macros_distintas(5)}) == ()
    [problema] = validar({"texto": macros_distintas(6)})
    assert problema.codigo is CodigoTexto.REGLA_DEL_CONTEXTO
    assert problema.codigo_contexto == "demasiadas_macros"
    assert dict(problema.parametros) == {"n": 6, "maximo": 5}


def test_las_tres_reglas_se_informan_juntas_en_el_orden_emoji_largo_macros() -> None:
    validar = contexto_mensaje(lambda: 50).validar
    texto = "😀 " + macros_distintas(6) + " " + "a" * 60

    problemas = validar({"texto": texto})

    assert [p.codigo_contexto for p in problemas] == [
        "mensaje_con_emoji",
        "mensaje_largo",
        "demasiadas_macros",
    ]


@pytest.mark.parametrize("nombre", ["macro0", "macro01", "macro1\u0662"])
def test_un_borde_de_macro_n_es_variable_de_cartera_no_macro(nombre: str) -> None:
    resuelto = resolver_macros(definicion(macro(expr(TITULAR))), expr(var(nombre)))

    assert resuelto.texto == "[$MACRO2$]"
    assert [n.variable.nombre for n in resuelto.nuevas] == [nombre]
