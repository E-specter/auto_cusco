"""Aceptacion de T-NUC-F5: la tabla de productos de /cartera trae el segmento calculado.

Criterios 1, 2, 4, 5 y 6 de docs/modulos/herramientas/cortes/T-NUC-F5.md.

Sin base, por TestClient: la ruta real GET /cartera y el ConsultaCarteraService real, con un
repositorio falso que devuelve las filas ya con la clave `@segmento_calculado` (la pone el
repositorio, no la ruta). Esas pruebas comprueban que la respuesta trae la clave en cada producto,
con el vocabulario del contrato, sin perderla ni alterarla, y que ordenar o filtrar por ella da 400.
No prueban el calculo de los bordes: eso va en la parte @postgres, que solo corre leader_architec.

Criterio 5 (contrato): el esquema de PaginaRespuesta de la API es el versionado en
contratos/openapi.json.

Criterio 6 (cargas): sin base, el generador de cargas da la misma carga con la clave en cada
producto que sin ella, para cada definicion de la matriz de paridad. La previsualizacion de texto
usa el mismo camino de plantillas; la comparacion con un producto real en base queda para
leader_architec.
"""

import io
import json
import os
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Any

import openpyxl
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete
from sqlalchemy.dialects import postgresql

from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_cartera_postgres import RepositorioCarteraPostgres
from app.api.cartera import obtener_servicio_cartera
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.core.services.mapeo_campos.generador import GeneradorCargas
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.main import app
from tests.paridad_generador_datos import CAMPOS_DISPONIBLES, DEFINICIONES, PRODUCTOS, serializar
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

RAIZ = Path(__file__).resolve().parents[2]
FECHA_TEXTO = "2026-09-10"
CALCULADO = "@segmento_calculado"
CLAVES_VALIDAS = {
    "preventiva",
    "1_a_8",
    "9_a_30",
    "31_a_60",
    "61_a_90",
    "91_a_120",
    "mas_de_120",
    "sin_dato",
}
OK = 200
BAD_REQUEST = 400

# Los bordes de la tabla de la interfaz publica (dias de atraso guardados, clave del rango).
BORDES = (
    (0, "preventiva"),
    (-1, "preventiva"),
    (8, "1_a_8"),
    (9, "9_a_30"),
    (120, "91_a_120"),
    (121, "mas_de_120"),
    (None, "sin_dato"),
)


def producto(numero: int, dias: int | None, clave: str) -> dict[str, Any]:
    """Fila como la devuelve el repositorio: con los dias guardados y su clave de rango."""
    return {
        "pagare": f"{numero:018d}",
        "region": "CUSCO SUR",
        "segmento_financiero": "1. Preventiva",
        "dias_atraso": dias,
        "saldo_capital_pendiente": Decimal("1000.00"),
        "monto_cuota": Decimal("100.00"),
        CALCULADO: clave,
    }


class RepositorioConClave:
    """Doble del puerto de cartera: guarda las filas tal cual y pagina sobre ellas."""

    def __init__(self, filas: list[dict[str, Any]]) -> None:
        self.filas = filas

    def hay_version_vigente(self, fecha_corte):
        return True

    def version_vigente(self, fecha_corte):
        return 1

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        return len(self.filas), self.filas[desplazamiento : desplazamiento + limite]


@pytest.fixture
def armar_cliente():
    def armar(filas: list[dict[str, Any]]) -> TestClient:
        servicio = ConsultaCarteraService(RepositorioConClave(filas))
        app.dependency_overrides[obtener_servicio_cartera] = lambda: servicio
        return TestClient(app)

    yield armar
    app.dependency_overrides.clear()


def test_cada_producto_de_la_pagina_trae_la_clave_del_segmento_calculado(armar_cliente) -> None:
    filas = [producto(numero, dias, clave) for numero, (dias, clave) in enumerate(BORDES, start=1)]

    respuesta = armar_cliente(filas).get("/cartera", params={"fecha_corte": FECHA_TEXTO})

    assert respuesta.status_code == OK
    productos = respuesta.json()["productos"]
    assert len(productos) == len(BORDES)
    assert all(CALCULADO in p for p in productos)
    assert {p[CALCULADO] for p in productos} <= CLAVES_VALIDAS
    assert [p[CALCULADO] for p in productos] == [clave for _, clave in BORDES]
    # El resto del producto no cambia: los dias guardados llegan igual.
    assert [p["dias_atraso"] for p in productos] == [dias for dias, _ in BORDES]


@pytest.mark.parametrize(("dias", "clave"), BORDES)
def test_un_borde_llega_con_la_clave_de_su_rango(armar_cliente, dias, clave) -> None:
    # Prueba de paso: el repositorio falso da la clave; la ruta no debe perderla ni cambiarla.
    # El calculo real de cada borde lo prueba la parte @postgres de este archivo.
    respuesta = armar_cliente([producto(1, dias, clave)]).get(
        "/cartera", params={"fecha_corte": FECHA_TEXTO}
    )

    assert respuesta.status_code == OK
    assert respuesta.json()["productos"][0][CALCULADO] == clave


