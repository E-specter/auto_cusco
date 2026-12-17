"""El resumen y el guardado conjunto del mensaje de WhatsMKT con sus columnas por HTTP (T-WM-B11;
RF-WM-46 a RF-WM-49).

    POST /whatsmkt/mensajes/resumen-guardado                  que pasaria al guardar, sin escribir
    POST /whatsmkt/mensajes/{texto_id}/guardar-con-columnas   una version nueva del mensaje
    POST /whatsmkt/mensajes/guardar-con-columnas              un mensaje nuevo
    GET  /whatsmkt/mensajes/uso-macros                        que mensajes usan cada macro

El editor manda la expresion con variables de la cartera; el servidor la vuelve texto plano con
`[$MACROn$]` y agrega a la definicion por defecto las columnas que falten (`resolver_macros`). El
guardado escribe primero la definicion y despues el mensaje, sobre la version de la definicion que
el usuario vio (`definicion_id` y `version_base`): si ya no es la vigente, responde
`409 definicion_desactualizada` y no escribe nada. Si la definicion se escribio y el mensaje no, el
error del mensaje trae `definicion_guardada`.
"""

from typing import Any

from fastapi import APIRouter, Depends
from pydantic import BaseModel, field_validator

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_whatsmkt_postgres import RepositorioWhatsmktPostgres
from app.api.cartera import obtener_catalogo_cartera
from app.api.definiciones_columnas import obtener_servicio_definiciones
from app.api.errores import DetalleError, ErrorConCodigo
from app.api.respuestas import ModeloRespuesta
from app.api.texto_enriquecido import ExpresionEntrada, problema_respuesta
from app.api.textos_guardados import DetalleErrorTextoGuardado, obtener_servicio_textos_guardados
from app.core.entities.definiciones_columnas import LARGO_MAXIMO_ETIQUETA
from app.core.entities.texto_enriquecido import CodigoTexto
from app.core.entities.textos_guardados import (
    NombreDeTextoRepetido,
    TextoDeshabilitado,
    TextoNoEncontrado,
)
from app.core.entities.whatsmkt import CodigoWhatsmkt
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.plataformas.whatsmkt.guardado import (
    ColumnaDeResumen,
    DefinicionDesactualizada,
    GuardadoDeMensajeService,
    MensajeNoGuardado,
    PeticionDeGuardado,
    ResumenDeGuardado,
)
from app.core.services.plataformas.whatsmkt.uso_macros import UsoDeMacro, uso_de_macros
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.textos_guardados.servicio import TextoInvalido, TextosGuardadosService

router = APIRouter(prefix="/whatsmkt/mensajes", tags=["whatsmkt"])


