"""El guardado conjunto del mensaje de WhatsMKT sobre dobles en memoria (T-WM-B11).

Los servicios reales (definiciones, textos guardados, contexto del editor y guardado) armados sobre
los repositorios en memoria. Una definicion por defecto (id 1) con `número` y dos macros, y un
mensaje de partida que usa la primera. Todo sintetico.
"""

from collections.abc import Callable
from contextlib import AbstractContextManager, nullcontext
from types import SimpleNamespace
from typing import Any

from app.core.entities.whatsmkt import ConfiguracionWhatsmkt
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.plataformas.whatsmkt.contexto import (
    CLAVE_CONTEXTO_MENSAJE,
    contexto_mensaje,
)
from app.core.services.plataformas.whatsmkt.guardado import GuardadoDeMensajeService
from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from tests.ayudas.previa_whatsmkt_falsos import MOMENTO, RepositorioWhatsmktFalso
from tests.definiciones_memoria import RepositorioEnMemoria
from tests.textos_memoria import RepositorioTextosEnMemoria

DEFINICION_ID = 1


def texto(valor: str) -> dict[str, Any]:
    return {"tipo": "texto", "valor": valor}


def variable(nombre: str, *funciones: tuple[str, ...]) -> dict[str, Any]:
    return {
        "tipo": "variable",
        "nombre": nombre,
        "funciones": [{"nombre": f[0], "args": list(f[1:])} for f in funciones],
    }


def expresion(*nodos: dict[str, Any]) -> dict[str, Any]:
    return {"nodos": list(nodos)}


def _columna(nombre: str, orden: int, nodos: list[dict], etiqueta: str | None) -> dict[str, Any]:
    columna: dict[str, Any] = {
        "nombre": nombre,
        "orden": orden,
        "tipo": "texto",
        "expresion": {"nodos": nodos},
        "celda_texto": True,
    }
    if etiqueta:
        columna["etiqueta"] = etiqueta
    return columna


def definicion_inicial() -> dict[str, Any]:
    """`número` y dos macros: el titular y el vencimiento, cada una con su etiqueta."""
    return {
        "nombre": "Contactos WhatsMKT",
        "plataforma": "whatsmkt",
        "columnas": [
            _columna("número", 0, [texto("51"), variable("telefono")], None),
            _columna("[$MARCRO1$]", 1, [variable("titular")], "Nombres del titular"),
            _columna("[$MARCRO2$]", 2, [variable("fecha_vencimiento_cuota")], "Vencimiento"),
        ],
    }


class Entorno:
    """Los servicios y los repositorios que la prueba mira. `candado` es el del servicio."""

    def __init__(
        self,
        candado: Callable[[], AbstractContextManager[object]] = nullcontext,
        con_definicion: bool = True,
        repo_definiciones: RepositorioEnMemoria | None = None,
        repo_textos: RepositorioTextosEnMemoria | None = None,
    ) -> None:
        self.repo_definiciones = repo_definiciones or RepositorioEnMemoria()
        self.repo_textos = repo_textos or RepositorioTextosEnMemoria()
        self.whatsmkt = RepositorioWhatsmktFalso(
            configuracion=ConfiguracionWhatsmkt(
                actualizado_en=MOMENTO,
                definicion_defecto_id=DEFINICION_ID if con_definicion else None,
            )
        )
        self.definiciones = DefinicionesColumnasService(
            self.repo_definiciones,
            contexto_cartera(CatalogoCartera()),
            RegistroPlataformas([REGLAS_WHATSMKT]),
        )
        if con_definicion:
            self.definiciones.crear(definicion_inicial())
        contexto = contexto_mensaje(lambda: self.whatsmkt.obtener_configuracion().tope_mensaje)
        self.textos = TextosGuardadosService(
            self.repo_textos, RegistroContextosGuardados([contexto])
        )
        self.guardado = GuardadoDeMensajeService(
            self.whatsmkt,
            self.definiciones,
            self.textos,
            candado,
        )

    def crear_mensaje(self, nombre: str = "Preventivo", contenido: str = "Hola [$MACRO1$]") -> int:
        return self.textos.crear(CLAVE_CONTEXTO_MENSAJE, nombre, {"texto": contenido}).texto.id

    @property
    def definicion(self) -> SimpleNamespace:
        """El id y la version vigente de la definicion por defecto: la base de un guardado."""
        guardada = self.repo_definiciones.obtener(DEFINICION_ID)
        return SimpleNamespace(id=guardada.id, version=guardada.vigente.numero)

    def columnas(self) -> list[dict[str, Any]]:
        return self.repo_definiciones.obtener(DEFINICION_ID).vigente.contenido["columnas"]
