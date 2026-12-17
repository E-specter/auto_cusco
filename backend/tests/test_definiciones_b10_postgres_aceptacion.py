"""Aceptacion de T-HI-B10 (fase 1, retocada en fase 2): el gancho y el 409 contra PostgreSQL real.

Criterios 19 y 20. Todo es `@postgres`: lo corre leader_architec con AUTO_CUSCO_DB_TESTS=1 contra
`auto_cusco_test`; sin esa variable se salta entero. Crea y borra sus definiciones con su prefijo.
Datos sinteticos.

- Criterio 20: los criterios 2, 3, 5, 12 y 13 con `RepositorioDefinicionesPostgres`.
- Criterio 19: el revisor corre bajo el bloqueo de la definicion.
  - a) con el bloqueo tomado desde otra conexion, el guardado espera y el revisor todavia no corre;
  - b) dos guardados a la vez desde la misma version base: gana uno, el revisor corre una sola vez,
    y el `base` que recibe es la version que se comparo;
  - c) otra escritura ya confirmo la version siguiente: el guardado con la base vieja da 409 y su
    revisor no corre.

Lista de mutaciones del repositorio Postgres, con la prueba que la mata (la corre leader_architec;
la lista unificada con las del dev esta en el informe de la fase 2 del audit):
- P1: el revisor corre antes de tomar el bloqueo (19a: el revisor tiene llamadas mientras el
  bloqueo esta tomado).
- P2: la version base se compara sin `FOR UPDATE` (19a: el guardado no espera; 19b: dos ganadores;
  19c: un 201 con la base vieja).
- P3: el `base` del cambio sale de una lectura previa al bloqueo, no de la version comparada.
  19b no la distingue (la version 1 no cambia entre los dos guardados); la mata la prueba del
  dev `test_criterio_19_sin_version_base_el_revisor_recibe_la_base_leida_bajo_el_bloqueo`.
- P4: el revisor corre despues de insertar y el veto no revierte (20 veto: la version 2 queda
  escrita).
- P5: el revisor corre antes de comparar la version base (19c: el revisor de un 409 tiene llamadas).
- P6: el veto mueve `actualizado_en` (20 veto: `actualizado_en` cambia).
- P7: el bloqueo se libera antes de insertar (19b: dos ganadores, o un numero de version repetido).
  Sin confirmar en PostgreSQL real: lo decide la corrida de leader_architec.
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
from app.core.entities.definiciones_columnas import VersionVigenteCambio
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.plataformas import CambioDeVersion, ProblemaDeCambio, ReglasPlataforma
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.seleccion_cartera.campos import CatalogoCartera

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba b10 "
PLAZO = 10  # segundos: una prueba colgada falla en vez de bloquear
CARTERA = contexto_cartera(CatalogoCartera())
_DEFINICION = DefinicionCargaGuardada.__table__
_VERSION = DefinicionCargaVersion.__table__
CLAVE = "zz_b10_revisada"
REVISADA = ReglasPlataforma(clave=CLAVE, etiqueta="ZZ B10 revisada")


class Revisor:
    """Doble: anota cada llamada (y cuando) y devuelve los problemas que se le dan."""

    def __init__(self, *problemas) -> None:
        self.problemas = problemas
        self.llamadas: list = []

    def __call__(self, cambio):
        self.llamadas.append(cambio)
        return list(self.problemas)


def _columna(nombre: str, orden: int, **extra) -> dict:
    variable = {"tipo": "variable", "nombre": "titular", "funciones": []}
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": [variable]}, **extra}


def _dato(*columnas: dict, plataforma: str | None = None) -> dict:
    cuerpo = {"nombre": f"{PREFIJO}caso", "columnas": list(columnas)}
    if plataforma is not None:
        cuerpo["plataforma"] = plataforma
    return cuerpo


def _servicio(engine, revisor: Revisor | None = None) -> DefinicionesColumnasService:
    """Un servicio con su repositorio; cada hilo que lo use toma su propia conexion del motor.
    La plataforma `REVISADA` siempre esta registrada (para crear), con revisor si se pasa uno."""
    registro = RegistroPlataformas()
    if revisor is not None:
        registro.registrar(REVISADA, revisar_cambio=revisor)
    else:
        registro.registrar(REVISADA)
    return DefinicionesColumnasService(RepositorioDefinicionesPostgres(engine), CARTERA, registro)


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


def _leer(engine, definicion_id: int):
    return RepositorioDefinicionesPostgres(engine).obtener(definicion_id)


# --- Criterio 20: los casos simples sobre PostgreSQL ------------------------------------------


def test_criterio_20_version_base_igual_guarda_y_la_distinta_no_escribe(engine) -> None:
    servicio = _servicio(engine)
    definicion = servicio.crear(_dato(_columna("a", 0))).definicion
    antes = _leer(engine, definicion.id)

    vista = servicio.agregar_version(
        definicion.id, _dato(_columna("b", 0, origen=0)), version_base=1
    )
    assert vista.version.numero == 2
    tras_guardar = _leer(engine, definicion.id)
    assert tras_guardar.actualizado_en > antes.actualizado_en

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(definicion.id, _dato(_columna("c", 0, origen=0)), version_base=1)

    assert (error.value.version_base, error.value.vigente) == (1, 2)
    despues = _leer(engine, definicion.id)
    assert [v.numero for v in despues.versiones] == [1, 2]
    assert despues.actualizado_en == tras_guardar.actualizado_en


def test_criterio_20_origen_fuera_de_rango_es_400_y_no_escribe(engine) -> None:
    servicio = _servicio(engine)
    definicion = servicio.crear(_dato(_columna("a", 0), _columna("b", 1))).definicion
    antes = _leer(engine, definicion.id)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(
            definicion.id,
            _dato(_columna("a", 0, origen=0), _columna("c", 1, origen=2)),
            version_base=1,
        )

    assert any(p.campo == "origen" and p.columna == 1 for p in error.value.problemas)
    despues = _leer(engine, definicion.id)
    assert despues.versiones == antes.versiones
    assert despues.actualizado_en == antes.actualizado_en


def test_criterio_20_veto_del_revisor_es_400_y_no_escribe(engine) -> None:
    veto = ProblemaDeCambio(codigo_contexto="zz_veto", detalle="Vetado", columna=0)
    servicio = _servicio(engine, Revisor(veto))
    definicion = servicio.crear(_dato(_columna("a", 0), plataforma=CLAVE)).definicion
    antes = _leer(engine, definicion.id)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(
            definicion.id, _dato(_columna("b", 0, origen=0), plataforma=CLAVE), version_base=1
        )

    assert [p.problema.codigo for p in error.value.problemas] == ["regla_de_la_plataforma"]
    despues = _leer(engine, definicion.id)
    assert [v.numero for v in despues.versiones] == [1]
    assert despues.actualizado_en == antes.actualizado_en


def test_criterio_20_revisor_sin_problemas_guarda_y_corre_una_vez(engine) -> None:
    revisor = Revisor()
    servicio = _servicio(engine, revisor)
    definicion = servicio.crear(_dato(_columna("a", 0), plataforma=CLAVE)).definicion

    vista = servicio.agregar_version(
        definicion.id, _dato(_columna("b", 0, origen=0), plataforma=CLAVE), version_base=1
    )

    assert vista.version.numero == 2
    (cambio,) = revisor.llamadas
    assert isinstance(cambio, CambioDeVersion)
    assert cambio.version_base == 1
    assert [v.numero for v in _leer(engine, definicion.id).versiones] == [1, 2]


# --- Criterio 19: la concurrencia -------------------------------------------------------------


def test_criterio_19a_el_revisor_espera_el_bloqueo_de_la_definicion(engine) -> None:
    revisor = Revisor()
    definicion = (
        _servicio(engine, revisor).crear(_dato(_columna("a", 0), plataforma=CLAVE)).definicion
    )
    resultado: dict[str, object] = {}

    def guardar() -> None:
        try:
            resultado["vista"] = _servicio(engine, revisor).agregar_version(
                definicion.id, _dato(_columna("b", 0, origen=0), plataforma=CLAVE), version_base=1
            )
        except Exception as error:
            resultado["error"] = error

    otra = engine.connect()
    try:
        otra.execute(
            select(_DEFINICION.c.id).where(_DEFINICION.c.id == definicion.id).with_for_update()
        )
        hilo = threading.Thread(target=guardar, daemon=True)
        hilo.start()
        hilo.join(1.0)
        assert hilo.is_alive(), "el guardado no espero el bloqueo de la definicion"
        assert revisor.llamadas == [], "el revisor corrio antes de tomar el bloqueo"
    finally:
        otra.commit()
        otra.close()
    hilo.join(PLAZO)

    assert "error" not in resultado, resultado
    assert len(revisor.llamadas) == 1


def test_criterio_19b_dos_guardados_a_la_vez_desde_la_misma_base_gana_uno(engine) -> None:
    revisor = Revisor()
    definicion = _servicio(engine).crear(_dato(_columna("a", 0), plataforma=CLAVE)).definicion
    base_antes = dict(_leer(engine, definicion.id).vigente.contenido)
    barrera = threading.Barrier(2, timeout=PLAZO)
    resultados: dict[str, object] = {}

    def guardar(clave: str, columna: str) -> None:
        try:
            barrera.wait()
            resultados[clave] = _servicio(engine, revisor).agregar_version(
                definicion.id,
                _dato(_columna(columna, 0, origen=0), plataforma=CLAVE),
                version_base=1,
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
    assert isinstance(perdedores[0], VersionVigenteCambio), perdedores[0]
    assert len(revisor.llamadas) == 1, "el revisor corre una sola vez: el del que gana"
    (cambio,) = revisor.llamadas
    assert isinstance(cambio, CambioDeVersion)
    assert cambio.version_base == 1
    assert dict(cambio.base) == base_antes
    numeros = [v.numero for v in _leer(engine, definicion.id).versiones]
    assert numeros == [1, 2], "ni numero repetido ni salteado"


def test_criterio_19c_con_otra_version_confirmada_el_409_no_corre_el_revisor(engine) -> None:
    revisor = Revisor()
    definicion = _servicio(engine).crear(_dato(_columna("a", 0), plataforma=CLAVE)).definicion
    resultado: dict[str, object] = {}

    def guardar() -> None:
        try:
            resultado["error"] = None
            resultado["vista"] = _servicio(engine, revisor).agregar_version(
                definicion.id, _dato(_columna("c", 0, origen=0), plataforma=CLAVE), version_base=1
            )
        except Exception as error:
            resultado["error"] = error

    otra = engine.connect()
    try:
        # La otra escritura toma el bloqueo y escribe la version 2 sin confirmar.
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

    assert isinstance(resultado.get("error"), VersionVigenteCambio), resultado
    assert resultado["error"].vigente == 2
    assert revisor.llamadas == [], "con 409 el revisor no corre"
    assert [v.numero for v in _leer(engine, definicion.id).versiones] == [1, 2]


def test_criterio_19_sin_version_base_el_origen_se_mide_contra_la_base_de_bajo_el_bloqueo(
    engine,
) -> None:
    # Mutacion D2 (lectura previa al bloqueo para `origen`): con la base vieja de dos columnas, el
    # origen 1 vale; con la base que la otra escritura confirma (una sola columna), no.
    revisor = Revisor()
    definicion = (
        _servicio(engine, revisor)
        .crear(_dato(_columna("a", 0), _columna("b", 1), plataforma=CLAVE))
        .definicion
    )
    resultado: dict[str, object] = {}

    def guardar() -> None:
        try:
            resultado["vista"] = _servicio(engine, revisor).agregar_version(
                definicion.id,
                _dato(_columna("a", 0, origen=0), _columna("c", 1, origen=1), plataforma=CLAVE),
            )
        except Exception as error:
            resultado["error"] = error

    otra = engine.connect()
    try:
        otra.execute(
            select(_DEFINICION.c.id).where(_DEFINICION.c.id == definicion.id).with_for_update()
        )
        otra.execute(
            insert(_VERSION).values(
                definicion_id=definicion.id, numero=2, contenido={"columnas": [{"nombre": "a"}]}
            )
        )
        hilo = threading.Thread(target=guardar, daemon=True)
        hilo.start()
        hilo.join(1.0)
        assert hilo.is_alive(), "el guardado no espero el bloqueo de la otra escritura"
    finally:
        otra.commit()
        otra.close()
    hilo.join(PLAZO)

    error = resultado.get("error")
    assert isinstance(error, DefinicionInvalida), resultado
    assert [(p.campo, p.columna) for p in error.problemas] == [("origen", 1)]
    assert revisor.llamadas == []
    assert [v.numero for v in _leer(engine, definicion.id).versiones] == [1, 2]
