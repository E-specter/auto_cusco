"""Criterios 3 y 6 a 10 de T-WM-B17 contra PostgreSQL real.

- 3, con los repositorios reales: una campana creada conserva su numero, su mensaje y su ficha
  aunque se cambie o quite el de `contacto`. Es el repositorio, no el HTTP: la cartera real pediria
  una sabana entera en la base (ver el informe del corte).
- 6 y 7, la subida de la migracion desde `a7d3e1c8f025`: que pasa y que falla, y que el error no
  imprime ningun numero.
- 8, el SQL de la subida con `--sql` contra la base: la misma regla que el 6 y el 7. Corre en una
  transaccion que se deshace; el BEGIN y el COMMIT del propio SQL se quitan para que nada quede.
- 9, la baja por nombre: recrea la columna con el de `contacto` (o NULL) y su CHECK; subir, bajar
  a `a7d3e1c8f025` y subir otra vez deja el esquema igual, y termina en `head`.
- 10, la columna `whatsmkt_campana.whatsapp_contacto` y sus valores no cambian al subir ni al bajar.

Solo corre con AUTO_CUSCO_DB_TESTS=1 y la base migrada. La base es compartida: cada prueba guarda lo
que toca y lo restituye al terminar, y la base vuelve a `head` pase lo que pase. La revision nueva
se busca por su `down_revision` (`a7d3e1c8f025`), nunca `-1`. Datos sinteticos: numeros 900000xxx.
"""

import io
import os
import re
from datetime import date, time
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import delete, inspect, text
from sqlalchemy.exc import DBAPIError

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import (
    DefinicionCargaGuardada,
    TextoGuardado,
    WhatsmktCampana,
)
from app.adapters.persistence.repositorio_campanas_whatsmkt_postgres import (
    RepositorioCampanasWhatsmktPostgres,
)
from app.adapters.persistence.repositorio_contacto_postgres import RepositorioContactoPostgres
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.whatsmkt import CodigoWhatsmkt, ExclusionContacto, ModoCampana, TipoEnvio
from app.core.entities.whatsmkt_campana import (
    CampanaNueva,
    FilaNueva,
    HorarioElegido,
    LoteNuevo,
)
from app.core.services.plataformas.whatsmkt.consulta import (
    ConsultaCampanasWhatsmktService,
    Paginacion,
)

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "a7d3e1c8f025"
SUFIJO_ARCHIVO = "_whatsmkt_sin_whatsapp_de_contacto.py"
TABLA_WHATSMKT = "whatsmkt_configuracion"
TABLA_CONTACTO = "contacto"
TABLA_MOWA = "mowa_mes_configuracion"
CK_WHATSAPP = "ck_whatsmkt_configuracion_whatsapp_valido"
PREFIJO = "zz prueba contacto wm "

NUMERO_WHATSMKT = "900000111"
NUMERO_CONTACTO = "900000222"
NUMERO_CAMPANA = "900000444"
OTRO = "900000333"
ENLACE = "https://wa.me/+51"
NUMERO = re.compile(r"(?<![0-9])(?:\+?51)?(9[0-9]{8})(?![0-9])")
PAGINA = Paginacion(50, 0)

# Valor de una configuracion o de `contacto` sin fila (distinto de None, que es una fila con NULL).
SIN_FILA = object()

PASAN = [
    pytest.param(NUMERO_CONTACTO, NUMERO_CONTACTO, id="igual_al_contacto"),
    pytest.param(None, NUMERO_CONTACTO, id="columna_vacia_con_contacto"),
    pytest.param(None, None, id="columna_vacia_contacto_sin_numero"),
    pytest.param(None, SIN_FILA, id="columna_vacia_contacto_sin_fila"),
]
FALLAN = [
    pytest.param(NUMERO_WHATSMKT, NUMERO_CONTACTO, id="numeros_distintos"),
    pytest.param(NUMERO_WHATSMKT, None, id="contacto_sin_numero"),
    pytest.param(NUMERO_WHATSMKT, SIN_FILA, id="contacto_sin_fila"),
]

CONTENIDO_DEFINICION = {
    "proteger_formulas": True,
    "columnas": [
        {
            "nombre": "número",
            "orden": 0,
            "tipo": "texto",
            "expresion": {"nodos": [{"tipo": "texto", "valor": "x"}]},
        }
    ],
}


