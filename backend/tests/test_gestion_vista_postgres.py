"""La vista `gestion` contra PostgreSQL real (T-GES-B2, criterios 1 a 6 y 11).

La corre `architec` con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada). Cada canal se
arma con su repositorio, nunca con SQL a mano:

- WhatsMKT: `Entorno` de `test_whatsmkt_campanas_postgres.py` (lotes `zz prueba campanas`, fechas de
  envio en 2099, limpieza propia). Los numeros del informe llevan el prefijo 51.
- MOWA MES: la cadena HTTP de `test_mowa_mes_campanas_postgres.py` (fixture `cliente`, sabana 2099),
  con un telefono repetido a proposito en dos productos con el mismo DNI y mensaje.

Cada consulta a la vista se acota a las campanas propias: la base puede traer otras. Datos
sinteticos: telefonos 900000xxx y ids de MES 990000xxx.
"""

import importlib.util
import os
from datetime import date
from pathlib import Path

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import inspect, text

from app.adapters.persistence.repositorio_campanas_mowa_mes_postgres import (
    RepositorioCampanasMowaMesPostgres,
)
from app.core.entities.whatsmkt_campana import FilaNueva
from app.core.entities.whatsmkt_informe import FilaCargadaWhatsmkt
from app.core.services.plataformas.mowa_mes.conciliacion import conciliar as conciliar_mowa_mes
from app.core.services.plataformas.whatsmkt.conciliacion import conciliar as conciliar_whatsmkt
from tests import test_mowa_mes_campanas_postgres as base
from tests.test_mowa_mes_campanas_postgres import (
    MES_IDS,
    _filas_de_la_campana,
    _importar,
    _producto,
    _reporte,
)
from tests.test_whatsmkt_campanas_postgres import PREFIJO, Entorno
from tests.test_whatsmkt_informes_postgres import informe

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

BACKEND = Path(__file__).resolve().parents[1]
COLUMNAS = ("canal", "plataforma", "campana_id", "posicion", "campana", "pagare", "numero")
COLUMNAS += ("fecha", "estado")
FECHA_WM = date(2099, 7, 3)
FECHA_MM = date(2099, 6, 2)
# El telefono de `_producto(1)` en el producto 3: mismo telefono, DNI y titular (mismo mensaje).
PRODUCTOS_REPETIDO = [
    _producto(1),
    _producto(2, **{"Dias Atraso Hoy": 40.0}),
    _producto(3, Titular=_producto(1)["Titular"], DniRuc=_producto(1)["DniRuc"])
    | {"Teléfono": _producto(1)["Teléfono"]},
    _producto(4, **{"Teléfono": 12345.0}),
    _producto(5, DniRuc=None),
    _producto(6),
    _producto(7),
    _producto(8),
]
CUERPO_SIN_9 = {k: v for k, v in base.CUERPO.items() if k != "filtros"}


def _vista(engine, plataforma: str, ids: list[int]) -> list:
    with engine.connect() as cx:
        return cx.execute(
            text(
                "SELECT * FROM gestion WHERE plataforma = :p AND campana_id = ANY(:ids) "
                "ORDER BY campana_id, posicion"
            ),
            {"p": plataforma, "ids": ids},
        ).all()


# --- WhatsMKT -----------------------------------------------------------------------------------


@pytest.fixture
def entorno():
    e = Entorno()
    try:
        yield e
    finally:
        e.limpiar()


def _campana_wm(entorno: Entorno, nombre: str, numeros: list[str]) -> int:
    """Dos supervisores y un producto por numero (pagare `i` de 18 digitos): los repetidos son
    productos distintos con el mismo numero."""
    supervisores = ("51900000901", "51900000902")
    filas = tuple(FilaNueva(i, n, None, True, ("Ana", None)) for i, n in enumerate(supervisores, 1))
    filas += tuple(
        FilaNueva(i, n, f"{i:018d}", False, ("Ana", None)) for i, n in enumerate(numeros, 3)
    )
    campana = entorno.campana(
        nombre=PREFIJO + nombre,
        filas=filas,
        cantidad=len(filas),
        productos=len(numeros),
        supervisores=supervisores,
        exclusiones=(),
        fecha_envio=FECHA_WM,
    )
    return entorno.crear(campana).campanas[0].id


def _estados_wm(entorno: Entorno, campana_id: int) -> dict[str, str]:
    return {f.pagare: f.estado for f in _vista(entorno.engine, "whatsmkt", [campana_id])}


