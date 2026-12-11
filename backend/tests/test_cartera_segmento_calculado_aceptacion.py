"""Aceptacion de T-NUC-F1: cartera cuenta y agrupa por el segmento calculado (RF-26, RF-50).

Criterios 1, 2, 4 a 6, 8, 9 y 10 por TestClient: la ruta de verdad, el `ConsultaCarteraService`
real y un repositorio falso que solo guarda productos. El repositorio devuelve los grupos que
tiene productos; el orden, los ceros y los grupos fuera de rango los pone el servicio. El
repositorio falso aplica la tabla de rangos de los criterios por su cuenta, sin importar la
del backend, para que la prueba no sea una copia de la implementacion.

Criterio 3 (limites), 7 (la fecha de la sabana, no la de hoy) y 8 (con la base real) van en la
parte `@postgres` del final del archivo; solo los corre leader_architec.
Criterio 11 (contrato) lo cubre la prueba de contrato existente:
`test_contrato_openapi.py::test_el_contrato_versionado_coincide_con_la_api` y
`test_contrato_openapi.py::test_todo_campo_de_una_respuesta_es_obligatorio` (desde y hasta son
campos obligatorios de GrupoRespuesta).
"""

import io
import os
from collections import Counter
from datetime import date
from decimal import Decimal

import openpyxl
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_cartera_postgres import RepositorioCarteraPostgres
from app.api.cartera import obtener_servicio_cartera
from app.core.entities.cartera import Grupo, MetricasCartera
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService
from app.main import app
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

FECHA_TEXTO = "2026-09-10"
CALCULADO = "@segmento_calculado"
RANGOS = ("preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120")
CAMPOS_DE_TEXTO = ("region", "segmento_financiero")
# Tope superior de cada rango, en orden de la tabla; «preventiva» es dias <= 0 y va aparte.
TOPES = ((8, "1_a_8"), (30, "9_a_30"), (60, "31_a_60"), (90, "61_a_90"), (120, "91_a_120"))


def rango_de(dias: int | None) -> str:
    """La regla de los criterios, escrita aqui a mano como oraculo del repositorio falso."""
    if dias is None:
        return "sin_dato"
    if dias <= 0:
        return "preventiva"
    for tope, clave in TOPES:
        if dias <= tope:
            return clave
    return "mas_de_120"


def producto(numero: int, dias: int | None, saldo: str, region: str, segmento: str) -> dict:
    return {
        "pagare": f"{numero:018d}",
        "region": region,
        "segmento_financiero": segmento,
        "dias_atraso": dias,
        "saldo_capital_pendiente": Decimal(saldo),
        "monto_cuota": Decimal("100.00"),
    }


# Saldos: 2000 (1 a 8), 1000 (preventiva), 500 (31 a 60), 300 (mas de 120), 100 (sin dato).
PRODUCTOS_VARIADOS = [
    producto(1, 0, "1000.00", "CUSCO SUR", "1. Preventiva"),
    producto(2, 5, "2000.00", "TACNA", "2. 1 a 8"),
    producto(3, 45, "500.00", "CUSCO SUR", "4. 31 a 60"),
    producto(4, 150, "300.00", "TACNA", "7. Mas de 120"),
    producto(5, None, "100.00", "CUSCO SUR", "1. Preventiva"),
]
SIN_FUERA = PRODUCTOS_VARIADOS[:3]
SOLO_MAS_DE_120 = PRODUCTOS_VARIADOS[:4]


