r"""Mide si dividir una asignacion en dos partes empeora las lecturas (T-NUC-F7, V-11 a V-14).

Uso, desde backend/ y con la base de pruebas migrada (nunca la de trabajo: el script se detiene si
DB_NAME no termina en _test):

    $env:DB_NAME = "auto_cusco_test"
    python scripts/medir_partes.py
    python scripts/medir_partes.py --filas 46000 --repeticiones 30

Ingesta sabanas sinteticas (`generar_sabana_sintetica.py`, 100 % sinteticas) en fechas de 2099 y
mide los dos escenarios con las mismas lecturas:

- UNA parte: dos fechas (30 y 31 de mayo) con una sabana de `--filas` filas cada una, en «Completa».
  La del 31 desplaza sus pagares 1000: entran 1000 y salen 1000.
- DOS partes: dos fechas (28 y 29 de mayo), cada una con dos sabanas de la mitad de filas
  («Mitad uno» y «Mitad dos»), sin pagares compartidos. La del 29 tambien desplaza 1000.

Por escenario, sobre la fecha mas reciente, con p50 y p95 de `--repeticiones` repeticiones:

1. Cartera: conteo y listado (una pagina de 50), sin filtro y con un filtro de rango;
2. la lista de valores de un filtro, SIN memoria (un servicio nuevo en cada repeticion);
3. entradas y salidas: los conteos con una pagina de cada lista, y el listado completo;
4. el costo de V-13 al procesar: lo que tarda la ingesta de la segunda parte frente a la primera.

Marca «REVISAR» si el p95 de dos partes supera 1.5 veces el de una parte y ademas 20 ms. Solo
imprime tiempos y cantidades: ningun valor. Borra lo que crea (cargas, filas y auditoria).
"""

import argparse
import statistics
import sys
import tempfile
import time
from collections.abc import Callable
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import delete  # noqa: E402

from app.adapters.input.lector_tabla import LectorTabla  # noqa: E402
from app.adapters.persistence.db import get_engine  # noqa: E402
from app.adapters.persistence.modelos import Carga, CargaAuditoria  # noqa: E402
from app.adapters.persistence.repositorio_cargas_postgres import (  # noqa: E402
    RepositorioCargasPostgres,
)
from app.adapters.persistence.repositorio_cartera_postgres import (  # noqa: E402
    RepositorioCarteraPostgres,
)
from app.adapters.persistence.repositorio_movimientos_cartera_postgres import (  # noqa: E402
    RepositorioMovimientosCarteraPostgres,
)
from app.core.config import (  # noqa: E402
    UMBRAL_VALORES_FILTRO_POR_DEFECTO,
    exigir_base_de_pruebas,
    get_settings,
)
from app.core.entities.cartera import Filtro, Operador  # noqa: E402
from app.core.entities.movimientos_cartera import ListaMovimientos  # noqa: E402
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService  # noqa: E402
from app.core.services.movimientos_cartera.servicio import MovimientosCarteraService  # noqa: E402
from app.core.services.seleccion_cartera.cache_valores import CacheValoresFiltro  # noqa: E402
from app.core.services.seleccion_cartera.campos import CatalogoCartera  # noqa: E402
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService  # noqa: E402
from scripts.generar_sabana_sintetica import generar_xlsx  # noqa: E402

CARGA, AUDITORIA = Carga.__table__, CargaAuditoria.__table__
UNA_ANTES, UNA = date(2099, 5, 30), date(2099, 5, 31)
DOS_ANTES, DOS = date(2099, 5, 28), date(2099, 5, 29)
FECHAS = (DOS_ANTES, DOS, UNA_ANTES, UNA)
DESPLAZAMIENTO = 1000
FACTOR_MAXIMO = 1.5
MARGEN_MS = 20.0


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte.in_(FECHAS)))
        cx.execute(delete(AUDITORIA).where(AUDITORIA.c.fecha_corte.in_(FECHAS)))


def _p(medidos: list[float], percentil: int) -> float:
    ordenados = sorted(medidos)
    return ordenados[min(len(ordenados) - 1, round(percentil / 100 * (len(ordenados) - 1)))]


def _medir(accion: Callable[[], object], repeticiones: int) -> tuple[float, float]:
    accion()  # calentamiento: conexiones y planes, no cuenta
    medidos = []
    for _ in range(repeticiones):
        inicio = time.perf_counter()
        accion()
        medidos.append((time.perf_counter() - inicio) * 1000)
    return statistics.median(medidos), _p(medidos, 95)