def test_whatsmkt_cada_producto_sale_una_vez_con_sus_nueve_columnas_sin_reporte(entorno) -> None:
    campana_id = _campana_wm(entorno, "sin reporte", ["51900000001", "51900000002"])

    filas = _vista(entorno.engine, "whatsmkt", [campana_id])

    assert tuple(filas[0]._fields) == COLUMNAS  # el orden de las nueve columnas
    assert [tuple(f) for f in filas] == [
        (
            "whatsapp",
            "whatsmkt",
            campana_id,
            posicion,
            PREFIJO + "sin reporte",
            f"{posicion:018d}",
            numero,
            FECHA_WM,
            "sin_reporte",
        )
        for posicion, numero in ((3, "900000001"), (4, "900000002"))
    ]  # sin supervision, con 9 digitos y con la fecha de envio de la campana


def test_whatsmkt_y_conciliar_dan_lo_mismo_producto_por_producto(entorno) -> None:
    numeros = ["51900000001", "51900000002", "51900000004", "51900000004", "51900000005"]
    campana_id = _campana_wm(entorno, "conciliar", numeros)
    # 04 cubre dos productos; 05 repetido en el informe; 99 no esta cargado.
    entorno.repo.reemplazar_reporte(
        campana_id,
        informe("51900000001", "51900000004", "51900000005", "51900000005", "51900000099"),
    )

    cargadas = [FilaCargadaWhatsmkt(n, f"{i:018d}") for i, n in enumerate(numeros, 3)]
    enviados = {
        f.pagare
        for f in conciliar_whatsmkt(
            cargadas, ["51900000001", "51900000004", "51900000005", "51900000005", "51900000099"]
        ).productos_enviados
    }
    esperado = {f.pagare: "realizada" if f.pagare in enviados else "no_realizada" for f in cargadas}

    assert len(_vista(entorno.engine, "whatsmkt", [campana_id])) == 5  # el repetido no duplica
    assert _estados_wm(entorno, campana_id) == esperado
    assert sorted(esperado.values()) == ["no_realizada", *["realizada"] * 4]


def test_whatsmkt_un_informe_sin_ninguno_de_sus_numeros_da_no_realizada(entorno) -> None:
    campana_id = _campana_wm(entorno, "ajeno", ["51900000001", "51900000002"])

    entorno.repo.reemplazar_reporte(campana_id, informe("51900000099"))

    assert set(_estados_wm(entorno, campana_id).values()) == {"no_realizada"}


def test_whatsmkt_descartar_restaurar_reemplazar_y_eliminar_se_reflejan_solos(entorno) -> None:
    campana_id = _campana_wm(entorno, "ciclo", ["51900000001", "51900000002"])
    entorno.repo.reemplazar_reporte(campana_id, informe("51900000001"))
    antes = _estados_wm(entorno, campana_id)

    entorno.repo.descartar(campana_id)
    descartada = _vista(entorno.engine, "whatsmkt", [campana_id])
    entorno.repo.restaurar(campana_id)
    restaurada = _estados_wm(entorno, campana_id)
    entorno.repo.reemplazar_reporte(campana_id, informe("51900000002"))
    reemplazada = _estados_wm(entorno, campana_id)
    entorno.repo.descartar(campana_id)
    entorno.repo.eliminar_descartada(campana_id)

    assert sorted(antes.values()) == ["no_realizada", "realizada"]
    assert descartada == []
    assert restaurada == antes
    assert reemplazada == {
        p: ("no_realizada" if e == "realizada" else "realizada") for p, e in antes.items()
    }
    assert _vista(entorno.engine, "whatsmkt", [campana_id]) == []


def test_subir_baja_y_sube_la_migracion_con_datos_sin_tocar_las_tablas(entorno) -> None:
    ruta = next((BACKEND / "migrations" / "versions").glob("b8e4f2d9a136_*.py"))
    especificacion = importlib.util.spec_from_file_location("migracion_vista_gestion", ruta)
    migracion = importlib.util.module_from_spec(especificacion)
    especificacion.loader.exec_module(migracion)
    campana_id = _campana_wm(entorno, "ida y vuelta", ["51900000001"])
    entorno.repo.reemplazar_reporte(campana_id, informe("51900000001"))
    antes = _estados_wm(entorno, campana_id)

    def aplicar(paso) -> None:  # solo el DDL de esta migracion: no mueve `alembic_version`
        with entorno.engine.begin() as cx, Operations.context(MigrationContext.configure(cx)):
            paso()

    def indices() -> set[str]:
        buscados = {n for n, _, _ in migracion.INDICES}
        todos = {
            i["name"]
            for _, t, _ in migracion.INDICES
            for i in inspect(entorno.engine).get_indexes(t)
        }
        return todos & buscados

    aplicar(migracion.downgrade)
    try:
        abajo = ("gestion" in inspect(entorno.engine).get_view_names(), indices())
        conservadas = entorno.contar("whatsmkt_fila_cargada", "campana_id = :c", c=campana_id)
    finally:
        aplicar(migracion.upgrade)

    assert abajo == (False, set())
    assert conservadas == 3
    assert "gestion" in inspect(entorno.engine).get_view_names()
    assert indices() == {n for n, _, _ in migracion.INDICES}
    assert _estados_wm(entorno, campana_id) == antes


