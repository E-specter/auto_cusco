"""Aceptacion de T-WM-B10 (fase 1): propiedades 10 a 13 de `resolver_macros`.

Las propiedades se comprueban sin Hypothesis (el proyecto no lo tiene): un generador propio de
definiciones y expresiones con `random.Random(SEMILLA)` fija, con al menos 200 casos. El generador
no reproduce la logica de la solucion: arma columnas compuestas, con texto fijo, con valor por
defecto, con variantes, obligatorias, con funciones, y mensajes con repeticiones y macros que no
existen. La guarda del final comprueba que los casos ejercitan cada forma; si no, las propiedades
serian verdes en vacio.

Criterios 10 (no modifica columnas existentes), 11 (idempotencia), 12 (ida y vuelta) y 13
(serializable). Datos sinteticos; nombres del catalogo de cartera.
"""

import copy
import random
import re
from collections import Counter
from collections.abc import Callable
from decimal import Decimal

from app.core.entities.mapeo import CampoSalida, DefinicionCarga, VarianteCampo
from app.core.entities.segmentacion import (
    TABLA_RANGOS_POR_DEFECTO,
    VARIABLE_DIAS_AJUSTADOS,
    CriterioCalculado,
    Segmentacion,
)
from app.core.entities.texto_enriquecido import (
    ArgumentoVariable,
    Expresion,
    LlamadaFuncion,
    Nodo,
    NodoTexto,
    NodoVariable,
)
from app.core.services.mapeo_campos.serializacion import (
    DefinicionLeida,
    definicion_a_dict,
    definicion_desde_dict,
)
from app.core.services.plataformas.whatsmkt.macros import resolver_macros
from app.core.services.plataformas.whatsmkt.plataforma import COLUMNA_NUMERO, ENCABEZADO_MACRO

SEMILLA = 20261215
CASOS = 240
MINIMO_POR_FORMA = 10  # cuantos casos, como minimo, deben ejercitar cada forma
MAXIMO_NODOS_MENSAJE = 6
PROBABILIDAD_REPETIR = 0.2  # tras una variable, repetirla: el caso «repetida» del guardia
PROBABILIDAD_NUMERO_VARIABLE = (
    0.5  # `número` con una variable de cartera: el caso «numero_identico»
)
MAXIMO_MACROS_DEFINICION = 5
ORDEN_MAXIMO = 40  # los `orden` de las columnas salen de 0 a 39, con huecos

NOMBRES_CARTERA = (
    "titular",
    "telefono",
    "monto_cuota",
    "saldo_capital_pendiente",
    "fecha_vencimiento_cuota",
)
FUNCIONES = (
    ("primeros", (8,)),
    ("primeros", (5,)),
    ("mayusculas", ()),
    ("reemplazar", ("a", "e")),
    ("sumar", (ArgumentoVariable("dias_atraso"),)),
    ("redondear", (Decimal("2.5"),)),
)
TEXTOS = ("Hola ", " gracias", "vence el ", " de ", "INFO")
VALORES_POR_DEFECTO = ("Cliente", "Sin dato")
MARCA_MACRO = re.compile(r"macro([1-9][0-9]*)")  # el nombre de una macro: macroN, con N desde 1
MARCA_WHATSAPP = "[whatsapp]"
FORMAS_CONTADAS = (
    "reusa",
    "nueva",
    "compuesta",
    "variantes",
    "por_defecto",
    "repetida",
    "numero_identico",
)


# --- Generador --------------------------------------------------------------------------------


def _funcion(rng: random.Random) -> LlamadaFuncion:
    nombre, args = rng.choice(FUNCIONES)
    return LlamadaFuncion(nombre, args)


def _variable(rng: random.Random) -> NodoVariable:
    funciones = tuple(_funcion(rng) for _ in range(rng.choice((0, 0, 0, 1, 2))))
    return NodoVariable(rng.choice(NOMBRES_CARTERA), funciones, rng.random() < 0.2)


def _campo(nombre: str, nodos: tuple[Nodo, ...]) -> CampoSalida:
    return CampoSalida(nombre=nombre, plantilla="", expresion=Expresion(nodos))


def _columna_numero(rng: random.Random) -> CampoSalida:
    # A veces su unico nodo es una variable de cartera: la columna `número` nunca se reusa.
    if rng.random() < PROBABILIDAD_NUMERO_VARIABLE:
        nodos: tuple[Nodo, ...] = (NodoVariable(rng.choice(NOMBRES_CARTERA)),)
    else:
        nodos = (NodoTexto("51"), NodoVariable("telefono"))
    return CampoSalida(
        nombre=COLUMNA_NUMERO, plantilla="", expresion=Expresion(nodos), celda_texto=True
    )


