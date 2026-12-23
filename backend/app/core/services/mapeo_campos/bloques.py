"""Que columnas salen de cada bloque y que bloques comparten archivo (T-HI-B15).

Una sola copia de cada regla: la usan la validacion sin guardar, la previsualizacion y la descarga.
Aqui no se conoce ninguna plataforma: llegan sus reglas.
"""

import re
from collections.abc import Hashable
from dataclasses import dataclass, replace

from app.core.entities.mapeo import BloqueCarga, CampoSalida, DefinicionCarga, TipoSalida
from app.core.entities.plataformas import ReglasPlataforma


@dataclass(frozen=True)
class ArchivoDeDefinicion:
    """Un archivo de la carga: su numero (desde 1), sus segmentos y las columnas que lo forman (las
    de su primer bloque: los demas tienen los mismos encabezados, tipos y formatos)."""

    numero: int
    segmentos: tuple[str | None, ...]
    campos: tuple[CampoSalida, ...]


def columnas_del_speech(marcador: str, speech: str) -> tuple[int, ...]:
    """Las columnas que el speech nombra, sin repetir y por orden de primera aparicion."""
    antes, despues = marcador.split("{n}")
    patron = f"{re.escape(antes)}([0-9]+){re.escape(despues)}"
    # [:9]: ninguna columna pasa de ahi, y `int` no admite un numero de miles de digitos
    return tuple(dict.fromkeys(int(n[:9]) for n in re.findall(patron, speech)))


def columnas_que_salen(
    definicion: DefinicionCarga, reglas: ReglasPlataforma | None
) -> DefinicionCarga:
    """La definicion con lo que sale en el archivo: de un bloque con speech, las columnas fijas y
    las que el speech nombra. Sin speech (o sin una plataforma que lo lleve), todas."""
    if reglas is None or reglas.speech is None or not definicion.bloques:
        return definicion
    fijas = len(reglas.columnas_fijas)

    def recortar(bloque: BloqueCarga) -> BloqueCarga:
        if bloque.speech is None:
            return bloque
        nombradas = set(columnas_del_speech(reglas.speech.marcador, bloque.speech))
        campos = tuple(
            campo
            for i, campo in enumerate(bloque.campos)
            if i < fijas or i - fijas + 1 in nombradas
        )
        return replace(bloque, campos=campos)

    return replace(definicion, bloques=tuple(map(recortar, definicion.bloques)))


def archivos_de(definicion: DefinicionCarga) -> tuple[ArchivoDeDefinicion, ...]:
    """Un archivo por cada speech y estructura distintos, numerados por su primer bloque. Sin
    bloques es uno solo. Un bloque sin columnas no entra."""
    bloques = definicion.bloques or (BloqueCarga(None, definicion.campos),)
    grupos: dict[tuple, list[BloqueCarga]] = {}
    for bloque in bloques:
        if bloque.campos:
            clave = (bloque.speech, tuple(map(_estructura, bloque.campos)))
            grupos.setdefault(clave, []).append(bloque)
    return tuple(
        ArchivoDeDefinicion(numero, tuple(b.segmento for b in grupo), grupo[0].campos)
        for numero, grupo in enumerate(grupos.values(), start=1)
    )


def _estructura(campo: CampoSalida) -> Hashable:
    """Lo que distingue una columna en el archivo; el formato, solo si su tipo lo aplica."""
    formato: Hashable = None
    if campo.tipo is TipoSalida.FECHA:
        formato = (campo.patron_fecha, campo.formato_fecha)
    elif campo.tipo is TipoSalida.FINANCIERO:
        formato = campo.formato_financiero
    return (campo.nombre, campo.tipo, formato, campo.celda_texto)
