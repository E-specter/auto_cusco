"""Candado de commits de auto_cusco (docs/control-de-cambios.md).

Uso:
  control_commit.py mensaje <archivo>   hook commit-msg: el mensaje del commit
  control_commit.py preparado           hook pre-commit: lo que entra al commit
  control_commit.py rango <base> <tope> CI: los commits y el diff de un PR o de un push
"""

import re
import subprocess
import sys
from fnmatch import fnmatchcase

TIPOS = "feat|fix|docs|refactor|test|chore|perf|ci|build|style|revert"
ASUNTO = re.compile(rf"^({TIPOS})\([a-z0-9_, -]+\)!?: \S")
TAREA = re.compile(r"\bT-[A-Z]+-[A-Z]*[0-9]+[a-z]?\b")
VERSION = re.compile(r"^chore\(version\): v[0-9]+\.[0-9]+\.[0-9]+$")
AGENTE = re.compile(
    r"^(leader_architec|leader_designer|dueño|(coordinator|dev_backend|dev_frontend|audit)_[a-z_]+)$"
)
TELEFONO = re.compile(r"(?<![0-9])(?:\+?51)?(9[0-9]{8})(?![0-9])")
SINTETICO = re.compile(r"^(900000|990000)[0-9]{3}$")

# Datos de cobranza, credenciales y capturas no entran al repo (AGENTS.md, «Reglas de datos»).
RUTAS_PROHIBIDAS = ("data/*", ".env", ".env.*", "*/.env", "*/.env.*", "evidencias/*")
RUTAS_PERMITIDAS = ("data/*/.gitkeep", ".env.example", "*/.env.example", "evidencias/INDICE.md")
# Archivos generados donde un número largo no es un teléfono.
SIN_REVISAR_TELEFONOS = ("*package-lock.json", "*uv.lock", "*.png", "*.jpg", "*.xlsx", "*.pdf")


def revisar_mensaje(texto):
    """Problemas del mensaje de un commit; lista vacía si cumple."""
    lineas = [x.rstrip() for x in texto.replace("\r\n", "\n").split("\n") if not x.startswith("#")]
    asunto = lineas[0].strip() if lineas else ""
    if asunto.startswith("Merge "):
        return []
    problemas = []
    if not ASUNTO.match(asunto):
        problemas.append(
            f"el asunto debe empezar con tipo(módulo): ({TIPOS.replace('|', ', ')}): «{asunto}»"
        )
    if not (TAREA.search(asunto) or VERSION.match(asunto)):
        problemas.append("el asunto debe nombrar su tarea, por ejemplo (T-WM-F7)")
    agentes = [x.split(":", 1)[1].strip() for x in lineas[1:] if x.startswith("Agente:")]
    if not agentes:
        problemas.append("falta el trailer «Agente: <quien escribió el trabajo>»")
    problemas += [f"«Agente: {a}» no es un agente conocido" for a in agentes if not AGENTE.match(a)]
    # Decisión del usuario (2026-12-11): commits solo en su nombre, sin firma de Claude.
    problemas += [
        f"sin líneas de Claude en el mensaje: «{x}»"
        for x in lineas[1:]
        if x.startswith("Claude-Session:")
        or (
            x.lower().startswith("co-authored-by:")
            and ("claude" in x.lower() or "anthropic" in x.lower())
        )
    ]
    return problemas


def revisar_rutas(archivos):
    """Problemas por archivos que nunca se commitean."""
    return [
        f"{a}: datos, credenciales o capturas no se commitean"
        for a in archivos
        if any(fnmatchcase(a, p) for p in RUTAS_PROHIBIDAS)
        and not any(fnmatchcase(a, p) for p in RUTAS_PERMITIDAS)
    ]


def revisar_telefonos(agregadas):
    """Problemas por teléfonos no sintéticos en líneas agregadas [(archivo, línea)]."""
    problemas = []
    for archivo, linea in agregadas:
        if any(fnmatchcase(archivo, p) for p in SIN_REVISAR_TELEFONOS):
            continue
        for numero in TELEFONO.findall(linea):
            if not SINTETICO.match(numero):
                oculto = numero[:1] + "*****" + numero[-3:]
                problemas.append(f"{archivo}: teléfono no sintético ({oculto}); usa 900000xxx")
    return problemas


