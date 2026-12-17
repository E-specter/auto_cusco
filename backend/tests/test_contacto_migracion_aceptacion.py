"""Criterios 10, 11 y 12 de T-HI-B11: la migracion que junta los dos WhatsApp de contacto.

El 12 no toca la base: el arbol de Alembic y el SQL de la baja. Los 10 y 11 corren contra PostgreSQL
real con `-ConBase` (leader_architec), y llevan su marca por prueba (`requiere_postgres`): este
archivo mezcla pruebas sin base con pruebas de base.

Las pruebas de base bajan la base a `d7b3f9a1e254`, siembran las dos configuraciones con datos
sinteticos (900000xxx), suben, comprueban y dejan la base en `head`, pase lo que pase. La revision
nueva se busca por su id (`REVISION_NUEVA`), no por su posicion: una migracion que llegue despues
no rompe estas pruebas.

Regla que se prueba (`docs/modulos/herramientas/cortes/T-HI-B11.md`, Interfaz publica): una
configuracion sin fila cuenta como sin numero. Si los dos son iguales se toma ese; si solo uno tiene
numero, ese; si ninguno, NULL; si son distintos, la migracion falla sin mostrar ningun numero.
La rama `--sql` (sin conexion) hace lo mismo con una subconsulta; aqui se prueba con conexion.
"""

import importlib.util
import io
import os
import re
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import inspect, text
from sqlalchemy.exc import DBAPIError

from app.adapters.persistence.db import get_engine

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "d7b3f9a1e254"
REVISION_NUEVA = "b6e1c9d3a847"
TABLA_MOWA = "mowa_mes_configuracion"
TABLA_WHATSMKT = "whatsmkt_configuracion"
TABLA_CONTACTO = "contacto"

NUMERO_MOWA = "900000111"
NUMERO_WHATSMKT = "900000222"
NUMERO_SIN_FILA_ENTRE_DOS = "900000333"

requiere_postgres = pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)

# Valor de una configuracion sin fila (distinto de None, que es una fila con NULL).
SIN_FILA = object()


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _migracion_como_modulo():
    """El archivo de la migracion cargado como modulo, para probar su funcion pura sin base."""
    (ruta,) = (BACKEND / "migrations" / "versions").glob(f"{REVISION_NUEVA}_*.py")
    especificacion = importlib.util.spec_from_file_location("migracion_contacto", ruta)
    modulo = importlib.util.module_from_spec(especificacion)
    especificacion.loader.exec_module(modulo)
    return modulo


def _sql_de_la_subida() -> str:
    """El SQL que `upgrade --sql` escribe para subir a la revision nueva, sin conexion."""
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{REVISION_NUEVA}", sql=True)
    return configuracion.output_buffer.getvalue()


def _insert_del_sql() -> str:
    """El INSERT que `upgrade --sql` escribe en `contacto`: la regla va en su subconsulta."""
    coincidencia = re.search(r"^INSERT INTO contacto .*;$", _sql_de_la_subida(), re.MULTILINE)
    assert coincidencia is not None
    return coincidencia.group(0).removesuffix(";")


# --- Criterio 10, la regla sin base: la funcion pura que decide el numero ----------------------


def test_whatsapp_unico_toma_el_numero_que_haya_o_ninguno() -> None:
    migracion = _migracion_como_modulo()

    assert migracion.whatsapp_unico(NUMERO_MOWA, NUMERO_MOWA) == NUMERO_MOWA
    assert migracion.whatsapp_unico(NUMERO_MOWA, None) == NUMERO_MOWA
    assert migracion.whatsapp_unico(None, NUMERO_WHATSMKT) == NUMERO_WHATSMKT
    assert migracion.whatsapp_unico(None, None) is None


def test_whatsapp_unico_con_numeros_distintos_lanza_sin_mostrar_ninguno() -> None:
    migracion = _migracion_como_modulo()

    with pytest.raises(RuntimeError) as error:
        migracion.whatsapp_unico(NUMERO_MOWA, NUMERO_WHATSMKT)

    mensaje = str(error.value)
    assert NUMERO_MOWA not in mensaje
    assert NUMERO_WHATSMKT not in mensaje
    assert re.search("mowa.?mes", mensaje, re.IGNORECASE)
    assert re.search("whatsmkt", mensaje, re.IGNORECASE)


