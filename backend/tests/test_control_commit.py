"""El candado de commits (scripts/control_commit.py) y el corte de versiones (versionar.py)."""

import subprocess
import sys
from pathlib import Path

import pytest

from scripts import control_commit, versionar

_BIEN = (
    "fix(whatsmkt): el texto del error de foto con sus medidas (T-WM-F7)\n\nCuerpo.\n\n"
    "Agente: dev_frontend_whatsmkt\nAgente: audit_whatsmkt\n"
)


def test_un_mensaje_completo_pasa():
    assert control_commit.revisar_mensaje(_BIEN) == []


@pytest.mark.parametrize(
    "linea",
    [
        "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>",
        "co-authored-by: Alguien <noreply@anthropic.com>",
        "Claude-Session: https://claude.ai/code/session_x",
    ],
)
def test_las_lineas_de_claude_no_entran(linea):
    problemas = control_commit.revisar_mensaje(_BIEN + linea + "\n")
    assert problemas == [f"sin líneas de Claude en el mensaje: «{linea}»"]


def test_un_coautor_humano_si_entra():
    assert control_commit.revisar_mensaje(_BIEN + "Co-Authored-By: Ana <ana@example.com>\n") == []


@pytest.mark.parametrize(
    "texto",
    [
        "Merge pull request #12 from E-specter/fix-wm-f7\n",
        "chore(version): v0.2.0\n\nAgente: leader_architec\n",
        "# comentario de git\n" + _BIEN,
    ],
)
def test_merges_versiones_y_comentarios(texto):
    assert control_commit.revisar_mensaje(texto) == []


@pytest.mark.parametrize(
    ("texto", "falta"),
    [
        ("arreglo la foto (T-WM-F7)\n\nAgente: leader_architec\n", "tipo(módulo)"),
        ("fix: la foto (T-WM-F7)\n\nAgente: leader_architec\n", "tipo(módulo)"),
        ("fix(whatsmkt): la foto\n\nAgente: leader_architec\n", "tarea"),
        ("fix(whatsmkt): la foto (T-WM-F7)\n", "Agente"),
        ("fix(whatsmkt): la foto (T-WM-F7)\n\nAgente: architec\n", "agente conocido"),
    ],
)
def test_un_mensaje_incompleto_se_rechaza(texto, falta):
    problemas = control_commit.revisar_mensaje(texto)
    assert len(problemas) == 1
    assert falta in problemas[0]


@pytest.mark.parametrize(
    ("archivo", "rechazado"),
    [
        ("data/sabanas/sabana.xlsx", True),
        ("data/whatsmkt/informe.csv", True),
        ("data/output/gestiones/carga.txt", True),
        ("data/sabanas/.gitkeep", False),
        (".env", True),
        ("backend/.env.local", True),
        (".env.example", False),
        ("evidencias/whatsmkt/T-WM-F7/r1/captura.png", True),
        ("evidencias/INDICE.md", False),
        ("backend/app/main.py", False),
    ],
)
def test_rutas_que_nunca_se_commitean(archivo, rechazado):
    assert bool(control_commit.revisar_rutas([archivo])) is rechazado


def test_telefonos_no_sinteticos_se_rechazan_sin_mostrar_el_numero():
    real = "9" + "1" * 8  # se arma aquí para que el archivo no lleve un teléfono literal
    problemas = control_commit.revisar_telefonos(
        [
            ("backend/tests/test_x.py", f"telefono = '{real}'"),
            ("frontend/e2e/x.spec.ts", "const t = '900000123';"),
            ("docs/x.md", "id 990000123 y el número 19" + "1" * 8 + "0"),
            ("frontend/package-lock.json", f"sha512-{real}"),
        ]
    )
    assert len(problemas) == 1
    assert "backend/tests/test_x.py" in problemas[0]
    assert real not in problemas[0]


def test_lineas_agregadas_de_un_diff():
    diff = "--- a/x.py\n+++ b/x.py\n@@ -1 +1 @@\n-viejo\n+nuevo\n--- a/y.md\n+++ /dev/null\n-z\n"
    assert control_commit.lineas_agregadas(diff) == [("x.py", "nuevo")]


def _git(repo, *args):
    subprocess.run(
        ["git", "-c", "user.name=prueba", "-c", "user.email=prueba@example.com", *args],
        cwd=repo,
        check=True,
        capture_output=True,
    )


