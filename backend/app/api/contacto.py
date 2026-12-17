"""Adaptador de entrada HTTP de los datos de contacto compartidos (D-2).

GET /contacto    el WhatsApp de contacto de todos los canales (nulo si no hay)
PUT /contacto    lo guarda; nulo o vacio lo quita; uno que no es de RF-02 es un 400
"""

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres
from app.api.errores import ErrorConCodigo, respuestas_de_error_con_codigo
from app.api.respuestas import ModeloRespuesta
from app.core.entities.contacto import WhatsappContactoInvalido
from app.core.entities.texto_enriquecido import CodigoTexto
from app.core.services.contacto.servicio import ContactoService

router = APIRouter(prefix="/contacto", tags=["contacto"])


def obtener_servicio_contacto() -> ContactoService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba."""
    return ContactoService(RepositorioContactoPostgres(get_engine()))


class ContactoEntrada(BaseModel):
    whatsapp: str | None  # obligatoria: sin la clave, 422


class ContactoRespuesta(ModeloRespuesta):
    whatsapp: str | None


@router.get("", response_model=ContactoRespuesta)
def obtener_contacto(
    servicio: ContactoService = Depends(obtener_servicio_contacto),
) -> ContactoRespuesta:
    return ContactoRespuesta(whatsapp=servicio.obtener_whatsapp())


@router.put("", response_model=ContactoRespuesta, responses=respuestas_de_error_con_codigo(400))
def guardar_contacto(
    entrada: ContactoEntrada,
    servicio: ContactoService = Depends(obtener_servicio_contacto),
) -> ContactoRespuesta:
    try:
        return ContactoRespuesta(whatsapp=servicio.guardar_whatsapp(entrada.whatsapp))
    except WhatsappContactoInvalido as exc:
        raise ErrorConCodigo(400, str(exc), CodigoTexto.TELEFONO_INVALIDO) from exc