def _columna_de_macro(rng: random.Random, n: int, con_segmentacion: bool) -> CampoSalida:
    nombre = ENCABEZADO_MACRO.format(n=n)
    forma = rng.choice(
        ("simple", "simple", "con_funciones", "compuesta", "texto_fijo", "por_defecto", "variantes")
    )
    if forma == "variantes" and not con_segmentacion:
        forma = "simple"  # las variantes necesitan segmentacion
    variable = NodoVariable(rng.choice(NOMBRES_CARTERA))
    if forma == "simple":
        return _campo(nombre, (variable,))
    if forma == "con_funciones":
        return _campo(nombre, (_variable(rng),))
    if forma == "compuesta":
        return _campo(nombre, (NodoTexto(rng.choice(TEXTOS)), variable, NodoTexto(" ")))
    if forma == "texto_fijo":
        return _campo(nombre, (NodoTexto(rng.choice(TEXTOS)),))
    if forma == "por_defecto":
        return CampoSalida(
            nombre=nombre,
            plantilla="",
            expresion=Expresion((variable,)),
            valor_por_defecto=rng.choice(VALORES_POR_DEFECTO),
        )
    variante = VarianteCampo("1_a_8", expresion=Expresion((NodoTexto(rng.choice(TEXTOS)),)))
    return CampoSalida(
        nombre=nombre, plantilla="", expresion=Expresion((variable,)), variantes=(variante,)
    )


def _definicion(rng: random.Random) -> DefinicionLeida:
    """Una definicion como la lee el lector: columnas ordenadas por `orden`, con huecos, y un
    pedido en otro orden, asi que `posiciones` no es 0, 1, 2 y no coincide con los `orden`."""
    con_segmentacion = rng.random() < 0.7
    n_macros = rng.randint(0, MAXIMO_MACROS_DEFINICION)
    campos = [_columna_numero(rng)] + [
        _columna_de_macro(rng, n, con_segmentacion) for n in range(1, n_macros + 1)
    ]
    ordenes = tuple(sorted(rng.sample(range(ORDEN_MAXIMO), len(campos))))
    pedido = list(range(len(campos)))
    rng.shuffle(pedido)
    posiciones = tuple(pedido.index(indice) for indice in range(len(campos)))
    segmentacion = (
        Segmentacion(CriterioCalculado(variable_dias=VARIABLE_DIAS_AJUSTADOS))
        if con_segmentacion
        else None
    )
    return DefinicionLeida(
        DefinicionCarga("Definicion generada", tuple(campos), segmentacion),
        posiciones,
        ordenes,
    )


def _expresion(rng: random.Random, n_macros: int) -> Expresion:
    nodos: list[Nodo] = []
    for _ in range(rng.randint(1, MAXIMO_NODOS_MENSAJE)):
        azar = rng.random()
        if nodos and isinstance(nodos[-1], NodoVariable) and azar < PROBABILIDAD_REPETIR:
            nodos.append(nodos[-1])  # la misma variable otra vez: una columna, dos apariciones
        elif azar < 0.25:
            nodos.append(NodoTexto(rng.choice(TEXTOS)))
        elif azar < 0.75:
            nodos.append(_variable(rng))
        elif azar < 0.9:
            # Macros sin funciones, a veces fuera de la definicion (no se valida aqui).
            nodos.append(NodoVariable(f"macro{rng.randint(1, n_macros + 2)}"))
        else:
            nodos.append(NodoVariable("whatsapp"))
    return Expresion(tuple(nodos))


def _etiquetar(nodo: NodoVariable) -> str:
    return f"Etiqueta de {nodo.nombre}"


def _sin_etiqueta(_nodo: NodoVariable) -> None:
    return None


def casos() -> list[tuple[DefinicionLeida, Expresion, Callable[[NodoVariable], str | None]]]:
    """Los CASOS generados con la semilla fija: la misma lista en cada llamada."""
    rng = random.Random(SEMILLA)
    generados = []
    for indice in range(CASOS):
        entrada = _definicion(rng)
        expresion = _expresion(rng, len(entrada.definicion.campos) - 1)
        etiquetar = _etiquetar if indice % 2 == 0 else _sin_etiqueta
        generados.append((entrada, expresion, etiquetar))
    return generados


def _patron_del_texto(expresion: Expresion) -> tuple[re.Pattern[str], tuple[NodoVariable, ...]]:
    """Un patron que describe el texto esperado: lo literal se escapa y cada variable de cartera
    es un grupo que captura su `[$MACROk$]`, en el orden de los nodos."""
    partes: list[str] = []
    cartera: list[NodoVariable] = []
    for nodo in expresion.nodos:
        if isinstance(nodo, NodoTexto):
            partes.append(re.escape(nodo.valor))
        elif nodo.nombre == "whatsapp":
            partes.append(re.escape(MARCA_WHATSAPP))
        elif marca := MARCA_MACRO.fullmatch(nodo.nombre):
            partes.append(re.escape(f"[$MACRO{marca.group(1)}$]"))
        else:
            partes.append(r"\[\$MACRO(\d+)\$\]")  # el k de la columna; por eso se captura
            cartera.append(nodo)
    return re.compile("".join(partes)), tuple(cartera)


# --- Propiedades ------------------------------------------------------------------------------


