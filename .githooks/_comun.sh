# Intérprete del repo principal, aunque el commit sea en un worktree. El script es el del árbol
# donde se commitea; si ese árbol salió de un commit anterior al candado, el del repo principal.
RAIZ=$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")
PY="$RAIZ/backend/.venv/Scripts/python.exe"
[ -x "$PY" ] || PY="$RAIZ/backend/.venv/bin/python"
[ -x "$PY" ] || PY=python
SCRIPT="$(git rev-parse --show-toplevel)/backend/scripts/control_commit.py"
[ -f "$SCRIPT" ] || SCRIPT="$RAIZ/backend/scripts/control_commit.py"
