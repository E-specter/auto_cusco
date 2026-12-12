"""La tabla que se descarga: `Movimiento` y cuatro campos de la cartera, en espanol.

Las cabeceras no siguen el idioma de la pantalla: el archivo siempre sale en espanol. Las etiquetas
son las del catalogo del frontend (`campo.<nombre>` de `frontend/src/i18n/es.json`); una prueba de
contrato las compara con el archivo real.
"""

from app.core.entities.exportacion import Tabla
from app.core.entities.movimientos_cartera import FilaMovimiento, ListadoMovimientos

CAMPOS = ("pagare", "dias_atraso", "saldo_capital_pendiente", "monto_cuota")
ETIQUETAS_DE_CAMPO = {
    "pagare": "Pagaré",
    "dias_atraso": "Días de atraso",
    "saldo_capital_pendiente": "Saldo de capital pendiente",
    "monto_cuota": "Monto de la cuota",
}
MOVIMIENTO = "Movimiento"
CABECERAS = (MOVIMIENTO, *(ETIQUETAS_DE_CAMPO[campo] for campo in CAMPOS))
ENTRO = "Entró"
SALIO = "Salió"


def _fila(movimiento: str, fila: FilaMovimiento) -> dict[str, object]:
    return {
        MOVIMIENTO: movimiento,
        **{ETIQUETAS_DE_CAMPO[campo]: getattr(fila, campo) for campo in CAMPOS},
    }


def tabla_de_movimientos(listado: ListadoMovimientos) -> Tabla:
    """Primero todas las entradas y despues todas las salidas, cada grupo por pagare."""
    return Tabla(
        nombre=f"entradas-salidas-{listado.fecha_corte}-frente-{listado.fecha_anterior}",
        cabeceras=CABECERAS,
        filas=(
            *(_fila(ENTRO, f) for f in listado.entraron),
            *(_fila(SALIO, f) for f in listado.salieron),
        ),
    )
