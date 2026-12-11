"""El SQL del segmento calculado de la cartera (T-NUC-F1), compilado al dialecto de PostgreSQL.

Sin base de datos: aqui se comprueba lo que el repositorio ARMA (el CASE sobre `dias_atraso` desde
la tabla de rangos). Los limites contra PostgreSQL real estan en
`test_repositorio_cartera_postgres.py`.
"""

from datetime import date

import pytest
from sqlalchemy.dialects import postgresql

from app.adapters.persistence.repositorio_cartera_postgres import RepositorioCarteraPostgres
from app.core.entities.cartera import SEGMENTO_CALCULADO, Orden, Recorte

FECHA = date(2099, 8, 3)
CASE = (
    "CASE WHEN carga_fila.dias_atraso IS NULL THEN 'sin_dato' "
    "WHEN carga_fila.dias_atraso <= 0 THEN 'preventiva' "
    "WHEN carga_fila.dias_atraso >= 1 AND carga_fila.dias_atraso <= 8 THEN '1_a_8' "
    "WHEN carga_fila.dias_atraso >= 9 AND carga_fila.dias_atraso <= 30 THEN '9_a_30' "
    "WHEN carga_fila.dias_atraso >= 31 AND carga_fila.dias_atraso <= 60 THEN '31_a_60' "
    "WHEN carga_fila.dias_atraso >= 61 AND carga_fila.dias_atraso <= 90 THEN '61_a_90' "
    "WHEN carga_fila.dias_atraso >= 91 AND carga_fila.dias_atraso <= 120 THEN '91_a_120' "
    "ELSE 'mas_de_120' END"
)


def sql(elemento) -> str:
    """El SQL en una linea y sin parentesis: SQLAlchemy agrupa cada condicion y eso no es lo que
    se prueba."""
    texto = str(elemento.compile(dialect=postgresql.dialect()))
    return " ".join(texto.replace("(", "").replace(")", "").split())


@pytest.fixture
def repo() -> RepositorioCarteraPostgres:
    return RepositorioCarteraPostgres(None)  # type: ignore[arg-type]


def test_el_case_sale_de_la_tabla_de_rangos_y_va_igual_en_select_y_group_by(repo) -> None:
    texto = sql(repo._sentencia_de_segmentar(FECHA, SEGMENTO_CALCULADO, [], None))

    assert texto.count(CASE) == 3  # SELECT, GROUP BY y ORDER BY: el mismo texto, sin parametros
    # Sin parametros dentro: PostgreSQL los tomaria por expresiones distintas.
    assert f"GROUP BY {CASE}" in texto


def test_las_metricas_cuentan_por_el_mismo_case_y_no_por_segmento_financiero(repo) -> None:
    _, por_segmento = repo._sentencias_de_metricas(FECHA, [], [], None)

    texto = sql(por_segmento)
    assert f"SELECT {CASE} AS" in texto
    assert f"GROUP BY {CASE}" in texto
    assert "segmento_financiero" not in texto


def test_con_recorte_el_case_se_calcula_sobre_los_primeros(repo) -> None:
    texto = sql(
        repo._sentencia_de_segmentar(
            FECHA, SEGMENTO_CALCULADO, [], Recorte(Orden("saldo_capital_pendiente"), 5)
        )
    )

    assert CASE.replace("carga_fila.", "primeros.") in texto
    assert "LIMIT" in texto


def test_el_segmento_no_depende_de_la_fecha_del_sistema(repo) -> None:
    texto = sql(repo._sentencia_de_segmentar(FECHA, SEGMENTO_CALCULADO, [], None)).lower()

    assert not any(hoy in texto for hoy in ("now(", "current_date", "current_timestamp"))