def test_propiedad_10_nunca_modifica_una_columna_existente_y_solo_agrega_al_final() -> None:
    for indice, (entrada, expresion, etiquetar) in enumerate(casos()):
        original = copy.deepcopy(entrada)

        resultado = resolver_macros(entrada, expresion, etiquetar=etiquetar)

        n = len(entrada.definicion.campos)
        salida = resultado.definicion
        assert entrada == original, f"caso {indice}: la definicion de entrada cambio"
        assert salida.definicion.campos[:n] == entrada.definicion.campos, f"caso {indice}"
        assert salida.ordenes[:n] == entrada.ordenes, f"caso {indice}: los orden cambiaron"
        assert salida.posiciones[:n] == entrada.posiciones, f"caso {indice}: las posiciones"
        assert len(salida.definicion.campos) == n + len(resultado.nuevas), f"caso {indice}"
        nuevos_ordenes = salida.ordenes[n:]
        assert all(orden > max(entrada.ordenes) for orden in nuevos_ordenes), f"caso {indice}"
        assert list(nuevos_ordenes) == sorted(set(nuevos_ordenes)), f"caso {indice}: repetidos"
        assert all(p > max(entrada.posiciones) for p in salida.posiciones[n:]), f"caso {indice}"
        assert salida.definicion.segmentacion == entrada.definicion.segmentacion, f"caso {indice}"


def test_propiedad_11_idempotencia_resolver_otra_vez_no_agrega_columnas() -> None:
    for indice, (entrada, expresion, etiquetar) in enumerate(casos()):
        primera = resolver_macros(entrada, expresion, etiquetar=etiquetar)

        segunda = resolver_macros(primera.definicion, expresion, etiquetar=etiquetar)

        assert segunda.nuevas == (), f"caso {indice}: la segunda pasada agrego columnas"
        assert segunda.texto == primera.texto, f"caso {indice}: el texto cambio"
        assert segunda.definicion == primera.definicion, f"caso {indice}: la definicion cambio"


def test_propiedad_12_ida_y_vuelta_cada_macro_de_cartera_apunta_a_su_columna() -> None:
    for indice, (entrada, expresion, etiquetar) in enumerate(casos()):
        resultado = resolver_macros(entrada, expresion, etiquetar=etiquetar)
        patron, cartera = _patron_del_texto(expresion)

        encontrado = patron.fullmatch(resultado.texto)

        assert encontrado is not None, f"caso {indice}: el texto no sigue la expresion"
        campos = resultado.definicion.definicion.campos
        for nodo, grupo in zip(cartera, encontrado.groups(), strict=True):
            k = int(grupo)
            assert 1 <= k < len(campos), f"caso {indice}: [$MACRO{k}$] fuera de la definicion"
            assert campos[k].expresion == Expresion((nodo,)), (
                f"caso {indice}: [$MACRO{k}$] no apunta a {nodo.nombre} con sus funciones"
            )


def test_propiedad_13_la_definicion_resultado_pasa_por_la_forma_json_y_vuelve_igual() -> None:
    for indice, (entrada, expresion, etiquetar) in enumerate(casos()):
        resultado = resolver_macros(entrada, expresion, etiquetar=etiquetar)

        dato = definicion_a_dict(resultado.definicion)
        vuelta = definicion_desde_dict(dato, TABLA_RANGOS_POR_DEFECTO, VARIABLE_DIAS_AJUSTADOS)

        assert vuelta.definicion == resultado.definicion.definicion, f"caso {indice}"
        assert vuelta.ordenes == resultado.definicion.ordenes, f"caso {indice}"


# --- Guarda: los casos ejercitan las formas que importan --------------------------------------


def test_los_casos_generados_ejercitan_cada_forma_y_la_columna_numero_nunca_se_reusa() -> None:
    contar: Counter[str] = Counter()
    for entrada, expresion, etiquetar in casos():
        resultado = resolver_macros(entrada, expresion, etiquetar=etiquetar)
        campos = entrada.definicion.campos
        cartera = tuple(
            nodo
            for nodo in expresion.nodos
            if isinstance(nodo, NodoVariable)
            and not MARCA_MACRO.fullmatch(nodo.nombre)
            and nodo.nombre != "whatsapp"
        )

        assert all(columna.numero != 0 for columna in resultado.reusadas), "reuso el numero"
        if resultado.reusadas:
            contar["reusa"] += 1
        if resultado.nuevas:
            contar["nueva"] += 1
        if any(len(campo.expresion.nodos) > 1 for campo in campos[1:]):
            contar["compuesta"] += 1
        if any(campo.variantes for campo in campos):
            contar["variantes"] += 1
        if any(campo.valor_por_defecto for campo in campos):
            contar["por_defecto"] += 1
        if any(veces >= 2 for veces in Counter(cartera).values()):
            contar["repetida"] += 1
        if any(campos[0].expresion == Expresion((nodo,)) for nodo in cartera):
            contar["numero_identico"] += 1

    assert contar.total() > 0, "ningun caso generado"
    for forma in FORMAS_CONTADAS:
        assert contar[forma] >= MINIMO_POR_FORMA, (
            f"la forma {forma!r} aparece en {contar[forma]} casos; hacen falta {MINIMO_POR_FORMA}"
        )
    assert len(casos()) == CASOS, "el generador entrega los casos pedidos"
    assert CASOS >= 200, "las propiedades piden al menos 200 casos"
