"""Hook PreToolUse: cada subagente de rol escribe y se comunica solo dentro de su módulo.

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

# Documentos de la raíz de docs/ que son de un módulo; los demás son de los leaders.
# El núcleo no tiene coordinator: sus documentos los lleva coordinator_herramientas mientras tanto.
DOCS_DE_MODULO = {
    "herramientas": (
        "docs/motor-texto-enriquecido.md",
        "docs/generacion-cargas.md",
        "docs/mapeador-encabezados.md",
        "docs/mapeo-campos.md",
        "docs/selecciones-guardadas.md",
        "docs/textos-guardados.md",
        "docs/sabana-schema.md",
        "docs/versionado-sabanas.md",
        "docs/consulta-cartera.md",
    ),
    "whatsmkt": ("docs/requerimientos-whatsmkt.md",),
    "mowa_mes": ("docs/mowa-mes.md", "docs/requerimientos-mowa-mes.md"),
}

# Las instrucciones para agentes son de leader_architec aunque estén dentro de backend/ o frontend/.
PROHIBIDO = ("agents.md", "*/agents.md", "claude.md", "*/claude.md")

# Agentes de solo lectura que cualquier rol puede lanzar.
SOLO_LECTURA = ("explore", "plan")


def rol_de(agente):
    """(prefijo de rol, módulo, nombre) del agente, o None si no es un agente de rol."""
    nombre = (agente or "").rsplit(":", 1)[-1].strip().lower()
    for prefijo in ROLES:
        if nombre.startswith(prefijo) and len(nombre) > len(prefijo):
            return prefijo, nombre[len(prefijo) :], nombre
    return None


def alcance_de(prefijo, modulo):
    """Rutas que puede escribir un rol en el worktree del corte."""
    tecnico = f"docs/modulos/{modulo}/tecnico/*"
    return {
        "audit_": ("backend/tests/*", "frontend/tests/*", "frontend/e2e/*", "evidencias/indice.md"),
        "dev_backend_": ("backend/*", "contratos/*", "frontend/src/i18n/*", tecnico),
        "dev_frontend_": ("frontend/*", "evidencias/indice.md", tecnico),
        "coordinator_": (
            f"docs/modulos/{modulo}/*",
            "docs/agents/_registry.md",
            "evidencias/indice.md",
            *DOCS_DE_MODULO.get(modulo, ()),
        ),
    }[prefijo]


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
    permitido = alcance_de(prefijo, modulo)
    if any(fnmatchcase(ruta, p) for p in PROHIBIDO) or not any(
        fnmatchcase(ruta, p) for p in permitido
    ):
        return (
            f"{ruta} está fuera del alcance de {nombre} (puede escribir: {', '.join(permitido)}). "
            "Si el corte necesita este cambio, pídelo en tu informe."
        )
    return None


def decidir_lanzamiento(agente, tipo):
    """Motivo del rechazo si un agente de rol lanza a un agente que no es de su módulo."""
    rol = rol_de(agente)
    if rol is None:
        return None
    prefijo, modulo, nombre = rol
    tipo = (tipo or "general-purpose").rsplit(":", 1)[-1].strip().lower()
    propios = (f"dev_backend_{modulo}", f"dev_frontend_{modulo}", f"audit_{modulo}")
    if tipo in SOLO_LECTURA or (prefijo == "coordinator_" and tipo in propios):
        return None
    return (
        f"{nombre} no lanza a {tipo}: solo a los agentes de su módulo ({', '.join(propios)}) "
        "o a uno de solo lectura (Explore, Plan). Otro módulo, leader_designer o cualquier otro "
        "agente se piden a leader_architec en tu informe."
    )


def decidir_mensaje(agente, destino):
    """Motivo del rechazo si un agente de rol le escribe a un agente de otro módulo."""
    rol = rol_de(agente)
    if rol is None:
        return None
    nombre = rol[2]
    destino = (destino or "").split(" [", 1)[0].strip().lower()
    otro = rol_de(destino)
    if destino.startswith("leader_designer") or (otro is not None and otro[1] != rol[1]):
        return (
            f"{nombre} no le escribe a {destino}: solo a los agentes de su módulo y al leader "
            "(main). Lo de otro módulo o de leader_designer va en tu informe."
        )
    return None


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


def motivo_de(llamada, raiz):
    """Motivo del rechazo de una llamada de herramienta, o None si se permite."""
    agente = llamada.get("agent_type")
    if rol_de(agente) is None:
        return None
    herramienta = llamada.get("tool_name")
    entrada = llamada.get("tool_input") or {}
    if herramienta in ("Agent", "Task"):
        return decidir_lanzamiento(agente, entrada.get("subagent_type"))
    if herramienta == "SendMessage":
        return decidir_mensaje(agente, entrada.get("to"))
    ruta = entrada.get("file_path") or entrada.get("notebook_path")
    lugar = ubicar(ruta, raiz) if ruta else None
    return decidir(agente, *lugar) if lugar else None


def main():
    llamada = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    raiz = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    motivo = motivo_de(llamada, raiz)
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
