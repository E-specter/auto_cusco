"""Pruebas de los endpoints de cartera, con un doble de prueba del caso de uso.

Verifican sobre todo la lectura de los filtros, el orden y los indicadores que
llegan como texto en la URL, que es donde se puede colar una consulta invalida.
"""

from datetime import date
from decimal import Decimal

import pytest
from fastapi.testclient import TestClient

from app.api.cartera import obtener_servicio_cartera
from app.core.entities.cartera import (
    SEGMENTO_CALCULADO,
    BloqueResumen,
    ConsultaInvalida,
    Funcion,
    Grupo,
    MetricasCartera,
    Operador,
    PaginaCartera,
    ResumenCartera,
    Segmentacion,
    SinVersionVigente,
)
from app.core.services.seleccion_cartera.servicio import CANTIDAD_MAXIMA, ConsultaCarteraService
from app.main import app
from tests.test_cartera_servicio import RepositorioFalso, RepositorioPorSegmento, _calculado

FECHA = date(2026, 9, 10)


class ServicioFalso:
    def __init__(self, error: Exception | None = None) -> None:
        self.error = error
        self.recibido: dict = {}

    def _quizas_fallar(self) -> None:
        if self.error is not None:
            raise self.error

    def campos_disponibles(self) -> dict:
        return {"region": {"tipo": "texto", "operadores": ["igual", "contiene"]}}

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        self._quizas_fallar()
        self.recibido = {
            "fecha_corte": fecha_corte,
            "filtros": list(filtros),
            "orden": orden,
            "limite": limite,
            "desplazamiento": desplazamiento,
        }
        fila = {
            "pagare": "000000000000000001",
            "saldo_capital_pendiente": Decimal("1500.50"),
            "fecha_vencimiento_cuota": date(2026, 9, 18),
            "telefono": None,
            "@segmento_calculado": "1_a_8",
        }
        return PaginaCartera(total=7, filas=(fila,), limite=limite, desplazamiento=desplazamiento)

    def metricas(self, fecha_corte, filtros, indicadores):
        self._quizas_fallar()
        self.recibido = {"filtros": list(filtros), "indicadores": list(indicadores)}
        return MetricasCartera(
            cuentas=7,
            capital_total=Decimal("10500.75"),
            cuota_minima=Decimal("50.00"),
            cuota_maxima=Decimal("900.00"),
            cuentas_por_segmento={"1. Preventiva": 5, "(sin segmento)": 2},
            adicionales={indicador.nombre: Decimal("2.5") for indicador in indicadores},
        )

    def segmentar(self, fecha_corte, campo, filtros):
        self._quizas_fallar()
        self.recibido = {"campo": campo, "filtros": list(filtros)}
        return Segmentacion(
            campo=campo, grupos=(Grupo(valor="CUSCO SUR", cuentas=4, capital=Decimal("8000.00")),)
        )

    def resumen(self, fecha_corte, filtros, orden, cantidad, indicadores, segmento):
        self._quizas_fallar()
        self.recibido = {
            "filtros": list(filtros),
            "orden": orden,
            "cantidad": cantidad,
            "indicadores": list(indicadores),
            "segmento": segmento,
        }
        metricas = MetricasCartera(
            cuentas=7,
            capital_total=Decimal("10500.75"),
            cuota_minima=Decimal("50.00"),
            cuota_maxima=Decimal("900.00"),
            cuentas_por_segmento={"1. Preventiva": 7},
            adicionales={indicador.nombre: Decimal("2.5") for indicador in indicadores},
        )
        segmentacion = (
            None
            if segmento is None
            else Segmentacion(campo=segmento, grupos=(Grupo("CUSCO SUR", 4, Decimal("8000.00")),))
        )
        bloque = BloqueResumen(metricas=metricas, segmentacion=segmentacion)
        return ResumenCartera(
            disponibles=7,
            solicitados=cantidad,
            universo=bloque,
            seleccion=None if cantidad is None else bloque,
        )


