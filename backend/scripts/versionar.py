"""Corta una versión de auto_cusco: CHANGELOG y número de versión (docs/control-de-cambios.md).

Uso, desde la raíz del worktree: python backend/scripts/versionar.py X.Y.Z
Después: commit `chore(version): vX.Y.Z` y, cuando entre en main, `git tag -a vX.Y.Z`.
"""

import datetime
import re
import subprocess
import sys
from pathlib import Path

# (archivo, patrón con el número en el grupo 2, cuántas veces aparece)
NUMEROS = (
    ("backend/pyproject.toml", r'(?m)^(version = ")([^"]*)(")', 1),
    ("backend/uv.lock", r'(name = "auto-cusco-backend"\r?\nversion = ")([^"]*)(")', 1),
    ("backend/app/main.py", r'(version=")([^"]*)(",)', 1),
    ("contratos/openapi.json", r'("version": ")([^"]*)(")', 1),
    ("frontend/package.json", r'("version": ")([^"]*)(")', 1),
    # La raíz del lock y su paquete "": las dos primeras apariciones.
    ("frontend/package-lock.json", r'("version": ")([^"]*)(")', 2),
)

TITULOS = (
    ("feat", "Nuevo"),
    ("fix", "Corregido"),
    ("perf", "Rendimiento"),
    ("refactor", "Cambios internos"),
    ("docs", "Documentación"),
    ("test", "Pruebas"),
    ("revert", "Revertido"),
    ("chore", "Mantenimiento"),
    ("ci", "Mantenimiento"),
    ("build", "Mantenimiento"),
    ("style", "Mantenimiento"),
)

ENCABEZADO = "## v"


def numero(texto):
    """(X, Y, Z) de una versión semver sin prefijo."""
    if not re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", texto):
        raise ValueError(f"versión inválida: {texto} (se espera X.Y.Z)")
    return tuple(int(x) for x in texto.split("."))


def entrada(version, fecha, commits):
    """Texto del CHANGELOG para una versión; `commits` es [(hash, asunto)]."""
    grupos = {}
    for h, asunto in commits:
        tipo = re.match(r"^([a-z]+)", asunto)
        if asunto.startswith("chore(version):"):
            continue
        titulo = dict(TITULOS).get(tipo.group(1) if tipo else "", "Otros")
        grupos.setdefault(titulo, []).append(f"- {asunto} (`{h}`)")
    orden = list(dict.fromkeys(t for _, t in TITULOS)) + ["Otros"]
    partes = [f"## v{version} — {fecha}"]
    for titulo in orden:
        if titulo in grupos:
            partes.append(f"### {titulo}\n\n" + "\n".join(grupos[titulo]))
    return "\n\n".join(partes) + "\n"


def agregar_entrada(changelog, texto_entrada):
    """CHANGELOG con la entrada nueva antes de la primera versión."""
    fin = "\r\n" if "\r\n" in changelog else "\n"
    texto_entrada = texto_entrada.replace("\n", fin)
    pos = changelog.find(ENCABEZADO)
    if pos < 0:
        return changelog.rstrip() + fin + fin + texto_entrada
    return changelog[:pos] + texto_entrada + fin + changelog[pos:]


def subir_version(texto, patron, cuantas, version):
    """Texto con el número reemplazado; falla si el patrón no aparece las veces esperadas."""
    nuevo, hechas = re.subn(patron, rf"\g<1>{version}\g<3>", texto, count=cuantas)
    if hechas != cuantas:
        raise ValueError(f"se esperaban {cuantas} apariciones y hubo {hechas}")
    return nuevo


def _git(*args):
    return subprocess.run(["git", *args], capture_output=True, check=True).stdout.decode("utf-8")


def main(argv):
    if len(argv) != 1:
        sys.exit(__doc__)
    version = argv[0].removeprefix("v")
    raiz = Path(_git("rev-parse", "--show-toplevel").strip())
    pyproject = (raiz / "backend/pyproject.toml").read_text(encoding="utf-8")
    actual = re.search(r'(?m)^version = "([^"]*)"', pyproject).group(1)
    if numero(version) <= numero(actual):
        sys.exit(f"La versión nueva ({version}) tiene que ser mayor que la actual ({actual}).")
    anterior = _git("describe", "--tags", "--abbrev=0", "--match", "v*").strip()
    lineas = _git("log", "--no-merges", "--format=%h%x1f%s", f"{anterior}..HEAD").splitlines()
    commits = [tuple(x.split("\x1f", 1)) for x in lineas if x]
    for archivo, patron, cuantas in NUMEROS:
        ruta = raiz / archivo
        texto = ruta.read_bytes().decode("utf-8")
        ruta.write_bytes(subir_version(texto, patron, cuantas, version).encode("utf-8"))
    fecha = datetime.date.today().isoformat()
    changelog = raiz / "CHANGELOG.md"
    texto = changelog.read_bytes().decode("utf-8")
    changelog.write_bytes(agregar_entrada(texto, entrada(version, fecha, commits)).encode("utf-8"))
    print(f"v{version}: {len(commits)} commits desde {anterior}. Revisa CHANGELOG.md y commitea:")
    print(f"  chore(version): v{version}")
    print(f'Cuando entre en main: git tag -a v{version} -m "auto_cusco v{version}"')


if __name__ == "__main__":
    main(sys.argv[1:])
