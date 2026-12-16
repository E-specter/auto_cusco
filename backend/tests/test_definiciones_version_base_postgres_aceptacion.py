"""Aceptacion de T-HI-B9 (fase 1): la version base contra PostgreSQL real (criterios 7 y 8).

Todo es `@postgres`: lo corre leader_architec con AUTO_CUSCO_DB_TESTS=1 contra `auto_cusco_test`;
sin esa variable se salta entero. Crea y borra sus definiciones con un prefijo propio. Datos
sinteticos.

- Criterio 8: los criterios 2 a 4 con `RepositorioDefinicionesPostgres`.
- Criterio 7: la carrera. Dos guardados a la vez desde la misma version base, cada uno con su
  conexion (dos hilos). Y un caso que fuerza el orden: otra escritura tiene el bloqueo de la
  definicion y la version base tiene que esperar a que confirme, y luego ve la vigente nueva.
"""

import os
import threading

import pytest
from sqlalchemy import delete, insert, select

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada, DefinicionCargaVersion
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.core.entities.nombres import normalizar_nombre
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.seleccion_cartera.campos import CatalogoCartera

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba version base "
NOMBRE = f"{PREFIJO}caso simple"
PLAZO = 10  # segundos: una prueba colgada falla en vez de bloquear
CARTERA = contexto_cartera(CatalogoCartera())
_DEFINICION = DefinicionCargaGuardada.__table__
_VERSION = DefinicionCargaVersion.__table__


def _version_vigente_cambio():
    # Import perezoso: en fase 1 la excepcion aun no existe. TODO fase 2: import de cabecera.
    from app.core.entities.definiciones_columnas import VersionVigenteCambio

    return VersionVigenteCambio


def _columna(nombre: str, orden: int) -> dict:
    variable = {"tipo": "variable", "nombre": "titular", "funciones": []}
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": [variable]}}


def _dato(columna: str) -> dict:
    return {"nombre": NOMBRE, "columnas": [_columna(columna, 0)]}


def _servicio(engine) -> DefinicionesColumnasService:
    """Un servicio con su repositorio: cada hilo que lo use toma su propia conexion del motor."""
    return DefinicionesColumnasService(RepositorioDefinicionesPostgres(engine), CARTERA)


def _limpiar(engine) -> None:
    prefijo = normalizar_nombre(PREFIJO)
    with engine.begin() as cx:
        cx.execute(delete(_DEFINICION).where(_DEFINICION.c.nombre_normalizado.startswith(prefijo)))


@pytest.fixture
def engine():
    engine = get_engine()
    _limpiar(engine)
    try:
        yield engine
    finally:
        _limpiar(engine)


# --- Criterio 8: los criterios 2 a 4 sobre PostgreSQL -----------------------------------------


def test_criterio_8_version_base_igual_guarda_y_la_distinta_no_escribe(engine) -> None:
    servicio = _servicio(engine)
    definicion = servicio.crear(_dato("a")).definicion
    creada = RepositorioDefinicionesPostgres(engine).obtener(definicion.id)

    vista = servicio.agregar_version(definicion.id, _dato("b"), version_base=1)

    assert vista.version.numero == 2
    assert vista.definicion.vigente.numero == 2
    antes = RepositorioDefinicionesPostgres(engine).obtener(definicion.id)
    assert antes.actualizado_en > creada.actualizado_en  # guardar con version_base mueve la fecha

    with pytest.raises(_version_vigente_cambio()) as error:
        servicio.agregar_version(definicion.id, _dato("c"), version_base=1)
    with pytest.raises(_version_vigente_cambio()):
        servicio.agregar_version(definicion.id, _dato("c"), version_base=5)

    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (
        definicion.id,
        1,
        2,
    )
    despues = RepositorioDefinicionesPostgres(engine).obtener(definicion.id)
    assert [v.numero for v in despues.versiones] == [1, 2]
    assert despues.versiones == antes.versiones
    assert despues.actualizado_en == antes.actualizado_en


# --- Criterio 7: la carrera ------------------------------------------------------------------


def test_criterio_7_dos_guardados_a_la_vez_desde_la_misma_version_gana_uno(engine) -> None:
    definicion = _servicio(engine).crear(_dato("a")).definicion
    barrera = threading.Barrier(2, timeout=PLAZO)
    resultados: dict[str, object] = {}

    def guardar(clave: str, columna: str) -> None:
        try:
            barrera.wait()
            resultados[clave] = _servicio(engine).agregar_version(
                definicion.id, _dato(columna), version_base=1
            )
        except Exception as error:
            resultados[clave] = error

    hilos = [
        threading.Thread(target=guardar, args=("x", "b"), daemon=True),
        threading.Thread(target=guardar, args=("y", "c"), daemon=True),
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(PLAZO)

    ganadores = [r for r in resultados.values() if not isinstance(r, Exception)]
    perdedores = [r for r in resultados.values() if isinstance(r, Exception)]
    assert len(ganadores) == 1 and len(perdedores) == 1, resultados
    assert ganadores[0].version.numero == 2
    assert isinstance(perdedores[0], _version_vigente_cambio()), perdedores[0]
    assert perdedores[0].vigente == ganadores[0].version.numero
    numeros = [
        v.numero for v in RepositorioDefinicionesPostgres(engine).obtener(definicion.id).versiones
    ]
    assert numeros == [1, 2], "ni numero repetido ni salteado"


def test_criterio_7_la_version_base_espera_el_bloqueo_y_luego_ve_la_vigente_nueva(engine) -> None:
    definicion = _servicio(engine).crear(_dato("a")).definicion
    resultado: dict[str, object] = {}

    def guardar() -> None:
        try:
            resultado["vista"] = _servicio(engine).agregar_version(
                definicion.id, _dato("c"), version_base=1
            )
        except Exception as error:
            resultado["error"] = error

    otra = engine.connect()
    try:
        # La otra escritura toma el bloqueo de la definicion y escribe la version 2 sin confirmar.
        otra.execute(
            select(_DEFINICION.c.id).where(_DEFINICION.c.id == definicion.id).with_for_update()
        )
        otra.execute(
            insert(_VERSION).values(
                definicion_id=definicion.id, numero=2, contenido={"columnas": []}
            )
        )
        hilo = threading.Thread(target=guardar, daemon=True)
        hilo.start()
        hilo.join(1.0)
        assert hilo.is_alive(), "la version base no espero el bloqueo de la otra escritura"
    finally:
        otra.commit()
        otra.close()
    hilo.join(PLAZO)

    assert isinstance(resultado.get("error"), _version_vigente_cambio()), resultado
    assert resultado["error"].vigente == 2
    numeros = [
        v.numero for v in RepositorioDefinicionesPostgres(engine).obtener(definicion.id).versiones
    ]
    assert numeros == [1, 2]