class RepositorioPorProductos:
    """Doble del puerto de cartera: guarda productos y devuelve solo los grupos con cuentas."""

    def __init__(self, productos: list[dict]) -> None:
        self.productos = productos

    def hay_version_vigente(self, fecha_corte):
        return True

    def version_vigente(self, fecha_corte):
        return 1

    def _seleccion(self, filtros, recorte=None) -> list[dict]:
        prods = [p for p in self.productos if all(p[f.campo] in f.valores for f in filtros)]
        if recorte is None:
            return prods
        descendente = recorte.orden is not None and recorte.orden.descendente
        prods = sorted(
            prods,
            key=lambda p: (p["saldo_capital_pendiente"], p["pagare"]),
            reverse=descendente,
        )
        return prods[: recorte.cantidad]

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        prods = self._seleccion(filtros)
        filas = [{"pagare": p["pagare"]} for p in prods[desplazamiento : desplazamiento + limite]]
        return len(prods), filas

    def metricas(self, fecha_corte, filtros, indicadores, recorte=None):
        prods = self._seleccion(filtros, recorte)
        cuotas = [p["monto_cuota"] for p in prods]
        return MetricasCartera(
            cuentas=len(prods),
            capital_total=sum((p["saldo_capital_pendiente"] for p in prods), Decimal("0")),
            cuota_minima=min(cuotas, default=None),
            cuota_maxima=max(cuotas, default=None),
            cuentas_por_segmento=dict(Counter(rango_de(p["dias_atraso"]) for p in prods)),
            adicionales={i.nombre: Decimal("1") for i in indicadores},
        )

    def segmentar(self, fecha_corte, campo, filtros, recorte=None):
        prods = self._seleccion(filtros, recorte)
        grupos: dict = {}
        for p in prods:
            valor = p[campo] if campo in CAMPOS_DE_TEXTO else rango_de(p["dias_atraso"])
            cuentas, capital = grupos.get(valor, (0, Decimal("0")))
            grupos[valor] = (cuentas + 1, capital + p["saldo_capital_pendiente"])
        return [Grupo(valor=v, cuentas=c, capital=k) for v, (c, k) in grupos.items()]


@pytest.fixture
def armar_cliente():
    def armar(productos: list[dict]) -> TestClient:
        servicio = ConsultaCarteraService(RepositorioPorProductos(productos))
        app.dependency_overrides[obtener_servicio_cartera] = lambda: servicio
        return TestClient(app)

    yield armar
    app.dependency_overrides.clear()


def _resumen(cliente: TestClient, **params) -> dict:
    respuesta = cliente.get("/cartera/resumen", params={"fecha_corte": FECHA_TEXTO, **params})
    assert respuesta.status_code == 200, respuesta.text
    return respuesta.json()


def _grupos_universo(cliente: TestClient, segmento: str = CALCULADO, **extra) -> list[dict]:
    return _resumen(cliente, segmento=segmento, **extra)["universo"]["segmentacion"]["grupos"]


def _grupo(grupos: list[dict], valor: str) -> dict:
    return next(g for g in grupos if g["valor"] == valor)


def test_resumen_agrupa_por_el_segmento_calculado_en_orden_de_rangos(armar_cliente) -> None:
    cuerpo = _resumen(armar_cliente(PRODUCTOS_VARIADOS), segmento=CALCULADO)

    segmentacion = cuerpo["universo"]["segmentacion"]
    assert segmentacion["campo"] == CALCULADO
    assert [(g["valor"], g["desde"], g["hasta"]) for g in segmentacion["grupos"][:6]] == [
        ("preventiva", None, 0),
        ("1_a_8", 1, 8),
        ("9_a_30", 9, 30),
        ("31_a_60", 31, 60),
        ("61_a_90", 61, 90),
        ("91_a_120", 91, 120),
    ]


def test_un_rango_sin_productos_sale_con_cero(armar_cliente) -> None:
    grupos = _grupos_universo(armar_cliente(PRODUCTOS_VARIADOS))

    nueve_a_treinta = _grupo(grupos, "9_a_30")
    assert (nueve_a_treinta["cuentas"], nueve_a_treinta["capital"]) == (0, "0")


@pytest.mark.parametrize(
    ("productos", "cola"),
    [
        (PRODUCTOS_VARIADOS, ["mas_de_120", "sin_dato"]),
        (SOLO_MAS_DE_120, ["mas_de_120"]),
        (SIN_FUERA, []),
    ],
    ids=["con_los_dos", "solo_mas_de_120", "sin_ninguno"],
)
def test_mas_de_120_y_sin_dato_van_al_final_solo_si_tienen_cuentas(
    armar_cliente, productos, cola
) -> None:
    grupos = _grupos_universo(armar_cliente(productos))

    assert [g["valor"] for g in grupos] == [*RANGOS, *cola]
    for grupo in grupos[len(RANGOS) :]:
        assert (grupo["desde"], grupo["hasta"]) == (None, None)


