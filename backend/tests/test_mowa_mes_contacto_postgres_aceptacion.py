"""Criterios 8, 11, 12 y 13 de T-MM-B19 contra PostgreSQL real.

- 8, de punta a punta por HTTP con los repositorios reales: una campana creada conserva su numero,
  sus filas y sus archivos aunque se cambie o quite el compartido.
- 11, la subida de la migracion desde `b6e1c9d3a847`: que pasa y que falla, y que el error no
  imprime ningun numero.
- 12, la baja por nombre: recrea la columna con el compartido (o NULL), con su CHECK, y la subida
  vuelve a funcionar.
- 13, el SQL de la subida con `--sql` contra la base: la misma regla que el 11. Corre en una
  transaccion que se deshace; el BEGIN y el COMMIT del propio SQL se quitan para que nada quede.

Solo corre con AUTO_CUSCO_DB_TESTS=1 y la base migrada. La base es compartida: cada prueba guarda
lo que toca y lo restituye al terminar. Datos sinteticos: numeros 900000xxx.
"""

import io
import os
import re
from datetime import date
from pathlib import Path

import openpyxl
import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from fastapi.testclient import TestClient
from sqlalchemy import delete, inspect, select, text, update
from sqlalchemy.exc import DBAPIError

from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import (
    Carga,
    CargaAuditoria,
    MowaMesCampana,
    MowaMesSpeechVersion,
)
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_mowa_mes_postgres import RepositorioMowaMesPostgres
from app.adapters.persistence.repositorio_supervision_postgres import (
    RepositorioSupervisionPostgres,
)
from app.core.entities.gestiones_digitales import ConfiguracionSupervision, Supervisor
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from app.main import app
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "b6e1c9d3a847"
SUFIJO_ARCHIVO = "_mowa_mes_sin_whatsapp_de_contacto.py"
TABLA_MOWA = "mowa_mes_configuracion"
TABLA_CONTACTO = "contacto"
TABLA_WHATSMKT = "whatsmkt_configuracion"

NUMERO_MOWA = "900000111"
NUMERO_CONTACTO = "900000222"
OTRO = "900000333"
NUMERO = re.compile(r"(?<![0-9])(?:\+?51)?(9[0-9]{8})(?![0-9])")

# Valor de una configuracion o de `contacto` sin fila (distinto de None, que es una fila con NULL).
SIN_FILA = object()

# La fecha y el serial de Excel de `test_mowa_mes_campanas_postgres.py`: sus productos cuadran con
# esa fecha de corte y con esos dias de atraso.
FECHA = date(2099, 6, 1)
SERIAL_VENCIMIENTO = 73018.0
ENVIO = "2099-06-02T09:00:00"
ENLACE = "https://wa.me/+51"

PASAN = [
    pytest.param(NUMERO_MOWA, NUMERO_MOWA, id="igual_al_compartido"),
    pytest.param(None, NUMERO_CONTACTO, id="sin_numero_con_compartido"),
    pytest.param(None, None, id="sin_numero_y_compartido_sin_numero"),
    pytest.param(None, SIN_FILA, id="sin_numero_y_contacto_sin_fila"),
    pytest.param(SIN_FILA, NUMERO_CONTACTO, id="configuracion_sin_fila"),
]
FALLAN = [
    pytest.param(NUMERO_MOWA, NUMERO_CONTACTO, id="numeros_distintos"),
    pytest.param(NUMERO_MOWA, None, id="compartido_sin_numero"),
    pytest.param(NUMERO_MOWA, SIN_FILA, id="contacto_sin_fila"),
]


