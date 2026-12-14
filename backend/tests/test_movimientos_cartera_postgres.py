"""Entradas y salidas entre cortes con PostgreSQL real (T-NUC-F3, criterios 1 a 5).

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base de pruebas migrada. Inserta cortes sinteticos
directamente en `carga` y `carga_fila` (la ingesta no hace falta para probar la consulta), en fechas
de 2099, y los borra al terminar.

Los cortes:

- 1 de abril: vigente, pagares M001 a M120. Sus dias de atraso son 1000 + n.
- 3 de abril: SOLO una version no vigente (M900): no cuenta como corte.
- 5 de abril: version 1 no vigente (M500) y version 2 vigente, M061 a M180 (2000 + n).
- 9 de abril: vigente, M999: es posterior y nunca cuenta para el 5.
"""

import os
from datetime import date
from decimal import Decimal

import pytest
from sqlalchemy import delete, insert, update

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaFila
from app.adapters.persistence.repositorio_movimientos_cartera_postgres import (
    RepositorioMovimientosCarteraPostgres,
)
from app.core.entities.cartera import SinVersionVigente
from app.core.entities.movimientos_cartera import ListaMovimientos
from app.core.services.movimientos_cartera.servicio import MovimientosCarteraService

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

CARGA, FILA = Carga.__table__, CargaFila.__table__
D1, D3, D5, D9 = date(2099, 4, 1), date(2099, 4, 3), date(2099, 4, 5), date(2099, 4, 9)
RANGO = (date(2099, 4, 1), date(2099, 4, 30))


def _carga(cx, fecha: date, version: int, vigente: bool, parte: str = "Completa") -> int:
    return cx.execute(
        insert(CARGA)
        .values(
            fecha_corte=fecha,
            version=version,
            vigente=vigente,
            parte=parte,
            parte_clave=parte.casefold(),
            estado="terminada",
            nombre_archivo="sintetica.xlsx",
            huella_archivo=f"{fecha.isoformat()}-{version}-{parte}".ljust(64, "0"),
            tamano_bytes=1,
        )
        .returning(CARGA.c.id)
    ).scalar_one()


def _filas(cx, carga_id: int, numeros: range, base: int) -> None:
    cx.execute(
        insert(FILA),
        [
            {
                "carga_id": carga_id,
                "pagare": f"M{n:03d}",
                "numero_fila": n,
                "dias_atraso": None if n == 180 else base + n,
                "saldo_capital_pendiente": Decimal(base + n) + Decimal("0.50"),
                "monto_cuota": None if n == 180 else Decimal(n),
            }
            for n in numeros
        ],
    )


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte.between(*RANGO)))


@pytest.fixture
def cortes():
    engine = get_engine()
    _limpiar(engine)
    with engine.begin() as cx:
        ids = {"d1": _carga(cx, D1, 1, True)}
        _filas(cx, ids["d1"], range(1, 121), 1000)
        _filas(cx, _carga(cx, D3, 1, False), range(900, 901), 0)
        _filas(cx, _carga(cx, D5, 1, False), range(500, 501), 0)
        ids["d5"] = _carga(cx, D5, 2, True)
        _filas(cx, ids["d5"], range(61, 181), 2000)
        _filas(cx, _carga(cx, D9, 1, True), range(999, 1000), 0)
    servicio = MovimientosCarteraService(RepositorioMovimientosCarteraPostgres(engine))
    try:
        yield servicio, engine, ids
    finally:
        _limpiar(engine)


def _pagares(pagina) -> list[str]:
    return [f.pagare for f in pagina.filas]


def test_entraron_y_salieron_son_las_diferencias_de_las_dos_vigentes(cortes) -> None:
    servicio, _, _ = cortes

    pagina = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 500, 0)

    assert (pagina.entraron, pagina.salieron) == (60, 60)
    assert _pagares(pagina) == [f"M{n:03d}" for n in range(121, 181)]  # los presentes en las dos no


def test_la_fecha_anterior_salta_la_que_no_tiene_vigente_e_ignora_las_posteriores(cortes) -> None:
    servicio, _, _ = cortes

    pagina = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 50, 0)

    assert pagina.fecha_anterior == D1  # no el 3 de abril (sin vigente) ni el 9 (posterior)
    assert "M500" not in _pagares(pagina) and "M999" not in _pagares(pagina)


