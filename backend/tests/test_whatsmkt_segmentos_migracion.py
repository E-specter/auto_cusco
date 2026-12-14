"""La migracion de los seis rangos de WhatsMKT, sin base (T-WM-F11; RF-WM-20).

Fija el SQL de los dos sentidos con `--sql` (solo el DDL y los renombres: copiar los textos
necesita la base) y que lo que la migracion copia a proposito coincida con el codigo. La subida
con filas, la copia de los textos y la ida y vuelta estan en `test_whatsmkt_rangos_migracion.py`.
"""

import io
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.core.entities.nombres import normalizar_nombre
from app.core.entities.segmentacion import TABLA_RANGOS_POR_DEFECTO
from tests.speech_congelado import cargar_migracion

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "d3a9c5e1b742"
REVISION = "f6a2c9e4b138"
MIGRACION = cargar_migracion("f6a2c9e4b138_segmentos_de_whatsmkt_son_los_seis_rangos_de_cartera.py")


def _configuracion() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _sql(subir: bool) -> str:
    configuracion = _configuracion()
    configuracion.output_buffer = io.StringIO()
    if subir:
        command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{REVISION}", sql=True)
    else:
        command.downgrade(configuracion, f"{REVISION}:{REVISION_ANTERIOR}", sql=True)
    return configuracion.output_buffer.getvalue()


def test_la_migracion_cuelga_de_la_anterior_y_el_arbol_tiene_una_sola_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())

    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR
    assert len(directorio.get_heads()) == 1


def test_los_renombres_y_los_rangos_nuevos_son_los_de_la_tabla_de_cartera() -> None:
    # La migracion copia los valores a proposito (no importa codigo de la app): aqui no se desvian.
    claves = [r.clave for r in TABLA_RANGOS_POR_DEFECTO]

    assert [ahora for _, ahora in MIGRACION.RENOMBRES] == claves[:3]
    assert list(MIGRACION.NUEVOS) == [
        (r.clave, r.desde, r.hasta) for r in TABLA_RANGOS_POR_DEFECTO[3:]
    ]


@pytest.mark.parametrize("nombre", ["Tramos mayores al 2", "  Con  Mayusculas ", "Calle ÁÉ", "ß"])
def test_la_normalizacion_de_la_migracion_es_la_de_la_app(nombre: str) -> None:
    assert MIGRACION._normalizar(nombre) == normalizar_nombre(nombre)


def test_los_nombres_de_las_restricciones_miden_63_caracteres_o_menos() -> None:
    for nombre in (MIGRACION.CK_ETIQUETA, MIGRACION.CK_RANGO):
        assert len(nombre) <= 63, nombre


def test_el_upgrade_renombra_las_claves_y_quita_las_cuatro_columnas_con_sus_check() -> None:
    sql = _sql(subir=True)

    assert sql.count("UPDATE whatsmkt_segmento SET clave") == 3
    for antes, ahora in MIGRACION.RENOMBRES:
        assert f"SET clave = '{ahora}' WHERE clave = '{antes}'" in sql
    for columna in ("etiqueta", "desde", "hasta", "orden"):
        assert f"DROP COLUMN {columna};" in sql
    assert sql.count("DROP CONSTRAINT ck_whatsmkt_segmento_") == 2
    assert "ck_ck_" not in sql  # `op.f`: el nombre ya trae el prefijo de la convencion
    assert "clave_no_vacia" not in sql  # ese CHECK se queda


def test_el_downgrade_borra_los_rangos_nuevos_y_repone_las_columnas_de_s_wm_1() -> None:
    sql = _sql(subir=False)

    assert "DELETE FROM whatsmkt_segmento WHERE clave IN ('31_a_60', '61_a_90', '91_a_120')" in sql
    assert "texto_guardado" not in sql  # las copias de texto no se borran
    for etiqueta, desde, hasta, orden in (
        ("Preventivo", "NULL", "0", "0"),
        ("Tramo 2", "1", "8", "1"),
        ("Tramos mayores al 2", "9", "NULL", "2"),
    ):
        assert f"etiqueta = '{etiqueta}', desde = {desde}, hasta = {hasta}, orden = {orden}" in sql
    assert "ALTER COLUMN etiqueta SET NOT NULL" in sql
    assert "ALTER COLUMN orden SET NOT NULL" in sql
    assert "CHECK (desde IS NULL OR hasta IS NULL OR desde <= hasta)" in sql


@pytest.mark.parametrize("subir", [True, False])
def test_el_sql_no_deja_marcadores_de_parametro_sin_resolver(subir: bool) -> None:
    assert "%(" not in _sql(subir)