def lineas_agregadas(diff):
    """[(archivo, línea)] de las líneas que agrega un `git diff -U0`."""
    archivo, agregadas = None, []
    for linea in diff.splitlines():
        if linea.startswith("+++ "):
            archivo = linea[6:] if linea.startswith("+++ b/") else None
        elif linea.startswith("+") and archivo:
            agregadas.append((archivo, linea[1:]))
    return agregadas


def _git(*args, ok=(0,)):
    hecho = subprocess.run(["git", *args], capture_output=True)
    if hecho.returncode not in ok:
        sys.exit(hecho.stderr.decode("utf-8", "replace"))
    return hecho.returncode, hecho.stdout.decode("utf-8", "replace")


def _revisar_diff(*rango, cached=False):
    """Espacios, rutas y teléfonos de un diff (el preparado o un rango de commits)."""
    opcion = ("--cached",) if cached else ()
    problemas = []
    codigo, espacios = _git("diff", *opcion, "--check", *rango, ok=(0, 2))
    if codigo:
        problemas.append("espacios sobrantes o conflictos sin resolver:\n" + espacios.strip())
    _, nombres = _git("diff", *opcion, "--name-only", "--diff-filter=ACMR", *rango)
    archivos = nombres.split()
    _, diff = _git("diff", *opcion, "-U0", "--no-color", "--no-ext-diff", *rango)
    return problemas + revisar_rutas(archivos) + revisar_telefonos(lineas_agregadas(diff)), archivos


def _ruff(archivos):
    """ruff format --check y ruff check sobre los .py del commit."""
    py = [a for a in archivos if a.endswith(".py")]
    if not py:
        return []
    try:
        import ruff  # noqa: F401
    except ImportError:
        print("candado: ruff no está instalado en este intérprete; no se revisó el formato.")
        return []
    # Lo del backend se revisa desde backend/, como el CI (ahí ruff sabe qué es de primera parte).
    grupos = (
        ("backend", [a.removeprefix("backend/") for a in py if a.startswith("backend/")], []),
        (
            ".",
            [a for a in py if not a.startswith("backend/")],
            ["--config", "backend/pyproject.toml"],
        ),
    )
    problemas = []
    for carpeta, rutas, config in grupos:
        for orden in (["format", "--check"], ["check"]):
            if not rutas:
                continue
            comando = [sys.executable, "-m", "ruff", *orden, *config, *rutas]
            hecho = subprocess.run(comando, capture_output=True, cwd=carpeta)
            if hecho.returncode:
                salida = (hecho.stdout + hecho.stderr).decode("utf-8", "replace").strip()
                problemas.append(f"ruff {orden[0]} falla:\n{salida}")
    return problemas


def main(argv):
    sys.stderr.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8")
    if len(argv) >= 2 and argv[0] == "mensaje":
        with open(argv[1], encoding="utf-8") as f:
            problemas = revisar_mensaje(f.read())
    elif argv == ["preparado"]:
        problemas, archivos = _revisar_diff(cached=True)
        problemas += _ruff(archivos)
    elif len(argv) == 3 and argv[0] == "rango":
        base, tope = argv[1], argv[2]
        if not base.strip("0"):  # primer push de una rama: solo el último commit
            base = f"{tope}~1"
        problemas, _ = _revisar_diff(f"{base}...{tope}")  # desde donde nació la rama
        _, hashes = _git("rev-list", "--no-merges", f"{base}..{tope}")
        for h in hashes.split():
            _, texto = _git("log", "-1", "--format=%B", h)
            problemas += [f"commit {h[:7]}: {p}" for p in revisar_mensaje(texto)]
    else:
        sys.exit(__doc__)
    for p in problemas:
        print(f"candado: {p}", file=sys.stderr)
    if problemas:
        print("candado: commit rechazado (docs/control-de-cambios.md).", file=sys.stderr)
    return 1 if problemas else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
