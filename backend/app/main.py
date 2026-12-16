"""Punto de entrada de la API REST de auto_cusco.

Arranque en desarrollo (desde backend/, con el entorno uv sincronizado):

    uv run fastapi dev app/main.py

Ver docs/architecture.md para el mapa general y docs/modules.md para el
desglose de modulos y el enfoque de puertos/adaptadores con vertical
slicing (RF-30) que sigue esta app.
"""

import logging
import threading
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware

from app.api.archivos_carga import CABECERAS_RESUMEN
from app.api.archivos_carga import router as archivos_carga_router
from app.api.calendario import router as calendario_router
from app.api.cargas import crear_servicio_ingesta
from app.api.cargas import router as cargas_router
from app.api.cartera import router as cartera_router
from app.api.contacto import router as contacto_router
from app.api.definiciones_columnas import router as definiciones_columnas_router
from app.api.errores import ErrorConCodigo, manejar_error_con_codigo
from app.api.health import router as health_router
from app.api.mapeador import crear_servicio_mapeador
from app.api.mapeador import router as mapeador_router
from app.api.movimientos_cartera import router as movimientos_cartera_router
from app.api.mowa_mes import router as mowa_mes_router
from app.api.mowa_mes_campanas import CABECERAS_ARCHIVO
from app.api.mowa_mes_campanas import router as mowa_mes_campanas_router
from app.api.selecciones import router as selecciones_router
from app.api.supervisores import router as supervisores_router
from app.api.texto_enriquecido import router as texto_enriquecido_router
from app.api.texto_valido import RechazaMitadesSueltas, manejar_validacion
from app.api.textos_guardados import router as textos_guardados_router
from app.api.whatsmkt import router as whatsmkt_router
from app.api.whatsmkt_adjuntos import router as whatsmkt_adjuntos_router
from app.api.whatsmkt_campanas import router as whatsmkt_campanas_router
from app.api.whatsmkt_mensajes import router as whatsmkt_mensajes_router
from app.api.whatsmkt_programacion import router as whatsmkt_programacion_router
from app.api.whatsmkt_seguimiento import router as whatsmkt_seguimiento_router
from app.core.config import get_settings

logger = logging.getLogger(__name__)


def _procesar_cola_al_arrancar(servicio) -> None:
    """Cuerpo del hilo de arranque: nada que falle aqui debe quedar sin registrar."""
    try:
        procesadas = servicio.procesar_en_cola()
        if procesadas:
            logger.info("Versiones en cola procesadas al arrancar: %s", procesadas)
    except Exception as exc:
        logger.warning("No se pudo procesar la cola al arrancar (%s)", type(exc).__name__)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Al arrancar, devuelve a la cola las versiones que quedaron a medio procesar, lanza en un
    hilo en segundo plano el procesamiento de las que estan en cola (de a una, de la mas vieja
    a la mas nueva; el arranque no lo espera) y borra los borradores de carga vencidos (mas de
    24 horas).

    Asume un solo proceso de la aplicacion: si mas adelante corren varios, esto
    debe moverse a un sistema de colas (ver docs/versionado-sabanas.md).
    """
    try:
        servicio = crear_servicio_ingesta()
        servicio.recuperar_interrumpidas()
        threading.Thread(
            target=_procesar_cola_al_arrancar,
            args=(servicio,),
            daemon=True,
            name="procesar-en-cola",
        ).start()
    except Exception as exc:
        logger.warning(
            "No se pudo revisar las versiones interrumpidas al arrancar (%s)", type(exc).__name__
        )
    try:
        borrados = crear_servicio_mapeador().descartar_vencidos()
        if borrados:
            logger.info("Borradores de carga vencidos borrados al arrancar: %s", borrados)
    except Exception as exc:
        logger.warning(
            "No se pudo limpiar los borradores vencidos al arrancar (%s)", type(exc).__name__
        )
    yield


def configurar_cors(aplicacion: FastAPI, origenes: list[str]) -> None:
    """Permite que un frontend servido en otro origen consuma la API.

    Sin origenes configurados no se agrega el middleware y la API no envia
    cabeceras CORS. En desarrollo no hacen falta: el dev server de Astro
    redirige /api al backend, asi que el navegador ve un solo origen. Se
    activa completando CORS_ORIGENES en /.env.
    """
    if not origenes:
        return
    aplicacion.add_middleware(
        CORSMiddleware,
        allow_origins=origenes,
        allow_credentials=False,  # la API aun no usa cookies ni sesiones
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type"],
        # Sin esto el navegador no deja leer el nombre del archivo generado ni
        # el resumen de la carga cuando el frontend corre en otro origen.
        expose_headers=["Content-Disposition", *CABECERAS_RESUMEN, *CABECERAS_ARCHIVO],
    )
    logger.info("CORS habilitado para %s", origenes)


app = FastAPI(
    title="auto_cusco API",
    description=(
        "API REST del backend de auto_cusco: ingesta de sabanas, seleccion "
        "y segmentacion de cartera, generacion de cargas (digitales y VoIP) "
        "y reportes de cobranza."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

# Primero el filtro y despues CORS: CORS queda por fuera y tambien pone sus cabeceras a un 422.
app.add_middleware(RechazaMitadesSueltas)
configurar_cors(app, get_settings().origenes_cors)

app.add_exception_handler(ErrorConCodigo, manejar_error_con_codigo)
app.add_exception_handler(RequestValidationError, manejar_validacion)
app.include_router(health_router)
app.include_router(cargas_router)
app.include_router(mapeador_router)
app.include_router(movimientos_cartera_router)  # antes de /cartera: sus rutas son mas largas
app.include_router(cartera_router)
app.include_router(archivos_carga_router)
app.include_router(selecciones_router)
app.include_router(calendario_router)
app.include_router(contacto_router)
app.include_router(supervisores_router)
app.include_router(mowa_mes_router)
app.include_router(mowa_mes_campanas_router)
app.include_router(texto_enriquecido_router)
app.include_router(definiciones_columnas_router)
app.include_router(textos_guardados_router)
app.include_router(whatsmkt_router)
app.include_router(whatsmkt_adjuntos_router)
app.include_router(whatsmkt_campanas_router)
app.include_router(whatsmkt_mensajes_router)
app.include_router(whatsmkt_seguimiento_router)
app.include_router(whatsmkt_programacion_router)