def _ingestar(ingesta, carpeta: Path, fecha: date, parte: str, filas: int, desde: int) -> float:
    """Ingesta una sabana sintetica de `parte` y devuelve lo que tardo procesarla (segundos)."""
    archivo = carpeta / f"{fecha}-{parte}.xlsx".replace(" ", "_")
    generar_xlsx(archivo, filas, semilla=desde, fecha_corte=fecha, pagare_inicial=desde)
    registro = ingesta.registrar_carga(fecha, archivo.name, archivo.read_bytes(), parte=parte)
    inicio = time.perf_counter()
    resultado = ingesta.procesar_carga(registro.carga.id)
    segundos = time.perf_counter() - inicio
    print(
        f"  {fecha} {parte:10} {filas:6} filas: {segundos:5.1f}s "
        f"estado={resultado.estado.value} vigente={resultado.vigente}"
    )
    return segundos


def _escenario(engine, fecha: date, umbral: int, n: int) -> dict[str, tuple[float, float]]:
    catalogo = CatalogoCartera()
    cartera = RepositorioCarteraPostgres(engine, catalogo)
    movimientos = MovimientosCarteraService(RepositorioMovimientosCarteraPostgres(engine))
    filtro = [Filtro("dias_atraso", Operador.MAYOR, (30,))]

    def valores(campo: str) -> Callable[[], object]:
        return lambda: ConsultaCarteraService(
            cartera, catalogo, umbral_valores=umbral, cache_valores=CacheValoresFiltro()
        ).valores(fecha, campo)

    return {
        "cartera, conteo y pagina, sin filtro": _medir(
            lambda: cartera.consultar(fecha, [], None, 50, 0), n
        ),
        "cartera, conteo y pagina, con filtro": _medir(
            lambda: cartera.consultar(fecha, filtro, None, 50, 0), n
        ),
        "valores de region, sin memoria": _medir(valores("region"), n),
        "valores del documento (supera), sin memoria": _medir(valores("documento_numero"), n),
        "entradas y salidas, pagina de entraron": _medir(
            lambda: movimientos.movimientos(fecha, ListaMovimientos.ENTRARON, 50, 0), n
        ),
        "entradas y salidas, pagina de salieron": _medir(
            lambda: movimientos.movimientos(fecha, ListaMovimientos.SALIERON, 50, 0), n
        ),
        "entradas y salidas, listado completo": _medir(
            lambda: movimientos.listado_completo(fecha), max(3, n // 5)
        ),
    }


def main() -> None:
    analizador = argparse.ArgumentParser(description=__doc__)
    analizador.add_argument("--filas", type=int, default=46_000, help="filas de la sabana entera")
    analizador.add_argument("--repeticiones", type=int, default=30)
    analizador.add_argument("--umbral", type=int, default=UMBRAL_VALORES_FILTRO_POR_DEFECTO)
    opciones = analizador.parse_args()
    mitad = opciones.filas // 2

    motivo = exigir_base_de_pruebas(get_settings())
    if motivo:
        sys.exit(motivo)
    engine = get_engine()
    _limpiar(engine)
    try:
        ingesta = IngestaSabanaService(RepositorioCargasPostgres(engine), LectorTabla())
        with tempfile.TemporaryDirectory() as temporal:
            carpeta = Path(temporal)
            print("ingesta (una parte)")
            _ingestar(ingesta, carpeta, UNA_ANTES, "Completa", opciones.filas, 1)
            _ingestar(ingesta, carpeta, UNA, "Completa", opciones.filas, 1 + DESPLAZAMIENTO)
            print("ingesta (dos partes; la segunda corre el chequeo de V-13 contra la primera)")
            for fecha, desde in ((DOS_ANTES, 1), (DOS, 1 + DESPLAZAMIENTO)):
                _ingestar(ingesta, carpeta, fecha, "Mitad uno", mitad, desde)
                _ingestar(ingesta, carpeta, fecha, "Mitad dos", mitad, desde + mitad)

        una = _escenario(engine, UNA, opciones.umbral, opciones.repeticiones)
        dos = _escenario(engine, DOS, opciones.umbral, opciones.repeticiones)

        print(f"\n{'lectura':46} {'1 parte p50/p95':>18} {'2 partes p50/p95':>18}  veredicto")
        revisar = []
        for nombre, (p50_una, p95_una) in una.items():
            p50_dos, p95_dos = dos[nombre]
            peor = p95_dos > FACTOR_MAXIMO * p95_una and p95_dos - p95_una > MARGEN_MS
            if peor:
                revisar.append(nombre)
            print(
                f"{nombre:46} {p50_una:8.1f}/{p95_una:7.1f} {p50_dos:9.1f}/{p95_dos:7.1f}"
                f"  {'REVISAR' if peor else 'ok'}"
            )
        print("\nREVISAR:" if revisar else "\nninguna lectura empeora de forma notable")
        for nombre in revisar:
            print(f"  - {nombre}")
    finally:
        _limpiar(engine)


if __name__ == "__main__":
    main()
