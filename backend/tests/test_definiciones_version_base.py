"""Version base al guardar una version de columnas y validar sin escribir (T-HI-B9, RF-51, RF-72).

Nucleo con el repositorio en memoria; la misma regla contra PostgreSQL, y la carrera de dos
conexiones, en `test_definiciones_version_base_postgres.py`.
"""

import pytest

from app.core.entities.definiciones_columnas import (
    DefinicionNoEncontrada,
    VersionVigenteCambio,
)
from app.core.entities.mapeo import TipoSalida
from app.core.entities.plataformas import ColumnaFija, ReglasPlataforma
from app.core.entities.texto_enriquecido import CodigoTexto
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from tests.definiciones_memoria import RepositorioEnMemoria

CARTERA = contexto_cartera(CatalogoCartera())
UNA_Y_MAS = ReglasPlataforma(
    clave="una_y_mas",
    etiqueta="Una y mas",
    columnas_fijas=(ColumnaFija(1, "destino", None, TipoSalida.TEXTO),),
    tipo_resto=TipoSalida.TEXTO,
)


def _columna(nombre: str, orden: int) -> dict:
    return {
        "nombre": nombre,
        "orden": orden,
        "tipo": "texto",
        "expresion": {"nodos": [{"tipo": "texto", "valor": "x"}]},
    }


def _dato(*columnas: dict, **extra) -> dict:
    return {"nombre": "Carga", "columnas": list(columnas) or [_columna("destino", 0)], **extra}


def _servicio() -> tuple[DefinicionesColumnasService, RepositorioEnMemoria]:
    repositorio = RepositorioEnMemoria()
    return (
        DefinicionesColumnasService(repositorio, CARTERA, RegistroPlataformas((UNA_Y_MAS,))),
        repositorio,
    )


def _con_dos_versiones(**extra):
    servicio, repositorio = _servicio()
    id_ = servicio.crear(_dato(**extra)).definicion.id
    servicio.agregar_version(id_, _dato(_columna("destino", 0), _columna("otra", 1), **extra))
    return servicio, repositorio, id_


def _estado(repositorio, id_):
    definicion = repositorio.obtener(id_)
    return definicion.actualizado_en, [v.numero for v in definicion.versiones]


# --- agregar_version con version base (1 a 6) ---------------------------------------------------


def test_sin_version_base_la_version_siguiente_queda_vigente() -> None:
    servicio, _, id_ = _con_dos_versiones()

    vista = servicio.agregar_version(id_, _dato(_columna("destino", 0), _columna("tres", 1)))

    assert vista.version.numero == 3
    assert vista.definicion.vigente.numero == 3


def test_con_la_version_base_igual_a_la_vigente_guarda_la_siguiente() -> None:
    servicio, _, id_ = _con_dos_versiones()

    vista = servicio.agregar_version(
        id_, _dato(_columna("destino", 0), _columna("tres", 1)), version_base=2
    )

    assert vista.version.numero == 3
    assert vista.definicion.vigente.numero == 3


@pytest.mark.parametrize("base", [0, 1, 3])
def test_con_una_version_base_distinta_de_la_vigente_no_guarda_nada(base) -> None:
    servicio, repositorio, id_ = _con_dos_versiones()
    antes = _estado(repositorio, id_)

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(id_, _dato(_columna("destino", 0)), version_base=base)

    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (
        id_,
        base,
        2,
    )
    assert _estado(repositorio, id_) == antes  # ni versiones ni actualizado_en


@pytest.mark.parametrize("base", [None, 1])
def test_una_definicion_que_no_existe_es_no_encontrada_con_o_sin_version_base(base) -> None:
    servicio, _ = _servicio()

    with pytest.raises(DefinicionNoEncontrada):
        servicio.agregar_version(999, _dato(), version_base=base)


def test_un_dato_invalido_es_invalido_aunque_la_version_base_este_desactualizada() -> None:
    servicio, repositorio, id_ = _con_dos_versiones()
    antes = _estado(repositorio, id_)

    with pytest.raises(DefinicionInvalida):
        servicio.agregar_version(id_, {"nombre": "Carga", "columnas": []}, version_base=1)

    assert _estado(repositorio, id_) == antes


def test_el_repositorio_en_memoria_compara_antes_de_escribir_por_si_solo() -> None:
    _, repositorio, id_ = _con_dos_versiones()
    antes = _estado(repositorio, id_)

    with pytest.raises(VersionVigenteCambio):
        repositorio.agregar_version(id_, {"columnas": []}, version_base=1)

    assert _estado(repositorio, id_) == antes
    assert repositorio.agregar_version(id_, {"columnas": []}, version_base=2).numero == 3


# --- validar_version (9 y 10) -------------------------------------------------------------------


def test_validar_un_dato_valido_devuelve_none_y_no_escribe() -> None:
    servicio, repositorio, id_ = _con_dos_versiones()
    antes = _estado(repositorio, id_)

    resultado = servicio.validar_version(repositorio.obtener(id_), _dato(_columna("destino", 0)))

    assert resultado is None
    assert _estado(repositorio, id_) == antes


def test_validar_da_los_mismos_problemas_que_agregar_version() -> None:
    servicio, repositorio, id_ = _con_dos_versiones(plataforma="una_y_mas")
    definicion = repositorio.obtener(id_)
    casos = [
        _dato(_columna("nota", 0), plataforma="una_y_mas"),  # incumple su plataforma
        {**_dato(_columna("destino", 0)), "nombre": "Otro nombre"},
        _dato(_columna("destino", 0), plataforma="otra"),
        {"nombre": "Carga", "columnas": []},
    ]

    for dato in casos:
        with pytest.raises(DefinicionInvalida) as al_validar:
            servicio.validar_version(definicion, dato)
        with pytest.raises(DefinicionInvalida) as al_guardar:
            servicio.agregar_version(id_, dato)
        assert al_validar.value.problemas == al_guardar.value.problemas
        assert al_validar.value.problemas


def test_validar_exige_el_nombre_la_plataforma_y_las_reglas_de_la_definicion() -> None:
    servicio, repositorio, id_ = _con_dos_versiones(plataforma="una_y_mas")
    definicion = repositorio.obtener(id_)

    with pytest.raises(DefinicionInvalida) as reglas:
        servicio.validar_version(definicion, _dato(_columna("nota", 0)))
    with pytest.raises(DefinicionInvalida) as plataforma:
        servicio.validar_version(definicion, _dato(_columna("destino", 0), plataforma="otra"))
    with pytest.raises(DefinicionInvalida) as nombre:
        servicio.validar_version(definicion, {**_dato(), "nombre": "Otro nombre"})

    assert [p.problema.codigo for p in reglas.value.problemas] == [
        CodigoTexto.PLATAFORMA_COLUMNA_FIJA_AUSENTE
    ]
    assert [p.campo for p in plataforma.value.problemas] == ["plataforma"]
    assert [p.campo for p in nombre.value.problemas] == ["nombre"]
