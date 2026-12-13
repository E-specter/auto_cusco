r"""El aviso de archivo identico (V-6, T-NUC-F2) con PostgreSQL real.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas migrada (sufijo _test; conftest.py se
niega a correr contra otra). Usa la fecha de corte 2099-08-02 y archivos sinteticos, y al terminar
borra lo que creo.

    PowerShell:  .\scripts\verificar.ps1 -ConBase

Las equivalentes sin base (con el doble en memoria) estan en `test_ingesta_servicio.py`,
`test_mapeador_ciclo.py`, `test_api_cargas.py` y `test_api_mapeador.py`.
"""

import os
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime

import pytest
from sqlalchemy import func, select, update

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import BorradorCargaArchivo, Carga, MapeoRecordado
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.core.entities.borrador import BorradorNoEncontrado
from app.core.entities.carga import ArchivoIdentico, EstadoCarga
from tests.mapeador_postgres_comun import sentencias_de_limpieza
from tests.test_mapeador_postgres import PREFIJO, Entorno, _asignaciones

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

FECHA = date(2099, 8, 2)
OTRA_FECHA = date(2099, 8, 3)
CARGA = Carga.__table__
BORRADOR = BorradorCargaArchivo.__table__
RECORDADO = MapeoRecordado.__table__


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        for fecha in (FECHA, OTRA_FECHA):
            for sentencia in sentencias_de_limpieza(fecha, PREFIJO):
                cx.execute(sentencia)


@pytest.fixture
def engine():
    motor = get_engine()
    _limpiar(motor)
    try:
        yield motor
    finally:
        _limpiar(motor)


@pytest.fixture
def entorno(engine) -> Entorno:
    return Entorno(engine)


def _cuantas_cargas(engine, fecha: date = FECHA) -> int:
    with engine.connect() as cx:
        return cx.execute(
            select(func.count()).select_from(CARGA).where(CARGA.c.fecha_corte == fecha)
        ).scalar_one()


# --- La busqueda por huella, con sus columnas reales ----------------------------------------------


def test_versiones_con_huella_trae_todas_las_de_la_fecha_por_version_con_sus_columnas(
    entorno,
) -> None:
    servicio = entorno.ingesta
    v1 = servicio.registrar_carga(FECHA, "a.xlsb", b"contenido-f2").carga
    v2 = servicio.registrar_carga(FECHA, "b.xlsb", b"contenido-f2", confirmar_identico=True).carga
    servicio.registrar_carga(FECHA, "c.xlsb", b"otro-contenido-f2")
    servicio.registrar_carga(OTRA_FECHA, "d.xlsb", b"contenido-f2")
    with entorno.engine.begin() as cx:
        cx.execute(
            update(CARGA)
            .where(CARGA.c.id == v1.id)
            .values(estado=EstadoCarga.TERMINADA.value, vigente=True)
        )
        cx.execute(
            update(CARGA)
            .where(CARGA.c.id == v2.id)
            .values(estado=EstadoCarga.FALLIDA.value, motivo_fallo="sintetico")
        )

    with RepositorioCargasPostgres(entorno.engine).transaccion() as sesion:
        versiones = sesion.versiones_con_huella(FECHA, v1.huella_archivo)

    assert [(v.id, v.version, v.nombre_archivo, v.vigente, v.estado) for v in versiones] == [
        (v1.id, 1, "a.xlsb", True, EstadoCarga.TERMINADA),
        (v2.id, 2, "b.xlsb", False, EstadoCarga.FALLIDA),
    ]
    assert all(isinstance(v.creado_en, datetime) and v.creado_en.tzinfo for v in versiones)


# --- POST /cargas: el aviso va antes de registrar ---------------------------------------------


