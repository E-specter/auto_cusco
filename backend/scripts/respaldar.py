"""Respalda la base de trabajo con pg_dump, fuera del repo (docs/setup.md, sección 6.2).

Uso, desde backend/:
    uv run python scripts/respaldar.py
    uv run python scripts/respaldar.py --destino D:/respaldos --pg-bin "C:/.../PostgreSQL/18/bin"

Deja <base>_<fecha>_<revisión de Alembic>.dump (formato custom) en ../../respaldos_auto_cusco y
comprueba con pg_restore --list que se puede leer. La base es la de DB_NAME (/.env o el entorno).
La contraseña va a pg_dump por PGPASSWORD: nunca en la línea de comandos ni en pantalla.
"""

import argparse
import os
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import create_engine, text  # noqa: E402

from app.core.config import get_settings  # noqa: E402

REPO = Path(__file__).resolve().parents[2]
DESTINO = REPO.parent / "respaldos_auto_cusco"


def archivo_libre(destino: Path, base: str, fecha: date, revision: str) -> Path:
    """El nombre del respaldo; si ese día ya hay uno con la misma revisión, _2, _3…"""
    raiz = f"{base}_{fecha:%Y-%m-%d}_{revision}"
    archivo, n = destino / f"{raiz}.dump", 1
    while archivo.exists():
        n += 1
        archivo = destino / f"{raiz}_{n}.dump"
    return archivo


def fuera_del_repo(destino: Path) -> bool:
    # El repo es público y el respaldo trae datos de cobranza.
    return not destino.resolve().is_relative_to(REPO)


def binario(nombre: str, pg_bin: str | None) -> str:
    if pg_bin:
        return str(Path(pg_bin) / nombre)
    if encontrado := shutil.which(nombre):
        return encontrado
    instalados = sorted(
        Path("C:/Program Files/PostgreSQL").glob(f"*/bin/{nombre}.exe"),
        key=lambda p: int(p.parts[-3]) if p.parts[-3].isdigit() else 0,
    )
    if not instalados:
        sys.exit(f"No encuentro {nombre}: pasa la carpeta bin de PostgreSQL con --pg-bin.")
    return str(instalados[-1])


def comando_dump(pg_dump: str, settings, archivo: Path) -> list[str]:
    return [
        pg_dump,
        *("-h", settings.db_host, "-p", str(settings.db_port), "-U", settings.db_user),
        *("-d", settings.db_name, "-Fc", "-f", str(archivo)),
    ]


def revision_actual(url: str) -> str:
    with create_engine(url).connect() as cx:
        if not cx.execute(text("SELECT to_regclass('alembic_version') IS NOT NULL")).scalar():
            return "sin_migrar"
        return cx.execute(text("SELECT version_num FROM alembic_version")).scalar()


def main() -> int:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    argumentos = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    argumentos.add_argument("--destino", type=Path, default=DESTINO)
    argumentos.add_argument("--pg-bin", help="carpeta bin de PostgreSQL, si no está en el PATH")
    opciones = argumentos.parse_args()

    if not fuera_del_repo(opciones.destino):
        sys.exit(f"{opciones.destino} está dentro del repo: el respaldo va fuera de él.")
    settings = get_settings()
    opciones.destino.mkdir(parents=True, exist_ok=True)
    revision = revision_actual(settings.database_url)
    archivo = archivo_libre(opciones.destino, settings.db_name, date.today(), revision)

    entorno = {**os.environ, "PGPASSWORD": settings.db_password}
    pg_dump = binario("pg_dump", opciones.pg_bin)
    hecho = subprocess.run(comando_dump(pg_dump, settings, archivo), env=entorno)
    if hecho.returncode:
        archivo.unlink(missing_ok=True)
        sys.exit(f"pg_dump falló (código {hecho.returncode}); no quedó respaldo.")

    lista = subprocess.run(
        [binario("pg_restore", opciones.pg_bin), "--list", str(archivo)],
        capture_output=True,
        text=True,
    )
    tablas = sum(" TABLE DATA " in linea for linea in lista.stdout.splitlines())
    if lista.returncode or not tablas:
        sys.exit(f"{archivo} no se puede leer con pg_restore: revísalo antes de confiar en él.")
    megas = archivo.stat().st_size / 1_000_000
    print(f"Respaldo de {settings.db_name} en la revisión {revision}: {archivo}")
    print(f"{megas:.1f} MB y {tablas} tablas; pg_restore lo lee completo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