# --- Helpers de la base ---


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _revision_nueva() -> str:
    """La unica revision que cuelga de `a7d3e1c8f025`; no se supone su id."""
    directorio = ScriptDirectory.from_config(_alembic())
    hijas = [r for r in directorio.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    assert len(hijas) == 1, f"debe colgar de {REVISION_ANTERIOR} una revision, hay {len(hijas)}"
    (revision,) = hijas
    assert Path(revision.path).name.endswith(SUFIJO_ARCHIVO)
    return revision.revision


def _cabeza() -> str:
    (cabeza,) = ScriptDirectory.from_config(_alembic()).get_heads()
    return cabeza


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


def _poner_whatsmkt(engine, base: dict, valor) -> None:
    """La configuracion de WhatsMKT con `whatsapp_contacto = valor`. Solo vale con la columna en la
    tabla (base `a7d3e1c8f025`, antes de la migracion nueva)."""
    with engine.begin() as cx:
        cx.execute(text(f"DELETE FROM {TABLA_WHATSMKT}"))
        if valor is not SIN_FILA:
            fila = {**base, "whatsapp_contacto": valor}
            columnas = ", ".join(fila)
            marcadores = ", ".join(f":{c}" for c in fila)
            cx.execute(
                text(f"INSERT INTO {TABLA_WHATSMKT} ({columnas}) VALUES ({marcadores})"), fila
            )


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


def _columnas(engine, tabla: str) -> set[str]:
    return {c["name"] for c in inspect(engine).get_columns(tabla)}


def _version(engine) -> str:
    with engine.connect() as cx:
        return cx.execute(text("SELECT version_num FROM alembic_version")).scalar_one()


def _esquema(engine) -> dict:
    """Columnas y CHECK de las tablas que toca la migracion, para comparar antes y despues."""
    inspector = inspect(engine)
    return {
        tabla: (
            sorted(
                (c["name"], str(c["type"]), c["nullable"]) for c in inspector.get_columns(tabla)
            ),
            sorted((c["name"], c["sqltext"]) for c in inspector.get_check_constraints(tabla)),
        )
        for tabla in (TABLA_WHATSMKT, TABLA_CONTACTO, TABLA_MOWA)
    }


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
    el original y su texto repite el SQL de la migracion, que ya nombra WhatsMKT y Datos de
    contacto: por eso se mira el mensaje del `RAISE`, no el texto completo."""
    original = getattr(error, "orig", error)
    return original.sqlstate, original.diag.message_primary


def _comprobar_tras_subir(cursor):
    """Dentro de la transaccion de la subida: las columnas de WhatsMKT y las filas de `contacto`."""
    cursor.execute(
        "SELECT column_name FROM information_schema.columns "
        "WHERE table_name = 'whatsmkt_configuracion'"
    )
    columnas = {fila[0] for fila in cursor.fetchall()}
    cursor.execute("SELECT id, whatsapp_contacto FROM contacto ORDER BY id")
    return columnas, [tuple(fila) for fila in cursor.fetchall()]


def _campanas(engine) -> list[tuple]:
    with engine.connect() as cx:
        return [
            tuple(f)
            for f in cx.execute(
                text("SELECT id, whatsapp_contacto FROM whatsmkt_campana ORDER BY id")
            ).all()
        ]


# --- Fixtures ---


@pytest.fixture
def engine():
    return get_engine()


@pytest.fixture
def en_a7d3(engine):
    """La base en `a7d3e1c8f025`, sin la migracion nueva: WhatsMKT aun tiene su columna. Al terminar
    se restituyen las tablas y la base vuelve a `head`, pase lo que pase."""
    cfg = _alembic()
    command.upgrade(cfg, "head")
    command.downgrade(cfg, REVISION_ANTERIOR)
    antes = {t: _filas(engine, t) for t in (TABLA_WHATSMKT, TABLA_CONTACTO, TABLA_MOWA)}
    assert len(antes[TABLA_WHATSMKT]) == 1
    try:
        yield antes
    finally:
        command.downgrade(cfg, REVISION_ANTERIOR)
        for tabla in (TABLA_MOWA, TABLA_CONTACTO, TABLA_WHATSMKT):
            _restaurar(engine, tabla, antes[tabla])
        command.upgrade(cfg, "head")


@pytest.fixture
def contacto_en_head(engine):
    """La base en `head`, con `contacto` como esta al empezar. La prueba puede bajar y dejar la
    base donde quiera: al terminar se sube a `head` y `contacto` recupera sus filas."""
    cfg = _alembic()
    command.upgrade(cfg, "head")
    antes = _filas(engine, TABLA_CONTACTO)
    try:
        yield antes
    finally:
        # Primero se sube, con `contacto` como la prueba lo dejo: la columna que la baja recreo
        # coincide con ese valor. Restaurar antes haria fallar la subida y taparia el error.
        command.upgrade(cfg, "head")
        _restaurar(engine, TABLA_CONTACTO, antes)


@pytest.fixture
def campana_creada(engine):
    """Una campana de WhatsMKT con su numero propio (`NUMERO_CAMPANA`), creada con el repositorio
    real. Se limpia al terminar."""
    repo = RepositorioCampanasWhatsmktPostgres(engine)
    with engine.begin() as cx:
        texto_id = cx.execute(
            text(
                "INSERT INTO texto_guardado (contexto, nombre, nombre_normalizado) "
                "VALUES ('whatsmkt.mensaje', :n, :nn) RETURNING id"
            ),
            {"n": PREFIJO + "mensaje", "nn": normalizar_nombre(PREFIJO + "mensaje")},
        ).scalar_one()
        cx.execute(
            text(
                "INSERT INTO texto_guardado_version (texto_id, numero, contenido) "
                "VALUES (:t, 1, CAST(:c AS jsonb))"
            ),
            {"t": texto_id, "c": '{"texto": "Hola [$MACRO1$] [whatsapp]"}'},
        )
    definicion = RepositorioDefinicionesPostgres(engine).crear(
        PREFIJO + "definicion", CONTENIDO_DEFINICION, "whatsmkt"
    )
    campana = CampanaNueva(
        nombre=PREFIJO + "uno",
        segmentos=(),
        definicion_id=definicion.id,
        definicion_nombre=PREFIJO + "definicion",
        definicion_version=1,
        texto_guardado_id=texto_id,
        texto_version=1,
        mensaje_texto="Hola [$MACRO1$] [whatsapp]",
        whatsapp_contacto=NUMERO_CAMPANA,
        fecha_corte=date(2026, 11, 2),
        filtros=("dias_atraso:mayor_igual:0",),
        orden="-dias_atraso",
        cantidad_pedida=1000,
        fecha_envio=date(2026, 11, 3),
        horarios=(HorarioElegido("horario_1", time(8), time(14)),),
        lo_antes_posible=False,
        tipo_envio=TipoEnvio.SOLO_TEXTO,
        foto_id=None,
        adjunto_id=None,
        etiqueta_vcard=None,
        cantidad=3,
        productos=1,
        supervisores=("51900000901", "51900000902"),
        archivo_nombre=PREFIJO + "uno.xlsx",
        archivo_contenido=b"PK\x03\x04" + bytes(range(64)),
        filas=(
            FilaNueva(1, "51900000901", None, True, ("Ana", None)),
            FilaNueva(2, "51900000902", None, True, ("Ana", None)),
            FilaNueva(3, "51900000001", f"{1:018d}", False, ("Ana", None)),
        ),
        exclusiones=(
            ExclusionContacto(4, f"{4:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono"),
        ),
    )
    lote = repo.crear_lote(LoteNuevo(ModoCampana.GLOBAL, (campana,), ()))
    try:
        yield lote.campanas[0].id
    finally:
        with engine.begin() as cx:
            cx.execute(
                delete(WhatsmktCampana.__table__).where(WhatsmktCampana.nombre.like(PREFIJO + "%"))
            )
            cx.execute(text("DELETE FROM whatsmkt_lote WHERE id = :id"), {"id": lote.lote_id})
            cx.execute(
                delete(TextoGuardado.__table__).where(TextoGuardado.nombre.like(PREFIJO + "%"))
            )
            cx.execute(
                delete(DefinicionCargaGuardada.__table__).where(
                    DefinicionCargaGuardada.nombre_normalizado.startswith(
                        normalizar_nombre(PREFIJO)
                    )
                )
            )


# --- Criterio 6: la subida con columna igual, vacia o con el numero de contacto ---


@pytest.mark.parametrize(("columna", "contacto"), PASAN)
def test_la_subida_quita_la_columna_y_no_cambia_contacto(engine, en_a7d3, columna, contacto):
    _poner_whatsmkt(engine, en_a7d3[TABLA_WHATSMKT][0], columna)
    _poner_contacto(engine, contacto)
    contacto_antes = _contacto(engine)

    command.upgrade(_alembic(), _revision_nueva())

    assert "whatsapp_contacto" not in _columnas(engine, TABLA_WHATSMKT)
    assert _contacto(engine) == contacto_antes
    assert _version(engine) == _revision_nueva()


# --- Criterio 7: la subida con numeros distintos, o con `contacto` vacio o sin fila ---


@pytest.mark.parametrize(("columna", "contacto"), FALLAN)
def test_la_subida_falla_sin_mostrar_numeros_y_sin_cambiar_nada(engine, en_a7d3, columna, contacto):
    _poner_whatsmkt(engine, en_a7d3[TABLA_WHATSMKT][0], columna)
    _poner_contacto(engine, contacto)
    antes_whatsmkt = _filas(engine, TABLA_WHATSMKT)
    antes_contacto = _filas(engine, TABLA_CONTACTO)

    with pytest.raises(Exception) as error:  # noqa: B017
        command.upgrade(_alembic(), _revision_nueva())

    # P0001 es el RAISE de la regla; otro error (la columna no existe, por ejemplo) no vale.
    sqlstate, mensaje = _error_de_la_regla(error.value)
    assert sqlstate == "P0001"
    for numero in (NUMERO_WHATSMKT, NUMERO_CONTACTO):
        assert numero not in mensaje
    assert NUMERO.search(mensaje) is None
    assert re.search("whatsmkt", mensaje, re.IGNORECASE)
    assert re.search("datos de contacto", mensaje, re.IGNORECASE)
    assert _version(engine) == REVISION_ANTERIOR
    assert "whatsapp_contacto" in _columnas(engine, TABLA_WHATSMKT)
    assert _filas(engine, TABLA_WHATSMKT) == antes_whatsmkt
    assert _filas(engine, TABLA_CONTACTO) == antes_contacto


# --- Criterio 8: el SQL de la subida con --sql, contra la base ---


@pytest.mark.parametrize(("columna", "contacto"), PASAN)
def test_el_sql_de_la_subida_contra_la_base_sigue_la_regla_de_la_subida(
    engine, en_a7d3, columna, contacto
):
    _poner_whatsmkt(engine, en_a7d3[TABLA_WHATSMKT][0], columna)
    _poner_contacto(engine, contacto)
    contacto_antes = _contacto(engine)

    columnas, contacto_despues = _subir_sin_confirmar(
        engine, _sql_de_la_subida(), _comprobar_tras_subir
    )

    assert "whatsapp_contacto" not in columnas
    assert contacto_despues == contacto_antes
    assert _version(engine) == REVISION_ANTERIOR


@pytest.mark.parametrize(("columna", "contacto"), FALLAN)
def test_el_sql_de_la_subida_contra_la_base_falla_sin_numeros(engine, en_a7d3, columna, contacto):
    _poner_whatsmkt(engine, en_a7d3[TABLA_WHATSMKT][0], columna)
    _poner_contacto(engine, contacto)
    antes_whatsmkt = _filas(engine, TABLA_WHATSMKT)

    with pytest.raises(Exception) as error:  # noqa: B017
        _subir_sin_confirmar(engine, _sql_de_la_subida())

    sqlstate, mensaje = _error_de_la_regla(error.value)
    assert sqlstate == "P0001"
    for numero in (NUMERO_WHATSMKT, NUMERO_CONTACTO):
        assert numero not in mensaje
    assert NUMERO.search(mensaje) is None
    assert re.search("whatsmkt", mensaje, re.IGNORECASE)
    assert re.search("datos de contacto", mensaje, re.IGNORECASE)
    assert _version(engine) == REVISION_ANTERIOR
    assert _filas(engine, TABLA_WHATSMKT) == antes_whatsmkt


# --- Criterio 9: la baja por nombre, el CHECK, y subir, bajar y subir de nuevo ---


@pytest.mark.parametrize(
    "contacto",
    [
        pytest.param(NUMERO_CONTACTO, id="con_numero_de_contacto"),
        pytest.param(None, id="contacto_sin_numero"),
    ],
)
def test_la_baja_por_nombre_recrea_la_columna_con_su_check(engine, contacto_en_head, contacto):
    cfg = _alembic()
    _poner_contacto(engine, contacto)
    # La baja copia el número de `contacto` a la columna recreada: supone una sola fila.
    filas_de_configuracion = _filas(engine, TABLA_WHATSMKT)
    assert len(filas_de_configuracion) == 1, (
        f"la prueba supone una fila en {TABLA_WHATSMKT} y hay {len(filas_de_configuracion)}; "
        "sin ella no hay valor que la baja copie a whatsapp_contacto"
    )

    command.downgrade(cfg, REVISION_ANTERIOR)

    assert _version(engine) == REVISION_ANTERIOR
    assert "whatsapp_contacto" in _columnas(engine, TABLA_WHATSMKT)
    assert [f["whatsapp_contacto"] for f in _filas(engine, TABLA_WHATSMKT)] == [contacto]
    with pytest.raises(DBAPIError) as error:
        with engine.begin() as cx:
            cx.execute(text(f"UPDATE {TABLA_WHATSMKT} SET whatsapp_contacto = '800000000'"))
    assert CK_WHATSAPP in str(error.value)

    command.upgrade(cfg, _revision_nueva())

    assert _version(engine) == _revision_nueva()
    assert "whatsapp_contacto" not in _columnas(engine, TABLA_WHATSMKT)


def test_subir_bajar_a_a7d3_y_subir_otra_vez_deja_el_esquema_igual(engine, en_a7d3) -> None:
    cfg = _alembic()
    esquema_antes = _esquema(engine)
    command.upgrade(cfg, _revision_nueva())
    esquema_subido = _esquema(engine)

    command.downgrade(cfg, REVISION_ANTERIOR)
    assert _version(engine) == REVISION_ANTERIOR
    assert _esquema(engine) == esquema_antes

    command.upgrade(cfg, _revision_nueva())
    assert _esquema(engine) == esquema_subido
    assert _version(engine) == _cabeza(), "termina en head"


# --- Criterio 10: la columna de la campana y sus valores no cambian ---


def test_la_columna_de_la_campana_y_sus_valores_no_cambian_al_subir_ni_al_bajar(
    engine, en_a7d3, campana_creada
) -> None:
    cfg = _alembic()
    _poner_whatsmkt(engine, en_a7d3[TABLA_WHATSMKT][0], NUMERO_CONTACTO)
    _poner_contacto(engine, NUMERO_CONTACTO)
    antes = _campanas(engine)
    assert (campana_creada, NUMERO_CAMPANA) in antes

    command.upgrade(cfg, _revision_nueva())
    assert _campanas(engine) == antes
    assert "whatsapp_contacto" in _columnas(engine, "whatsmkt_campana")

    command.downgrade(cfg, REVISION_ANTERIOR)
    assert _campanas(engine) == antes
    assert "whatsapp_contacto" in _columnas(engine, "whatsmkt_campana")


# --- Criterio 3: la campana conserva su numero, su mensaje y su ficha (repositorio real) ---


def test_una_campana_creada_conserva_su_numero_mensaje_y_ficha(
    engine, contacto_en_head, campana_creada
) -> None:
    consulta = ConsultaCampanasWhatsmktService(RepositorioCampanasWhatsmktPostgres(engine))
    contacto = RepositorioContactoPostgres(engine)
    contacto.guardar_whatsapp(NUMERO_CONTACTO)
    antes = consulta.detalle(campana_creada, PAGINA, PAGINA)
    assert antes.campana.whatsapp_contacto == NUMERO_CAMPANA
    assert antes.ficha.mensaje.endswith(f"{ENLACE}{NUMERO_CAMPANA}")

    contacto.guardar_whatsapp(OTRO)
    contacto.guardar_whatsapp(None)

    despues = consulta.detalle(campana_creada, PAGINA, PAGINA)
    assert despues == antes
    assert despues.campana.whatsapp_contacto == NUMERO_CAMPANA