@pytest.mark.parametrize(
    "consulta",
    [
        {"orden": CALCULADO},
        {"orden": f"-{CALCULADO}"},
        {"filtro": f"{CALCULADO}:igual:preventiva"},
    ],
    ids=["orden", "orden_descendente", "filtro_igual"],
)
def test_ordenar_o_filtrar_por_la_clave_da_400(armar_cliente, consulta) -> None:
    cliente = armar_cliente([producto(1, 0, "preventiva")])

    respuesta = cliente.get("/cartera", params={"fecha_corte": FECHA_TEXTO, **consulta})

    assert respuesta.status_code == BAD_REQUEST


def test_el_esquema_de_la_pagina_coincide_con_el_contrato_versionado() -> None:
    # Criterio 5: el corte no cambia la forma de la respuesta, asi que openapi.json no cambia.
    versionado = json.loads((RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8"))
    vivo = app.openapi()

    assert (
        vivo["components"]["schemas"]["PaginaRespuesta"]
        == (versionado["components"]["schemas"]["PaginaRespuesta"])
    )


def test_la_consulta_de_productos_arma_la_clave_con_el_case_del_rango() -> None:
    # Criterio 1, en el repositorio y sin base: la consulta de productos selecciona el CASE de F1
    # rotulado como `@segmento_calculado`. Sin esto, quitar la columna pasaria en verde, porque el
    # doble de arriba ya trae la clave.
    _, consulta = RepositorioCarteraPostgres(None)._sentencias_de_consultar(  # type: ignore[arg-type]
        date(2026, 9, 10), [], None, 10, 0
    )

    texto = " ".join(
        str(consulta.compile(dialect=postgresql.dialect()))
        .replace("(", "")
        .replace(")", "")
        .split()
    )
    assert "CASE WHEN carga_fila.dias_atraso IS NULL THEN 'sin_dato'" in texto
    assert 'END AS "@segmento_calculado"' in texto


@pytest.mark.parametrize("nombre", list(DEFINICIONES))
def test_la_clave_nueva_no_cambia_la_carga_de_ninguna_definicion(nombre) -> None:
    # Criterio 6, sin base: la carga no depende de la clave que llega en cada producto.
    definicion = DEFINICIONES[nombre]
    productos_con_clave = [
        {**p, CALCULADO: BORDES[indice % len(BORDES)][1]} for indice, p in enumerate(PRODUCTOS)
    ]

    sin_clave = GeneradorCargas(definicion, CAMPOS_DISPONIBLES).generar(PRODUCTOS)
    con_clave = GeneradorCargas(definicion, CAMPOS_DISPONIBLES).generar(productos_con_clave)

    assert serializar(nombre, con_clave) == serializar(nombre, sin_clave)
    assert con_clave.errores == sin_clave.errores
    assert con_clave.exclusiones == sin_clave.exclusiones


# ---- Parte @postgres: bordes y fecha contra la base real -------------------------------------
# Cada prueba lleva su propio marcador y su skipif; no hay pytestmark de modulo, para que las
# pruebas de API de arriba no salgan saltadas en silencio.

requiere_postgres = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)

FECHA_PG = date(2099, 9, 21)
CARGA, AUDITORIA = Carga.__table__, CargaAuditoria.__table__
DIAS_PG = [dias for dias, _ in BORDES]
CLAVES_PG = [clave for _, clave in BORDES]


def _sabana() -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(CABECERAS_10_09)
    for numero, dias in enumerate(DIAS_PG, start=1):
        celda = None if dias is None else float(dias)
        hoja.append(
            _fila_sintetica(
                **{
                    "Pagare": f"{numero:018d}",
                    "PAGARE": f"{numero:018d}",
                    "Dias Atraso Hoy": celda,
                    "DÍAS SICMAC-C": celda,
                }
            )
        )
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte == FECHA_PG))
        cx.execute(delete(AUDITORIA).where(AUDITORIA.c.fecha_corte == FECHA_PG))


@pytest.fixture
def cliente_con_base():
    engine = get_engine()
    _limpiar(engine)
    ingesta = IngestaSabanaService(RepositorioCargasPostgres(engine), LectorTabla())
    carga = ingesta.registrar_carga(FECHA_PG, "sintetica_segmento_columna.xlsx", _sabana()).carga
    resultado = ingesta.procesar_carga(carga.id)
    assert resultado.vigente, "la primera version de la fecha debe quedar vigente"
    app.dependency_overrides.clear()
    try:
        yield TestClient(app)
    finally:
        _limpiar(engine)


@pytest.mark.postgres
@requiere_postgres
def test_con_base_real_cada_fila_sale_en_la_clave_de_sus_dias(cliente_con_base) -> None:
    # Criterios 1, 2 y 3. La sabana es de 2099: si la clave se ajustara a hoy, todas las filas
    # caerian en preventiva, y el patron de claves no coincidiria.
    respuesta = cliente_con_base.get("/cartera", params={"fecha_corte": FECHA_PG.isoformat()})

    assert respuesta.status_code == OK
    por_pagare = {p["pagare"]: p[CALCULADO] for p in respuesta.json()["productos"]}
    assert por_pagare == {f"{n:018d}": clave for n, clave in enumerate(CLAVES_PG, start=1)}
