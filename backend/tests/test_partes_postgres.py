"""Partes de una asignacion contra PostgreSQL real (T-NUC-F7): repositorio y migracion.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas migrada (conftest.py se niega a correr
contra otra). Fechas de 2099 (junio) y datos sinteticos; borra lo que crea.

La aceptacion por la API esta en `test_partes_aceptacion_postgres.py`. Aqui van el indice unico,
`pagares_compartidos` con la consulta real, lo que lee Cartera y entradas y salidas, y la migracion
(ida y vuelta, con y sin dos vigentes).
"""

import os
from datetime import date
from decimal import Decimal
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from sqlalchemy import delete, insert, inspect, select, text
from sqlalchemy.exc import IntegrityError

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria, CargaFila
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_cartera_postgres import RepositorioCarteraPostgres
from app.adapters.persistence.repositorio_movimientos_cartera_postgres import (
    RepositorioMovimientosCarteraPostgres,
)
from app.core.entities.carga import PagaresCompartidos, ParteCarga
from app.core.entities.movimientos_cartera import ListaMovimientos
from app.core.services.movimientos_cartera.servicio import MovimientosCarteraService

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

CARGA, FILA, AUDITORIA = Carga.__table__, CargaFila.__table__, CargaAuditoria.__table__
D1, D2, D3 = date(2099, 6, 1), date(2099, 6, 2), date(2099, 6, 3)
RANGO = (date(2099, 6, 1), date(2099, 6, 30))
BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "c4e8a1d7f362"  # la de antes de las partes (d7b3f9a1e254)


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte.between(*RANGO)))
        cx.execute(delete(AUDITORIA).where(AUDITORIA.c.fecha_corte.between(*RANGO)))


@pytest.fixture
def engine():
    motor = get_engine()
    _limpiar(motor)
    try:
        yield motor
    finally:
        _limpiar(motor)


def _carga(cx, fecha: date, parte: str, pagares: range, vigente: bool = True, version: int = 1):
    """Una version terminada de `parte` con esos pagares (M001...). Devuelve su id."""
    carga_id = cx.execute(
        insert(CARGA)
        .values(
            fecha_corte=fecha,
            version=version,
            vigente=vigente,
            estado="terminada",
            parte=parte,
            parte_clave=parte.casefold(),
            nombre_archivo="sintetica.xlsx",
            huella_archivo=f"{fecha.isoformat()}-{parte}-{version}".ljust(64, "0"),
            tamano_bytes=1,
        )
        .returning(CARGA.c.id)
    ).scalar_one()
    cx.execute(
        insert(FILA),
        [
            {
                "carga_id": carga_id,
                "pagare": f"M{n:03d}",
                "numero_fila": n,
                "dias_atraso": n,
                "saldo_capital_pendiente": Decimal(n),
                "monto_cuota": Decimal(1),
            }
            for n in pagares
        ],
    )
    return carga_id


def _siguiente(cx, fecha: date) -> int:
    return cx.execute(
        text("SELECT coalesce(max(version), 0) + 1 FROM carga WHERE fecha_corte = :f"), {"f": fecha}
    ).scalar_one()


# ---------- indice unico (criterio 12) ----------


def test_la_base_impide_dos_vigentes_de_una_parte_y_permite_una_por_parte(engine) -> None:
    with engine.begin() as cx:
        _carga(cx, D1, "Alfa", range(1, 3))
        _carga(cx, D1, "Beta", range(10, 12), version=2)  # otra parte: permitido
    with pytest.raises(IntegrityError), engine.begin() as cx:
        _carga(cx, D1, "ALFA", range(20, 22), version=3)  # misma clave, vigente
    with engine.begin() as cx:
        _carga(cx, D1, "alfa", range(20, 22), vigente=False, version=3)  # no vigente: permitido


# ---------- pagares_compartidos con la consulta real (V-13) ----------


def test_pagares_compartidos_cuenta_solo_las_vigentes_de_las_otras_partes_de_la_fecha(
    engine,
) -> None:
    with engine.begin() as cx:
        _carga(cx, D1, "Zeta", range(1, 4))  # vigente: M001-M003
        _carga(cx, D1, "Beta", range(3, 9), version=2)  # vigente: M003-M008
        _carga(cx, D1, "Alfa", range(1, 20), vigente=False, version=3)  # no vigente: no cuenta
        _carga(cx, D1, "Gama", range(100, 105), vigente=False, version=4)  # no vigente
        _carga(cx, D2, "Omega", range(1, 100))  # otra fecha: no cuenta
        propia = _carga(cx, D1, "Gama", range(1, 8), vigente=False, version=5)

    with RepositorioCargasPostgres(engine).transaccion() as sesion:
        compartidos = sesion.pagares_compartidos(propia, D1, "gama")

    assert compartidos == [PagaresCompartidos("Beta", 5), PagaresCompartidos("Zeta", 3)]