def test_la_seleccion_aplica_la_misma_regla_sobre_sus_propios_productos(armar_cliente) -> None:
    # Con cantidad 4 y orden por saldo entran 2000, 1000, 500 y 300: no entra el de sin dato.
    cuerpo = _resumen(
        armar_cliente(PRODUCTOS_VARIADOS),
        segmento=CALCULADO,
        cantidad=4,
        orden="-saldo_capital_pendiente",
    )

    grupos_seleccion = cuerpo["seleccion"]["segmentacion"]["grupos"]
    assert [g["valor"] for g in grupos_seleccion] == [*RANGOS, "mas_de_120"]
    assert {g["valor"]: g["cuentas"] for g in grupos_seleccion} == {
        "preventiva": 1,
        "1_a_8": 1,
        "9_a_30": 0,
        "31_a_60": 1,
        "61_a_90": 0,
        "91_a_120": 0,
        "mas_de_120": 1,
    }
    assert sum(g["cuentas"] for g in grupos_seleccion) == cuerpo["seleccion"]["metricas"]["cuentas"]
    assert cuerpo["seleccion"]["metricas"]["cuentas"] == 4
    assert cuerpo["universo"]["segmentacion"]["grupos"][-1]["valor"] == "sin_dato"


def test_segmentacion_calculada_da_los_mismos_grupos_que_el_universo_del_resumen(
    armar_cliente,
) -> None:
    cliente = armar_cliente(PRODUCTOS_VARIADOS)
    filtro = "region:igual:CUSCO SUR"

    respuesta = cliente.get(
        "/cartera/segmentacion",
        params={"fecha_corte": FECHA_TEXTO, "campo": CALCULADO, "filtro": filtro},
    )
    universo = _grupos_universo(cliente, filtro=filtro)

    assert respuesta.status_code == 200
    assert respuesta.json()["campo"] == CALCULADO
    assert respuesta.json()["grupos"] == universo
    assert universo, "con el filtro de region debe quedar algun grupo"


def test_cuentas_por_segmento_trae_los_seis_rangos_y_los_fuera_de_rango_solo_con_cuentas(
    armar_cliente,
) -> None:
    esperado = {
        "preventiva": 1,
        "1_a_8": 1,
        "9_a_30": 0,
        "31_a_60": 1,
        "61_a_90": 0,
        "91_a_120": 0,
        "mas_de_120": 1,
        "sin_dato": 1,
    }

    metricas = (
        armar_cliente(PRODUCTOS_VARIADOS)
        .get("/cartera/metricas", params={"fecha_corte": FECHA_TEXTO})
        .json()
    )

    assert metricas["cuentas_por_segmento"] == esperado
    assert sum(metricas["cuentas_por_segmento"].values()) == metricas["cuentas"] == 5


def test_cuentas_por_segmento_sin_fuera_de_rango_trae_solo_los_seis(armar_cliente) -> None:
    metricas = (
        armar_cliente(SIN_FUERA)
        .get("/cartera/metricas", params={"fecha_corte": FECHA_TEXTO})
        .json()
    )

    assert metricas["cuentas_por_segmento"] == {
        "preventiva": 1,
        "1_a_8": 1,
        "9_a_30": 0,
        "31_a_60": 1,
        "61_a_90": 0,
        "91_a_120": 0,
    }


