"""La migracion que quita el WhatsApp de la configuracion de MOWA MES, sin base (T-MM-B19, D-2).

Fija el arbol de revisiones, el SQL de la subida y de la bajada y el modelo. La subida y la bajada
reales contra PostgreSQL (criterios 11 a 13) las corre el leader. Telefonos 900000xxx.
"""

import io
import re
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.adapters.persistence.modelos import MowaMesConfiguracion

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "b6e1c9d3a847"
REVISION = "c5a9d2e7f418"
CHECK = "ck_mowa_mes_configuracion_whatsapp_valido"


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
    return re.sub(r"\s+", " ", configuracion.output_buffer.getvalue())


def test_la_migracion_cuelga_de_la_del_contacto_y_es_la_unica_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())

    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR
    # Una sola cabeza, y esta migracion en su cadena: una migracion posterior no la rompe.
    (cabeza,) = directorio.get_heads()
    assert REVISION in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}


def test_la_subida_comprueba_antes_de_quitar_la_columna_y_no_trae_ningun_numero() -> None:
    subida = _sql(subir=True)

    comprobacion = subida.index("RAISE EXCEPTION")
    assert "DO $$" in subida
    assert "whatsapp_contacto IS DISTINCT FROM (SELECT whatsapp_contacto FROM contacto)" in subida
    assert comprobacion < subida.index("DROP COLUMN whatsapp_contacto")
    assert subida.count("DROP COLUMN") == 1
    assert not re.search(r"9[0-9]{8}", subida)
    mensaje = re.search(r"RAISE EXCEPTION '([^']*)'", subida).group(1)
    assert "MOWA MES" in mensaje and "Datos de contacto" in mensaje
    assert "%" not in mensaje


def test_la_bajada_vuelve_a_crear_la_columna_con_su_check_y_la_llena_con_el_compartido() -> None:
    bajada = _sql(subir=False)

    assert "ADD COLUMN whatsapp_contacto VARCHAR(9)" in bajada
    assert (
        "UPDATE mowa_mes_configuracion SET whatsapp_contacto = "
        "(SELECT whatsapp_contacto FROM contacto)"
    ) in bajada
    assert f"ADD CONSTRAINT {CHECK} CHECK" in bajada
    assert "whatsapp_contacto ~ '^9[0-9]{8}$'" in bajada
    assert bajada.index("ADD COLUMN") < bajada.index("UPDATE") < bajada.index("ADD CONSTRAINT")


def test_el_modelo_ya_no_tiene_la_columna_ni_su_check() -> None:
    tabla = MowaMesConfiguracion.__table__

    assert "whatsapp_contacto" not in tabla.c
    assert not any("whatsapp" in str(getattr(c, "sqltext", "")) for c in tabla.constraints)