def test_rango_revisa_los_mensajes_de_los_commits(tmp_path):
    _git(tmp_path, "init", "-q", "-b", "main")
    (tmp_path / "a.txt").write_text("uno\n")
    _git(tmp_path, "add", "a.txt")
    _git(tmp_path, "commit", "-q", "--no-verify", "-m", _BIEN)
    (tmp_path / "a.txt").write_text("uno\ndos\n")
    _git(tmp_path, "commit", "-q", "--no-verify", "-am", "cambio sin formato")
    script = Path(control_commit.__file__)
    hecho = subprocess.run(
        [sys.executable, "-I", str(script), "rango", "HEAD~1", "HEAD"],
        cwd=tmp_path,
        capture_output=True,
    )
    assert hecho.returncode == 1
    assert "tipo(módulo)" in hecho.stderr.decode("utf-8")


def test_rango_de_una_rama_atrasada_solo_revisa_lo_de_la_rama(tmp_path):
    # main borró un archivo de datos después de que nació la rama: no es parte del PR.
    _git(tmp_path, "init", "-q", "-b", "main")
    (tmp_path / "data").mkdir()
    (tmp_path / "data" / "x.csv").write_text("dato\n")
    _git(tmp_path, "add", ".")
    _git(tmp_path, "commit", "-q", "--no-verify", "-m", _BIEN)
    _git(tmp_path, "checkout", "-q", "-b", "rama")
    (tmp_path / "b.txt").write_text("hola\n")
    _git(tmp_path, "add", "b.txt")
    _git(tmp_path, "commit", "-q", "--no-verify", "-m", _BIEN)
    _git(tmp_path, "checkout", "-q", "main")
    _git(tmp_path, "rm", "-q", "data/x.csv")
    _git(tmp_path, "commit", "-q", "--no-verify", "-m", _BIEN)
    script = Path(control_commit.__file__)
    hecho = subprocess.run(
        [sys.executable, "-I", str(script), "rango", "main", "rama"],
        cwd=tmp_path,
        capture_output=True,
    )
    assert hecho.returncode == 0, hecho.stderr.decode("utf-8")


def test_entrada_del_changelog_por_tipo():
    texto = versionar.entrada(
        "0.2.0",
        "2026-12-20",
        [
            ("abc1234", "fix(whatsmkt): la foto (T-WM-F7)"),
            ("def5678", "feat(mowa_mes): algo nuevo (T-MM-F20)"),
            ("0a1b2c3", "chore(version): v0.1.1"),
        ],
    )
    assert texto.startswith("## v0.2.0 — 2026-12-20")
    assert texto.index("### Nuevo") < texto.index("### Corregido")
    assert "- fix(whatsmkt): la foto (T-WM-F7) (`abc1234`)" in texto
    assert "v0.1.1" not in texto


def test_la_entrada_nueva_va_antes_de_la_anterior_y_respeta_crlf():
    changelog = "# Cambios\r\n\r\nTexto.\r\n\r\n## v0.1.0 — 2026-12-10\r\n\r\nBase.\r\n"
    nuevo = versionar.agregar_entrada(changelog, "## v0.2.0 — 2026-12-20\n\nNuevo.\n")
    assert nuevo.index("v0.2.0") < nuevo.index("v0.1.0")
    assert "\n" not in nuevo.replace("\r\n", "")


@pytest.mark.parametrize(("archivo", "patron", "cuantas"), versionar.NUMEROS)
def test_cada_archivo_versionado_lleva_su_numero(archivo, patron, cuantas):
    raiz = Path(__file__).resolve().parents[2]
    texto = (raiz / archivo).read_bytes().decode("utf-8")
    assert "9.9.9" in versionar.subir_version(texto, patron, cuantas, "9.9.9")


def test_subir_version_falla_si_el_patron_no_aparece():
    with pytest.raises(ValueError):
        versionar.subir_version('name = "x"\n', versionar.NUMEROS[0][1], 1, "0.2.0")


def test_la_version_nueva_debe_ser_valida():
    assert versionar.numero("0.10.0") > versionar.numero("0.9.3")
    with pytest.raises(ValueError):
        versionar.numero("v0.2")