def test_la_vigente_de_la_propia_parte_no_cuenta_aunque_comparta_todo(engine) -> None:
    with engine.begin() as cx:
        _carga(cx, D1, "Alfa", range(1, 6))
        propia = _carga(cx, D1, "ALFA", range(1, 6), vigente=False, version=2)

    with RepositorioCargasPostgres(engine).transaccion() as sesion:
        assert sesion.pagares_compartidos(propia, D1, "alfa") == []


def test_el_empate_se_ordena_por_nombre_de_parte(engine) -> None:
    with engine.begin() as cx:
        _carga(cx, D1, "Zeta", range(1, 3))
        _carga(cx, D1, "Alfa", range(3, 5), version=2)
        propia = _carga(cx, D1, "Beta", range(1, 5), vigente=False, version=3)

    with RepositorioCargasPostgres(engine).transaccion() as sesion:
        nombres = [p.parte for p in sesion.pagares_compartidos(propia, D1, "beta")]

    assert nombres == ["Alfa", "Zeta"]


# ---------- bloqueo, partes y filtro ----------


def test_el_bloqueo_se_guarda_se_lee_y_se_borra_como_null(engine) -> None:
    with engine.begin() as cx:
        carga = _carga(cx, D1, "Alfa", range(1, 3), vigente=False)
    repositorio = RepositorioCargasPostgres(engine)

    with repositorio.transaccion() as sesion:
        sesion.guardar_bloqueo(carga, [PagaresCompartidos("Beta", 2)])
    with repositorio.transaccion() as sesion:
        con = sesion.obtener_detalle(carga)
        sesion.guardar_bloqueo(carga, None)
    with repositorio.transaccion() as sesion:
        sin = sesion.obtener_detalle(carga)
    with engine.connect() as cx:
        crudo = cx.execute(select(CARGA.c.bloqueo_vigencia).where(CARGA.c.id == carga)).scalar_one()

    assert con.bloqueo == (PagaresCompartidos("Beta", 2),)
    assert sin.bloqueo is None and crudo is None  # NULL de SQL, no el JSON `null`


def test_listar_partes_parte_guardada_y_filtro_por_clave(engine) -> None:
    with engine.begin() as cx:
        _carga(cx, D1, "Vencida", range(1, 2), version=1)
        _carga(cx, D1, "Preventiva", range(5, 6), version=2)
        _carga(cx, D2, "VENCIDA", range(1, 2), version=1)
    repositorio = RepositorioCargasPostgres(engine)

    with repositorio.transaccion() as sesion:
        partes = [p for p in sesion.listar_partes() if p.parte in ("Vencida", "Preventiva")]
        guardada = sesion.parte_guardada("vencida")
        solo_vencida = sesion.listar(parte_clave="vencida", fecha_corte=D1)
        ninguna = sesion.parte_guardada("no existe pg7")

    assert partes == [ParteCarga("Vencida", 2), ParteCarga("Preventiva", 1)]
    assert guardada is not None
    assert [v.parte for v in solo_vencida] == ["Vencida"]
    assert ninguna is None


def test_las_vigentes_anteriores_son_por_parte(engine) -> None:
    with engine.begin() as cx:
        alfa_1 = _carga(cx, D1, "Alfa", range(1, 2))
        _carga(cx, D2, "Beta", range(2, 3))  # esa fecha solo tiene otra parte
    repositorio = RepositorioCargasPostgres(engine)

    with repositorio.transaccion() as sesion:
        anterior = sesion.id_vigente_anterior(D3, "alfa")
        de_beta = sesion.id_vigente(D2, "beta")
        de_alfa_el_2 = sesion.id_vigente(D2, "alfa")

    assert anterior == alfa_1 and de_beta is not None and de_alfa_el_2 is None


# ---------- lo derivado: Cartera y entradas y salidas (V-14) ----------