@pytest.fixture
def cliente():
    servicio = ServicioFalso()
    app.dependency_overrides[obtener_servicio_cartera] = lambda: servicio
    try:
        yield TestClient(app), servicio
    finally:
        app.dependency_overrides.clear()


def _con_error(error: Exception) -> TestClient:
    app.dependency_overrides[obtener_servicio_cartera] = lambda: ServicioFalso(error)
    return TestClient(app)


def test_consultar_con_filtros_orden_y_limite(cliente) -> None:
    client, servicio = cliente

    respuesta = client.get(
        "/cartera",
        params={
            "fecha_corte": "2026-09-10",
            "filtro": ["region:igual:CUSCO SUR", "dias_atraso:entre:0|30", "telefono:no_vacio"],
            "orden": "-saldo_capital_pendiente",
            "limite": 5,
        },
    )

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert servicio.recibido["fecha_corte"] == FECHA
    assert servicio.recibido["filtros"][0].valores == ("CUSCO SUR",)
    assert servicio.recibido["filtros"][1].valores == (Decimal(0), Decimal(30))
    assert servicio.recibido["filtros"][2].operador is Operador.NO_VACIO
    assert servicio.recibido["filtros"][2].valores == ()
    assert servicio.recibido["orden"].campo == "saldo_capital_pendiente"
    assert servicio.recibido["orden"].descendente
    assert (cuerpo["total"], cuerpo["limite"], cuerpo["suficiente"]) == (7, 5, True)
    assert cuerpo["productos"][0]["saldo_capital_pendiente"] == "1500.50"  # monto como texto
    assert cuerpo["productos"][0]["fecha_vencimiento_cuota"] == "2026-09-18"