def test_las_filas_de_cada_lista_llevan_los_valores_de_su_corte(cortes) -> None:
    servicio, _, _ = cortes

    entra = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 500, 0).filas
    sale = servicio.movimientos(D5, ListaMovimientos.SALIERON, 500, 0).filas

    assert (entra[0].pagare, entra[0].dias_atraso) == ("M121", 2121)
    assert entra[0].saldo_capital_pendiente == Decimal("2121.50")
    assert (sale[0].pagare, sale[0].dias_atraso) == ("M001", 1001)
    assert sale[0].monto_cuota == Decimal("1")


def test_los_valores_nulos_viajan_como_nulos(cortes) -> None:
    servicio, _, _ = cortes

    ultima = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 500, 0).filas[-1]

    assert ultima.pagare == "M180"
    assert ultima.dias_atraso is None and ultima.monto_cuota is None


def test_la_pagina_va_ordenada_y_los_conteos_no_cambian(cortes) -> None:
    servicio, _, _ = cortes

    primera = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 50, 0)
    segunda = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 50, 50)
    salidas = servicio.movimientos(D5, ListaMovimientos.SALIERON, 50, 10)

    assert _pagares(primera) == [f"M{n:03d}" for n in range(121, 171)]
    assert _pagares(segunda) == [f"M{n:03d}" for n in range(171, 181)]
    assert _pagares(salidas)[:2] == ["M011", "M012"]
    assert {(p.entraron, p.salieron) for p in (primera, segunda, salidas)} == {(60, 60)}


def test_cambiar_la_vigente_de_la_activa_cambia_la_respuesta_siguiente(cortes) -> None:
    servicio, engine, ids = cortes
    with engine.begin() as cx:
        nueva = _carga(cx, D5, 3, False)
        _filas(cx, nueva, range(1, 11), 3000)
    antes = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 50, 0)

    with engine.begin() as cx:  # primero se baja la vigente: solo puede haber una por fecha
        cx.execute(update(CARGA).where(CARGA.c.id == ids["d5"]).values(vigente=False))
        cx.execute(update(CARGA).where(CARGA.c.id == nueva).values(vigente=True))
    despues = servicio.movimientos(D5, ListaMovimientos.ENTRARON, 50, 0)

    assert (antes.entraron, antes.salieron) == (60, 60)
    assert (despues.entraron, despues.salieron) == (0, 110)  # M001..M010 estan en las dos


def test_cambiar_la_vigente_de_la_anterior_cambia_la_respuesta_siguiente(cortes) -> None:
    servicio, engine, ids = cortes
    with engine.begin() as cx:
        otra = _carga(cx, D1, 2, False)
        _filas(cx, otra, range(201, 211), 4000)

    with engine.begin() as cx:
        cx.execute(update(CARGA).where(CARGA.c.id == ids["d1"]).values(vigente=False))
        cx.execute(update(CARGA).where(CARGA.c.id == otra).values(vigente=True))
    pagina = servicio.movimientos(D5, ListaMovimientos.SALIERON, 50, 0)

    assert (pagina.entraron, pagina.salieron) == (120, 10)
    assert _pagares(pagina)[0] == "M201"


def test_sin_corte_anterior_responde_vacio(cortes) -> None:
    servicio, _, _ = cortes

    pagina = servicio.movimientos(D1, ListaMovimientos.ENTRARON, 50, 0)

    assert pagina.fecha_anterior is None
    assert (pagina.entraron, pagina.salieron, pagina.filas) == (0, 0, ())


def test_una_fecha_sin_vigente_es_un_error(cortes) -> None:
    servicio, _, _ = cortes

    with pytest.raises(SinVersionVigente):
        servicio.movimientos(D3, ListaMovimientos.ENTRARON, 50, 0)


def test_el_listado_completo_trae_todo_ordenado(cortes) -> None:
    servicio, _, _ = cortes

    listado = servicio.listado_completo(D5)

    assert [f.pagare for f in listado.entraron] == [f"M{n:03d}" for n in range(121, 181)]
    assert [f.pagare for f in listado.salieron] == [f"M{n:03d}" for n in range(1, 61)]
