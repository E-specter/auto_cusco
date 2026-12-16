"""La migracion del WhatsApp de contacto compartido, sin base (T-HI-B11, D-2).

Fija la regla que decide el numero (funcion pura), el arbol de revisiones y el SQL del upgrade y
del downgrade. Que la tabla de la migracion coincida con la del modelo se comprueba con el DDL.
La subida real contra PostgreSQL (criterios 10 y 11) la corre el leader. Telefonos 900000xxx.
"""

import io
import re
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy.dialects import postgresql
from sqlalchemy.schema import CreateTable

from app.adapters.persistence.modelos import Contacto

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "d7b3f9a1e254"
REVISION = "b6e1c9d3a847"
MOWA_MES = "900000111"
WHATSMKT = "900000222"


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


def _unico():
    directorio = ScriptDirectory.from_config(_configuracion())
    return directorio.get_revision(REVISION).module.whatsapp_unico


def _un_espacio(sql: str) -> str:
    return re.sub(r"\s+", " ", sql).strip()


# --- La regla que decide el numero ---


@pytest.mark.parametrize(
    ("mowa_mes", "whatsmkt", "esperado"),
    [
        (MOWA_MES, MOWA_MES, MOWA_MES),
        (MOWA_MES, None, MOWA_MES),
        (None, WHATSMKT, WHATSMKT),
        (None, None, None),
    ],
)
def test_el_numero_sale_de_las_dos_configuraciones(mowa_mes, whatsmkt, esperado) -> None:
    assert _unico()(mowa_mes, whatsmkt) == esperado


def test_numeros_distintos_fallan_nombrando_las_dos_configuraciones_sin_imprimir_numeros() -> None:
    with pytest.raises(RuntimeError) as error:
        _unico()(MOWA_MES, WHATSMKT)

    mensaje = str(error.value)
    assert "MOWA MES" in mensaje
    assert "WhatsMKT" in mensaje
    assert MOWA_MES not in mensaje
    assert WHATSMKT not in mensaje
    assert not re.search(r"[0-9]{3}", mensaje)


# --- El arbol y el SQL ---


def test_la_migracion_cuelga_de_la_anterior_y_es_la_unica_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())

    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR
    # Una sola cabeza, y esta migracion en su cadena: una migracion posterior no la rompe.
    (cabeza,) = directorio.get_heads()
    assert REVISION in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}


def test_el_upgrade_offline_falla_con_numeros_distintos_porque_usa_union_y_no_coalesce() -> None:
    subida = _un_espacio(_sql(subir=True))

    assert "COALESCE" not in subida
    assert " UNION SELECT whatsapp_contacto FROM whatsmkt_configuracion " in subida


def test_la_tabla_de_la_migracion_es_la_del_modelo() -> None:
    del_modelo = _un_espacio(
        str(CreateTable(Contacto.__table__).compile(dialect=postgresql.dialect()))
    )

    assert del_modelo in _un_espacio(_sql(subir=True))


def test_el_upgrade_no_toca_las_columnas_viejas_y_el_downgrade_solo_borra_contacto() -> None:
    subida = _sql(subir=True)
    bajada = _sql(subir=False)

    assert "ALTER TABLE" not in subida
    assert not re.search(r"UPDATE (mowa_mes|whatsmkt)", subida)
    assert "DROP TABLE contacto;" in bajada
    assert bajada.count("DROP TABLE") == 1
    assert "ALTER TABLE" not in bajada
