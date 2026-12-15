"""Del mensaje del editor al texto plano que se guarda, y las columnas de macro que eso agrega
(RF-WM-46, RF-WM-49, RF-WM-50; §6.1 del plan).

El editor escribe una `Expresion` con variables de la cartera y sus funciones. El mensaje guardado
es texto plano con `[$MACROn$]` (RF-WM-17); cada variable de la cartera pasa a la macro de una
columna de la definicion que tenga exactamente esa variable, o a una columna nueva al final. Nunca
se modifica una columna existente: solo se agregan, asi la idempotencia vale (resolver otra vez no
agrega nada). Funcion pura: no lee ni escribe la base.
"""

import re
from collections.abc import Callable
from dataclasses import dataclass, replace

from app.core.entities.mapeo import CampoSalida, TipoSalida
from app.core.entities.texto_enriquecido import (
    Expresion,
    ExpresionInvalida,
    NodoTexto,
    NodoVariable,
)
from app.core.services.mapeo_campos.serializacion import DefinicionLeida
from app.core.services.plataformas.whatsmkt.contexto_texto import VARIABLE_WHATSAPP
from app.core.services.plataformas.whatsmkt.mensaje import MARCADOR_WHATSAPP
from app.core.services.plataformas.whatsmkt.plataforma import ENCABEZADO_MACRO
from app.core.services.texto_enriquecido.uso import problemas_de_funciones

_MACRO_ESCRITA = re.compile(r"macro([1-9][0-9]*)")


@dataclass(frozen=True)
class ColumnaDeMacro:
    numero: int  # n de [$MACROn$]: la columna n + 1 de la definicion
    variable: NodoVariable  # la variable con sus funciones que lleva la columna


@dataclass(frozen=True)
class MacrosResueltas:
    texto: str  # el mensaje en texto plano, con [$MACROn$] y [whatsapp]
    definicion: DefinicionLeida  # la definicion con las columnas nuevas al final
    nuevas: tuple[ColumnaDeMacro, ...]  # en el orden en que se agregaron
    reusadas: tuple[ColumnaDeMacro, ...]  # las que ya estaban, sin repetir, en el orden del texto


def _es_marcador(nodo: NodoVariable) -> bool:
    return nodo.nombre == VARIABLE_WHATSAPP or _MACRO_ESCRITA.fullmatch(nodo.nombre) is not None


def _reusable(campo: CampoSalida, variable: NodoVariable) -> bool:
    """Una columna de macro cuyo unico contenido es esa variable, sin variantes ni valor por
    defecto (§6.1 del plan)."""
    return (
        campo.expresion is not None
        and campo.expresion.nodos == (variable,)
        and not campo.variantes
        and campo.valor_por_defecto is None
    )


def resolver_macros(
    definicion: DefinicionLeida,
    expresion: Expresion,
    etiquetar: Callable[[NodoVariable], str | None] = lambda _: None,
) -> MacrosResueltas:
    """El texto plano de `expresion` y la definicion con las columnas de macro que le faltan.

    `macroN` y `whatsapp` pasan a `[$MACROn$]` y `[whatsapp]` sin comprobar que la macro exista
    (eso es `macro_inexistente`, RF-WM-25); con funciones lanza `ExpresionInvalida`
    (`funcion_no_admitida`). Cualquier otra variable usa la columna idéntica de menor número o una
    nueva al final, con la etiqueta que da `etiquetar`.
    """
    mal = tuple(
        p for p in problemas_de_funciones(expresion) if _es_marcador(expresion.nodos[p.nodo])
    )
    if mal:
        raise ExpresionInvalida(mal)

    leida = definicion
    nuevas: list[ColumnaDeMacro] = []
    reusadas: dict[int, ColumnaDeMacro] = {}
    partes: list[str] = []
    for nodo in expresion.nodos:
        if isinstance(nodo, NodoTexto):
            partes.append(nodo.valor)
        elif nodo.nombre == VARIABLE_WHATSAPP:
            partes.append(MARCADOR_WHATSAPP)
        elif escrita := _MACRO_ESCRITA.fullmatch(nodo.nombre):
            partes.append(f"[$MACRO{escrita.group(1)}$]")
        else:
            campos = leida.definicion.campos
            # La columna 0 es `número`; la columna k es la macro k.
            k = next((i for i in range(1, len(campos)) if _reusable(campos[i], nodo)), None)
            if k is None:
                k = len(campos)
                columna = CampoSalida(
                    ENCABEZADO_MACRO.format(n=k),
                    "",
                    TipoSalida.TEXTO,
                    expresion=Expresion((nodo,)),
                    celda_texto=True,
                    etiqueta=etiquetar(nodo),
                )
                leida = leida._replace(
                    definicion=replace(leida.definicion, campos=(*campos, columna)),
                    posiciones=(*leida.posiciones, max(leida.posiciones, default=-1) + 1),
                    ordenes=(*leida.ordenes, max(leida.ordenes, default=-1) + 1),
                )
                nuevas.append(ColumnaDeMacro(k, nodo))
            elif k <= len(definicion.definicion.campos) - 1:
                reusadas.setdefault(k, ColumnaDeMacro(k, nodo))
            partes.append(f"[$MACRO{k}$]")
    return MacrosResueltas("".join(partes), leida, tuple(nuevas), tuple(reusadas.values()))
