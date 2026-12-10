"""El turno de máquina deja una sola corrida pesada a la vez (scripts/turno.py)."""

import pytest

from scripts import turno


@pytest.fixture
def candado(tmp_path):
    return tmp_path / "turno.json"


def test_tomar_deja_el_candado_y_un_segundo_agente_queda_afuera(candado):
    assert turno.tomar(candado, "dev_backend_whatsmkt", "pytest", 8.0)[0] == 0
    codigo, texto = turno.tomar(candado, "audit_whatsmkt", "vitest", 8.0)
    assert codigo == 1
    assert "dev_backend_whatsmkt" in texto


@pytest.mark.parametrize(("tipo", "libre"), [("pytest", 1.9), ("vitest", 2.9), ("playwright", 3.9)])
def test_tomar_sin_memoria_suficiente_no_toma_el_turno(candado, tipo, libre):
    assert turno.tomar(candado, "audit_mowa_mes", tipo, libre)[0] == 2
    assert not candado.exists()


def test_solo_quien_tiene_el_turno_lo_suelta_salvo_forzado(candado):
    turno.tomar(candado, "dev_frontend_herramientas", "playwright", 8.0)
    assert turno.soltar(candado, "audit_herramientas")[0] == 1
    assert candado.exists()
    assert turno.soltar(candado, "leader_architec", forzar=True)[0] == 0
    assert not candado.exists()
    assert turno.tomar(candado, "audit_herramientas", "pytest", 8.0)[0] == 0
    assert turno.soltar(candado, "audit_herramientas")[0] == 0
    assert turno.soltar(candado, "audit_herramientas") == (0, "No había turno tomado.")


def test_estado_dice_quien_lo_tiene(candado):
    assert "libre" in turno.estado(candado, 5.0)[1]
    turno.tomar(candado, "coordinator_whatsmkt", "conbase", 5.0)
    assert "coordinator_whatsmkt (conbase)" in turno.estado(candado, 5.0)[1]


def test_la_linea_de_comandos_usa_el_candado_de_la_variable(candado, monkeypatch, capsys):
    monkeypatch.setenv("AUTO_CUSCO_TURNO", str(candado))
    monkeypatch.setattr(turno, "memoria_libre_gb", lambda: 8.0)
    assert turno.main(["tomar", "--quien", "audit_whatsmkt", "--tipo", "pytest"]) == 0
    assert turno.main(["estado"]) == 0
    assert "audit_whatsmkt" in capsys.readouterr().out
    assert turno.main(["soltar", "--quien", "audit_whatsmkt"]) == 0
    assert not candado.exists()
