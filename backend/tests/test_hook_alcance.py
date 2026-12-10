"""El hook .claude/hooks/alcance.py deja a cada subagente de rol escribir solo en lo suyo."""

import importlib.util
import json
import subprocess
import sys
from pathlib import Path

import pytest

_SCRIPT = Path(__file__).resolve().parents[2] / ".claude" / "hooks" / "alcance.py"
_spec = importlib.util.spec_from_file_location("alcance", _SCRIPT)
alcance = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(alcance)


@pytest.mark.parametrize(
    ("agente", "ruta"),
    [
        (None, "backend/app/main.py"),
        ("leader_designer", "docs/whatsmkt-interfaz.md"),
        ("general-purpose", "backend/app/main.py"),
        ("audit_whatsmkt", "backend/tests/test_x_aceptacion.py"),
        ("audit_whatsmkt", "frontend/e2e/whatsmkt-x.spec.ts"),
        ("audit_whatsmkt", "frontend/tests/nucleo/x.test.ts"),
        ("audit_whatsmkt", "evidencias/INDICE.md"),
        ("dev_backend_herramientas", "backend/app/main.py"),
        ("dev_backend_herramientas", "contratos/openapi.json"),
        ("dev_backend_herramientas", "frontend/src/i18n/es.json"),
        ("dev_backend_herramientas", "docs/versionado-sabanas.md"),
        ("dev_frontend_whatsmkt", "frontend/src/lib/whatsmkt.ts"),
        ("coordinator_whatsmkt", "docs/modulos/whatsmkt/cortes/T-WM-F9.md"),
        ("coordinator_whatsmkt", "docs/agents/_registry.md"),
        ("coordinator_mowa_mes", "evidencias/INDICE.md"),
    ],
)
def test_escritura_permitida_en_el_worktree_del_corte(agente, ruta):
    assert alcance.decidir(agente, ruta, False, False) is None


@pytest.mark.parametrize(
    ("agente", "ruta"),
    [
        ("audit_whatsmkt", "frontend/src/lib/whatsmkt.ts"),
        ("audit_herramientas", "backend/app/core/services/ingesta_sabana/servicio.py"),
        ("audit_herramientas", "backend/migrations/env.py"),
        ("audit_whatsmkt", "docs/modulos/whatsmkt/cortes/T-WM-F7.md"),
        ("coordinator_whatsmkt", "backend/app/main.py"),
        ("coordinator_whatsmkt", "docs/modulos/herramientas/tareas.md"),
        ("coordinator_whatsmkt", "docs/agents/tasks.md"),
        ("coordinator_whatsmkt", "docs/whatsmkt-interfaz.md"),
        ("dev_backend_whatsmkt", "frontend/src/pages/whatsmkt/campana.astro"),
        ("dev_backend_whatsmkt", "docs/modulos/whatsmkt/cortes/T-WM-F7.md"),
        ("dev_frontend_whatsmkt", "backend/app/main.py"),
        ("dev_frontend_whatsmkt", "docs/interfaz-comun.md"),
        ("dev_frontend_whatsmkt", ".claude/settings.json"),
        ("dev_frontend_whatsmkt", ".claude/hooks/alcance.py"),
        ("dev_backend_whatsmkt", ".claude/agent-memory/audit_whatsmkt/MEMORY.md"),
        ("dev_backend_whatsmkt", "AGENTS.md"),
        ("dev_frontend_whatsmkt", "frontend/AGENTS.md"),
    ],
)
def test_escritura_fuera_del_alcance_se_rechaza(agente, ruta):
    motivo = alcance.decidir(agente, ruta, False, False)
    assert motivo is not None
    assert ruta.lower() in motivo


def test_en_el_arbol_principal_un_rol_solo_escribe_su_memoria():
    assert (
        alcance.decidir(
            "audit_whatsmkt", ".claude/agent-memory/audit_whatsmkt/MEMORY.md", True, False
        )
        is None
    )
    assert alcance.decidir("audit_whatsmkt", "backend/tests/test_x.py", True, False) is not None
    assert (
        alcance.decidir("coordinator_whatsmkt", "docs/modulos/whatsmkt/tareas.md", True, False)
        is not None
    )


def test_el_audit_rompe_el_codigo_solo_en_su_copia_de_mutacion():
    assert alcance.decidir("audit_whatsmkt", "frontend/src/lib/whatsmkt.ts", False, True) is None
    assert alcance.decidir("dev_frontend_whatsmkt", "backend/app/main.py", False, True) is not None


def _correr_hook(llamada):
    hecho = subprocess.run(
        [sys.executable, "-I", str(_SCRIPT)],
        input=json.dumps(llamada).encode("utf-8"),
        capture_output=True,
        check=True,
    )
    return hecho.stdout.decode("utf-8")


def test_el_hook_responde_deny_en_el_formato_de_claude_code():
    llamada = {
        "agent_type": "audit_herramientas",
        "tool_name": "Edit",
        "tool_input": {"file_path": str(_SCRIPT.parents[2] / "backend" / "app" / "main.py")},
    }
    salida = json.loads(_correr_hook(llamada))["hookSpecificOutput"]
    assert salida["hookEventName"] == "PreToolUse"
    assert salida["permissionDecision"] == "deny"
    assert "audit_herramientas" in salida["permissionDecisionReason"]


def test_el_hook_no_responde_fuera_del_repo_ni_en_la_sesion_principal(tmp_path):
    fuera = {
        "agent_type": "audit_herramientas",
        "tool_input": {"file_path": str(tmp_path / "copia.py")},
    }
    principal = {
        "tool_input": {"file_path": str(_SCRIPT.parents[2] / "backend" / "app" / "main.py")}
    }
    assert _correr_hook(fuera) == ""
    assert _correr_hook(principal) == ""
