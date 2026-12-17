"""Una macro en uso no cambia de numero al guardar una version de la definicion (T-WM-B16).

Es el `RevisarCambio` de WhatsMKT (T-HI-B10; RF-WM-56). Una macro `i` (la columna de indice `i`)
esta en uso si la version vigente de algun mensaje, habilitado o no, nombra `[$MACROi$]`
(`uso_de_macros`). Queda afectada si ninguna columna nueva desciende de ella o si la que desciende
esta en otra posicion.

Que columna es cual (D1): una columna nueva con `origen` desciende de esa columna de la base. Las
que no lo traen, en este orden y resolviendo cada paso para todas antes del siguiente (asi el
resultado no depende del orden en que se recorren):

1. la de la base en su misma posicion, si tiene el mismo contenido y nadie la reclama;
2. la unica columna de la base sin reclamar con ese contenido (se movio); con dos candidatas, o con
   dos columnas nuevas que reclaman la misma, no se adivina y se sigue;
3. la de la base en su misma posicion, si tiene el mismo nombre y nadie la reclama (se edito);
4. si no, es nueva.

Reclamada: nombrada como `origen` por otra columna o asignada en un paso anterior. El contenido es
la columna guardada sin `nombre` ni `orden`, comparada tal cual: base y nueva tienen la misma forma.

Los numeros de columna que se informan (`n = i + 1`) son los de la version base:

- `macro_en_uso_borrar`: por cada columna borrada que afecta a alguna macro en uso (ella misma o las
  posteriores que quedaron en otra posicion). `columna` es `None`: ya no hay fila.
- `macro_en_uso_mover`: por cada macro en uso afectada que sigue en la definicion y cuya posicion
  no se explica solo por los borrados. `columna` es su indice en `nuevo["columnas"]`.

Primero los `borrar` y despues los `mover`, cada grupo de menor a mayor `n`. `lista` son los
mensajes afectados, entre «» y separados por `, `, cada uno una vez y por nombre.

Bloqueos (D7): el revisor corre DENTRO del bloqueo de la fila de la definicion y solo LEE los
textos, con consultas sin `FOR UPDATE`. Nunca toma el candado del guardado conjunto: el orden es
candado, definicion, texto, y tomarlo aqui seria el inverso (un interbloqueo que PostgreSQL no
detecta entre conexiones). Los textos solo se leen si alguna macro de la base se borro o cambio de
posicion.
"""

from collections import Counter
from collections.abc import Callable, Mapping
from typing import Any

from app.core.entities.nombres import normalizar_nombre
from app.core.entities.plataformas import CambioDeVersion, ProblemaDeCambio, RevisarCambio
from app.core.services.plataformas.whatsmkt.uso_macros import MensajeQueUsaMacro, uso_de_macros
from app.core.services.textos_guardados.servicio import TextosGuardadosService

MACRO_EN_USO_BORRAR = "macro_en_uso_borrar"
MACRO_EN_USO_MOVER = "macro_en_uso_mover"

# El mismo texto de `whatsmkt.codigo.<codigo>` en es.json (§17.9), ya con sus valores.
_FRASES = {
    MACRO_EN_USO_BORRAR: "No se puede borrar la columna {n} de la versión guardada: "
    "cambiaría las macros de {lista}. Edita primero esos mensajes.",
    MACRO_EN_USO_MOVER: "Este cambio movería la columna {n} de la versión guardada: "
    "cambiaría las macros de {lista}. Edita primero esos mensajes.",
}


def revisor_de_macros(textos: Callable[[], TextosGuardadosService]) -> RevisarCambio:
    """El revisor de WhatsMKT. `textos` se llama solo si hace falta leer los mensajes."""

    def revisar(cambio: CambioDeVersion) -> list[ProblemaDeCambio]:
        destino = _destino(cambio)  # indice de la base -> posicion nueva, de las que siguen
        borradas = [i for i in range(1, len(cambio.base["columnas"])) if i not in destino]
        if not borradas and all(destino[i] == i for i in destino if i):
            return []
        uso = {u.n: u.mensajes for u in uso_de_macros(textos())}
        # (n, mensajes) de las macros en uso que existen en la base y no quedaron donde estaban
        afectadas = {
            i: uso[i] for i in uso if 0 < i < len(cambio.base["columnas"]) and destino.get(i) != i
        }
        problemas = []
        for d in borradas:
            mensajes = [
                m for i in afectadas if i == d or (i > d and i in destino) for m in afectadas[i]
            ]
            if mensajes:
                problemas.append(_problema(MACRO_EN_USO_BORRAR, d + 1, mensajes, None))
        for i in afectadas:
            if i in destino and destino[i] != i - sum(d < i for d in borradas):
                problemas.append(_problema(MACRO_EN_USO_MOVER, i + 1, afectadas[i], destino[i]))
        return problemas

    return revisar


def _destino(cambio: CambioDeVersion) -> dict[int, int]:
    """De cada columna de la base que sigue en la definicion, su posicion nueva."""
    base = cambio.base["columnas"]
    nuevo = cambio.nuevo["columnas"]
    destino = {o: j for j, o in enumerate(cambio.origenes) if o is not None}

    def igual(k: int, j: int) -> bool:
        return _contenido(base[k]) == _contenido(nuevo[j])

    pendientes = [j for j, o in enumerate(cambio.origenes) if o is None]
    for j in pendientes:  # 1. misma posicion y mismo contenido
        if j < len(base) and j not in destino and igual(j, j):
            destino[j] = j
    pendientes = [j for j in pendientes if j not in destino.values()]
    candidatas = {  # 2. una sola columna de la base con ese contenido, que nadie mas reclama
        j: [k for k in range(len(base)) if k not in destino and igual(k, j)] for j in pendientes
    }
    reclamos = Counter(c[0] for c in candidatas.values() if len(c) == 1)
    for j, c in candidatas.items():
        if len(c) == 1 and reclamos[c[0]] == 1:
            destino[c[0]] = j
    for j in pendientes:  # 3. misma posicion y mismo nombre: editada en su lugar
        if j not in destino.values() and j < len(base) and j not in destino:
            if base[j]["nombre"] == nuevo[j]["nombre"]:
                destino[j] = j
    return destino


def _contenido(columna: Mapping[str, Any]) -> dict[str, Any]:
    """Todo lo guardado de la columna menos `nombre` y `orden` (la posicion)."""
    return {k: v for k, v in columna.items() if k not in ("nombre", "orden")}


def _problema(
    codigo: str, n: int, mensajes: list[MensajeQueUsaMacro], columna: int | None
) -> ProblemaDeCambio:
    unicos = {m.id: m for m in mensajes}.values()
    lista = ", ".join(
        f"«{m.nombre}»" for m in sorted(unicos, key=lambda m: (normalizar_nombre(m.nombre), m.id))
    )
    return ProblemaDeCambio(
        codigo, _FRASES[codigo].format(n=n, lista=lista), columna, {"n": n, "lista": lista}
    )
