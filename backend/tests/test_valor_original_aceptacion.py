"""Aceptacion de T-NUC-B4: el valor original de una incidencia se escribe sin `.0`.

Criterios 1 a 5 de docs/modulos/herramientas/cortes/T-NUC-B4.md.

- Criterios 1 a 4: `texto_de_valor_original` del nucleo, sin dobles.
- Criterio 5, en lo que devuelve la API: una sabana sintetica con un documento numerico float de
  7 digitos pasa por el servicio de ingesta real sobre el repositorio en memoria, y despues
  GET /cargas/{id}/incidencias por TestClient.
- Criterio 5, en lo que se guarda: tests/test_valor_original_postgres_aceptacion.py (@postgres).
- Los criterios 6 y 7 no son de este archivo: se revisan por grep y por la ausencia de migracion.

Solo datos sinteticos.
"""

from datetime import date, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.api.cargas import obtener_servicio
from app.core.entities.carga import EstadoCarga
from app.core.entities.lectura_tabla import FormatoTabla, OpcionesLectura, TablaLeida
from app.core.entities.sabana import FilaCruda, HojaSabana
from app.core.services.ingesta_sabana import reglas
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.main import app
from tests.test_ingesta_servicio import RepositorioEnMemoria
from tests.test_sabana_cabeceras import CABECERAS_10_09

FECHA = date(2026, 9, 10)
# Un documento de 7 digitos: el lector de hojas lo entrega como float (1234567.0).
DOCUMENTO_SINTETICO = 1234567.0
CODIGO_DNI_COMPLETADO = "dni_completado_con_ceros"


# ---------- criterios 1 a 4: la funcion del nucleo ----------


@pytest.mark.parametrize(
    ("valor", "esperado"),
    [(1234567.0, "1234567"), (-5.0, "-5"), (0.0, "0")],
    ids=["siete_digitos", "negativo", "cero"],
)
def test_un_float_entero_se_escribe_como_entero(valor: float, esperado: str) -> None:
    assert reglas.texto_de_valor_original(valor) == esperado


def test_un_float_no_entero_queda_como_su_str() -> None:
    assert reglas.texto_de_valor_original(12.5) == "12.5"


@pytest.mark.parametrize("texto", ["1234567.0", "  007 "], ids=["con_cero_decimal", "con_blancos"])
def test_un_texto_no_se_toca(texto: str) -> None:
    assert reglas.texto_de_valor_original(texto) == texto


@pytest.mark.parametrize(
    ("valor", "esperado"),
    [
        (42, "42"),
        (date(2026, 1, 31), "2026-01-31"),
        (datetime(2026, 1, 31, 8, 30), "2026-01-31T08:30:00"),
        (None, None),
    ],
    ids=["entero", "fecha", "fecha_y_hora", "nulo"],
)
def test_entero_fecha_y_nulo_quedan_como_hoy(valor, esperado) -> None:
    assert reglas.texto_de_valor_original(valor) == esperado


# ---------- criterio 5, en lo que devuelve la API ----------


class LectorPorContenido:
    """Lector falso: devuelve la hoja registrada para cada contenido de archivo."""

    def __init__(self) -> None:
        self.hojas: dict[bytes, HojaSabana] = {}

    def leer(
        self, contenido: bytes, nombre_archivo: str, opciones: OpcionesLectura = OpcionesLectura()
    ) -> TablaLeida:
        hoja = self.hojas[contenido]
        return TablaLeida(
            formato=FormatoTabla.XLSX,
            hojas=(hoja.nombre,),
            hoja=hoja.nombre,
            separador=None,
            codificacion=None,
            fila_cabecera=hoja.fila_cabecera,
            cabeceras=hoja.cabeceras,
            filas=hoja.filas,
        )


def _fila(documento) -> list:
    """Una fila con el documento en su columna y las demas celdas validas (cuadra en dias)."""
    valores = {
        "DniRuc": documento,
        "Pagare": f"{1:018d}",
        "Dias Atraso Hoy": 5,
        "Vencimiento Cuota": FECHA - timedelta(days=5),
        "Saldo Capital Pendiente": 1000.0,
        "Monto Cuota": 100.0,
    }
    return [valores.get(cabecera) for cabecera in CABECERAS_10_09]


def test_la_api_devuelve_el_valor_original_de_un_documento_numerico_sin_cero_decimal() -> None:
    repo = RepositorioEnMemoria()
    lector = LectorPorContenido()
    servicio = IngestaSabanaService(repo, lector)
    contenido = b"sabana-sintetica-valor-original"
    lector.hojas[contenido] = HojaSabana(
        nombre="VENCIDA",
        fila_cabecera=1,
        cabeceras=list(CABECERAS_10_09),
        filas=[FilaCruda(numero_fila=2, celdas=_fila(DOCUMENTO_SINTETICO))],
    )
    cid = servicio.registrar_carga(
        FECHA, "sabana-sintetica-valor-original.xlsb", contenido
    ).carga.id

    resultado = servicio.procesar_carga(cid)

    assert resultado.estado is EstadoCarga.TERMINADA
    app.dependency_overrides[obtener_servicio] = lambda: servicio
    try:
        respuesta = TestClient(app).get(f"/cargas/{cid}/incidencias")
    finally:
        app.dependency_overrides.pop(obtener_servicio, None)

    assert respuesta.status_code == 200, respuesta.text
    (incidencia,) = [
        i for i in respuesta.json()["incidencias"] if i["codigo"] == CODIGO_DNI_COMPLETADO
    ]
    assert incidencia["fila"] == 2
    assert incidencia["valor_original"] == "1234567"
