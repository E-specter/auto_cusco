"""Aceptacion de T-NUC-B4, criterio 5 en lo que se guarda: el valor original en PostgreSQL real.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas migrada (sufijo _test). La corre
leader_architec. Usa la fecha de corte 2099-10-06 y una sabana sintetica, y al terminar borra lo
que creo. La version en memoria, con la API, esta en `test_valor_original_aceptacion.py`.
"""

import os
from datetime import date, timedelta

import pytest
from sqlalchemy import delete

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.core.entities.carga import EstadoCarga
from app.core.entities.sabana import FilaCruda, HojaSabana
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_valor_original_aceptacion import LectorPorContenido

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

FECHA_PG = date(2099, 10, 6)
CARGA_TABLA, AUDITORIA_TABLA = Carga.__table__, CargaAuditoria.__table__
CODIGO_DNI_COMPLETADO = "dni_completado_con_ceros"


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA_TABLA).where(CARGA_TABLA.c.fecha_corte == FECHA_PG))
        cx.execute(delete(AUDITORIA_TABLA).where(AUDITORIA_TABLA.c.fecha_corte == FECHA_PG))


def _fila(documento) -> list:
    valores = {
        "DniRuc": documento,
        "Pagare": f"{1:018d}",
        "Dias Atraso Hoy": 5,
        "Vencimiento Cuota": FECHA_PG - timedelta(days=5),
        "Saldo Capital Pendiente": 1000.0,
        "Monto Cuota": 100.0,
    }
    return [valores.get(cabecera) for cabecera in CABECERAS_10_09]


def test_en_base_real_la_incidencia_guarda_el_valor_original_sin_cero_decimal() -> None:
    engine = get_engine()
    _limpiar(engine)
    try:
        lector = LectorPorContenido()
        repo = RepositorioCargasPostgres(engine)
        servicio = IngestaSabanaService(repo, lector)
        contenido = b"sabana-sintetica-valor-original-pg"
        lector.hojas[contenido] = HojaSabana(
            nombre="VENCIDA",
            fila_cabecera=1,
            cabeceras=list(CABECERAS_10_09),
            filas=[FilaCruda(numero_fila=2, celdas=_fila(1234567.0))],
        )
        cid = servicio.registrar_carga(
            FECHA_PG, "sabana-sintetica-valor-original-pg.xlsb", contenido
        ).carga.id

        resultado = servicio.procesar_carga(cid)

        assert resultado.estado is EstadoCarga.TERMINADA
        # listar_incidencias es un metodo de la sesion transaccional, no del repositorio.
        with repo.transaccion() as sesion:
            (incidencia,) = [
                i
                for i in sesion.listar_incidencias(cid, limite=100)
                if i.codigo == CODIGO_DNI_COMPLETADO
            ]
        assert incidencia.fila == 2
        assert incidencia.valor_original == "1234567"
    finally:
        _limpiar(engine)
