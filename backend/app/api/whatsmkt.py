"""Adaptador de entrada HTTP del modulo WhatsMKT (docs/requerimientos-whatsmkt.md).

Primer corte (T-WM-B1), configuracion y segmentos:

    GET  /whatsmkt/configuracion   horarios, plantilla del nombre, definicion por defecto, topes
    PUT  /whatsmkt/configuracion   actualizacion parcial (como la de MOWA MES)
    GET  /whatsmkt/segmentos       de menor a mayor
    PUT  /whatsmkt/segmentos       elige el mensaje de cada uno de los 6 rangos de Cartera

Una regla de negocio rota responde `422` con `{detail, codigo}`, donde `codigo` es de
`CodigoWhatsmkt` (el frontend lo traduce como `whatsmkt.codigo.<codigo>`). Un campo mal formado
(una hora que no es HH:MM, un tope menor que 1, un `null` donde no cabe, otras claves de
segmento) responde el `422` de validacion de FastAPI.
Los adjuntos (biblioteca de RF-WM-30) van en B5: B1 deja solo el repositorio.
"""

from dataclasses import replace
from datetime import datetime, time
from typing import Annotated

from fastapi import APIRouter, Body, Depends, HTTPException
from fastapi.exceptions import RequestValidationError
from pydantic import AfterValidator, BaseModel, Field

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.adapters.persistence.repositorio_textos_guardados_postgres import (
    RepositorioTextosGuardadosPostgres,
)
from app.adapters.persistence.repositorio_whatsmkt_postgres import RepositorioWhatsmktPostgres
from app.api.errores import DetalleError, ErrorConCodigo, respuestas_de_error
from app.api.respuestas import ModeloRespuesta
from app.core.entities.whatsmkt import (
    CLAVES_SEGMENTOS,
    VARIABLES_PLANTILLA,
    CodigoWhatsmkt,
    ConfiguracionWhatsmkt,
    DefinicionDefectoNoExiste,
    ErrorWhatsmkt,
    Horario,
    MensajeDeSegmento,
    SegmentoWhatsmkt,
    TextoDeSegmentoInvalido,
)
from app.core.services.plataformas.whatsmkt.administracion import ConfiguracionWhatsmktService

router = APIRouter(prefix="/whatsmkt", tags=["whatsmkt"])

_HORA = r"^([01][0-9]|2[0-3]):[0-5][0-9]$"
_MAXIMO_DIAS = 100_000
_MAXIMO_TOPE = 2_000_000_000
PARAMETROS = ("horarios", "variable", "peso", "maximo", "tipo", "ancho", "alto")


