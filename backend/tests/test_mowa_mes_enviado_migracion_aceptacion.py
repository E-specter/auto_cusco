"""Criterios 9 y 10 de T-GES-B1, sin base: la migracion de `enviado` y su copia de la regla.

La migracion se busca por el sufijo de su archivo, no por su revision, y su `down_revision` se fija
en una sola constante. La copia congelada (`filas_enviadas`, en el propio archivo) se compara con
`conciliar().enviadas` sobre las mismas filas: casos generados con semilla fija y un caso escrito a
mano, para que no fallen las dos igual.
"""

import functools
import importlib.util
import io
import random
import re
import unicodedata
from pathlib import Path

from alembic import command
from alembic.config import Config
from alembic.script import ScriptDirectory

from app.core.entities.mowa_mes_campana import FilaCarga
from app.core.entities.mowa_mes_reporte import FilaReporte
from app.core.services.plataformas.mowa_mes.conciliacion import conciliar

BACKEND = Path(__file__).resolve().parents[1]
# Un solo sitio: si la fusion cambia la cabeza anterior, se cambia aqui.
REVISION_ANTERIOR = "c5a9d2e7f418"
SUFIJO_ARCHIVO = "_enviado_por_fila_cargada_de_mowa_mes.py"
MES_A, MES_B, MES_C = 990_000_001, 990_000_002, 990_000_003


def _alembic() -> Config:
    configuracion = Config(str(BACKEND / "alembic.ini"))
    configuracion.set_main_option("script_location", str(BACKEND / "migrations"))
    return configuracion


def _revision_nueva():
    """La unica revision que cuelga de `REVISION_ANTERIOR`, y que se llama como debe."""
    directorio = ScriptDirectory.from_config(_alembic())
    hijas = [r for r in directorio.walk_revisions() if r.down_revision == REVISION_ANTERIOR]
    assert len(hijas) == 1, f"debe colgar de {REVISION_ANTERIOR} una revision, hay {len(hijas)}"
    (revision,) = hijas
    assert Path(revision.path).name.endswith(SUFIJO_ARCHIVO)
    return revision


def _sql(subir: bool) -> str:
    """El SQL que `upgrade --sql` (o `downgrade --sql`) escribe entre la anterior y la nueva."""
    configuracion = _alembic()
    configuracion.output_buffer = io.StringIO()
    nueva = _revision_nueva().revision
    if subir:
        command.upgrade(configuracion, f"{REVISION_ANTERIOR}:{nueva}", sql=True)
    else:
        command.downgrade(configuracion, f"{nueva}:{REVISION_ANTERIOR}", sql=True)
    return configuracion.output_buffer.getvalue()


@functools.cache
def _migracion():
    """El modulo de la migracion, cargado desde su archivo (sin pasar por Alembic)."""
    ruta = Path(_revision_nueva().path)
    especificacion = importlib.util.spec_from_file_location("migracion_enviado", ruta)
    modulo = importlib.util.module_from_spec(especificacion)
    especificacion.loader.exec_module(modulo)
    return modulo


# --- Criterio 9: el arbol, la autocontencion y el SQL ---


def test_la_migracion_cuelga_de_la_anterior_y_hay_una_sola_cabeza() -> None:
    directorio = ScriptDirectory.from_config(_alembic())
    revision = _revision_nueva()

    assert revision.down_revision == REVISION_ANTERIOR
    # Una sola cabeza, y esta migracion en su cadena: una migracion posterior no la rompe.
    (cabeza,) = directorio.get_heads()
    assert revision.revision in {r.revision for r in directorio.iterate_revisions(cabeza, "base")}


def test_la_migracion_no_importa_nada_de_app() -> None:
    texto = Path(_revision_nueva().path).read_text(encoding="utf-8")

    assert not re.search(r"^\s*(from|import)\s+app\b", texto, re.MULTILINE)


def test_la_subida_agrega_la_columna_nula_y_no_toca_el_total() -> None:
    sql = _sql(subir=True)

    # Nula y sin valor por defecto: el `;` tiene que seguir al tipo.
    assert re.search(
        r"ALTER TABLE\s+mowa_mes_fila_cargada\s+ADD COLUMN\s+enviado\s+BOOLEAN\s*;",
        sql,
        re.IGNORECASE,
    )
    # Con `--sql` solo se emite el DDL: los datos necesitan conexion.
    assert "enviados_conciliados" not in sql


def test_la_baja_quita_la_columna() -> None:
    sql = _sql(subir=False)

    assert re.search(
        r"ALTER TABLE\s+mowa_mes_fila_cargada\s+DROP COLUMN\s+enviado\b", sql, re.IGNORECASE
    )


# --- Criterio 10: la copia congelada da lo mismo que conciliar().enviadas ---


def _como_fila_carga(cargada: FilaCarga) -> tuple[str, str, str]:
    return (cargada.numero, cargada.dni, cargada.mensaje)


def _como_reporte(fila: FilaReporte) -> tuple[str, str, str, str]:
    return (fila.celular, fila.dni, fila.mensaje, fila.estado)


