"""Criterio 10 de T-MM-B19: la migracion que quita `whatsapp_contacto` de MOWA MES, sin base.

Lo que se prueba sin tocar la base: el arbol de Alembic (una sola cabeza, colgada de
`b6e1c9d3a847`), el SQL de la subida con `--sql` (comprueba antes de quitar la columna y no trae
ningun numero) y el SQL de la baja (vuelve a crear la columna con su CHECK y la llena desde
`contacto`). Las pruebas que suben y bajan de verdad estan en
`test_mowa_mes_contacto_postgres_aceptacion.py`.

La revision nueva no tiene id fijo en estas pruebas: se busca por su `down_revision`, que es
`b6e1c9d3a847`, y por el nombre del archivo. Asi no se supone el id que elija el dev.
"""

import io
import re
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "b6e1c9d3a847"
SUFIJO_ARCHIVO = "_mowa_mes_sin_whatsapp_de_contacto.py"

# La misma regla que `test_datos_sinteticos.py`: un numero de 9 digitos que empieza en 9.
NUMERO = re.compile(r"(?<![0-9])(?:\+?51)?(9[0-9]{8})(?![0-9])")


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _revision_nueva():
    """La unica revision que cuelga de `b6e1c9d3a847`, y que se llama como debe."""
    directorio = ScriptDirectory.from_config(_alembic())
    hijas = [r for r in directorio.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    assert len(hijas) == 1, f"debe colgar de {REVISION_ANTERIOR} una revision, hay {len(hijas)}"
    (revision,) = hijas
    assert Path(revision.path).name.endswith(SUFIJO_ARCHIVO)
    return revision


def _sql_de_la_subida() -> str:
    """El SQL que `upgrade --sql` escribe para subir de `b6e1c9d3a847` a la revision nueva."""
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{_revision_nueva().revision}", sql=True)
    return configuracion.output_buffer.getvalue()


def _sql_de_la_baja() -> str:
    """El SQL que `downgrade --sql` escribe para bajar de la revision nueva a `b6e1c9d3a847`."""
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    command.downgrade(configuracion, f"{_revision_nueva().revision}:{REVISION_ANTERIOR}", sql=True)
    return configuracion.output_buffer.getvalue()


# --- El arbol ---


def test_la_migracion_cuelga_de_b6e1_y_hay_una_sola_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_alembic())
    revision = _revision_nueva()

    assert revision.down_revision == REVISION_ANTERIOR
    # Una sola cabeza, y esta migracion en su cadena: una migracion posterior no la rompe.
    (cabeza,) = directorio.get_heads()
    assert revision.revision in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}


def test_la_migracion_es_autocontenida() -> None:
    texto = Path(_revision_nueva().path).read_text(encoding="utf-8")

    assert not re.search(r"^\s*(from|import)\s+app\b", texto, re.MULTILINE)


# --- La subida ---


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


def test_la_subida_no_trae_ningun_numero() -> None:
    sql = _sql_de_la_subida()

    assert NUMERO.search(sql) is None


def test_el_mensaje_de_la_subida_nombra_mowa_mes_y_datos_de_contacto() -> None:
    sql = _sql_de_la_subida()

    assert re.search(r"mowa.?mes", sql, re.IGNORECASE)
    assert re.search(r"datos de contacto", sql, re.IGNORECASE)


# --- La baja ---


def test_la_baja_vuelve_a_crear_la_columna_con_su_check_y_la_llena_desde_contacto() -> None:
    sql = _sql_de_la_baja()

    assert re.search(r"ADD\s+COLUMN\s+whatsapp_contacto\s+VARCHAR\(9\)", sql, re.IGNORECASE)
    # El CHECK de b6e1, el de 9 digitos que empiezan con 9 (RF-02), no uno mas flojo.
    assert "ck_mowa_mes_configuracion_whatsapp_valido" in sql
    assert "~ '^9[0-9]{8}$'" in sql
    # El UPDATE que la llena desde `contacto`; "contacto" suelto no basta (sale en otros sitios).
    assert re.search(
        r"UPDATE\s+mowa_mes_configuracion\s+SET\s+whatsapp_contacto\s*=.*FROM\s+contacto",
        sql,
        re.IGNORECASE | re.DOTALL,
    )


def test_la_baja_no_borra_contacto() -> None:
    # Quitar `contacto` es de la migracion de b6e1: esta solo deshace su propio cambio.
    sql = _sql_de_la_baja()

    assert not re.search(r"DROP\s+TABLE\s+contacto", sql, re.IGNORECASE)