def obtener_servicio_whatsmkt() -> ConfiguracionWhatsmktService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba."""
    return ConfiguracionWhatsmktService(
        RepositorioWhatsmktPostgres(get_engine()),
        RepositorioDefinicionesPostgres(get_engine()),
        RepositorioTextosGuardadosPostgres(get_engine()),
    )


class ErrorWhatsmktRespuesta(DetalleError):
    """422 de una regla de negocio: el motivo, el codigo que la interfaz traduce y los datos que
    su texto nombra. Los parametros siempre viajan; los que el codigo no usa van nulos."""

    codigo: CodigoWhatsmkt
    horarios: list[str] | None = Field(description="horario_invalido: las franjas que fallan")
    variable: str | None = Field(description="variable_inexistente: la que no existe")
    peso: int | None = Field(description="adjunto_peso y foto_peso: bytes del archivo")
    maximo: int | None = Field(description="adjunto_peso: bytes que admite ese tipo")
    tipo: str | None = Field(
        description="adjunto_peso: el tipo (video, audio, pdf, imagen_jpeg...)"
    )
    ancho: int | None = Field(description="foto_medidas: ancho leido del archivo, en pixeles")
    alto: int | None = Field(description="foto_medidas: alto leido del archivo, en pixeles")


def error_whatsmkt(exc: ErrorWhatsmkt) -> ErrorConCodigo:
    """El `ErrorWhatsmkt` como 422 `{detail, codigo, ...parametros}`."""
    parametros = {campo: None for campo in PARAMETROS} | exc.parametros
    return ErrorConCodigo(422, str(exc), exc.codigo, parametros)


RESPUESTA_422 = {
    422: {
        "model": ErrorWhatsmktRespuesta,
        "description": "Una regla del modulo no se cumple; `codigo` dice cual y `detail` el motivo",
    }
}


# --- Configuracion -------------------------------------------------------


class HorarioWhatsmktEntrada(BaseModel):
    inicio: str = Field(pattern=_HORA, description="HH:MM, 24 horas")
    fin: str = Field(pattern=_HORA, description="HH:MM, 24 horas; posterior al inicio")

    def a_horario(self) -> Horario:
        return Horario(time.fromisoformat(self.inicio), time.fromisoformat(self.fin))


class HorarioWhatsmktRespuesta(ModeloRespuesta):
    inicio: str
    fin: str


class ConfiguracionWhatsmktEntrada(BaseModel):
    """Todos los campos son opcionales: uno omitido conserva el guardado y un `null` en uno que
    no admite vacio responde 422 (como la configuracion de MOWA MES). Solo la definicion por
    defecto admite `null`: quita la elegida."""

    # Sin null en los tipos: el defecto None solo marca "omitido" (no se valida); un null
    # explicito no es del tipo y responde 422.
    horario_1: HorarioWhatsmktEntrada = Field(default=None, description="Franja 1 (RF-WM-07)")
    horario_2: HorarioWhatsmktEntrada = Field(default=None, description="Franja 2 (RF-WM-07)")
    plantilla_nombre: str = Field(
        default=None,
        max_length=300,
        description=(
            "Plantilla del nombre de campana (RF-WM-33): texto fijo con {fecha_corte} y "
            "{segmento}. Vacia, vuelve la de por defecto"
        ),
    )
    definicion_defecto_id: int | None = Field(
        default=None,
        description="Definicion de carga por defecto (RF-WM-04); null la quita",
    )
    tope_mensaje: int = Field(
        default=None, gt=0, le=_MAXIMO_TOPE, description="Caracteres, mayor que 0 (RF-WM-26)"
    )
    tope_video: int = Field(
        default=None, gt=0, le=_MAXIMO_TOPE, description="Bytes, mayor que 0 (RF-WM-31)"
    )
    tope_audio: int = Field(
        default=None, gt=0, le=_MAXIMO_TOPE, description="Bytes, mayor que 0 (RF-WM-31)"
    )
    tope_pdf: int = Field(
        default=None, gt=0, le=_MAXIMO_TOPE, description="Bytes, mayor que 0 (RF-WM-31)"
    )
    whatsapp_contacto: str | None = Field(
        default=None,
        max_length=20,
        description=(
            "WhatsApp de contacto que reemplaza a [whatsapp] en el mensaje (DU-WM-11): 9 digitos "
            "que empiezan con 9; mal escrito responde `whatsapp_invalido`. Sin el campo se "
            "conserva el actual; null (o vacio) lo borra"
        ),
    )

    def sobre(self, actual: ConfiguracionWhatsmkt) -> ConfiguracionWhatsmkt:
        """La configuracion guardada con los campos que vinieron."""
        enviados = self.model_fields_set
        cambios = {campo: getattr(self, campo) for campo in enviados}
        for campo in ("horario_1", "horario_2"):
            if campo in cambios:
                cambios[campo] = cambios[campo].a_horario()
        return replace(actual, **cambios)


class ConfiguracionWhatsmktRespuesta(ModeloRespuesta):
    horario_1: HorarioWhatsmktRespuesta
    horario_2: HorarioWhatsmktRespuesta
    plantilla_nombre: str
    definicion_defecto_id: int | None
    tope_mensaje: int
    tope_video: int
    tope_audio: int
    tope_pdf: int
    actualizado_en: datetime | None
    whatsapp_contacto: str | None
    variables_plantilla: list[str] = Field(description="Las variables validas de la plantilla")


def _hora(valor: time) -> str:
    return valor.strftime("%H:%M")


def _horario(horario: Horario) -> HorarioWhatsmktRespuesta:
    return HorarioWhatsmktRespuesta(inicio=_hora(horario.inicio), fin=_hora(horario.fin))


def _configuracion(c: ConfiguracionWhatsmkt) -> ConfiguracionWhatsmktRespuesta:
    return ConfiguracionWhatsmktRespuesta(
        horario_1=_horario(c.horario_1),
        horario_2=_horario(c.horario_2),
        plantilla_nombre=c.plantilla_nombre,
        definicion_defecto_id=c.definicion_defecto_id,
        tope_mensaje=c.tope_mensaje,
        tope_video=c.tope_video,
        tope_audio=c.tope_audio,
        tope_pdf=c.tope_pdf,
        actualizado_en=c.actualizado_en,
        whatsapp_contacto=c.whatsapp_contacto,
        variables_plantilla=list(VARIABLES_PLANTILLA),
    )


@router.get("/configuracion", response_model=ConfiguracionWhatsmktRespuesta)
def obtener_configuracion(
    servicio: ConfiguracionWhatsmktService = Depends(obtener_servicio_whatsmkt),
) -> ConfiguracionWhatsmktRespuesta:
    return _configuracion(servicio.obtener_configuracion())


@router.put(
    "/configuracion",
    summary="Actualizar la configuracion de WhatsMKT (parcial)",
    response_model=ConfiguracionWhatsmktRespuesta,
    responses={**RESPUESTA_422, **respuestas_de_error(404)},
)
def guardar_configuracion(
    entrada: ConfiguracionWhatsmktEntrada,
    servicio: ConfiguracionWhatsmktService = Depends(obtener_servicio_whatsmkt),
) -> ConfiguracionWhatsmktRespuesta:
    """Actualizacion parcial sobre PUT: un campo omitido conserva el guardado.

    - `null` en un campo que no admite vacio responde 422 de validacion.
    - `definicion_defecto_id: null` quita la definicion por defecto; una que no existe es 404.
    - Un tope menor o igual a cero responde el 422 de validacion, sin codigo.
    - Un horario con inicio igual o posterior al fin (`horarios` dice cuales franjas) o una
      variable desconocida en la plantilla (`variable`) responden 422 con su `codigo`.
    """
    try:
        return _configuracion(
            servicio.guardar_configuracion(entrada.sobre(servicio.obtener_configuracion()))
        )
    except ErrorWhatsmkt as exc:
        raise error_whatsmkt(exc) from exc
    except DefinicionDefectoNoExiste as exc:
        raise HTTPException(404, str(exc)) from exc


# --- Segmentos -----------------------------------------------------------


class SegmentoWhatsmktEntrada(BaseModel):
    clave: str = Field(description="Uno de los 6 rangos: preventiva, 1_a_8, 9_a_30, 31_a_60...")
    texto_guardado_id: int | None = Field(
        default=None,
        description=(
            "El mensaje del segmento: un texto del contexto `whatsmkt.mensaje` (RF-WM-19). Sin el "
            "campo se conserva el actual; null lo quita; uno que no existe o es de otro contexto "
            "responde el 422 de validacion"
        ),
    )


def _claves_validas(segmentos: list[SegmentoWhatsmktEntrada]) -> list[SegmentoWhatsmktEntrada]:
    """Al menos uno, cada uno de los 6 rangos de Cartera y ninguno repetido."""
    claves = [s.clave for s in segmentos]
    if not claves:
        raise ValueError("Falta al menos un segmento")
    if len(set(claves)) != len(claves):
        raise ValueError("Un segmento no puede repetirse")
    desconocidas = sorted(set(claves) - CLAVES_SEGMENTOS)
    if desconocidas:
        raise ValueError(f"Segmentos desconocidos: {', '.join(desconocidas)}")
    return segmentos


class SegmentoWhatsmktRespuesta(ModeloRespuesta):
    clave: str
    etiqueta: str = Field(description="En espanol: «Preventiva» o «9 a 30 días»")
    desde: int | None = Field(description="null: sin piso (Preventiva)")
    hasta: int | None
    texto_guardado_id: int | None = Field(description="Su mensaje; null si no tiene")


def _segmentos(segmentos: list[SegmentoWhatsmkt]) -> list[SegmentoWhatsmktRespuesta]:
    return [
        SegmentoWhatsmktRespuesta(
            clave=s.clave,
            etiqueta=s.etiqueta,
            desde=s.desde,
            hasta=s.hasta,
            texto_guardado_id=s.texto_guardado_id,
        )
        for s in segmentos
    ]


@router.get("/segmentos", response_model=list[SegmentoWhatsmktRespuesta])
def listar_segmentos(
    servicio: ConfiguracionWhatsmktService = Depends(obtener_servicio_whatsmkt),
) -> list[SegmentoWhatsmktRespuesta]:
    return _segmentos(servicio.listar_segmentos())


@router.put(
    "/segmentos",
    summary="Elegir el mensaje de cada rango",
    response_model=list[SegmentoWhatsmktRespuesta],
)
def reemplazar_segmentos(
    entrada: Annotated[list[SegmentoWhatsmktEntrada], AfterValidator(_claves_validas), Body()],
    servicio: ConfiguracionWhatsmktService = Depends(obtener_servicio_whatsmkt),
) -> list[SegmentoWhatsmktRespuesta]:
    """Guarda el mensaje de los rangos que vienen, en una transaccion (RF-WM-20); los demas lo
    conservan. Los rangos y sus etiquetas son los de Cartera y no se editan.

    Una clave desconocida, vieja o repetida, una lista vacia o un texto que no existe o es de otro
    contexto responden el 422 de validacion, sin codigo, y la tabla queda como estaba."""
    elegidos = {s.clave: s for s in entrada if "texto_guardado_id" in s.model_fields_set}
    nuevos = [
        MensajeDeSegmento(
            s.clave,
            elegidos[s.clave].texto_guardado_id if s.clave in elegidos else s.texto_guardado_id,
        )
        for s in servicio.listar_segmentos()
    ]
    try:
        return _segmentos(servicio.reemplazar_segmentos(nuevos))
    except TextoDeSegmentoInvalido as exc:
        indice = next((i for i, s in enumerate(entrada) if s.clave == exc.clave), 0)
        raise RequestValidationError(
            [
                {
                    "type": "value_error",
                    "loc": ("body", indice, "texto_guardado_id"),
                    "msg": str(exc),
                    "input": exc.texto_id,
                }
            ]
        ) from exc
