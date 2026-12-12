"""API de entradas y salidas entre cortes (T-NUC-F3), con el servicio sustituido por un doble."""

import csv
import io
import json
import logging
from datetime import date
from decimal import Decimal
from pathlib import Path

import openpyxl
import pytest
from fastapi.testclient import TestClient

from app.api.movimientos_cartera import obtener_servicio_movimientos
from app.core.entities.cartera import SinVersionVigente
from app.core.entities.movimientos_cartera import (
    FilaMovimiento,
    ListadoMovimientos,
    ListaMovimientos,
    PaginaMovimientos,
    SinCorteAnterior,
)
from app.core.services.movimientos_cartera.tabla import CABECERAS, CAMPOS, ETIQUETAS_DE_CAMPO
from app.main import app

FECHA, ANTERIOR = date(2099, 2, 10), date(2099, 2, 7)
ES_JSON = Path(__file__).resolve().parents[2] / "frontend" / "src" / "i18n" / "es.json"
FILA_A = FilaMovimiento("P000001", 12, Decimal("1500.50"), Decimal("250.00"))
FILA_B = FilaMovimiento("P000002", None, None, None)


class ServicioFalso:
    def __init__(self, error: Exception | None = None, sin_anterior: bool = False) -> None:
        self.error = error
        self.sin_anterior = sin_anterior
        self.recibido: dict = {}

    def movimientos(self, fecha_corte, lista, limite, desplazamiento):
        if self.error is not None:
            raise self.error
        self.recibido = {"lista": lista, "limite": limite, "desplazamiento": desplazamiento}
        if self.sin_anterior:
            return PaginaMovimientos(fecha_corte, None, 0, 0, lista, limite, desplazamiento, ())
        return PaginaMovimientos(
            fecha_corte, ANTERIOR, 3, 4, lista, limite, desplazamiento, (FILA_A, FILA_B)
        )

    def listado_completo(self, fecha_corte):
        if self.error is not None:
            raise self.error
        return ListadoMovimientos(
            fecha_corte,
            ANTERIOR,
            () if self.sin_anterior else (FILA_A,),
            () if self.sin_anterior else (FILA_B,),
        )


@pytest.fixture
def cliente():
    def _con(servicio: ServicioFalso) -> TestClient:
        app.dependency_overrides[obtener_servicio_movimientos] = lambda: servicio
        return TestClient(app)

    yield _con
    app.dependency_overrides.pop(obtener_servicio_movimientos, None)


def test_la_pagina_trae_conteos_y_filas_con_su_forma(cliente) -> None:
    servicio = ServicioFalso()

    respuesta = cliente(servicio).get("/cartera/movimientos", params={"fecha_corte": "2099-02-10"})

    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "fecha_corte": "2099-02-10",
        "fecha_anterior": "2099-02-07",
        "entraron": 3,
        "salieron": 4,
        "lista": "entraron",
        "limite": 50,
        "desplazamiento": 0,
        "filas": [
            {"pagare": "P000001", "dias_atraso": 12, "saldo_capital_pendiente": 1500.5,
             "monto_cuota": 250.0},
            {"pagare": "P000002", "dias_atraso": None, "saldo_capital_pendiente": None,
             "monto_cuota": None},
        ],
    }  # fmt: skip
    assert servicio.recibido == {
        "lista": ListaMovimientos.ENTRARON,
        "limite": 50,
        "desplazamiento": 0,
    }


def test_la_pagina_pasa_lista_limite_y_desplazamiento(cliente) -> None:
    servicio = ServicioFalso()
    parametros = {
        "fecha_corte": "2099-02-10",
        "lista": "salieron",
        "limite": 500,
        "desplazamiento": 7,
    }

    respuesta = cliente(servicio).get("/cartera/movimientos", params=parametros)

    assert respuesta.json()["lista"] == "salieron"
    assert servicio.recibido == {
        "lista": ListaMovimientos.SALIERON,
        "limite": 500,
        "desplazamiento": 7,
    }


@pytest.mark.parametrize(
    "extra",
    [
        {"lista": "otra"},
        {"limite": 0},
        {"limite": 501},
        {"desplazamiento": -1},
        {"fecha_corte": "no-es-fecha"},
    ],
)
def test_parametros_invalidos_de_la_pagina_son_422(cliente, extra) -> None:
    parametros = {"fecha_corte": "2099-02-10", **extra}

    respuesta = cliente(ServicioFalso()).get("/cartera/movimientos", params=parametros)

    assert respuesta.status_code == 422


