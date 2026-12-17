"""La migracion que quita el WhatsApp de la configuracion de WhatsMKT, sin base (T-WM-B17, D-2).

Fija el arbol de revisiones, el SQL de la subida y de la bajada y el modelo. La subida y la bajada
reales contra PostgreSQL las corre el leader. Telefonos 900000xxx.
"""

import io
import re
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.adapters.persistence.modelos import WhatsmktCampana, WhatsmktConfiguracion

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "a7d3e1c8f025"
REVISION = "d4f8b1e6a273"
CHECK = "ck_whatsmkt_configuracion_whatsapp_valido"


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


def test_la_migracion_cuelga_de_la_de_enviado_y_esta_en_la_cadena_de_la_unica_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())

    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR
    (cabeza,) = directorio.get_heads()
    assert REVISION in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}


def test_la_subida_comprueba_antes_de_quitar_la_columna_y_no_trae_ningun_numero() -> None:
    subida = _sql(subir=True)

    assert "DO $$" in subida
    assert "FROM whatsmkt_configuracion" in subida
    assert "whatsapp_contacto IS DISTINCT FROM (SELECT whatsapp_contacto FROM contacto)" in subida
    assert subida.index("RAISE EXCEPTION") < subida.index("DROP COLUMN whatsapp_contacto")
    assert subida.count("DROP COLUMN") == 1
    assert not re.search(r"9[0-9]{8}", subida)
    mensaje = re.search(r"RAISE EXCEPTION '([^']*)'", subida).group(1)
    assert "WhatsMKT" in mensaje and "Datos de contacto" in mensaje
    assert "%" not in mensaje and ":" not in mensaje


def test_la_bajada_vuelve_a_crear_la_columna_con_su_check_y_la_llena_con_el_compartido() -> None:
    bajada = _sql(subir=False)

    assert "ADD COLUMN whatsapp_contacto VARCHAR(9)" in bajada
    assert (
        "UPDATE whatsmkt_configuracion SET whatsapp_contacto = "
        "(SELECT whatsapp_contacto FROM contacto)"
    ) in bajada
    assert f"ADD CONSTRAINT {CHECK} CHECK" in bajada
    assert "whatsapp_contacto ~ '^9[0-9]{8}$'" in bajada
    assert bajada.index("ADD COLUMN") < bajada.index("UPDATE") < bajada.index("ADD CONSTRAINT")


def test_ni_la_subida_ni_la_bajada_tocan_la_columna_de_la_campana() -> None:
    assert "whatsmkt_campana" not in _sql(subir=True)
    assert "whatsmkt_campana" not in _sql(subir=False)


def test_el_modelo_ya_no_tiene_la_columna_ni_su_check_y_la_campana_si() -> None:
    tabla = WhatsmktConfiguracion.__table__

    assert "whatsapp_contacto" not in tabla.c
    assert not any("whatsapp" in str(getattr(c, "sqltext", "")) for c in tabla.constraints)
    assert "whatsapp_contacto" in WhatsmktCampana.__table__.c
