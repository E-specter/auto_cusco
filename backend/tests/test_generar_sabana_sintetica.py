"""El generador de sabanas sinteticas respeta la fecha de corte que se le pide."""

from datetime import date, timedelta

import openpyxl

from scripts.generar_sabana_sintetica import generar_xlsx

FILAS = 500
EPOCA_EXCEL = date(1899, 12, 30)


def _no_cuadran(destino, fecha_corte: date) -> list[int]:
    generar_xlsx(destino, FILAS, semilla=1, fecha_corte=fecha_corte)
    filas = openpyxl.load_workbook(destino, read_only=True)["VENCIDA"].iter_rows(values_only=True)
    cabeceras = list(next(filas))
    dias_i = cabeceras.index("Dias Atraso Hoy")
    vence_i = cabeceras.index("Vencimiento Cuota")
    return [
        n
        for n, fila in enumerate(filas, start=1)
        if (fecha_corte - (EPOCA_EXCEL + timedelta(days=fila[vence_i]))).days != fila[dias_i]
    ]


def test_con_otra_fecha_de_corte_cuadran_todas_las_filas_menos_una_de_cada_250(tmp_path) -> None:
    assert _no_cuadran(tmp_path / "a.xlsx", date(2026, 10, 3)) == [250, 500]
    assert _no_cuadran(tmp_path / "b.xlsx", date(2026, 9, 26)) == [250, 500]