# --- MOWA MES -----------------------------------------------------------------------------------

cliente = base.cliente


@pytest.fixture(autouse=True)
def _sabana_con_un_telefono_repetido(monkeypatch):
    """Antes que `cliente` (las autouse van primero): su `_sabana()` lee este PRODUCTOS."""
    monkeypatch.setattr(base, "PRODUCTOS", PRODUCTOS_REPETIDO)


def _campana_mm(client) -> dict:
    previa = client.post("/mowa-mes/campanas/previsualizacion", json=CUERPO_SIN_9).json()
    creada = client.post(
        "/mowa-mes/campanas", json={**CUERPO_SIN_9, "speech_huella": previa["speech"]["huella"]}
    )
    assert creada.status_code == 201, creada.text
    return creada.json()


def _esperado_mm(repo: RepositorioCampanasMowaMesPostgres, campana_id: int) -> dict[int, str]:
    """Lo que dice `conciliar()` de cada producto, por posicion."""
    cargadas = repo.filas_cargadas(campana_id)
    enviadas = conciliar_mowa_mes(cargadas, repo.filas_reporte(campana_id)).enviadas
    return {
        i: "realizada" if enviada else "no_realizada"
        for i, (fila, enviada) in enumerate(zip(cargadas, enviadas, strict=True), 1)
        if not fila.supervision
    }


def _estados_mm(engine, campana_id: int) -> dict[int, str]:
    return {f.posicion: f.estado for f in _vista(engine, "mowa_mes", [campana_id])}


def test_mowa_mes_cada_producto_sale_una_vez_sin_supervision_y_sin_reporte(cliente) -> None:
    client, engine = cliente
    repo = RepositorioCampanasMowaMesPostgres(engine)
    campana = _campana_mm(client)
    campana_id = campana["id"]

    filas = _vista(engine, "mowa_mes", [campana_id])

    productos = [
        (i, f) for i, f in enumerate(repo.filas_cargadas(campana_id), 1) if not f.supervision
    ]
    assert tuple(filas[0]._fields) == COLUMNAS
    assert len(productos) == len(filas) > 0
    assert [(f.posicion, f.pagare, f.numero) for f in filas] == [
        (i, p.pagare, p.numero) for i, p in productos
    ]
    assert {(f.canal, f.estado, f.fecha) for f in filas} == {("sms", "sin_reporte", FECHA_MM)}
    assert all(len(f.numero) == 9 and f.campana == f.campana.strip() for f in filas)


def test_mowa_mes_y_conciliar_dan_lo_mismo_con_tildes_repetidos_estados_y_no_figuradas(
    cliente,
) -> None:
    client, engine = cliente
    repo = RepositorioCampanasMowaMesPostgres(engine)
    campana = _campana_mm(client)
    campana_id = campana["id"]
    filas = _filas_de_la_campana(client, campana)
    # Un envio menos del par identico, otra fila no figura y una sale con otro estado.
    en_reporte = list(dict.fromkeys(filas))[:-1]  # sin repetidos y sin la ultima
    assert len(en_reporte) < len(filas) - 1

    contenido = _reporte(
        [(MES_IDS[0], f) for f in en_reporte],
        estado_de=lambda posicion: "fallido" if posicion == len(en_reporte) - 2 else "enviado",
    )
    assert _importar(client, campana_id, contenido).status_code == 201

    esperado = _esperado_mm(repo, campana_id)
    assert _estados_mm(engine, campana_id) == esperado
    assert {"realizada", "no_realizada"} <= set(esperado.values())


def test_mowa_mes_descartar_restaurar_reemplazar_y_eliminar_se_reflejan_solos(cliente) -> None:
    client, engine = cliente
    repo = RepositorioCampanasMowaMesPostgres(engine)
    campana = _campana_mm(client)
    campana_id = campana["id"]
    filas = _filas_de_la_campana(client, campana)
    assert (
        _importar(client, campana_id, _reporte([(MES_IDS[0], f) for f in filas])).status_code == 201
    )
    antes = _estados_mm(engine, campana_id)

    repo.descartar(campana_id)
    descartada = _vista(engine, "mowa_mes", [campana_id])
    repo.restaurar(campana_id)
    restaurada = _estados_mm(engine, campana_id)
    nuevo = _reporte([(MES_IDS[0], f) for f in filas], estado_de=lambda posicion: "fallido")
    assert _importar(client, campana_id, nuevo, reemplazar=True).status_code == 201
    reemplazada = _estados_mm(engine, campana_id)
    repo.descartar(campana_id)
    assert repo.eliminar(campana_id)

    assert set(antes.values()) == {"realizada"}
    assert descartada == []
    assert restaurada == antes
    assert set(reemplazada.values()) == {"no_realizada"}
    assert _vista(engine, "mowa_mes", [campana_id]) == []
