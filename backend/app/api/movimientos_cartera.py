"""Adaptador de entrada HTTP de las entradas y salidas de cuentas entre cortes (T-NUC-F3, RF-03).

    GET /cartera/movimientos          los conteos y una pagina de la lista pedida
    GET /cartera/movimientos/archivo  las dos listas, en .xlsx o .csv

Se compara la version vigente de la fecha con la de la ultima fecha anterior que tenga una. Sin
corte anterior, la pagina responde vacia y la descarga es un 404. Sin vigente en la fecha, ambas
son un 404.
"""

from datetime import date
from decimal import Decimal
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.adapters.output import exportadores
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.repositorio_movimientos_cartera_postgres import (
    RepositorioMovimientosCarteraPostgres,
)
from app.api.consultas import traducir_errores
from app.api.errores import respuestas_de_error
from app.api.respuestas import ModeloRespuesta
from app.core.entities.cartera import SinVersionVigente
from app.core.entities.exportacion import TIPOS_MIME, FormatoArchivo, OpcionesArchivo
from app.core.entities.movimientos_cartera import (
    FilaMovimiento,
    ListaMovimientos,
    SinCorteAnterior,
)
from app.core.services.movimientos_cartera.servicio import MovimientosCarteraService
from app.core.services.movimientos_cartera.tabla import tabla_de_movimientos

router = APIRouter(prefix="/cartera", tags=["cartera"])

HOJA = "Movimientos"


def obtener_servicio_movimientos() -> MovimientosCarteraService:
    """Dependencia de FastAPI; los tests la sustituyen por un doble de prueba."""
    return MovimientosCarteraService(RepositorioMovimientosCarteraPostgres(get_engine()))


class FilaMovimientoCarteraRespuesta(ModeloRespuesta):
    pagare: str
    dias_atraso: int | None
    saldo_capital_pendiente: float | None
    monto_cuota: float | None


class MovimientosCarteraRespuesta(ModeloRespuesta):
    """`entraron` y `salieron` cuentan cada lista entera; `filas` es la pagina de `lista`."""

    fecha_corte: date
    fecha_anterior: date | None
    entraron: int
    salieron: int
    lista: ListaMovimientos
    limite: int
    desplazamiento: int
    filas: list[FilaMovimientoCarteraRespuesta]


def _numero(valor: Decimal | None) -> float | None:
    return None if valor is None else float(valor)


def _fila(fila: FilaMovimiento) -> FilaMovimientoCarteraRespuesta:
    return FilaMovimientoCarteraRespuesta(
        pagare=fila.pagare,
        dias_atraso=fila.dias_atraso,
        saldo_capital_pendiente=_numero(fila.saldo_capital_pendiente),
        monto_cuota=_numero(fila.monto_cuota),
    )


@router.get(
    "/movimientos",
    response_model=MovimientosCarteraRespuesta,
    responses=respuestas_de_error(404),
)
def listar_movimientos(
    fecha_corte: date,
    lista: ListaMovimientos = ListaMovimientos.ENTRARON,
    limite: int = Query(default=50, ge=1, le=500),
    desplazamiento: int = Query(default=0, ge=0),
    servicio: MovimientosCarteraService = Depends(obtener_servicio_movimientos),
) -> MovimientosCarteraRespuesta:
    """Pagares que entraron y salieron frente al corte anterior con version vigente (RF-03).

    `404` si la fecha no tiene version vigente. Sin corte anterior: `fecha_anterior` nulo, conteos
    en cero y `filas` vacia.
    """
    try:
        pagina = servicio.movimientos(fecha_corte, lista, limite, desplazamiento)
    except SinVersionVigente as exc:
        raise traducir_errores(exc) from exc
    return MovimientosCarteraRespuesta(
        fecha_corte=pagina.fecha_corte,
        fecha_anterior=pagina.fecha_anterior,
        entraron=pagina.entraron,
        salieron=pagina.salieron,
        lista=pagina.lista,
        limite=pagina.limite,
        desplazamiento=pagina.desplazamiento,
        filas=[_fila(f) for f in pagina.filas],
    )


def _respuesta_de_descarga() -> dict[int | str, dict[str, Any]]:
    return {
        200: {
            "description": "Las dos listas en un archivo: primero las entradas, luego las salidas",
            "content": {
                TIPOS_MIME[formato]: {"schema": {"type": "string", "format": "binary"}}
                for formato in (FormatoArchivo.XLSX, FormatoArchivo.CSV)
            },
            "headers": {
                "Content-Disposition": {
                    "description": (
                        'attachment; filename="entradas-salidas-<fecha_corte>-frente-'
                        '<fecha_anterior>.<formato>"'
                    ),
                    "schema": {"type": "string"},
                }
            },
        },
        **respuestas_de_error(404),
    }


@router.get("/movimientos/archivo", response_class=Response, responses=_respuesta_de_descarga())
def descargar_movimientos(
    fecha_corte: date,
    formato: Literal["xlsx", "csv"],
    servicio: MovimientosCarteraService = Depends(obtener_servicio_movimientos),
) -> Response:
    """Las dos listas completas, con la columna `Movimiento` (`Entró` o `Salió`) y las cabeceras
    en espanol. `404` si la fecha no tiene vigente o no hay corte anterior."""
    try:
        listado = servicio.listado_completo(fecha_corte)
    except SinVersionVigente as exc:
        raise traducir_errores(exc) from exc
    except SinCorteAnterior as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    archivo = exportadores.exportar(
        tabla_de_movimientos(listado), FormatoArchivo(formato), OpcionesArchivo(hoja=HOJA)
    )
    return Response(
        content=archivo.contenido,
        media_type=archivo.tipo_mime,
        headers={"Content-Disposition": f'attachment; filename="{archivo.nombre}"'},
    )