def obtener_servicio_guardado_de_mensaje(
    textos: TextosGuardadosService = Depends(obtener_servicio_textos_guardados),
    definiciones: DefinicionesColumnasService = Depends(obtener_servicio_definiciones),
    catalogo: CatalogoCartera = Depends(obtener_catalogo_cartera),
) -> GuardadoDeMensajeService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba. El candado es el de
    PostgreSQL, tomado en una transaccion propia del repositorio de WhatsMKT."""
    repositorio = RepositorioWhatsmktPostgres(get_engine())
    return GuardadoDeMensajeService(
        repositorio,
        definiciones,
        textos,
        repositorio.bloquear_guardado_de_mensaje,
        catalogo,
    )


# --- Entrada ------------------------------------------------------------------------------------


class PeticionGuardadoWhatsmkt(BaseModel):
    """El mensaje del editor. `texto_id` es el mensaje o nulo si es nuevo; `nombre` solo cuenta si
    es nuevo. `etiquetas` va por indice (desde 0) de un nodo de `expresion`: la etiqueta de la
    columna nueva que ese nodo cree; un indice que no crea columna se ignora."""

    texto_id: int | None = None
    nombre: str | None = None
    expresion: ExpresionEntrada
    etiquetas: dict[int, str] = {}

    @field_validator("etiquetas")
    @classmethod
    def _etiquetas_validas(cls, etiquetas: dict[int, str]) -> dict[int, str]:
        for etiqueta in etiquetas.values():
            if not etiqueta.strip() or len(etiqueta) > LARGO_MAXIMO_ETIQUETA:
                raise ValueError(f"Una etiqueta tiene de 1 a {LARGO_MAXIMO_ETIQUETA} caracteres")
        return etiquetas


class GuardarMensajeWhatsmktEntrada(PeticionGuardadoWhatsmkt):
    """Lo del resumen, mas la definicion y la version sobre las que se armo (`definicion.id` y
    `definicion.version_actual` del resumen); nulos si no habia definicion por defecto. El mensaje
    lo da la ruta, no `texto_id`."""

    definicion_id: int | None = None
    version_base: int | None = None


def _peticion(
    entrada: PeticionGuardadoWhatsmkt,
    texto_id: int | None,
    definicion_id: int | None = None,
    version_base: int | None = None,
) -> PeticionDeGuardado:
    return PeticionDeGuardado(
        texto_id,
        entrada.nombre,
        entrada.expresion.model_dump(exclude_unset=True, exclude_none=True),
        entrada.etiquetas,
        definicion_id,
        version_base,
    )


# --- Respuesta ----------------------------------------------------------------------------------


class MensajeResumenWhatsmktRespuesta(ModeloRespuesta):
    id: int | None
    nombre: str
    version_actual: int | None
    version_nueva: int


class DefinicionResumenWhatsmktRespuesta(ModeloRespuesta):
    id: int
    nombre: str
    version_actual: int
    version_nueva: int | None  # nula si no hay columnas nuevas


class ColumnaResumenWhatsmktRespuesta(ModeloRespuesta):
    macro: int  # el n de [$MACROn$]
    columna: int  # su posicion en la definicion, contando `número` como la 1
    etiqueta: str | None


class ResumenGuardadoWhatsmktRespuesta(ModeloRespuesta):
    texto: str
    mensaje: MensajeResumenWhatsmktRespuesta
    definicion: DefinicionResumenWhatsmktRespuesta | None
    nuevas: list[ColumnaResumenWhatsmktRespuesta]
    reusadas: list[ColumnaResumenWhatsmktRespuesta]


class DefinicionGuardadaWhatsmktRespuesta(ModeloRespuesta):
    id: int
    nombre: str
    version: int


def _columnas(columnas: tuple[ColumnaDeResumen, ...]) -> list[ColumnaResumenWhatsmktRespuesta]:
    return [ColumnaResumenWhatsmktRespuesta(**vars(c)) for c in columnas]


def _respuesta(resumen: ResumenDeGuardado) -> ResumenGuardadoWhatsmktRespuesta:
    definicion = resumen.definicion
    return ResumenGuardadoWhatsmktRespuesta(
        texto=resumen.texto,
        mensaje=MensajeResumenWhatsmktRespuesta(**vars(resumen.mensaje)),
        definicion=None
        if definicion is None
        else DefinicionResumenWhatsmktRespuesta(**vars(definicion)),
        nuevas=_columnas(resumen.nuevas),
        reusadas=_columnas(resumen.reusadas),
    )


class MensajeUsoMacroWhatsmktRespuesta(ModeloRespuesta):
    id: int
    nombre: str
    deshabilitado: bool


class UsoMacroWhatsmktRespuesta(ModeloRespuesta):
    n: int  # el n de [$MACROn$]: una posicion del mensaje, no una columna de la definicion
    mensajes: list[MensajeUsoMacroWhatsmktRespuesta]


class UsoMacrosWhatsmktRespuesta(ModeloRespuesta):
    macros: list[UsoMacroWhatsmktRespuesta]


def _uso(uso: UsoDeMacro) -> UsoMacroWhatsmktRespuesta:
    return UsoMacroWhatsmktRespuesta(
        n=uso.n, mensajes=[MensajeUsoMacroWhatsmktRespuesta(**vars(m)) for m in uso.mensajes]
    )


# --- Errores ------------------------------------------------------------------------------------


class DetalleErrorGuardadoWhatsmkt(DetalleErrorTextoGuardado):
    """Un `400`: como el de `POST /textos-guardados` (`texto_guardado_invalido`, o
    `definicion_invalida` si la definicion con las columnas nuevas no vale). Con
    `definicion_guardada` solo si la definicion ya se habia escrito."""

    definicion_guardada: DefinicionGuardadaWhatsmktRespuesta | None = None


class DetalleErrorGuardadoConCodigoWhatsmkt(DetalleError):
    """Un `404` o `409`: el `codigo` de los textos guardados o `definicion_desactualizada`, que trae
    `definicion_id`, `nombre` y `version` de la definicion por defecto de ahora (nulos si ya no
    hay). Con `definicion_guardada` solo si la definicion ya se habia escrito."""

    codigo: CodigoTexto | CodigoWhatsmkt
    definicion_id: int | None = None
    nombre: str | None = None
    version: int | None = None
    definicion_guardada: DefinicionGuardadaWhatsmktRespuesta | None = None


RESPUESTAS: dict[int | str, dict[str, Any]] = {
    400: {
        "model": DetalleErrorGuardadoWhatsmkt,
        "description": "La expresion, el texto final, el nombre o la definicion no valen",
    },
    404: {
        "model": DetalleErrorGuardadoConCodigoWhatsmkt,
        "description": "No existe el texto, o es de otro contexto",
    },
    409: {
        "model": DetalleErrorGuardadoConCodigoWhatsmkt,
        "description": "`definicion_desactualizada` (solo al guardar; no se escribio nada), el "
        "texto esta deshabilitado o el nombre ya existe",
    },
}


def _error(causa: Exception, extra: dict[str, Any] | None = None) -> ErrorConCodigo:
    """El error del servicio como el de los textos guardados; uno que no se conoce se relanza."""
    extra = extra or {}
    if isinstance(causa, (TextoInvalido, DefinicionInvalida)):
        codigo = (
            CodigoTexto.TEXTO_GUARDADO_INVALIDO
            if isinstance(causa, TextoInvalido)
            else CodigoTexto.DEFINICION_INVALIDA
        )
        problemas = [problema_respuesta(p.problema, p).model_dump() for p in causa.problemas]
        return ErrorConCodigo(400, str(causa), codigo, {"problemas": problemas, **extra})
    if isinstance(causa, TextoNoEncontrado):
        return ErrorConCodigo(404, str(causa), CodigoTexto.TEXTO_GUARDADO_NO_ENCONTRADO, extra)
    if isinstance(causa, TextoDeshabilitado):
        return ErrorConCodigo(409, str(causa), CodigoTexto.TEXTO_GUARDADO_DESHABILITADO, extra)
    if isinstance(causa, NombreDeTextoRepetido):
        return ErrorConCodigo(409, str(causa), CodigoTexto.NOMBRE_REPETIDO, extra)
    if isinstance(causa, DefinicionDesactualizada):
        ahora = {
            "definicion_id": causa.definicion_id,
            "nombre": causa.nombre,
            "version": causa.version,
        }
        return ErrorConCodigo(409, str(causa), CodigoWhatsmkt.DEFINICION_DESACTUALIZADA, ahora)
    raise causa


_CONOCIDOS = (
    TextoInvalido,
    DefinicionInvalida,
    TextoNoEncontrado,
    TextoDeshabilitado,
    NombreDeTextoRepetido,
    DefinicionDesactualizada,
)


# --- Endpoints ----------------------------------------------------------------------------------


@router.get(
    "/uso-macros",
    summary="Que mensajes usan cada macro",
    response_model=UsoMacrosWhatsmktRespuesta,
)
def uso_macros(
    textos: TextosGuardadosService = Depends(obtener_servicio_textos_guardados),
) -> UsoMacrosWhatsmktRespuesta:
    """Por cada numero de macro que usa algun mensaje, de menor a mayor, los mensajes que la usan
    (habilitados o no), por nombre. Solo cuenta la version vigente de cada uno."""
    return UsoMacrosWhatsmktRespuesta(macros=[_uso(u) for u in uso_de_macros(textos)])


@router.post(
    "/resumen-guardado",
    summary="Que pasaria al guardar el mensaje con sus columnas, sin escribir nada",
    response_model=ResumenGuardadoWhatsmktRespuesta,
    responses=RESPUESTAS,
)
def resumen_de_guardado(
    entrada: PeticionGuardadoWhatsmkt,
    servicio: GuardadoDeMensajeService = Depends(obtener_servicio_guardado_de_mensaje),
) -> ResumenGuardadoWhatsmktRespuesta:
    """El texto que se guardaria, la version del mensaje y la de la definicion por defecto, y las
    columnas que se agregarian (`nuevas`) o se reusarian (`reusadas`). No escribe nada."""
    try:
        return _respuesta(servicio.resumen(_peticion(entrada, entrada.texto_id)))
    except _CONOCIDOS as error:
        raise _error(error) from error


def _guardar(
    servicio: GuardadoDeMensajeService, entrada: GuardarMensajeWhatsmktEntrada, texto_id: int | None
) -> ResumenGuardadoWhatsmktRespuesta:
    peticion = _peticion(entrada, texto_id, entrada.definicion_id, entrada.version_base)
    try:
        return _respuesta(servicio.guardar(peticion))
    except MensajeNoGuardado as error:
        guardada = DefinicionGuardadaWhatsmktRespuesta(**vars(error.definicion_guardada))
        extra = {"definicion_guardada": guardada.model_dump()}
        raise _error(error.causa, extra) from error
    except _CONOCIDOS as error:
        raise _error(error) from error


@router.post(
    "/{texto_id}/guardar-con-columnas",
    summary="Una version nueva del mensaje, con las columnas que le faltan a la definicion",
    response_model=ResumenGuardadoWhatsmktRespuesta,
    responses=RESPUESTAS,
)
def guardar_version_con_columnas(
    texto_id: int,
    entrada: GuardarMensajeWhatsmktEntrada,
    servicio: GuardadoDeMensajeService = Depends(obtener_servicio_guardado_de_mensaje),
) -> ResumenGuardadoWhatsmktRespuesta:
    """Escribe primero la definicion (si hay columnas nuevas) y despues la version del mensaje,
    dentro del candado de WhatsMKT. Responde con lo que quedo guardado."""
    return _guardar(servicio, entrada, texto_id)


@router.post(
    "/guardar-con-columnas",
    summary="Un mensaje nuevo, con las columnas que le faltan a la definicion",
    response_model=ResumenGuardadoWhatsmktRespuesta,
    responses=RESPUESTAS,
)
def guardar_mensaje_nuevo_con_columnas(
    entrada: GuardarMensajeWhatsmktEntrada,
    servicio: GuardadoDeMensajeService = Depends(obtener_servicio_guardado_de_mensaje),
) -> ResumenGuardadoWhatsmktRespuesta:
    """Como la version, pero crea el mensaje `nombre` con su version 1."""
    return _guardar(servicio, entrada, None)