# --- Helpers de la base ---


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _revision_nueva():
    """La unica revision que cuelga de `b6e1c9d3a847`; no se supone su id."""
    directorio = ScriptDirectory.from_config(_alembic())
    hijas = [r for r in directorio.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    assert len(hijas) == 1, f"debe colgar de {REVISION_ANTERIOR} una revision, hay {len(hijas)}"
    (revision,) = hijas
    assert Path(revision.path).name.endswith(SUFIJO_ARCHIVO)
    return revision.revision


def _sql_de_la_subida() -> str:
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{_revision_nueva()}", sql=True)
    return configuracion.output_buffer.getvalue()


def _filas(engine, tabla: str) -> list[dict]:
    with engine.connect() as cx:
        return [dict(f._mapping) for f in cx.execute(text(f"SELECT * FROM {tabla} ORDER BY id"))]


def _restaurar(engine, tabla: str, filas: list[dict]) -> None:
    with engine.begin() as cx:
        cx.execute(text(f"DELETE FROM {tabla}"))
        for fila in filas:
            columnas = ", ".join(fila)
            marcadores = ", ".join(f":{c}" for c in fila)
            cx.execute(text(f"INSERT INTO {tabla} ({columnas}) VALUES ({marcadores})"), fila)


def _poner_mowa(engine, base: dict, valor) -> None:
    """La configuracion de MOWA MES con `whatsapp_contacto = valor` (o sin fila si es SIN_FILA).
    Solo vale con la columna todavia en la tabla (base `b6e1c9d3a847`)."""
    with engine.begin() as cx:
        cx.execute(text(f"DELETE FROM {TABLA_MOWA}"))
        if valor is not SIN_FILA:
            fila = {**base, "whatsapp_contacto": valor}
            columnas = ", ".join(fila)
            marcadores = ", ".join(f":{c}" for c in fila)
            cx.execute(text(f"INSERT INTO {TABLA_MOWA} ({columnas}) VALUES ({marcadores})"), fila)


def _poner_contacto(engine, valor) -> None:
    """`contacto` con su fila en `valor` (NULL si es None), o sin fila si es SIN_FILA."""
    with engine.begin() as cx:
        cx.execute(text(f"DELETE FROM {TABLA_CONTACTO}"))
        if valor is not SIN_FILA:
            cx.execute(
                text(f"INSERT INTO {TABLA_CONTACTO} (id, whatsapp_contacto) VALUES (1, :valor)"),
                {"valor": valor},
            )


def _contacto(engine) -> list[tuple]:
    return [(f["id"], f["whatsapp_contacto"]) for f in _filas(engine, TABLA_CONTACTO)]


def _columnas_mowa(engine) -> set[str]:
    return {c["name"] for c in inspect(engine).get_columns(TABLA_MOWA)}


def _version(engine) -> str:
    with engine.connect() as cx:
        return cx.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _subir_sin_confirmar(engine, sql: str, comprobar=None):
    """Ejecuta el SQL de la subida en una transaccion que se deshace al final. El BEGIN y el COMMIT
    del propio SQL se quitan para que nada llegue a la base. `comprobar(cursor)` corre dentro."""
    limpio = "\n".join(
        linea for linea in sql.splitlines() if linea.strip() not in ("BEGIN;", "COMMIT;")
    )
    conexion = engine.raw_connection()
    try:
        cursor = conexion.cursor()
        cursor.execute(limpio)
        return comprobar(cursor) if comprobar else None
    finally:
        conexion.rollback()
        conexion.close()


def _error_de_la_regla(error) -> tuple[str, str]:
    """El SQLSTATE y el mensaje primario del error de PostgreSQL. El error de SQLAlchemy envuelve
    el original y su texto repite el SQL de la migracion, que ya nombra MOWA MES y Datos de
    contacto: por eso se mira el mensaje del `RAISE`, no el texto completo."""
    original = getattr(error, "orig", error)
    return original.sqlstate, original.diag.message_primary


def _comprobar_tras_subir(cursor):
    """Dentro de la transaccion de la subida: las columnas de MOWA MES y las filas de `contacto`."""
    cursor.execute(
        "SELECT column_name FROM information_schema.columns "
        "WHERE table_name = 'mowa_mes_configuracion'"
    )
    columnas = {fila[0] for fila in cursor.fetchall()}
    cursor.execute("SELECT id, whatsapp_contacto FROM contacto ORDER BY id")
    return columnas, [tuple(fila) for fila in cursor.fetchall()]


# --- Fixtures ---


@pytest.fixture
def engine():
    return get_engine()


@pytest.fixture
def en_b6e1(engine):
    """La base en `b6e1c9d3a847`, con la configuracion de MOWA MES y `contacto` como estan al
    empezar. Al terminar se restituyen y la base vuelve a `head`, pase lo que pase."""
    cfg = _alembic()
    command.upgrade(cfg, "head")
    command.downgrade(cfg, REVISION_ANTERIOR)
    antes = {t: _filas(engine, t) for t in (TABLA_MOWA, TABLA_CONTACTO, TABLA_WHATSMKT)}
    assert len(antes[TABLA_MOWA]) == 1
    try:
        yield antes
    finally:
        command.downgrade(cfg, REVISION_ANTERIOR)
        for tabla in (TABLA_MOWA, TABLA_CONTACTO, TABLA_WHATSMKT):
            _restaurar(engine, tabla, antes[tabla])
        command.upgrade(cfg, "head")


@pytest.fixture
def contacto_en_head(engine):
    """La base en `head`, con `contacto` como esta al empezar; la baja de las pruebas la cambia."""
    cfg = _alembic()
    command.upgrade(cfg, "head")
    antes = _filas(engine, TABLA_CONTACTO)
    try:
        yield antes
    finally:
        # Primero se sube, con `contacto` todavia como la prueba lo dejo: la columna que la baja
        # recreo coincide con ese valor. Restaurar antes haria fallar la subida y taparia el error.
        command.upgrade(cfg, "head")
        _restaurar(engine, TABLA_CONTACTO, antes)


# --- Criterio 11: la subida, desde b6e1 ---


@pytest.mark.parametrize(("columna", "contacto"), PASAN)
def test_la_subida_quita_la_columna_y_no_cambia_contacto(engine, en_b6e1, columna, contacto):
    _poner_mowa(engine, en_b6e1[TABLA_MOWA][0], columna)
    _poner_contacto(engine, contacto)
    contacto_antes = _contacto(engine)

    command.upgrade(_alembic(), _revision_nueva())

    assert "whatsapp_contacto" not in _columnas_mowa(engine)
    assert _contacto(engine) == contacto_antes
    assert _version(engine) == _revision_nueva()


@pytest.mark.parametrize(("columna", "contacto"), FALLAN)
def test_la_subida_falla_sin_mostrar_numeros_y_sin_cambiar_nada(engine, en_b6e1, columna, contacto):
    _poner_mowa(engine, en_b6e1[TABLA_MOWA][0], columna)
    _poner_contacto(engine, contacto)
    antes_mowa = _filas(engine, TABLA_MOWA)
    antes_contacto = _filas(engine, TABLA_CONTACTO)

    with pytest.raises(Exception) as error:  # noqa: B017
        command.upgrade(_alembic(), _revision_nueva())

    # P0001 es el RAISE de la regla; otro error (la columna no existe, por ejemplo) no vale.
    sqlstate, mensaje = _error_de_la_regla(error.value)
    assert sqlstate == "P0001"
    for numero in (NUMERO_MOWA, NUMERO_CONTACTO):
        assert numero not in mensaje
    assert re.search("mowa.?mes", mensaje, re.IGNORECASE)
    assert re.search("datos de contacto", mensaje, re.IGNORECASE)
    assert _version(engine) == REVISION_ANTERIOR
    assert "whatsapp_contacto" in _columnas_mowa(engine)
    assert _filas(engine, TABLA_MOWA) == antes_mowa
    assert _filas(engine, TABLA_CONTACTO) == antes_contacto


# --- Criterio 13: el SQL de la subida con --sql, contra la base ---


@pytest.mark.parametrize(("columna", "contacto"), PASAN)
def test_el_sql_de_la_subida_contra_la_base_sigue_la_regla_de_la_subida(
    engine, en_b6e1, columna, contacto
):
    _poner_mowa(engine, en_b6e1[TABLA_MOWA][0], columna)
    _poner_contacto(engine, contacto)
    contacto_antes = _contacto(engine)

    columnas, contacto_despues = _subir_sin_confirmar(
        engine, _sql_de_la_subida(), _comprobar_tras_subir
    )

    assert "whatsapp_contacto" not in columnas
    assert contacto_despues == contacto_antes
    assert _version(engine) == REVISION_ANTERIOR


@pytest.mark.parametrize(("columna", "contacto"), FALLAN)
def test_el_sql_de_la_subida_contra_la_base_falla_sin_numeros(engine, en_b6e1, columna, contacto):
    _poner_mowa(engine, en_b6e1[TABLA_MOWA][0], columna)
    _poner_contacto(engine, contacto)
    antes_mowa = _filas(engine, TABLA_MOWA)

    with pytest.raises(Exception) as error:  # noqa: B017
        _subir_sin_confirmar(engine, _sql_de_la_subida())

    sqlstate, mensaje = _error_de_la_regla(error.value)
    assert sqlstate == "P0001"
    for numero in (NUMERO_MOWA, NUMERO_CONTACTO):
        assert numero not in mensaje
    assert re.search("mowa.?mes", mensaje, re.IGNORECASE)
    assert re.search("datos de contacto", mensaje, re.IGNORECASE)
    assert _version(engine) == REVISION_ANTERIOR
    assert _filas(engine, TABLA_MOWA) == antes_mowa


# --- Criterio 12: la baja por nombre y la subida de vuelta ---


@pytest.mark.parametrize(
    ("contacto", "esperado"),
    [
        pytest.param(NUMERO_MOWA, NUMERO_MOWA, id="con_numero_compartido"),
        pytest.param(None, None, id="compartido_sin_numero"),
    ],
)
def test_la_baja_por_nombre_recrea_la_columna_con_su_check(
    engine, contacto_en_head, contacto, esperado
):
    cfg = _alembic()
    _poner_contacto(engine, contacto)

    command.downgrade(cfg, REVISION_ANTERIOR)

    assert _version(engine) == REVISION_ANTERIOR
    assert "whatsapp_contacto" in _columnas_mowa(engine)
    assert _filas(engine, TABLA_MOWA)[0]["whatsapp_contacto"] == esperado
    with pytest.raises(DBAPIError) as error:
        with engine.begin() as cx:
            cx.execute(text(f"UPDATE {TABLA_MOWA} SET whatsapp_contacto = '800000000'"))
    assert "ck_mowa_mes_configuracion_whatsapp_valido" in str(error.value)

    command.upgrade(cfg, _revision_nueva())

    assert _version(engine) == _revision_nueva()
    assert "whatsapp_contacto" not in _columnas_mowa(engine)


# --- Criterio 8: de punta a punta, con los repositorios reales ---


CUERPO = {
    "fecha_corte": FECHA.isoformat(),
    "cantidad": 100,
    "programacion": "hora_determinada",
    "envios": [ENVIO],
}
SUPERVISORES = ConfiguracionSupervision(
    procedencias=("Caja Cusco", "nuestra empresa"),
    supervisores=tuple(
        Supervisor(f"90000000{i}", "Caja Cusco" if i <= 3 else "nuestra empresa")
        for i in range(1, 6)
    ),
)


def _producto(i: int, **cambios) -> dict:
    datos = {
        "Pagare": f"{i:018d}",
        "PAGARE": f"{i:018d}",
        "Titular": f"ZZPRUEBA/SINTETICO,NOMBRE {i}",
        "DniRuc": 10_000_000.0 + i,
        "Teléfono": 900_000_100.0 + i,
        "Dias Atraso Hoy": 4.0,  # + 1 dia hasta el envio: segmento 1 a 8, sin enlace
        "Vencimiento Cuota": SERIAL_VENCIMIENTO,
    }
    datos.update(cambios)
    return datos


PRODUCTOS = [_producto(1), _producto(2, **{"Dias Atraso Hoy": 40.0}), _producto(3)]


def _sabana() -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(CABECERAS_10_09)
    for cambios in PRODUCTOS:
        hoja.append(_fila_sintetica(**cambios))
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


def _filas_xlsx(contenido: bytes) -> list[tuple]:
    hoja = openpyxl.load_workbook(io.BytesIO(contenido))["Hoja1"]
    return [tuple(fila) for fila in hoja.iter_rows(values_only=True)]


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(
            delete(MowaMesCampana.__table__).where(MowaMesCampana.__table__.c.fecha_corte == FECHA)
        )
        cx.execute(
            delete(CargaAuditoria.__table__).where(CargaAuditoria.__table__.c.fecha_corte == FECHA)
        )
        cx.execute(delete(Carga.__table__).where(Carga.__table__.c.fecha_corte == FECHA))


@pytest.fixture
def cliente(engine):
    cfg = _alembic()
    command.upgrade(cfg, "head")
    supervision = RepositorioSupervisionPostgres(engine)
    mowa_mes = RepositorioMowaMesPostgres(engine)
    supervisores_antes = supervision.obtener()
    configuracion_antes = mowa_mes.obtener_configuracion()
    contacto_antes = _filas(engine, TABLA_CONTACTO)
    with engine.connect() as cx:
        original = cx.execute(
            select(
                MowaMesSpeechVersion.__table__.c.id, MowaMesSpeechVersion.__table__.c.usada_en
            ).where(MowaMesSpeechVersion.__table__.c.original)
        ).one()
    _limpiar(engine)
    try:
        ingesta = IngestaSabanaService(RepositorioCargasPostgres(engine), LectorTabla())
        carga = ingesta.registrar_carga(FECHA, "sintetica.xlsx", _sabana()).carga
        assert ingesta.procesar_carga(carga.id).vigente
        supervision.reemplazar(SUPERVISORES)
        cliente = TestClient(app)
        assert (
            cliente.put("/mowa-mes/configuracion", json={"limite_mensual": 2_500_000}).status_code
            == 200
        )
        assert cliente.put("/contacto", json={"whatsapp": NUMERO_MOWA}).status_code == 200
        yield cliente, engine
    finally:
        _limpiar(engine)
        with engine.begin() as cx:
            cx.execute(
                update(MowaMesSpeechVersion.__table__)
                .where(MowaMesSpeechVersion.__table__.c.id == original.id)
                .values(usada_en=original.usada_en)
            )
        supervision.reemplazar(supervisores_antes)
        mowa_mes.guardar_configuracion(configuracion_antes)
        _restaurar(engine, TABLA_CONTACTO, contacto_antes)


def test_una_campana_creada_conserva_su_numero_sus_filas_y_sus_archivos(cliente):
    api, engine = cliente
    previa = api.post("/mowa-mes/campanas/previsualizacion", json=CUERPO).json()
    creada = api.post(
        "/mowa-mes/campanas", json={**CUERPO, "speech_huella": previa["speech"]["huella"]}
    )
    assert creada.status_code == 201, creada.text
    campana_id = creada.json()["id"]
    antes = api.get(f"/mowa-mes/campanas/{campana_id}").json()
    archivo_antes = _filas_xlsx(api.get(f"/mowa-mes/campanas/{campana_id}/archivos/1").content)
    assert antes["whatsapp"] == NUMERO_MOWA
    assert any(f[1].endswith(f"{ENLACE}{NUMERO_MOWA}") for f in archivo_antes[1:] if f[1])

    api.put("/contacto", json={"whatsapp": OTRO})
    api.put("/contacto", json={"whatsapp": None})

    assert api.get(f"/mowa-mes/campanas/{campana_id}").json() == antes
    despues = api.get(f"/mowa-mes/campanas/{campana_id}/archivos/1").content
    assert _filas_xlsx(despues) == archivo_antes
    with engine.connect() as cx:
        guardado = cx.execute(
            text(f"SELECT whatsapp FROM {MowaMesCampana.__table__.name} WHERE id = :id"),
            {"id": campana_id},
        ).scalar_one()
    assert guardado == NUMERO_MOWA
