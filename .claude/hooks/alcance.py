"""Hook PreToolUse (Edit|Write|NotebookEdit): cada subagente de rol escribe solo en su alcance.

Claude Code le pasa por stdin el JSON de la llamada. `agent_type` trae el nombre del subagente y
falta en la sesión principal. Los agentes que no son de rol (leader_designer, general-purpose,
Explore...) no se limitan. Escribir por Bash no pasa por aquí: lo cubre la revisión de archivos
del leader antes del commit.
"""

import json
import os
import sys
from fnmatch import fnmatchcase

ROLES = ("audit_", "dev_backend_", "dev_frontend_", "coordinator_")

PERMITIDO = {
    "audit_": ("backend/tests/*", "frontend/tests/*", "frontend/e2e/*", "evidencias/indice.md"),
    "dev_backend_": ("backend/*", "contratos/*", "frontend/src/i18n/*", "docs/*"),
    "dev_frontend_": ("frontend/*", "evidencias/indice.md", "docs/*"),
    "coordinator_": ("docs/*", "evidencias/indice.md"),
}

# De otros dueños: configuración y reglas de agentes (leader_architec), interfaz (leader_designer).
PROHIBIDO_COMUN = (
    ".claude/*",
    "agents.md",
    "claude.md",
    "*/agents.md",
    "docs/agents/*",
    "docs/*-interfaz.md",
    "docs/interfaz-comun.md",
)


def rol_de(agente):
    """Prefijo de rol y módulo del agente, o None si no es un agente de rol."""
    nombre = (agente or "").rsplit(":", 1)[-1].lower()
    for prefijo in ROLES:
        if nombre.startswith(prefijo) and len(nombre) > len(prefijo):
            return prefijo, nombre[len(prefijo) :], nombre
    return None


def decidir(agente, ruta, en_principal, en_copia_mutacion):
    """Motivo del rechazo, o None si se permite. `ruta` es relativa a la raíz, con `/`."""
    rol = rol_de(agente)
    if rol is None:
        return None
    prefijo, modulo, nombre = rol
    ruta = ruta.lower()
    if fnmatchcase(ruta, f".claude/agent-memory/{nombre}/*"):
        return None
    if en_principal:
        return (
            f"{nombre} no escribe en el árbol principal ({ruta}): "
            "trabaja en el worktree del corte. "
            f"Ahí solo va tu memoria, en .claude/agent-memory/{nombre}/."
        )
    if prefijo == "audit_" and en_copia_mutacion:
        return None
    if prefijo == "coordinator_" and ruta == "docs/agents/_registry.md":
        return None
    # Los cortes y tableros son del coordinator de cada módulo: nadie más cambia sus criterios.
    ajeno = fnmatchcase(ruta, "docs/modulos/*") and not (
        prefijo == "coordinator_" and fnmatchcase(ruta, f"docs/modulos/{modulo}/*")
    )
    if ajeno or any(fnmatchcase(ruta, p) for p in PROHIBIDO_COMUN):
        return _rechazo(nombre, ruta, prefijo)
    if any(fnmatchcase(ruta, p) for p in PERMITIDO[prefijo]):
        return None
    return _rechazo(nombre, ruta, prefijo)


def _rechazo(nombre, ruta, prefijo):
    return (
        f"{ruta} está fuera del alcance de {nombre} "
        f"(puede escribir: {', '.join(PERMITIDO[prefijo])}; "
        "salvo .claude/, docs/agents/, las reglas de interfaz y los cortes de otro dueño). "
        "Si el corte necesita este cambio, pídelo en tu informe."
    )


def _normal(ruta):
    return os.path.normcase(os.path.abspath(ruta))


def ubicar(ruta_archivo, raiz_principal):
    """(ruta relativa, en_principal, en_copia_mutacion), o None si es de otro repo o de ninguno."""
    archivo = _normal(ruta_archivo)
    principal = _normal(raiz_principal)
    actual = os.path.dirname(archivo)
    while True:
        git = os.path.join(actual, ".git")
        if os.path.exists(git):
            break
        padre = os.path.dirname(actual)
        if padre == actual:
            return None
        actual = padre
    relativa = os.path.relpath(archivo, actual).replace("\\", "/")
    if actual == principal:
        return relativa, True, False
    if not os.path.isfile(git):
        return None
    with open(git, encoding="utf-8") as f:
        destino = f.read().strip().removeprefix("gitdir:").strip()
    if not _normal(destino).startswith(os.path.join(principal, ".git", "worktrees")):
        return None
    return relativa, False, os.path.basename(actual).endswith("_mut")


def main():
    llamada = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    agente = llamada.get("agent_type")
    if rol_de(agente) is None:
        return
    entrada = llamada.get("tool_input") or {}
    ruta = entrada.get("file_path") or entrada.get("notebook_path")
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    lugar = ubicar(ruta, raiz) if ruta else None
    if lugar is None:
        return
    motivo = decidir(agente, *lugar)
    if motivo:
        salida = {
            "hookSpecificOutput": {
                "hookEventName": "PreToolUse",
                "permissionDecision": "deny",
                "permissionDecisionReason": motivo,
            }
        }
        sys.stdout.write(json.dumps(salida))


if __name__ == "__main__":
    main()
