r"""Mide las entradas y salidas de cuentas entre cortes (T-NUC-F3, RF-03, criterio 10).

Uso, desde backend/ y con la base de pruebas migrada (nunca la de trabajo: el script se detiene si
DB_NAME no termina en _test):

    $env:DB_NAME = "auto_cusco_test"
    uv run python scripts/medir_movimientos.py
    uv run python scripts/medir_movimientos.py --repeticiones 9

Crea dos cortes sinteticos de 2099, de unas 45 000 filas cada uno: el anterior (45 000) y el activo
(44 500), con 3 000 entradas y 3 500 salidas entre ellos. Mide, con la mediana de las repeticiones
(5 por defecto, mas una de calentamiento que no cuenta), por la API real (`TestClient`, sin red):

1. `GET /cartera/movimientos` (conteos y una pagina de 50): presupuesto 1 s;
2. `GET /cartera/movimientos/archivo?formato=xlsx` (las dos listas): presupuesto 5 s.

Los dos cortes se borran al empezar y al terminar. Solo imprime tiempos y cantidades: ningun valor
de la sabana.
"""

import argparse
import statistics
import sys
import time
from collections.abc import Callable
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import delete, text  # noqa: E402

from app.adapters.persistence.db import get_engine  # noqa: E402
from app.adapters.persistence.modelos import Carga  # noqa: E402
from app.core.config import exigir_base_de_pruebas, get_settings  # noqa: E402
from app.main import app  # noqa: E402

ANTERIOR = date(2099, 5, 1)
ACTIVA = date(2099, 5, 2)
CARGA = Carga.__table__
# Pagares 1..45 000 en el corte anterior y 3 501..48 000 en el activo.
RANGO_ANTERIOR = (1, 45_000)
RANGO_ACTIVO = (3_501, 48_000)
ENTRADAS_ESPERADAS = 48_000 - 45_000
SALIDAS_ESPERADAS = 3_500
PRESUPUESTO_PAGINA_S = 1.0
PRESUPUESTO_XLSX_S = 5.0


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte.in_([ANTERIOR, ACTIVA])))


def _crear_corte(engine, fecha: date, desde: int, hasta: int) -> None:
    with engine.begin() as cx:
        carga = cx.execute(
            text(
                "INSERT INTO carga (fecha_corte, version, vigente, estado, nombre_archivo, "
                "huella_archivo, tamano_bytes, parte, parte_clave) VALUES (:fecha, 1, true, "
                "'terminada', 'medicion.xlsx', :huella, 1, 'Completa', 'completa') RETURNING id"
            ),
            {"fecha": fecha, "huella": f"medicion-{fecha.isoformat()}".ljust(64, "0")},
        ).scalar_one()
        cx.execute(
            text(
                "INSERT INTO carga_fila (carga_id, pagare, numero_fila, dias_atraso, "
                "saldo_capital_pendiente, monto_cuota) "
                "SELECT :carga, 'P' || lpad(n::text, 8, '0'), n, n % 200, "
                "n * 1.25, (n % 500) + 0.5 FROM generate_series(:desde, :hasta) AS n"
            ),
            {"carga": carga, "desde": desde, "hasta": hasta},
        )
        cx.execute(text("ANALYZE carga_fila"))


def _mediana(accion: Callable[[], object], repeticiones: int) -> float:
    accion()  # calentamiento: conexiones y planes, no cuenta
    medidos = []
    for _ in range(repeticiones):
        inicio = time.perf_counter()
        accion()
        medidos.append(time.perf_counter() - inicio)
    return statistics.median(medidos)


def main() -> None:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument("--repeticiones", type=int, default=5)
    opciones = analizador.parse_args()

    motivo = exigir_base_de_pruebas(get_settings())
    if motivo:
        sys.exit(motivo)
    engine = get_engine()
    _limpiar(engine)
    try:
        inicio = time.perf_counter()
        _crear_corte(engine, ANTERIOR, *RANGO_ANTERIOR)
        _crear_corte(engine, ACTIVA, *RANGO_ACTIVO)
        print(f"cortes sinteticos creados en {time.perf_counter() - inicio:.1f}s")

        cliente = TestClient(app)
        parametros = {"fecha_corte": ACTIVA.isoformat()}
        pagina = cliente.get("/cartera/movimientos", params=parametros)
        cuerpo = pagina.json()
        print(
            f"pagina: estado={pagina.status_code} entraron={cuerpo.get('entraron')} "
            f"salieron={cuerpo.get('salieron')} (esperado {ENTRADAS_ESPERADAS} y "
            f"{SALIDAS_ESPERADAS}) filas={len(cuerpo.get('filas', []))}"
        )
        if (cuerpo.get("entraron"), cuerpo.get("salieron")) != (
            ENTRADAS_ESPERADAS,
            SALIDAS_ESPERADAS,
        ):
            sys.exit("Los conteos no son los esperados: la medicion no vale.")

        def pedir_pagina():
            respuesta = cliente.get("/cartera/movimientos", params=parametros)
            assert respuesta.status_code == 200

        def pedir_xlsx():
            respuesta = cliente.get(
                "/cartera/movimientos/archivo", params={**parametros, "formato": "xlsx"}
            )
            assert respuesta.status_code == 200
            return len(respuesta.content)

        tamano = pedir_xlsx()
        n = opciones.repeticiones
        pagina_s = _mediana(pedir_pagina, n)
        xlsx_s = _mediana(pedir_xlsx, n)
        print(f"\nmediana de {n} corridas (xlsx: {tamano / 1024:.0f} KiB)")
        print(
            f"{'GET /cartera/movimientos':36} {pagina_s * 1000:8.0f} ms  "
            f"(< {PRESUPUESTO_PAGINA_S * 1000:.0f} ms) "
            f"{'ok' if pagina_s < PRESUPUESTO_PAGINA_S else 'FUERA'}"
        )
        print(
            f"{'GET /cartera/movimientos/archivo xlsx':36} {xlsx_s * 1000:8.0f} ms  "
            f"(< {PRESUPUESTO_XLSX_S * 1000:.0f} ms) "
            f"{'ok' if xlsx_s < PRESUPUESTO_XLSX_S else 'FUERA'}"
        )
    finally:
        _limpiar(engine)


if __name__ == "__main__":
    main()