def test_la_rama_sin_conexion_tiene_su_insert_con_la_subconsulta() -> None:
    insert = _insert_del_sql()

    assert insert.startswith("INSERT INTO contacto (id, whatsapp_contacto) SELECT 1, (SELECT")
    # UNION (no UNION ALL) deja un solo numero si las dos son iguales; los dos filtros dejan fuera
    # las configuraciones sin numero.
    assert "UNION SELECT" in insert
    assert "UNION ALL" not in insert
    assert insert.count("WHERE whatsapp_contacto IS NOT NULL") == 2


def test_la_subida_sin_conexion_crea_los_checks_y_no_toca_las_configuraciones() -> None:
    sql = _sql_de_la_subida()

    assert "CHECK (id = 1)" in sql
    assert "ck_contacto_fila_unica" in sql
    assert "ck_contacto_whatsapp_valido" in sql
    assert "'^9[0-9]{8}$'" in sql
    assert "DROP COLUMN" not in sql
    assert f"ALTER TABLE {TABLA_MOWA}" not in sql
    assert f"ALTER TABLE {TABLA_WHATSMKT}" not in sql


# --- Criterio 12: el arbol y la baja, sin base --------------------------------------------------


def test_la_migracion_cuelga_de_d7b3_y_esta_en_la_cadena_de_la_unica_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_alembic())
    cabezas = directorio.get_heads()

    assert directorio.get_revision(REVISION_NUEVA).down_revision == REVISION_ANTERIOR
    assert len(cabezas) == 1
    cadena = {r.revision for r in directorio.iterate_revisions(cabezas[0], REVISION_ANTERIOR)}
    assert REVISION_NUEVA in cadena


def test_la_baja_quita_contacto_y_no_toca_las_configuraciones_en_su_sql() -> None:
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()

    command.downgrade(configuracion, f"{REVISION_NUEVA}:{REVISION_ANTERIOR}", sql=True)
    sql = configuracion.output_buffer.getvalue()

    assert "DROP TABLE contacto" in sql
    assert f"ALTER TABLE {TABLA_MOWA}" not in sql
    assert f"ALTER TABLE {TABLA_WHATSMKT}" not in sql


# --- Base real: helpers --------------------------------------------------------------------------


@pytest.fixture
def engine():
    return get_engine()


def _filas(engine, tabla: str) -> list[dict]:
    with engine.connect() as cx:
        return [
            dict(f._mapping) for f in cx.execute(text(f"SELECT * FROM {tabla} ORDER BY id")).all()
        ]


def _restaurar(engine, tabla: str, filas: list[dict]) -> None:
    with engine.begin() as cx:
        cx.execute(text(f"DELETE FROM {tabla}"))
        for fila in filas:
            columnas = ", ".join(fila)
            marcadores = ", ".join(f":{c}" for c in fila)
            cx.execute(text(f"INSERT INTO {tabla} ({columnas}) VALUES ({marcadores})"), fila)


def _poner(engine, tabla: str, base: dict, valor) -> None:
    """La configuracion con `whatsapp_contacto = valor`, o sin fila si `valor` es SIN_FILA."""
    with engine.begin() as cx:
        cx.execute(text(f"DELETE FROM {tabla}"))
        if valor is not SIN_FILA:
            fila = {**base, "whatsapp_contacto": valor}
            columnas = ", ".join(fila)
            marcadores = ", ".join(f":{c}" for c in fila)
            cx.execute(text(f"INSERT INTO {tabla} ({columnas}) VALUES ({marcadores})"), fila)


def _version(engine) -> str:
    with engine.connect() as cx:
        return cx.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


@pytest.fixture
def bases(engine):
    """Las filas de las dos configuraciones y de `contacto` como estan al empezar. Al terminar la
    prueba las configuraciones vuelven a su valor antes de subir a `head` (que vuelve a leerlas),
    y luego `contacto` recupera sus filas, pase lo que pase con la migracion."""
    antes = {tabla: _filas(engine, tabla) for tabla in (TABLA_MOWA, TABLA_WHATSMKT, TABLA_CONTACTO)}
    assert len(antes[TABLA_MOWA]) == 1
    assert len(antes[TABLA_WHATSMKT]) == 1
    try:
        yield antes
    finally:
        _restaurar(engine, TABLA_MOWA, antes[TABLA_MOWA])
        _restaurar(engine, TABLA_WHATSMKT, antes[TABLA_WHATSMKT])
        command.upgrade(_alembic(), "head")
        _restaurar(engine, TABLA_CONTACTO, antes[TABLA_CONTACTO])