def test_cartera_suma_las_vigentes_de_la_fecha(engine) -> None:
    with engine.begin() as cx:
        a = _carga(cx, D1, "Alfa", range(1, 4))
        b = _carga(cx, D1, "Beta", range(10, 12), version=2)
        _carga(cx, D1, "Beta", range(50, 60), vigente=False, version=3)  # no vigente: no suma
    repositorio = RepositorioCarteraPostgres(engine)

    total, filas = repositorio.consultar(D1, [], None, 100, 0)

    assert repositorio.versiones_vigentes(D1) == (a, b)
    assert total == 5 and [f["pagare"] for f in filas] == ["M001", "M002", "M003", "M010", "M011"]
    assert repositorio.versiones_vigentes(D3) == () and not repositorio.hay_version_vigente(D3)


def test_entradas_y_salidas_comparan_union_contra_union(engine) -> None:
    with engine.begin() as cx:
        _carga(cx, D1, "Alfa", range(1, 4))  # M001-M003
        _carga(cx, D1, "Beta", range(10, 13), version=2)  # M010-M012
        _carga(cx, D2, "Beta", range(2, 4))  # otra fecha, solo otra parte: M002-M003
        _carga(cx, D3, "Alfa", range(1, 3))  # M001-M002
        _carga(cx, D3, "Beta", range(3, 5), version=2)  # M003-M004
    servicio = MovimientosCarteraService(RepositorioMovimientosCarteraPostgres(engine))

    pagina = servicio.movimientos(D3, ListaMovimientos.ENTRARON, 50, 0)
    salieron = servicio.movimientos(D3, ListaMovimientos.SALIERON, 50, 0)

    # La fecha anterior es la ultima con ALGUNA vigente (D2, solo Beta), no D1.
    assert pagina.fecha_anterior == D2
    assert [f.pagare for f in pagina.filas] == ["M001", "M004"]  # M003 cambio de parte: no entra
    assert salieron.salieron == 0 and (pagina.entraron, pagina.salieron) == (2, 0)

    union = servicio.movimientos(D2, ListaMovimientos.SALIERON, 50, 0)
    assert union.fecha_anterior == D1
    assert [f.pagare for f in union.filas] == ["M001", "M010", "M011", "M012"]


# ---------- la migracion (criterios 26 y 27) ----------


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _vigentes_por_fecha(engine) -> list:
    with engine.connect() as cx:
        return (
            cx.execute(
                text(
                    "SELECT id FROM carga WHERE fecha_corte BETWEEN :a AND :b "
                    "AND vigente ORDER BY id"
                ),
                {"a": RANGO[0], "b": RANGO[1]},
            )
            .scalars()
            .all()
        )


def test_bajar_con_dos_vigentes_falla_sin_cambiar_nada_y_sin_ellas_baja_y_vuelve_a_subir(
    engine,
) -> None:
    configuracion = _configuracion()
    with engine.begin() as cx:
        a = _carga(cx, D1, "Alfa", range(1, 3))
        b = _carga(cx, D1, "Beta", range(10, 12), version=2)

    with pytest.raises(RuntimeError, match="mas de una version vigente"):
        command.downgrade(configuracion, REVISION_ANTERIOR)
    columnas = {c["name"] for c in inspect(engine).get_columns("carga")}
    assert {"parte", "parte_clave", "bloqueo_vigencia"} <= columnas  # no cambio nada
    assert _vigentes_por_fecha(engine) == [a, b]

    with engine.begin() as cx:
        cx.execute(text("UPDATE carga SET vigente = false WHERE id = :b"), {"b": b})
    command.downgrade(configuracion, REVISION_ANTERIOR)
    try:
        columnas = {c["name"] for c in inspect(engine).get_columns("carga")}
        assert {"parte", "parte_clave", "bloqueo_vigencia"}.isdisjoint(columnas)
        with engine.begin() as cx:  # una version de antes de las partes
            cx.execute(
                text(
                    "INSERT INTO carga (fecha_corte, version, nombre_archivo, huella_archivo, "
                    "tamano_bytes) VALUES (:f, 9, 'vieja.xlsx', :h, 10)"
                ),
                {"f": D2, "h": "0" * 64},
            )
    finally:
        command.upgrade(configuracion, "head")

    with engine.connect() as cx:
        todas = cx.execute(
            select(CARGA.c.parte, CARGA.c.parte_clave, CARGA.c.bloqueo_vigencia, CARGA.c.vigente)
            .where(CARGA.c.fecha_corte.between(*RANGO))
            .order_by(CARGA.c.id)
        ).all()
    assert [(t.parte, t.parte_clave, t.bloqueo_vigencia) for t in todas] == [
        ("Completa", "completa", None)
    ] * 3
    assert [t.vigente for t in todas] == [True, False, False]  # la vigencia no cambio
