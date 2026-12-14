r"""`comparar_cabeceras` contra PostgreSQL real (V-9, T-NUC-F4): la vigente de la ultima fecha
anterior que tenga una, las cabeceras y el mapeo guardados como JSONB.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas migrada (sufijo _test). Usa fechas del
ano 2090 (y una de 2001, anterior a todo dato de trabajo) y datos sinteticos, y al terminar borra
lo que creo.

    PowerShell:  .\scripts\verificar.ps1 -ConBase
"""

import os
from datetime import date

import pytest
from sqlalchemy import delete

from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.core.entities.carga import (
    CabeceraRenombrada,
    CargaNoEncontrada,
    EstadoCarga,
    FormatoCarga,
    NuevaCarga,
    ResumenProcesamiento,
)
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

CARGA, AUDITORIA = Carga.__table__, CargaAuditoria.__table__
SIN_ANTERIOR = date(2001, 1, 1)
LEJANA, SIN_VIGENTE, ANTERIOR, CONSULTADA, POSTERIOR = (
    date(2090, 2, 1),
    date(2090, 2, 2),
    date(2090, 2, 3),
    date(2090, 2, 5),
    date(2090, 2, 9),
)
FECHAS = (SIN_ANTERIOR, LEJANA, SIN_VIGENTE, ANTERIOR, CONSULTADA, POSTERIOR)


def _formato(cabeceras: list[str], columnas: dict[str, int]) -> FormatoCarga:
    return FormatoCarga(1, cabeceras, "h" * 64, {"columnas": columnas})


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte.in_(FECHAS)))
        cx.execute(delete(AUDITORIA).where(AUDITORIA.c.fecha_corte.in_(FECHAS)))


@pytest.fixture
def entorno():
    engine = get_engine()
    repo = RepositorioCargasPostgres(engine)
    _limpiar(engine)

    def crear(fecha, version, formato, *, vigente=False, estado=EstadoCarga.TERMINADA) -> int:
        with repo.transaccion() as sesion:
            carga = sesion.crear_carga(
                NuevaCarga(
                    fecha, version, "s.xlsx", f"{fecha}{version}".ljust(64, "0"), 1, "VENCIDA"
                )
            )
            sesion.finalizar_carga(carga.id, estado, ResumenProcesamiento(), formato)
            if vigente:
                sesion.marcar_vigente(carga.id, True)
            return carga.id

    try:
        yield IngestaSabanaService(repo, LectorTabla()), crear
    finally:
        _limpiar(engine)


def test_frente_anterior_es_la_vigente_de_la_ultima_fecha_anterior_que_tenga_una(entorno) -> None:
    servicio, crear = entorno
    crear(LEJANA, 1, _formato(["Lejana"], {}), vigente=True)
    crear(SIN_VIGENTE, 1, _formato(["Sin vigente"], {}))  # una fecha mas cercana, sin vigente
    anterior = crear(
        ANTERIOR,
        2,
        _formato(["Pagare", "Días Atraso", "Observación"], {"pagare": 1, "dias": 2}),
        vigente=True,
    )
    crear(ANTERIOR, 3, _formato(["Otra"], {}))  # no vigente: no cuenta
    crear(POSTERIOR, 1, _formato(["Posterior"], {}), vigente=True)  # posterior: no se mira
    consultada = crear(
        CONSULTADA, 1,
        _formato(["Pagare", "DIAS DE ATRASO", "Teléfono Alterno"], {"pagare": 1, "dias": 2}),
        vigente=True,
    )  # fmt: skip

    resultado = servicio.comparar_cabeceras(consultada)

    assert resultado.frente_dia is None  # es la vigente de su fecha
    frente = resultado.frente_anterior
    assert (frente.carga_id, frente.fecha_corte, frente.version) == (anterior, ANTERIOR, 2)
    assert frente.diferencia.agregadas == ("Teléfono Alterno",)
    assert frente.diferencia.quitadas == ("Observación",)
    assert frente.diferencia.renombradas == (CabeceraRenombrada("Días Atraso", "DIAS DE ATRASO"),)


def test_frente_al_dia_es_la_vigente_de_la_misma_fecha_y_la_primera_version_no_lo_tiene(
    entorno,
) -> None:
    servicio, crear = entorno
    base = _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2})
    vigente = crear(CONSULTADA, 1, base, vigente=True)
    nueva = crear(CONSULTADA, 2, _formato(["Pagare", "Saldo Capital"], {"pagare": 1, "saldo": 2}))

    dia = servicio.comparar_cabeceras(nueva).frente_dia

    assert (dia.carga_id, dia.fecha_corte, dia.version) == (vigente, CONSULTADA, 1)
    assert dia.diferencia.renombradas == (CabeceraRenombrada("Saldo", "Saldo Capital"),)
    assert dia.diferencia.agregadas == dia.diferencia.quitadas == ()
    assert dia.diferencia.solo_orden is False


def test_las_mismas_cabeceras_en_otro_orden_se_leen_como_solo_orden(entorno) -> None:
    servicio, crear = entorno
    crear(CONSULTADA, 1, _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2}), vigente=True)
    nueva = crear(CONSULTADA, 2, _formato(["Saldo", "Pagare"], {"pagare": 2, "saldo": 1}))

    diferencia = servicio.comparar_cabeceras(nueva).frente_dia.diferencia

    assert diferencia.agregadas == diferencia.quitadas == diferencia.renombradas == ()
    assert diferencia.solo_orden is True


def test_sin_fecha_anterior_con_vigente_el_frente_anterior_es_null(entorno) -> None:
    servicio, crear = entorno
    crear(CONSULTADA, 1, _formato(["Pagare"], {}), vigente=True)
    primera = crear(SIN_ANTERIOR, 1, _formato(["Pagare"], {}), vigente=True)

    resultado = servicio.comparar_cabeceras(primera)

    assert (resultado.frente_dia, resultado.frente_anterior) == (None, None)


def test_una_version_sin_cabeceras_leidas_y_un_id_inexistente(entorno) -> None:
    servicio, crear = entorno
    crear(ANTERIOR, 1, _formato(["Pagare"], {}), vigente=True)
    en_cola = crear(CONSULTADA, 1, None, estado=EstadoCarga.EN_COLA)

    resultado = servicio.comparar_cabeceras(en_cola)

    assert (resultado.frente_dia, resultado.frente_anterior) == (None, None)
    with pytest.raises(CargaNoEncontrada):
        servicio.comparar_cabeceras(en_cola + 10**9)


def test_el_mapeo_vacio_de_una_fallida_se_lee_sin_renombradas(entorno) -> None:
    servicio, crear = entorno
    crear(ANTERIOR, 1, _formato(["Pagare", "Saldo"], {"pagare": 1, "saldo": 2}), vigente=True)
    fallida = crear(
        CONSULTADA, 1, FormatoCarga(1, ["Pagare", "Saldo Capital"], "h" * 64, {}),
        estado=EstadoCarga.FALLIDA,
    )  # fmt: skip

    diferencia = servicio.comparar_cabeceras(fallida).frente_anterior.diferencia

    assert diferencia.renombradas == ()
    assert (diferencia.agregadas, diferencia.quitadas) == (("Saldo Capital",), ("Saldo",))
