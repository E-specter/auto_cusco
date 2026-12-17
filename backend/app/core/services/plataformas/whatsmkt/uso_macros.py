"""Que mensajes usan cada macro (RF-WM-50): la base de la pantalla de uso y de la regla de borrado
de columnas (T-WM-B16).

Un `[$MACROn$]` es una posicion, no una columna: aqui se cuenta por numero `n`, sin mirar la
definicion. Solo cuenta la version vigente de cada mensaje del contexto, habilitado o no.
"""

from dataclasses import dataclass

from app.core.services.plataformas.whatsmkt import mensaje
from app.core.services.plataformas.whatsmkt.contexto import CLAVE_CONTEXTO_MENSAJE
from app.core.services.textos_guardados.servicio import TextosGuardadosService


@dataclass(frozen=True)
class MensajeQueUsaMacro:
    id: int
    nombre: str
    deshabilitado: bool


@dataclass(frozen=True)
class UsoDeMacro:
    n: int
    mensajes: tuple[MensajeQueUsaMacro, ...]


def uso_de_macros(textos: TextosGuardadosService) -> tuple[UsoDeMacro, ...]:
    """Una entrada por macro que usa algun mensaje, de menor a mayor `n`; dentro, los mensajes en
    el orden de `textos.listar` (por nombre). Uno que repite una macro sale una vez en ella."""
    por_macro: dict[int, list[MensajeQueUsaMacro]] = {}
    for resumen in textos.listar(CLAVE_CONTEXTO_MENSAJE, incluir_deshabilitados=True):
        contenido = textos.obtener(resumen.id).version.contenido.get("texto")
        usa = MensajeQueUsaMacro(resumen.id, resumen.nombre, resumen.deshabilitado_en is not None)
        macros = mensaje.marcadores_del_texto(
            contenido if isinstance(contenido, str) else ""
        ).macros
        for n in macros:
            por_macro.setdefault(n, []).append(usa)
    return tuple(UsoDeMacro(n, tuple(por_macro[n])) for n in sorted(por_macro))