def _antes_de_la_migracion(engine, bases: dict, mowa, whatsmkt) -> None:
    """Baja a `d7b3f9a1e254` (sin `contacto`) y deja las dos configuraciones como se pide."""
    command.downgrade(_alembic(), REVISION_ANTERIOR)
    _poner(engine, TABLA_MOWA, bases[TABLA_MOWA][0], mowa)
    _poner(engine, TABLA_WHATSMKT, bases[TABLA_WHATSMKT][0], whatsmkt)


@pytest.fixture
def en_revision_con_columnas(engine):
    """Lleva la base a `REVISION_NUEVA` (por su nombre, nunca `-1`), donde las configuraciones aun
    tienen `whatsapp_contacto`, y la devuelve a `head` al terminar, pase lo que pase. Hoy `head` es
    esa misma revision, asi que no baja nada; cuando una migracion posterior quite la columna, esta
    prueba sigue leyendola."""
    cfg = _alembic()
    try:
        if _version(engine) != REVISION_NUEVA:
            command.downgrade(cfg, REVISION_NUEVA)
        yield
    finally:
        command.upgrade(cfg, "head")


# --- Criterio 10: la regla de los numeros (base real) --------------------------------------------

CASOS = [
    pytest.param(NUMERO_MOWA, NUMERO_MOWA, NUMERO_MOWA, id="iguales"),
    pytest.param(NUMERO_MOWA, None, NUMERO_MOWA, id="solo_mowa_mes"),
    pytest.param(None, NUMERO_WHATSMKT, NUMERO_WHATSMKT, id="solo_whatsmkt"),
    pytest.param(None, None, None, id="ninguno_con_numero"),
    pytest.param(SIN_FILA, SIN_FILA, None, id="sin_fila_en_las_dos"),
    pytest.param(
        SIN_FILA, NUMERO_SIN_FILA_ENTRE_DOS, NUMERO_SIN_FILA_ENTRE_DOS, id="sin_fila_mowa_mes"
    ),
    pytest.param(NUMERO_MOWA, SIN_FILA, NUMERO_MOWA, id="sin_fila_whatsmkt"),
]


@requiere_postgres
@pytest.mark.postgres
@pytest.mark.parametrize(("mowa", "whatsmkt", "esperado"), CASOS)
def test_el_upgrade_toma_el_numero_segun_la_regla(engine, bases, mowa, whatsmkt, esperado) -> None:
    _antes_de_la_migracion(engine, bases, mowa, whatsmkt)

    command.upgrade(_alembic(), REVISION_NUEVA)

    assert _filas(engine, TABLA_CONTACTO) == [{"id": 1, "whatsapp_contacto": esperado}]


@requiere_postgres
@pytest.mark.postgres
def test_numeros_distintos_paran_la_migracion_sin_imprimir_ninguno(engine, bases) -> None:
    _antes_de_la_migracion(engine, bases, NUMERO_MOWA, NUMERO_WHATSMKT)

    # El tipo de la excepcion lo elige la migracion; lo que se prueba es el mensaje y el estado.
    with pytest.raises(Exception) as error:  # noqa: B017
        command.upgrade(_alembic(), REVISION_NUEVA)

    mensaje = str(error.value)
    assert NUMERO_MOWA not in mensaje
    assert NUMERO_WHATSMKT not in mensaje
    assert re.search("mowa.?mes", mensaje, re.IGNORECASE)
    assert re.search("whatsmkt", mensaje, re.IGNORECASE)
    assert TABLA_CONTACTO not in inspect(engine).get_table_names()
    assert _version(engine) == REVISION_ANTERIOR


# --- Criterio 10, la rama `--sql`: la subconsulta, con conexion ----------------------------------


