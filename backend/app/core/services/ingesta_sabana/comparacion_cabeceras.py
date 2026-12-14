"""Que cabeceras cambiaron entre dos versiones (V-9). Funcion pura: no lee base ni archivos."""

from collections.abc import Sequence
from typing import Any

from app.core.entities.carga import CabeceraRenombrada, DiferenciaCabeceras, FormatoCarga
from app.core.services.ingesta_sabana.reglas import es_vacio
from app.core.services.mapeador.similitud import normalizar_cabecera


def _por_identidad(cabeceras: Sequence[Any]) -> dict[str, str]:
    """`{cabecera normalizada: texto del archivo}` en orden de columna. Las vacias no cuentan y una
    repetida cuenta una vez (la primera)."""
    unicas: dict[str, str] = {}
    for cabecera in cabeceras:
        if not es_vacio(cabecera):
            unicas.setdefault(normalizar_cabecera(str(cabecera)), str(cabecera))
    return unicas


def _origen(formato: FormatoCarga, posicion: int) -> str | None:
    """La cabecera normalizada de una posicion base 1 del mapeo, o None si no hay cabecera ahi."""
    cabeceras = formato.cabeceras_originales
    if not 1 <= posicion <= len(cabeceras) or es_vacio(cabeceras[posicion - 1]):
        return None
    return normalizar_cabecera(str(cabeceras[posicion - 1]))


def comparar_formatos(consultada: FormatoCarga, comparada: FormatoCarga) -> DiferenciaCabeceras:
    """Lo que `consultada` agrega, quita y renombra frente a `comparada`.

    La identidad de una cabecera es su forma normalizada (la de la huella de formato): un cambio
    solo de orden, tildes o mayusculas no cuenta. Renombrada: una columna destino mapeada en las
    dos versiones con otra cabecera, cuando la de antes ya no esta en la consultada y la de ahora
    no estaba en la comparada. Con un mapeo vacio (version fallida por un mapeo guardado invalido)
    no hay renombradas. Los textos son los del archivo.
    """
    nuevas = _por_identidad(consultada.cabeceras_originales)
    viejas = _por_identidad(comparada.cabeceras_originales)
    columnas = consultada.mapeo.get("columnas") or {}
    columnas_antes = comparada.mapeo.get("columnas") or {}

    pares: list[tuple[int, str, str]] = []  # (posicion en la consultada, antes, ahora)
    for campo, posicion in columnas.items():
        ahora = _origen(consultada, posicion)
        antes = _origen(comparada, columnas_antes[campo]) if campo in columnas_antes else None
        if ahora and antes and ahora != antes and antes not in nuevas and ahora not in viejas:
            pares.append((posicion, antes, ahora))
    pares.sort()

    renombradas = tuple(CabeceraRenombrada(viejas[a], nuevas[b]) for _, a, b in pares)
    ya_contadas = {a for _, a, _ in pares} | {b for _, _, b in pares}
    agregadas = tuple(t for n, t in nuevas.items() if n not in viejas and n not in ya_contadas)
    quitadas = tuple(t for n, t in viejas.items() if n not in nuevas and n not in ya_contadas)
    # Sin grupos las dos tienen las mismas cabeceras, asi que solo puede diferir el orden.
    solo_orden = not (agregadas or quitadas or renombradas) and list(nuevas) != list(viejas)
    return DiferenciaCabeceras(agregadas, quitadas, renombradas, solo_orden)