def _comparar(cargadas: list[FilaCarga], reporte: list[FilaReporte]) -> tuple[list, list]:
    """La copia y `conciliar` sobre las mismas filas; el reporte va en el orden del repositorio."""
    reporte = sorted(reporte, key=lambda f: (f.mes_id, f.fila))
    copia = _migracion().filas_enviadas(
        [_como_fila_carga(c) for c in cargadas], [_como_reporte(f) for f in reporte]
    )
    return list(copia), list(conciliar(cargadas, reporte).enviadas)


def test_la_copia_escrita_a_mano_da_lo_mismo_que_conciliar() -> None:
    cargadas = [
        FilaCarga("900000101", "ZZPRUEBA te informa que tu cuota venció", "12345678"),
        FilaCarga("900000102", " ZZPRUEBA acércate, Más INFO", "87654321"),
        FilaCarga("900000101", "ZZPRUEBA te informa que tu cuota venció", "12345678"),
        FilaCarga("900000103", "ZZPRUEBA sin reporte", "11111111"),
    ]
    reporte = [
        FilaReporte(
            2,
            MES_A,
            "900000101",
            "ZZPRUEBA te informa que tu cuota vencio",
            "14/09/26",
            "12345678",
            "fallido",
            "Nro. LARGO",
            "u",
        ),
        FilaReporte(
            3,
            MES_A,
            "900000102",
            "ZZPRUEBA acercate, Mas INFO",
            "14/09/26",
            "87654321",
            " ENVIADO ",
            "Nro. LARGO",
            "u",
        ),
        FilaReporte(
            4,
            MES_B,
            "900000101",
            "ZZPRUEBA te informa que tu cuota vencio",
            "14/09/26",
            "12345678",
            "enviado ",
            "Nro. LARGO",
            "u",
        ),
        FilaReporte(
            5,
            MES_B,
            "900000199",
            "ZZPRUEBA de otra campana",
            "14/09/26",
            "99999999",
            "enviado",
            "Nro. LARGO",
            "u",
        ),
    ]
    # La primera carga 101 se queda con el fallido (primera fila del reporte); la segunda, con el
    # enviado de MES_B. El 102 es enviado con mayusculas y espacios; el 103 no tiene reporte.
    escrito_a_mano = [False, True, True, False]

    copia, esperado = _comparar(cargadas, reporte)

    assert esperado == escrito_a_mano
    assert copia == escrito_a_mano


NUMEROS = ("900000101", "900000102", "900000103", "900000199", " 900000101 ")
DNIS = ("12345678", "87654321", "00000000", " 12345678")
MENSAJES = (
    "ZZPRUEBA te informa que tu cuota venció",
    " ZZPRUEBA acércate, Más INFO ",
    "ZZPRUEBA Muñoz ÑANDÚ",
    "ZZPRUEBA sin tildes",
)
ESTADOS = ("enviado", "ENVIADO", " Enviado ", "fallido", "rechazado", "enviado ")
MESES = (MES_A, MES_B, MES_C)


def _como_mes(texto: str) -> str:
    """Lo que MES devuelve: sin tildes y sin espacios en los extremos (a veces)."""
    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFD", texto) if not unicodedata.combining(c)
    )
    return sin_tildes.strip()


def _caso_generado(azar: random.Random) -> tuple[list[FilaCarga], list[FilaReporte]]:
    cargadas = [
        FilaCarga(
            azar.choice(NUMEROS), azar.choice(MENSAJES), azar.choice(DNIS), azar.random() < 0.2
        )
        for _ in range(azar.randint(0, 8))
    ]
    reporte: list[FilaReporte] = []
    filas_por_mes: dict[int, int] = {}
    for _ in range(azar.randint(0, 10)):
        if cargadas and azar.random() < 0.6:
            origen = azar.choice(cargadas)
            celular, dni, mensaje = origen.numero, origen.dni, origen.mensaje
        else:
            celular, dni, mensaje = azar.choice(NUMEROS), azar.choice(DNIS), azar.choice(MENSAJES)
        if azar.random() < 0.5:
            mensaje = _como_mes(mensaje)
        mes = azar.choice(MESES)
        filas_por_mes[mes] = filas_por_mes.get(mes, 1) + 1
        reporte.append(
            FilaReporte(
                filas_por_mes[mes],
                mes,
                celular,
                mensaje,
                "14/09/26",
                dni,
                azar.choice(ESTADOS),
                "Nro. LARGO",
                "usuario_sintetico",
            )
        )
    return cargadas, reporte


def test_la_copia_da_lo_mismo_que_conciliar_en_casos_generados_con_semilla() -> None:
    azar = random.Random(20261216)
    resultados = [_comparar(*_caso_generado(azar)) for _ in range(500)]

    for indice, (copia, esperado) in enumerate(resultados):
        assert copia == esperado, f"caso generado {indice}"
    # Que los casos sirven: hay enviados y no enviados en las dos formas.
    assert any(True in esperado for _, esperado in resultados)
    assert any(False in esperado for _, esperado in resultados)
