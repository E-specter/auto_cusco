"""El script de respaldo de la base (scripts/respaldar.py), sin PostgreSQL."""

from datetime import date
from pathlib import Path
from types import SimpleNamespace

from scripts import respaldar


def test_el_nombre_lleva_base_fecha_y_revision_y_no_pisa_otro(tmp_path):
    primero = respaldar.archivo_libre(tmp_path, "auto_cusco", date(2026, 12, 11), "d3a9c5e1b742")
    assert primero.name == "auto_cusco_2026-12-11_d3a9c5e1b742.dump"
    primero.write_bytes(b"respaldo")
    segundo = respaldar.archivo_libre(tmp_path, "auto_cusco", date(2026, 12, 11), "d3a9c5e1b742")
    assert segundo.name == "auto_cusco_2026-12-11_d3a9c5e1b742_2.dump"


def test_el_destino_tiene_que_estar_fuera_del_repo():
    assert not respaldar.fuera_del_repo(respaldar.REPO / "data" / "respaldos")
    assert respaldar.fuera_del_repo(respaldar.DESTINO)


def test_la_contrasena_no_va_en_la_linea_de_comandos(tmp_path):
    settings = SimpleNamespace(
        db_host="localhost",
        db_port=5432,
        db_user="auto_cusco_app",
        db_name="auto_cusco",
        db_password="clave-de-prueba",
    )
    comando = respaldar.comando_dump("pg_dump", settings, tmp_path / "x.dump")
    assert "clave-de-prueba" not in " ".join(comando)
    assert comando[comando.index("-d") + 1] == "auto_cusco"
    assert "-Fc" in comando


def test_pg_bin_manda_sobre_el_path():
    assert respaldar.binario("pg_dump", "D:/pg/bin") == str(Path("D:/pg/bin") / "pg_dump")