def test_registrar_un_archivo_identico_sin_confirmar_avisa_y_no_deja_nada(entorno) -> None:
    primera = entorno.ingesta.registrar_carga(FECHA, "a.xlsb", b"contenido-f2").carga

    with pytest.raises(ArchivoIdentico) as error:
        entorno.ingesta.registrar_carga(FECHA, "b.xlsb", b"contenido-f2")

    assert [(v.id, v.version) for v in error.value.versiones] == [(primera.id, 1)]
    assert _cuantas_cargas(entorno.engine) == 1


def test_dos_registros_identicos_a_la_vez_uno_crea_y_el_otro_recibe_el_aviso(entorno) -> None:
    salida = threading.Barrier(2)

    def registrar(nombre: str):
        salida.wait(timeout=10)
        try:
            return entorno.ingesta.registrar_carga(FECHA, nombre, b"contenido-simultaneo-f2")
        except ArchivoIdentico as exc:
            return exc

    with ThreadPoolExecutor(max_workers=2) as pool:
        resultados = list(pool.map(registrar, ["a.xlsb", "b.xlsb"]))

    avisos = [r for r in resultados if isinstance(r, ArchivoIdentico)]
    creadas = [r for r in resultados if not isinstance(r, ArchivoIdentico)]
    assert (len(creadas), len(avisos)) == (1, 1)
    assert [v.id for v in avisos[0].versiones] == [creadas[0].carga.id]
    assert _cuantas_cargas(entorno.engine) == 1


# --- POST /cargas/desde-borrador: el borrador sobrevive al aviso -------------------------------


def test_el_aviso_deja_el_borrador_vivo_y_sin_recordados_y_el_reintento_registra_una_vez(
    entorno,
) -> None:
    primero = entorno.borrador()
    entorno.ingesta.registrar_desde_borrador(primero.borrador.id, FECHA, _asignaciones(primero))
    recordados = entorno.cuantos(RECORDADO)
    segundo = entorno.borrador(nombre="otro.csv")
    asignaciones = _asignaciones(segundo)

    with pytest.raises(ArchivoIdentico) as error:
        entorno.ingesta.registrar_desde_borrador(segundo.borrador.id, FECHA, asignaciones)

    assert [v.version for v in error.value.versiones] == [1]
    assert _cuantas_cargas(entorno.engine) == 1
    assert entorno.cuantos(RECORDADO) == recordados
    assert entorno.cuantos(BORRADOR, BORRADOR.c.id == segundo.borrador.id) == 1

    registrada = entorno.ingesta.registrar_desde_borrador(
        segundo.borrador.id, FECHA, asignaciones, confirmar_identico=True
    )
    with pytest.raises(BorradorNoEncontrado):
        entorno.ingesta.registrar_desde_borrador(
            segundo.borrador.id, FECHA, asignaciones, confirmar_identico=True
        )

    assert (registrada.carga.version, registrada.versiones_identicas) == (2, [1])
    assert _cuantas_cargas(entorno.engine) == 2
    assert entorno.cuantos(BORRADOR, BORRADOR.c.id == segundo.borrador.id) == 0


def test_dos_reintentos_confirmados_del_mismo_borrador_dejan_una_sola_version(entorno) -> None:
    primero = entorno.borrador()
    entorno.ingesta.registrar_desde_borrador(primero.borrador.id, FECHA, _asignaciones(primero))
    segundo = entorno.borrador(nombre="otro.csv")
    asignaciones = _asignaciones(segundo)
    salida = threading.Barrier(2)

    def reintentar(_):
        salida.wait(timeout=10)
        try:
            return entorno.ingesta.registrar_desde_borrador(
                segundo.borrador.id, FECHA, asignaciones, confirmar_identico=True
            )
        except BorradorNoEncontrado as exc:
            return exc

    with ThreadPoolExecutor(max_workers=2) as pool:
        resultados = list(pool.map(reintentar, range(2)))

    assert sorted(type(r).__name__ for r in resultados) == [
        "BorradorNoEncontrado",
        "CargaRegistrada",
    ]
    assert _cuantas_cargas(entorno.engine) == 2  # la primera y una sola nueva