def _preparar_en_transaccion(cx, mowa, whatsmkt) -> None:
    """Dentro de la transaccion de la prueba (que se deshace): una `contacto` provisional de sesion,
    que sombrea la real, y las dos configuraciones como se piden. Nada queda en la base."""
    cx.execute(text("CREATE TEMP TABLE contacto (id smallint, whatsapp_contacto varchar(9))"))
    for tabla, valor in ((TABLA_MOWA, mowa), (TABLA_WHATSMKT, whatsmkt)):
        if valor is SIN_FILA:
            cx.execute(text(f"DELETE FROM {tabla}"))
        else:
            cx.execute(text(f"UPDATE {tabla} SET whatsapp_contacto = :valor"), {"valor": valor})


@requiere_postgres
@pytest.mark.postgres
@pytest.mark.parametrize(
    ("mowa", "whatsmkt", "esperado"),
    [
        pytest.param(SIN_FILA, SIN_FILA, None, id="sin_fila_en_las_dos"),
        pytest.param(None, None, None, id="ninguno_con_numero"),
        pytest.param(NUMERO_MOWA, None, NUMERO_MOWA, id="solo_mowa_mes"),
        pytest.param(None, NUMERO_WHATSMKT, NUMERO_WHATSMKT, id="solo_whatsmkt"),
        pytest.param(
            NUMERO_MOWA, NUMERO_MOWA, NUMERO_MOWA, id="iguales_se_repiten_y_UNION_deja_uno"
        ),
    ],
)
@pytest.mark.usefixtures("en_revision_con_columnas")
def test_el_sql_sin_conexion_toma_el_numero_o_ninguno(engine, mowa, whatsmkt, esperado) -> None:
    insert = _insert_del_sql()

    with engine.connect() as cx:
        transaccion = cx.begin()
        try:
            _preparar_en_transaccion(cx, mowa, whatsmkt)
            cx.execute(text(insert))
            filas = [
                tuple(f)
                for f in cx.execute(text("SELECT id, whatsapp_contacto FROM contacto")).all()
            ]
        finally:
            transaccion.rollback()

    assert filas == [(1, esperado)]


@requiere_postgres
@pytest.mark.postgres
@pytest.mark.usefixtures("en_revision_con_columnas")
def test_el_sql_sin_conexion_con_numeros_distintos_falla_sin_mostrar_ninguno(engine) -> None:
    insert = _insert_del_sql()

    with engine.connect() as cx:
        transaccion = cx.begin()
        try:
            _preparar_en_transaccion(cx, NUMERO_MOWA, NUMERO_WHATSMKT)
            with pytest.raises(DBAPIError) as error:
                cx.execute(text(insert))
        finally:
            transaccion.rollback()

    # 21000: "cardinality violation", la subconsulta devuelve mas de una fila.
    orig = error.value.orig
    assert "21000" in {getattr(orig, "sqlstate", None), getattr(orig, "pgcode", None)}
    mensaje = str(error.value)
    assert NUMERO_MOWA not in mensaje
    assert NUMERO_WHATSMKT not in mensaje


# --- Criterio 11: las columnas viejas no cambian, y el ida y vuelta -----------------------------


@requiere_postgres
@pytest.mark.postgres
def test_las_configuraciones_no_cambian_y_el_ida_y_vuelta_funciona(engine, bases) -> None:
    cfg = _alembic()
    _antes_de_la_migracion(engine, bases, NUMERO_MOWA, None)
    antes = {tabla: _filas(engine, tabla) for tabla in (TABLA_MOWA, TABLA_WHATSMKT)}

    command.upgrade(cfg, REVISION_NUEVA)
    despues_de_subir = {tabla: _filas(engine, tabla) for tabla in (TABLA_MOWA, TABLA_WHATSMKT)}
    assert despues_de_subir == antes
    assert _filas(engine, TABLA_CONTACTO) == [{"id": 1, "whatsapp_contacto": NUMERO_MOWA}]

    command.downgrade(cfg, REVISION_ANTERIOR)
    despues_de_bajar = {tabla: _filas(engine, tabla) for tabla in (TABLA_MOWA, TABLA_WHATSMKT)}
    assert despues_de_bajar == antes
    assert TABLA_CONTACTO not in inspect(engine).get_table_names()

    command.upgrade(cfg, REVISION_NUEVA)
    assert _filas(engine, TABLA_CONTACTO) == [{"id": 1, "whatsapp_contacto": NUMERO_MOWA}]
