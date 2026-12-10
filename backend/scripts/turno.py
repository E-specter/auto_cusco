"""Turno de máquina: una sola corrida pesada a la vez entre todos los worktrees del repo.

Reglas en la skill operacion-multiagente, sección 6. Uso:

    python backend/scripts/turno.py tomar --quien <agente> --tipo pytest|vitest|playwright|...
    python backend/scripts/turno.py soltar --quien <agente> [--forzar]
    python backend/scripts/turno.py estado

El candado vive en el directorio común de git (lo comparten todos los worktrees y nunca se
versiona). AUTO_CUSCO_TURNO apunta a otro archivo, para las pruebas.
"""

import argparse
import ctypes
import json
import os
import subprocess
import sys
from datetime import UTC, datetime
from pathlib import Path

MINIMO_GB = {"pytest": 2, "mutacion": 2, "conbase": 2, "vitest": 3, "playwright": 4}


def ruta_candado() -> Path:
    if os.environ.get("AUTO_CUSCO_TURNO"):
        return Path(os.environ["AUTO_CUSCO_TURNO"])
    comun = subprocess.run(
        ["git", "rev-parse", "--path-format=absolute", "--git-common-dir"],
        cwd=Path(__file__).parent,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    return Path(comun) / "auto_cusco_turno.json"


def memoria_libre_gb() -> float:
    if sys.platform != "win32":
        return os.sysconf("SC_AVPHYS_PAGES") * os.sysconf("SC_PAGE_SIZE") / 2**30

    class Estado(ctypes.Structure):
        _fields_ = [
            ("dwLength", ctypes.c_ulong),
            ("dwMemoryLoad", ctypes.c_ulong),
            ("ullTotalPhys", ctypes.c_ulonglong),
            ("ullAvailPhys", ctypes.c_ulonglong),
            ("ullTotalPageFile", ctypes.c_ulonglong),
            ("ullAvailPageFile", ctypes.c_ulonglong),
            ("ullTotalVirtual", ctypes.c_ulonglong),
            ("ullAvailVirtual", ctypes.c_ulonglong),
            ("ullAvailExtendedVirtual", ctypes.c_ulonglong),
        ]

    estado = Estado(dwLength=ctypes.sizeof(Estado))
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(estado))
    return estado.ullAvailPhys / 2**30


def _leer(ruta: Path) -> dict | None:
    try:
        return json.loads(ruta.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


def tomar(ruta: Path, quien: str, tipo: str, libre_gb: float) -> tuple[int, str]:
    minimo = MINIMO_GB[tipo]
    if libre_gb < minimo:
        return 2, f"Falta memoria: {libre_gb:.1f} GB libres; {tipo} necesita {minimo} GB."
    datos = {"quien": quien, "tipo": tipo, "desde": datetime.now(UTC).isoformat(timespec="seconds")}
    try:
        # "x" crea el archivo solo si no existe: dos agentes no pueden tomarlo a la vez.
        with open(ruta, "x", encoding="utf-8") as archivo:
            json.dump(datos, archivo)
    except FileExistsError:
        actual = _leer(ruta)
        if actual is None:
            return 1, "El turno se acaba de liberar; reintenta."
        return 1, f"Turno ocupado por {actual['quien']} ({actual['tipo']}) desde {actual['desde']}."
    return 0, f"Turno tomado por {quien} para {tipo}."


def soltar(ruta: Path, quien: str, forzar: bool = False) -> tuple[int, str]:
    actual = _leer(ruta)
    if actual is None:
        return 0, "No había turno tomado."
    if actual["quien"] != quien and not forzar:
        return 1, f"El turno es de {actual['quien']}, no de {quien}."
    ruta.unlink(missing_ok=True)
    return 0, f"Turno de {actual['quien']} soltado."


def estado(ruta: Path, libre_gb: float) -> tuple[int, str]:
    actual = _leer(ruta)
    dueno = (
        "libre"
        if actual is None
        else f"de {actual['quien']} ({actual['tipo']}) desde {actual['desde']}"
    )
    return 0, f"Turno {dueno}. Memoria libre: {libre_gb:.1f} GB."


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Turno de máquina de auto_cusco.")
    acciones = parser.add_subparsers(dest="accion", required=True)
    p_tomar = acciones.add_parser("tomar")
    p_tomar.add_argument("--quien", required=True)
    p_tomar.add_argument("--tipo", required=True, choices=sorted(MINIMO_GB))
    p_soltar = acciones.add_parser("soltar")
    p_soltar.add_argument("--quien", required=True)
    p_soltar.add_argument("--forzar", action="store_true", help="Solo leader_architec.")
    acciones.add_parser("estado")
    args = parser.parse_args(argv)

    ruta = ruta_candado()
    if args.accion == "tomar":
        codigo, texto = tomar(ruta, args.quien, args.tipo, memoria_libre_gb())
    elif args.accion == "soltar":
        codigo, texto = soltar(ruta, args.quien, args.forzar)
    else:
        codigo, texto = estado(ruta, memoria_libre_gb())
    print(texto)
    return codigo


if __name__ == "__main__":
    sys.exit(main())