def test_la_fecha_es_obligatoria(cliente) -> None:
    assert cliente(ServicioFalso()).get("/cartera/movimientos").status_code == 422


def test_sin_corte_anterior_la_pagina_responde_vacia(cliente) -> None:
    respuesta = cliente(ServicioFalso(sin_anterior=True)).get(
        "/cartera/movimientos", params={"fecha_corte": "2099-02-10"}
    )

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert (cuerpo["fecha_anterior"], cuerpo["entraron"], cuerpo["salieron"], cuerpo["filas"]) == (
        None, 0, 0, [],
    )  # fmt: skip


def test_sin_vigente_la_pagina_es_404_con_detail(cliente) -> None:
    respuesta = cliente(ServicioFalso(SinVersionVigente(FECHA))).get(
        "/cartera/movimientos", params={"fecha_corte": "2099-02-10"}
    )

    assert respuesta.status_code == 404
    assert "detail" in respuesta.json()


def _descargar(cliente, formato: str, servicio: ServicioFalso | None = None):
    return cliente(servicio or ServicioFalso()).get(
        "/cartera/movimientos/archivo", params={"fecha_corte": "2099-02-10", "formato": formato}
    )


def test_la_descarga_xlsx_trae_las_dos_listas_con_cabeceras_en_espanol(cliente) -> None:
    respuesta = _descargar(cliente, "xlsx")

    hoja = openpyxl.load_workbook(io.BytesIO(respuesta.content)).active
    filas = [list(f) for f in hoja.iter_rows(values_only=True)]
    assert respuesta.status_code == 200
    assert respuesta.headers["content-disposition"] == (
        'attachment; filename="entradas-salidas-2099-02-10-frente-2099-02-07.xlsx"'
    )
    assert filas[0] == list(CABECERAS)
    assert filas[1] == ["Entró", "P000001", 12, 1500.5, 250]
    assert filas[2] == ["Salió", "P000002", None, None, None]


def test_la_descarga_csv_trae_las_dos_listas_con_cabeceras_en_espanol(cliente) -> None:
    respuesta = _descargar(cliente, "csv")

    filas = list(csv.reader(io.StringIO(respuesta.content.decode("utf-8"))))
    assert respuesta.headers["content-disposition"].endswith('-frente-2099-02-07.csv"')
    assert filas[0] == list(CABECERAS)
    assert filas[1] == ["Entró", "P000001", "12", "1500.50", "250.00"]
    assert filas[2] == ["Salió", "P000002", "", "", ""]


def test_con_las_dos_listas_vacias_el_archivo_trae_solo_la_cabecera(cliente) -> None:
    respuesta = _descargar(cliente, "csv", ServicioFalso(sin_anterior=True))

    assert list(csv.reader(io.StringIO(respuesta.content.decode("utf-8")))) == [list(CABECERAS)]


@pytest.mark.parametrize("formato", ["json", "pdf", ""])
def test_un_formato_invalido_es_422(cliente, formato) -> None:
    assert _descargar(cliente, formato).status_code == 422


def test_el_formato_es_obligatorio(cliente) -> None:
    respuesta = cliente(ServicioFalso()).get(
        "/cartera/movimientos/archivo", params={"fecha_corte": "2099-02-10"}
    )

    assert respuesta.status_code == 422


@pytest.mark.parametrize("error", [SinVersionVigente(FECHA), SinCorteAnterior(FECHA)])
def test_la_descarga_sin_vigente_o_sin_corte_anterior_es_404(cliente, error) -> None:
    respuesta = _descargar(cliente, "xlsx", ServicioFalso(error))

    assert respuesta.status_code == 404
    assert "detail" in respuesta.json()


def test_nada_de_la_sabana_va_al_log(cliente, caplog) -> None:
    with caplog.at_level(logging.DEBUG):
        _descargar(cliente, "xlsx")
        cliente(ServicioFalso()).get("/cartera/movimientos", params={"fecha_corte": "2099-02-10"})

    assert "P000001" not in caplog.text and "1500" not in caplog.text


def test_las_etiquetas_de_las_cabeceras_son_las_del_catalogo_del_frontend() -> None:
    catalogo = json.loads(ES_JSON.read_text(encoding="utf-8"))

    leidas = {campo: catalogo[f"campo.{campo}"] for campo in CAMPOS}

    assert leidas == ETIQUETAS_DE_CAMPO
    assert CABECERAS[0] == "Movimiento"
