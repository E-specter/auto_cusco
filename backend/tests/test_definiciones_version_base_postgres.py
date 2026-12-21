"""La version base al guardar una version, contra PostgreSQL real (T-HI-B9, criterios 7 y 8).

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base migrada. Los nombres llevan un prefijo propio y todo
lo que se crea se borra al terminar. La carrera usa dos conexiones del pool y una barrera para que
las dos comparen contra la misma vigente: sin la comparacion bajo el bloqueo, las dos guardarian.
"""

import os
import threading

import pytest
from sqlalchemy import delete

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.core.entities.definiciones_columnas import VersionVigenteCambio
from app.core.entities.nombres import normalizar_nombre

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba version base "
_DEFINICION = DefinicionCargaGuardada.__table__
CONTENIDO = {"proteger_formulas": True, "columnas": [], "segmentacion": None}


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(
            delete(_DEFINICION).where(
                _DEFINICION.c.nombre_normalizado.startswith(normalizar_nombre(PREFIJO))
            )
        )


@pytest.fixture
def repositorio():
    engine = get_engine()
    _limpiar(engine)
    try:
        yield RepositorioDefinicionesPostgres(engine)
    finally:
        _limpiar(engine)


def test_con_la_version_base_igual_a_la_vigente_guarda_la_siguiente(repositorio) -> None:
    creada = repositorio.crear(f"{PREFIJO}igual", CONTENIDO)

    guardada = repositorio.agregar_version(creada.id, CONTENIDO, version_base=1)

    assert guardada.numero == 2
    assert repositorio.obtener(creada.id).vigente.numero == 2


@pytest.mark.parametrize("base", [0, 1, 3])
def test_con_otra_version_base_no_escribe_nada_ni_mueve_actualizado_en(repositorio, base) -> None:
    creada = repositorio.crear(f"{PREFIJO}otra {base}", CONTENIDO)
    repositorio.agregar_version(creada.id, CONTENIDO)
    antes = repositorio.obtener(creada.id)

    with pytest.raises(VersionVigenteCambio) as error:
        repositorio.agregar_version(creada.id, CONTENIDO, version_base=base)

    despues = repositorio.obtener(creada.id)
    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (
        creada.id,
        base,
        2,
    )
    assert [v.numero for v in despues.versiones] == [1, 2]
    assert despues.actualizado_en == antes.actualizado_en


def test_sin_version_base_y_con_definicion_inexistente_se_comporta_como_siempre(
    repositorio,
) -> None:
    assert repositorio.agregar_version(2**40, CONTENIDO, version_base=1) is None
    assert repositorio.agregar_version(2**40, CONTENIDO) is None


def test_dos_guardados_a_la_vez_sobre_la_misma_base_guardan_uno_solo(repositorio) -> None:
    creada = repositorio.crear(f"{PREFIJO}carrera", CONTENIDO)
    salida: list[object] = []
    barrera = threading.Barrier(2)

    def guardar() -> None:
        barrera.wait(timeout=10)
        try:
            salida.append(repositorio.agregar_version(creada.id, CONTENIDO, version_base=1).numero)
        except VersionVigenteCambio as exc:
            salida.append(exc)

    hilos = [threading.Thread(target=guardar) for _ in range(2)]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(timeout=30)

    guardados = [s for s in salida if isinstance(s, int)]
    rechazados = [s for s in salida if isinstance(s, VersionVigenteCambio)]
    assert guardados == [2]
    assert len(rechazados) == 1
    assert (rechazados[0].version_base, rechazados[0].vigente) == (1, 2)
    assert [v.numero for v in repositorio.obtener(creada.id).versiones] == [1, 2]