def test_cuentas_por_segmento_de_los_bloques_del_resumen(armar_cliente) -> None:
    cuerpo = _resumen(
        armar_cliente(PRODUCTOS_VARIADOS),
        segmento=CALCULADO,
        cantidad=4,
        orden="-saldo_capital_pendiente",
    )

    universo = cuerpo["universo"]["metricas"]["cuentas_por_segmento"]
    seleccion = cuerpo["seleccion"]["metricas"]["cuentas_por_segmento"]
    assert universo["sin_dato"] == 1
    assert "sin_dato" not in seleccion
    assert seleccion["mas_de_120"] == 1
    assert sum(seleccion.values()) == cuerpo["seleccion"]["metricas"]["cuentas"] == 4
    assert "segmento_financiero" not in universo
    assert "(sin segmento)" not in universo


def test_segmento_financiero_sigue_agrupando_por_su_campo(armar_cliente) -> None:
    grupos = _grupos_universo(armar_cliente(PRODUCTOS_VARIADOS), segmento="segmento_financiero")

    assert {g["valor"]: g["cuentas"] for g in grupos} == {
        "1. Preventiva": 2,
        "2. 1 a 8": 1,
        "4. 31 a 60": 1,
        "7. Mas de 120": 1,
    }
    assert all((g["desde"], g["hasta"]) == (None, None) for g in grupos)


@pytest.mark.parametrize("campo", ["campo_inventado", "@otra_clave"])
def test_un_nombre_que_no_es_campo_ni_clave_reservada_da_400(armar_cliente, campo) -> None:
    cliente = armar_cliente(PRODUCTOS_VARIADOS)

    resumen = cliente.get(
        "/cartera/resumen", params={"fecha_corte": FECHA_TEXTO, "segmento": campo}
    )
    segmentacion = cliente.get(
        "/cartera/segmentacion", params={"fecha_corte": FECHA_TEXTO, "campo": campo}
    )

    assert (resumen.status_code, segmentacion.status_code) == (400, 400)


# ---- Parte @postgres: limites, fecha y metricas contra la base real --------------------------

requiere_postgres = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)

FECHA_PG = date(2099, 9, 21)
CARGA, AUDITORIA = Carga.__table__, CargaAuditoria.__table__
# Dias de atraso de la sabana: los limites del criterio 3 y un nulo, uno por producto.
DIAS_PG = [0, -1, 1, 8, 9, 120, 121, None]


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
def cartera_pg():
    engine = get_engine()
    _limpiar(engine)
    ingesta = IngestaSabanaService(RepositorioCargasPostgres(engine), LectorTabla())
    carga = ingesta.registrar_carga(FECHA_PG, "sintetica_limites.xlsx", _sabana()).carga
    resultado = ingesta.procesar_carga(carga.id)
    assert resultado.vigente, "la primera version de la fecha debe quedar vigente"
    try:
        yield ConsultaCarteraService(RepositorioCarteraPostgres(engine))
    finally:
        _limpiar(engine)


@pytest.mark.postgres
@requiere_postgres
def test_los_limites_del_segmento_calculado_caen_en_su_rango(cartera_pg) -> None:
    # Sabana de 2099: si el calculo ajustara los dias a hoy, todos caerian en preventiva.
    # Cada limite mueve un conteo distinto, asi que el patron basta para detectar un corrimiento.
    segmentacion = cartera_pg.segmentar(FECHA_PG, CALCULADO)

    assert {g.valor: g.cuentas for g in segmentacion.grupos if g.cuentas} == {
        "preventiva": 2,  # 0 y -1
        "1_a_8": 2,  # 1 y 8
        "9_a_30": 1,  # 9
        "91_a_120": 1,  # 120
        "mas_de_120": 1,  # 121
        "sin_dato": 1,  # nulo
    }


@pytest.mark.postgres
@requiere_postgres
def test_las_cuentas_por_segmento_con_base_real_tienen_los_seis_rangos(cartera_pg) -> None:
    metricas = cartera_pg.metricas(FECHA_PG)

    assert metricas.cuentas_por_segmento == {
        "preventiva": 2,
        "1_a_8": 2,
        "9_a_30": 1,
        "31_a_60": 0,
        "61_a_90": 0,
        "91_a_120": 1,
        "mas_de_120": 1,
        "sin_dato": 1,
    }
    assert sum(metricas.cuentas_por_segmento.values()) == metricas.cuentas == len(DIAS_PG)
