"""Todos los problemas de una definicion de carga, cada uno con su columna y su variante.

`GeneradorCargas` se detiene en la primera columna que no compila, porque para generar una carga
una falla basta. El editor necesita lo contrario: ver de una vez todo lo que hay que corregir y
donde. Aqui se comprueba cada columna y cada variante por separado, con las mismas reglas con que
las compilara el generador (las plantillas conservan sus topes crecientes, RF-54).
"""

from collections.abc import Iterable, Mapping
from dataclasses import replace
from typing import Any

from app.core.entities.definiciones_columnas import CodigoBloques
from app.core.entities.mapeo import DefinicionCarga, PlantillaInvalida
from app.core.entities.segmentacion import CriterioCalculado, PoliticaSinSegmento
from app.core.entities.texto_enriquecido import (
    LIMITES,
    CodigoTexto,
    Expresion,
    ExpresionInvalida,
    Problema,
)
from app.core.services.mapeo_campos.generador import (
    GeneradorCargas,
    limites_de_plantilla,
    variables_de,
)
from app.core.services.mapeo_campos.serializacion import DefinicionLeida, ProblemaDeDefinicion
from app.core.services.texto_enriquecido import evaluador, sintaxis


def diagnosticar_leida(
    leida: DefinicionLeida, variables: Iterable[str] | Mapping[str, Any]
) -> tuple[ProblemaDeDefinicion, ...]:
    """Lo mismo que `diagnosticar`, con la columna de cada problema en la posicion del pedido.

    El diagnostico cuenta las columnas ya ordenadas por `orden`; el pedido las identifica por su
    posicion en la lista (C-1), y `leida.posiciones` dice cual es cual.

    Por bloques, cada uno se diagnostica solo y sus problemas dicen de que segmento son.
    """
    if leida.bloques:
        return _de_bloques(leida, variables)
    return tuple(
        p if p.columna is None else replace(p, columna=leida.posiciones[p.columna])
        for p in diagnosticar(leida.definicion, variables)
    )


def diagnosticar(
    definicion: DefinicionCarga, variables: Iterable[str] | Mapping[str, Any]
) -> tuple[ProblemaDeDefinicion, ...]:
    """Los problemas de compilacion de la definicion; vacio si el generador la acepta."""
    tipos = variables_de(variables)
    problemas: list[ProblemaDeDefinicion] = []
    for indice, campo in enumerate(definicion.campos):
        problemas += _de_contenido(campo.plantilla, campo.expresion, tipos, indice, None)
        for variante in campo.variantes:
            problemas += _de_contenido(
                variante.plantilla or "", variante.expresion, tipos, indice, variante.segmento
            )
    if problemas:
        return tuple(problemas)
    return _del_conjunto(definicion, variables)


def _del_conjunto(
    definicion: DefinicionCarga, variables: Iterable[str] | Mapping[str, Any]
) -> tuple[ProblemaDeDefinicion, ...]:
    """Lo que solo se ve con la definicion entera: la segmentacion, los nombres..."""
    try:
        GeneradorCargas(definicion, variables)
    except PlantillaInvalida as error:
        problema = Problema(CodigoTexto.DEFINICION_INVALIDA, str(error))
        return (ProblemaDeDefinicion(problema, campo="definicion"),)
    return ()


def _de_bloques(
    leida: DefinicionLeida, variables: Iterable[str] | Mapping[str, Any]
) -> tuple[ProblemaDeDefinicion, ...]:
    problemas: list[ProblemaDeDefinicion] = []
    for bloque, vista in zip(leida.definicion.bloques, leida.bloques, strict=True):
        if vista.definicion.campos:  # sin columnas tiene su propio codigo, abajo
            problemas += (
                replace(p, segmento=bloque.segmento, campo=p.campo or "expresion")
                for p in diagnosticar_leida(vista, variables)
            )
    problemas += _bloques_sin_columnas(leida.definicion)
    return tuple(problemas) or _del_conjunto(leida.definicion, variables)


def _bloques_sin_columnas(definicion: DefinicionCarga) -> list[ProblemaDeDefinicion]:
    """Los bloques vacios, y los que la segmentacion necesita y no estan."""
    faltan = [b.segmento for b in definicion.bloques if not b.campos]
    presentes = {b.segmento for b in definicion.bloques}
    segmentacion = definicion.segmentacion
    if segmentacion is not None:
        if isinstance(segmentacion.criterio, CriterioCalculado):
            faltan += [r.clave for r in segmentacion.criterio.tabla if r.clave not in presentes]
        usa_comun = segmentacion.politica is PoliticaSinSegmento.USAR_POR_DEFECTO
        if usa_comun and None not in presentes:
            faltan.append(None)
    return [
        ProblemaDeDefinicion(
            Problema(
                CodigoTexto.DEFINICION_INVALIDA,
                "El bloque comun no tiene columnas"
                if segmento is None
                else f"El bloque del segmento {segmento!r} no tiene columnas",
                codigo_contexto=CodigoBloques.BLOQUE_SIN_COLUMNAS.value,
            ),
            None,
            segmento,
            "columnas",
        )
        for segmento in faltan
    ]


def _de_contenido(
    plantilla: str,
    expresion: Expresion | None,
    tipos: Mapping[str, Any],
    columna: int,
    segmento: str | None,
) -> list[ProblemaDeDefinicion]:
    limites = LIMITES
    try:
        if expresion is None:
            limites = limites_de_plantilla(plantilla)
            expresion = sintaxis.leer(plantilla, limites)
        encontrados = evaluador.validar(expresion, tipos, limites)
    except ExpresionInvalida as error:
        encontrados = error.problemas
    return [ProblemaDeDefinicion(problema, columna, segmento) for problema in encontrados]