def test_el_segmento_calculado_del_producto_pasa_tal_cual(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/cartera", params={"fecha_corte": "2026-09-10"})

    assert respuesta.json()["productos"][0]["@segmento_calculado"] == "1_a_8"


@pytest.mark.parametrize(
    "params",
    [
        {"orden": "@segmento_calculado"},
        {"orden": "-@segmento_calculado"},
        {"filtro": ["@segmento_calculado:igual:preventiva"]},
    ],
)
def test_el_segmento_calculado_no_se_ordena_ni_se_filtra_en_la_consulta(params) -> None:
    # El servicio real: es quien valida el orden y los filtros contra el catalogo.
    app.dependency_overrides[obtener_servicio_cartera] = lambda: ConsultaCarteraService(
        RepositorioFalso()
    )
    client = TestClient(app)

    respuesta = client.get("/cartera", params={"fecha_corte": "2026-09-10", **params})

    app.dependency_overrides.clear()

    assert respuesta.status_code == 400


def test_top_n_insuficiente_se_reporta(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/cartera", params={"fecha_corte": "2026-09-10", "limite": 10})

    assert respuesta.json()["suficiente"] is False


@pytest.mark.parametrize(
    "filtro",
    [
        "region",  # sin operador
        "region:parecido:x",  # operador inexistente
        "dias_atraso:igual:mucho",  # valor que no es numero
        "campo_inventado:igual:1",  # campo que no existe
    ],
)
def test_filtros_mal_escritos_son_peticiones_invalidas(cliente, filtro) -> None:
    client, _ = cliente

    respuesta = client.get("/cartera", params={"fecha_corte": "2026-09-10", "filtro": [filtro]})

    assert respuesta.status_code == 400


def test_una_fecha_sin_version_vigente_devuelve_no_encontrado() -> None:
    client = _con_error(SinVersionVigente(FECHA))
    try:
        respuesta = client.get("/cartera", params={"fecha_corte": "2026-09-10"})
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 404


def test_una_consulta_invalida_del_nucleo_devuelve_peticion_invalida() -> None:
    client = _con_error(ConsultaInvalida("el limite debe estar entre 1 y 5000"))
    try:
        respuesta = client.get("/cartera", params={"fecha_corte": "2026-09-10"})
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 400


def test_metricas_con_indicador_adicional(cliente) -> None:
    client, servicio = cliente

    respuesta = client.get(
        "/cartera/metricas",
        params={
            "fecha_corte": "2026-09-10",
            "filtro": ["segmento_financiero:igual:1. Preventiva"],
            "indicador": ["cuota promedio:promedio:monto_cuota", "productos:conteo"],
        },
    )

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert cuerpo["capital_total"] == "10500.75"
    assert cuerpo["cuota_minima"] == "50.00"
    assert cuerpo["cuentas_por_segmento"]["1. Preventiva"] == 5
    assert cuerpo["adicionales"]["cuota promedio"] == "2.5"
    indicadores = servicio.recibido["indicadores"]
    assert (indicadores[0].funcion, indicadores[0].campo) == (Funcion.PROMEDIO, "monto_cuota")
    assert (indicadores[1].funcion, indicadores[1].campo) == (Funcion.CONTEO, None)


@pytest.mark.parametrize("indicador", ["solo_nombre", "x:funcion_rara:monto_cuota"])
def test_indicadores_mal_escritos(cliente, indicador) -> None:
    client, _ = cliente

    respuesta = client.get(
        "/cartera/metricas", params={"fecha_corte": "2026-09-10", "indicador": [indicador]}
    )

    assert respuesta.status_code == 400


def test_segmentacion_por_atributo(cliente) -> None:
    client, servicio = cliente

    respuesta = client.get(
        "/cartera/segmentacion", params={"fecha_corte": "2026-09-10", "campo": "region"}
    )

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert servicio.recibido["campo"] == "region"
    assert cuerpo["grupos"][0] == {
        "valor": "CUSCO SUR",
        "cuentas": 4,
        "capital": "8000.00",
        "desde": None,
        "hasta": None,
    }


def test_campos_disponibles(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/cartera/campos")

    assert respuesta.json()["region"]["tipo"] == "texto"


def test_resumen_con_top_n_trae_universo_y_seleccion(cliente) -> None:
    client, servicio = cliente

    respuesta = client.get(
        "/cartera/resumen",
        params={
            "fecha_corte": "2026-09-10",
            "filtro": ["region:igual:CUSCO SUR"],
            "orden": "-saldo_capital_pendiente",
            "cantidad": 500,
            "indicador": ["cuota promedio:promedio:monto_cuota"],
            "segmento": "region",
        },
    )

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert (cuerpo["disponibles"], cuerpo["solicitados"], cuerpo["suficiente"]) == (7, 500, False)
    assert cuerpo["universo"]["metricas"]["capital_total"] == "10500.75"
    assert cuerpo["seleccion"]["metricas"]["adicionales"]["cuota promedio"] == "2.5"
    assert cuerpo["seleccion"]["segmentacion"]["grupos"][0]["capital"] == "8000.00"
    assert servicio.recibido["filtros"][0].valores == ("CUSCO SUR",)
    assert servicio.recibido["orden"].descendente
    assert (servicio.recibido["cantidad"], servicio.recibido["segmento"]) == (500, "region")


def test_resumen_sin_cantidad_no_trae_bloque_de_seleccion(cliente) -> None:
    client, _ = cliente

    cuerpo = client.get("/cartera/resumen", params={"fecha_corte": "2026-09-10"}).json()

    assert cuerpo["seleccion"] is None
    assert cuerpo["solicitados"] is None
    assert cuerpo["suficiente"] is True
    assert cuerpo["universo"]["segmentacion"] is None


@pytest.mark.parametrize("cantidad", [0, CANTIDAD_MAXIMA + 1])
def test_resumen_rechaza_una_cantidad_fuera_de_rango(cliente, cantidad) -> None:
    client, servicio = cliente

    respuesta = client.get(
        "/cartera/resumen", params={"fecha_corte": "2026-09-10", "cantidad": cantidad}
    )

    assert respuesta.status_code == 422
    assert servicio.recibido == {}


@pytest.fixture
def cliente_con_servicio_real():
    """El caso de uso de verdad sobre un repositorio en memoria: lo que se prueba es lo que arma
    el nucleo (orden, ceros y limites del segmento calculado) vista por HTTP."""
    repositorio = RepositorioPorSegmento(
        _calculado(("sin_dato", 1), ("mas_de_120", 2), ("1_a_8", 3), ("preventiva", 4))
    )
    app.dependency_overrides[obtener_servicio_cartera] = lambda: ConsultaCarteraService(repositorio)
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _valores(grupos: list[dict]) -> list[str]:
    return [g["valor"] for g in grupos]


def test_resumen_con_segmento_calculado_trae_los_rangos_en_universo_y_seleccion(
    cliente_con_servicio_real,
) -> None:
    respuesta = cliente_con_servicio_real.get(
        "/cartera/resumen",
        params={"fecha_corte": "2026-09-10", "cantidad": 3, "segmento": SEGMENTO_CALCULADO},
    )

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    for bloque in ("universo", "seleccion"):
        segmentacion = cuerpo[bloque]["segmentacion"]
        assert segmentacion["campo"] == SEGMENTO_CALCULADO
        assert _valores(segmentacion["grupos"]) == [
            "preventiva", "1_a_8", "9_a_30", "31_a_60", "61_a_90", "91_a_120",
            "mas_de_120", "sin_dato",
        ]  # fmt: skip
        assert [(g["desde"], g["hasta"]) for g in segmentacion["grupos"]] == [
            (None, 0), (1, 8), (9, 30), (31, 60), (61, 90), (91, 120), (None, None), (None, None),
        ]  # fmt: skip
        vacio = segmentacion["grupos"][2]
        assert (vacio["cuentas"], vacio["capital"]) == (0, "0")


def test_la_segmentacion_calculada_es_la_del_universo_del_resumen(
    cliente_con_servicio_real,
) -> None:
    fecha = {"fecha_corte": "2026-09-10"}

    sola = cliente_con_servicio_real.get(
        "/cartera/segmentacion", params={**fecha, "campo": SEGMENTO_CALCULADO}
    ).json()
    en_resumen = cliente_con_servicio_real.get(
        "/cartera/resumen", params={**fecha, "segmento": SEGMENTO_CALCULADO}
    ).json()

    assert sola == en_resumen["universo"]["segmentacion"]


def test_sin_fuera_de_rango_no_aparecen_mas_de_120_ni_sin_dato() -> None:
    repositorio = RepositorioPorSegmento(_calculado(("9_a_30", 1)))
    app.dependency_overrides[obtener_servicio_cartera] = lambda: ConsultaCarteraService(repositorio)
    try:
        cuerpo = (
            TestClient(app)
            .get(
                "/cartera/segmentacion",
                params={"fecha_corte": "2026-09-10", "campo": SEGMENTO_CALCULADO},
            )
            .json()
        )
    finally:
        app.dependency_overrides.clear()

    assert len(cuerpo["grupos"]) == 6
    assert "mas_de_120" not in _valores(cuerpo["grupos"])


def test_segmento_financiero_sigue_siendo_un_campo_mas(cliente_con_servicio_real) -> None:
    cuerpo = cliente_con_servicio_real.get(
        "/cartera/segmentacion",
        params={"fecha_corte": "2026-09-10", "campo": "segmento_financiero"},
    ).json()

    assert cuerpo["campo"] == "segmento_financiero"
    assert [(g["desde"], g["hasta"]) for g in cuerpo["grupos"]] == [(None, None)] * 4


@pytest.mark.parametrize("ruta", ["/cartera/segmentacion", "/cartera/resumen"])
def test_un_nombre_que_no_es_campo_ni_la_clave_reservada_da_400(
    cliente_con_servicio_real, ruta
) -> None:
    clave = "campo" if ruta.endswith("segmentacion") else "segmento"

    respuesta = cliente_con_servicio_real.get(
        ruta, params={"fecha_corte": "2026-09-10", clave: "@otro"}
    )

    assert respuesta.status_code == 400


def test_resumen_sin_version_vigente_devuelve_no_encontrado() -> None:
    client = _con_error(SinVersionVigente(FECHA))
    try:
        respuesta = client.get(
            "/cartera/resumen", params={"fecha_corte": "2026-09-10", "cantidad": 5}
        )
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 404
