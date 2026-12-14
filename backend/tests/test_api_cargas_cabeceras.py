"""`GET /cargas/{id}/cabeceras` (V-9, T-NUC-F4): forma, 404 y orden de rutas."""

from datetime import date

import pytest
from fastapi.testclient import TestClient

from app.api.cargas import obtener_servicio
from app.core.entities.carga import (
    CabeceraRenombrada,
    CabecerasVersion,
    CargaNoEncontrada,
    ComparacionCabeceras,
    DiferenciaCabeceras,
)
from app.main import app
from tests.test_ingesta_cabeceras_servicio import BASE, CAMBIADA, DIA, _Escena


@pytest.fixture(autouse=True)
def _sin_overrides():
    yield
    app.dependency_overrides.clear()


def _cliente(servicio) -> TestClient:
    app.dependency_overrides[obtener_servicio] = lambda: servicio
    return TestClient(app)


class ServicioFalso:
    def __init__(self, resultado: CabecerasVersion | None = None) -> None:
        self.resultado = resultado
        self.pedidas: list[int] = []

    def comparar_cabeceras(self, carga_id: int) -> CabecerasVersion:
        self.pedidas.append(carga_id)
        if self.resultado is None:
            raise CargaNoEncontrada(carga_id)
        return self.resultado


def test_responde_la_forma_del_contrato() -> None:
    dia = ComparacionCabeceras(
        11,
        date(2026, 1, 5),
        1,
        DiferenciaCabeceras(
            ("Teléfono Alterno",),
            ("Observación",),
            (CabeceraRenombrada("Días Atraso", "DIAS DE ATRASO"),),
        ),
    )
    anterior = ComparacionCabeceras(7, date(2026, 1, 4), 2, DiferenciaCabeceras(solo_orden=True))
    servicio = ServicioFalso(CabecerasVersion(dia, anterior))

    respuesta = _cliente(servicio).get("/cargas/12/cabeceras")

    assert respuesta.status_code == 200
    assert respuesta.json() == {
        "frente_dia": {
            "carga_id": 11,
            "fecha_corte": "2026-01-05",
            "version": 1,
            "agregadas": ["Teléfono Alterno"],
            "quitadas": ["Observación"],
            "renombradas": [{"antes": "Días Atraso", "ahora": "DIAS DE ATRASO"}],
            "solo_orden": False,
        },
        "frente_anterior": {
            "carga_id": 7,
            "fecha_corte": "2026-01-04",
            "version": 2,
            "agregadas": [],
            "quitadas": [],
            "renombradas": [],
            "solo_orden": True,
        },
    }
    assert servicio.pedidas == [12]


def test_los_dos_frentes_null_se_serializan_como_null() -> None:
    respuesta = _cliente(ServicioFalso(CabecerasVersion(None, None))).get("/cargas/3/cabeceras")

    assert respuesta.status_code == 200
    assert respuesta.json() == {"frente_dia": None, "frente_anterior": None}


def test_un_id_inexistente_responde_404_como_obtener_version() -> None:
    cliente = _cliente(ServicioFalso(None))

    cabeceras = cliente.get("/cargas/99/cabeceras")

    assert cabeceras.status_code == 404
    assert set(cabeceras.json()) == {"detail"}


def test_un_id_que_no_es_entero_responde_422() -> None:
    assert _cliente(ServicioFalso(None)).get("/cargas/abc/cabeceras").status_code == 422


def test_con_el_servicio_real_y_el_repositorio_en_memoria_de_punta_a_punta() -> None:
    escena = _Escena()
    escena.version(DIA, BASE, vigente=True)
    nueva = escena.version(DIA, CAMBIADA)

    respuesta = _cliente(escena.servicio).get(f"/cargas/{nueva}/cabeceras")

    assert respuesta.status_code == 200
    dia = respuesta.json()["frente_dia"]
    assert dia["agregadas"] == ["Teléfono Alterno"]
    assert dia["quitadas"] == ["Observación"]
    assert dia["renombradas"] == [{"antes": "Días Atraso", "ahora": "DIAS DE ATRASO"}]
    assert dia["solo_orden"] is False
    assert respuesta.json()["frente_anterior"] is None
