"""Criterios 8 y 9 de T-WM-B17, y la forma de la migracion del criterio 9: la que quita
`whatsapp_contacto` de WhatsMKT, sin base.

Lo que se prueba sin tocar la base: el arbol de Alembic (una sola cabeza, y la nueva cuelga de
`a7d3e1c8f025`), el SQL de la subida con `--sql` (comprueba antes de quitar la columna y no trae
ningun numero) y el SQL de la baja (vuelve a crear la columna con su CHECK, la llena desde
`contacto` antes de poner el CHECK, y no borra `contacto`). Las pruebas que suben y bajan de verdad
estan en `test_whatsmkt_contacto_postgres_aceptacion.py`.

La revision nueva no tiene id fijo en estas pruebas: se busca por su `down_revision`, que es
`a7d3e1c8f025`, y por el nombre del archivo. Asi no se supone el id que elija el dev.
"""

import io
import re
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "a7d3e1c8f025"
SUFIJO_ARCHIVO = "_whatsmkt_sin_whatsapp_de_contacto.py"
CK_WHATSAPP = "ck_whatsmkt_configuracion_whatsapp_valido"

# La misma regla que `test_datos_sinteticos.py`: un numero de 9 digitos que empieza en 9.
NUMERO = re.compile(r"(?<![0-9])(?:\+?51)?(9[0-9]{8})(?![0-9])")


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _revision_nueva():
    """La unica revision que cuelga de `a7d3e1c8f025`, y que se llama como debe."""
    directorio = ScriptDirectory.from_config(_alembic())
    hijas = [r for r in directorio.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    assert len(hijas) == 1, f"debe colgar de {REVISION_ANTERIOR} una revision, hay {len(hijas)}"
    (revision,) = hijas
    assert Path(revision.path).name.endswith(SUFIJO_ARCHIVO)
    return revision


def _sql_de_la_subida() -> str:
    """El SQL que `upgrade --sql` escribe para subir de `a7d3e1c8f025` a la revision nueva."""
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{_revision_nueva().revision}", sql=True)
    return configuracion.output_buffer.getvalue()


def _sql_de_la_baja() -> str:
    """El SQL que `downgrade --sql` escribe para bajar de la revision nueva a `a7d3e1c8f025`."""
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    command.downgrade(configuracion, f"{_revision_nueva().revision}:{REVISION_ANTERIOR}", sql=True)
    return configuracion.output_buffer.getvalue()


# --- El arbol ---


def test_la_migracion_cuelga_de_a7d3_y_hay_una_sola_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_alembic())
    revision = _revision_nueva()

    # No se supone que la nueva sea la cabeza: hay una, y la nueva esta en su cadena.
    (cabeza,) = directorio.get_heads()
    cadena = {r.revision for r in directorio.iterate_revisions(cabeza, "base")}
    assert revision.revision in cadena
    assert revision.down_revision == REVISION_ANTERIOR


def test_la_migracion_es_autocontenida() -> None:
    texto = Path(_revision_nueva().path).read_text(encoding="utf-8")

    assert not re.search(r"^\s*(from|import)\s+app\b", texto, re.MULTILINE)


# --- La subida, con --sql: la regla sin conexion ---


def test_la_subida_comprueba_antes_de_quitar_la_columna() -> None:
    sql = _sql_de_la_subida()

    bloque = re.search(r"DO\s+\$\$", sql, re.IGNORECASE)
    error = re.search(r"RAISE\s+EXCEPTION", sql, re.IGNORECASE)
    quitar = re.search(r"DROP\s+COLUMN\s+whatsapp_contacto", sql, re.IGNORECASE)
    assert bloque is not None
    assert error is not None
    assert quitar is not None
    assert error.start() < quitar.start()
    assert not re.search(r"DROP\s", sql[: error.start()], re.IGNORECASE)


def test_la_comprobacion_mira_el_numero_de_contacto_antes_de_quitar_la_columna() -> None:
    sql = _sql_de_la_subida()
    antes_de_quitar = sql[: re.search(r"DROP\s+COLUMN", sql, re.IGNORECASE).start()]

    assert re.search(r"FROM\s+contacto", antes_de_quitar, re.IGNORECASE)
    assert re.search(r"whatsmkt_configuracion", antes_de_quitar, re.IGNORECASE)


def test_la_subida_no_trae_ningun_numero() -> None:
    sql = _sql_de_la_subida()

    assert NUMERO.search(sql) is None


def test_el_mensaje_de_la_subida_nombra_whatsmkt_y_datos_de_contacto() -> None:
    sql = _sql_de_la_subida()

    assert re.search(r"whatsmkt", sql, re.IGNORECASE)
    assert re.search(r"datos de contacto", sql, re.IGNORECASE)


def test_la_subida_no_toca_la_columna_de_la_campana() -> None:
    # Criterio 10: `whatsmkt_campana.whatsapp_contacto` no entra en la migracion, ni subiendo ni
    # bajando.
    assert not re.search(r"whatsmkt_campana\b", _sql_de_la_subida())
    assert not re.search(r"whatsmkt_campana\b", _sql_de_la_baja())


# --- La baja: recrea la columna, la llena desde `contacto` y pone el CHECK despues ---


def test_la_baja_vuelve_a_crear_la_columna_con_su_check() -> None:
    sql = _sql_de_la_baja()

    assert re.search(r"ADD\s+COLUMN\s+whatsapp_contacto\s+VARCHAR\(9\)", sql, re.IGNORECASE)
    # El CHECK de RF-02 (9 digitos que empiezan con 9), no uno mas flojo.
    assert CK_WHATSAPP in sql
    assert "~ '^9[0-9]{8}$'" in sql


def test_la_baja_llena_la_columna_desde_contacto_antes_de_poner_el_check() -> None:
    sql = _sql_de_la_baja()

    llenar = re.search(
        r"UPDATE\s+whatsmkt_configuracion\s+SET\s+whatsapp_contacto\s*=.*FROM\s+contacto",
        sql,
        re.IGNORECASE | re.DOTALL,
    )
    check = re.search(rf"ADD\s+CONSTRAINT\s+{CK_WHATSAPP}", sql, re.IGNORECASE)
    assert llenar is not None
    assert check is not None
    assert llenar.start() < check.start()


def test_la_baja_no_borra_contacto() -> None:
    # `contacto` la crea la migracion de T-HI-B11: esta solo deshace su propio cambio.
    assert not re.search(r"DROP\s+TABLE\s+contacto", _sql_de_la_baja(), re.IGNORECASE)
