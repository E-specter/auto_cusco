"""La migracion del enviado por fila cargada, sin base (T-GES-B1).

Fija el arbol de revisiones, el DDL con `--sql` y que la copia congelada de la regla da lo mismo que
`conciliar().enviadas`. Las filas ya importadas (criterios 11 y 12) las corre el leader con base.
"""

import importlib.util
import io
import re
from pathlib import Path

import pytest
from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.core.entities.mowa_mes_campana import FilaCarga
from app.core.entities.mowa_mes_reporte import FilaReporte
from app.core.services.plataformas.mowa_mes.conciliacion import conciliar

BACKEND = Path(__file__).resolve().parents[1]
REVISION_ANTERIOR = "c5a9d2e7f418"
REVISION = "a7d3e1c8f025"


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


def _migracion():
    ruta = next((BACKEND / "migrations" / "versions").glob(f"{REVISION}_*.py"))
    especificacion = importlib.util.spec_from_file_location("migracion_enviado", ruta)
    modulo = importlib.util.module_from_spec(especificacion)
    especificacion.loader.exec_module(modulo)
    return ruta, modulo


def test_cuelga_de_la_anterior_es_la_unica_cabeza_y_no_importa_app() -> None:
    directorio = ScriptDirectory.from_config(_configuracion())
    ruta, _ = _migracion()

    assert directorio.get_revision(REVISION).down_revision == REVISION_ANTERIOR
    (cabeza,) = directorio.get_heads()
    assert REVISION in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}
    assert "from app" not in ruta.read_text(encoding="utf-8")
    assert "import app" not in ruta.read_text(encoding="utf-8")


def test_con_sql_la_subida_agrega_la_columna_nula_y_la_bajada_la_quita() -> None:
    assert "ADD COLUMN enviado BOOLEAN" in _sql(subir=True)
    assert "NOT NULL" not in _sql(subir=True)
    assert "DROP COLUMN enviado" in _sql(subir=False)


def _carga(numero: str, dni: str, mensaje: str, supervision: bool = False) -> FilaCarga:
    return FilaCarga(numero, mensaje, dni, supervision)


def _rep(mes_id: int, fila: int, numero: str, dni: str, mensaje: str, estado: str):
    return FilaReporte(fila, mes_id, numero, mensaje, "14/09/26", dni, estado, "L", "u")


A = ("900000101", "11111111", "Tu cuota vencio")
B = ("900000102", "22222222", "Acercate, Mas INFO")
CASOS = {
    "sin_reporte": ([A, B], []),
    "tildes_espacios_y_mayusculas": (
        [A, B],
        [("900000101", " 11111111", " Tu cuota venció ", " ENVIADO "), (*B, "enviado")],
    ),
    "idénticas_con_un_envio": ([A, A], [(*A, "enviado")]),
    "idénticas_fallido_y_enviado": ([A, A, B], [(*A, "fallido"), (*A, "enviado")]),
    "varios_ids_y_sobrantes": (
        [B, A, ("900000103", "33333333", "otro")],
        [(*A, "enviado"), ("900000999", "99999999", "sobra", "enviado"), (*B, "pendiente")],
    ),
}


@pytest.mark.parametrize("caso", CASOS)
def test_la_copia_congelada_da_lo_mismo_que_conciliar(caso: str) -> None:
    _, migracion = _migracion()
    cargadas, reporte = CASOS[caso]
    # Los dos ids de MES alternan, para fijar el orden (mes_id, fila) que usa el repositorio.
    filas = [_rep(990000001 + i % 2, i + 1, *r) for i, r in enumerate(reporte)]
    filas.sort(key=lambda f: (f.mes_id, f.fila))

    esperado = conciliar([_carga(*c) for c in cargadas], filas).enviadas
    congelado = migracion.filas_enviadas(
        cargadas, [(f.celular, f.dni, f.mensaje, f.estado) for f in filas]
    )

    assert tuple(congelado) == esperado
