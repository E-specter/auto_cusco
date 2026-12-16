"""Origen y revision de la plataforma al guardar una version, contra PostgreSQL real (T-HI-B10).

Todo es `@postgres`: lo corre leader_architec con AUTO_CUSCO_DB_TESTS=1 contra `auto_cusco_test`;
sin esa variable se salta entero. Crea y borra sus definiciones con un prefijo propio. Datos
sinteticos.

- Criterio 20: los criterios 2, 3, 5, 12 y 13 con `RepositorioDefinicionesPostgres`.
- Criterio 19: el revisor corre bajo el bloqueo de la definicion. Una conexion tiene el bloqueo y el
  guardado espera; con el bloqueo tomado desde fuera, otra conexion guarda una version nueva y el
  guardado ve la vigente de ESE momento: con la misma `version_base` es 409 y el revisor no corre, y
  sin `version_base` el revisor recibe la base nueva.
"""

import os
import threading

import pytest
from sqlalchemy import delete, insert, select
from sqlalchemy.exc import OperationalError

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada, DefinicionCargaVersion
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.core.entities.definiciones_columnas import VersionVigenteCambio
from app.core.entities.mapeo import TipoSalida
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.plataformas import ColumnaFija, ProblemaDeCambio, ReglasPlataforma
from app.core.entities.texto_enriquecido import CodigoTexto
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

PREFIJO = "zz prueba version origen "
NOMBRE = f"{PREFIJO}caso"
PLAZO = 10  # segundos: una prueba colgada falla en vez de bloquear
CARTERA = contexto_cartera(CatalogoCartera())
REGLAS = ReglasPlataforma(
    clave="zz_con_revisor",
    etiqueta="Con revisor",
    columnas_fijas=(ColumnaFija(1, "destino", None, TipoSalida.TEXTO),),
    tipo_resto=TipoSalida.TEXTO,
)
_DEFINICION = DefinicionCargaGuardada.__table__
_VERSION = DefinicionCargaVersion.__table__


def _columna(nombre: str, orden: int, **extra) -> dict:
    variable = {"tipo": "variable", "nombre": "titular", "funciones": []}
    return {
        "nombre": nombre,
        "orden": orden,
        "tipo": "texto",
        "expresion": {"nodos": [variable]},
        **extra,
    }


def _dato(*columnas: dict, **extra) -> dict:
    columnas = columnas or (_columna("destino", 0), _columna("otra", 1))
    return {"nombre": NOMBRE, "plataforma": REGLAS.clave, "columnas": list(columnas), **extra}


def _limpiar(engine) -> None:
    prefijo = normalizar_nombre(PREFIJO)
    with engine.begin() as cx:
        cx.execute(delete(_DEFINICION).where(_DEFINICION.c.nombre_normalizado.startswith(prefijo)))


class Revisor:
    """Guarda lo que recibe y si, en ese momento, la definicion estaba bloqueada por el guardado."""

    def __init__(self, engine, problemas=()) -> None:
        self.engine = engine
        self.problemas = list(problemas)
        self.cambios: list = []
        self.bloqueada: list[bool] = []

    def __call__(self, cambio):
        self.cambios.append(cambio)
        with self.engine.connect() as otra:
            try:
                otra.execute(
                    select(_DEFINICION.c.id)
                    .where(_DEFINICION.c.id == cambio.definicion_id)
                    .with_for_update(nowait=True)
                )
                self.bloqueada.append(False)
            except OperationalError:
                self.bloqueada.append(True)
        return self.problemas


@pytest.fixture
def engine():
    engine = get_engine()
    _limpiar(engine)
    try:
        yield engine
    finally:
        _limpiar(engine)


def _servicio(engine, revisor) -> DefinicionesColumnasService:
    registro = RegistroPlataformas()
    registro.registrar(REGLAS, revisor)
    return DefinicionesColumnasService(RepositorioDefinicionesPostgres(engine), CARTERA, registro)


def _estado(engine, id_):
    definicion = RepositorioDefinicionesPostgres(engine).obtener(id_)
    return definicion.actualizado_en, [v.numero for v in definicion.versiones]


# --- Criterio 20: el caso simple ---------------------------------------------------------------


def test_criterio_20_sin_problemas_guarda_con_la_base_y_el_revisor_ve_el_cambio(engine) -> None:
    revisor = Revisor(engine)
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    base = RepositorioDefinicionesPostgres(engine).obtener(creada.id).vigente.contenido

    vista = servicio.agregar_version(
        creada.id, _dato(_columna("destino", 0, origen=1), _columna("nueva", 1)), version_base=1
    )

    assert vista.version.numero == 2 == vista.definicion.vigente.numero
    (cambio,) = revisor.cambios
    assert (cambio.definicion_id, cambio.version_base) == (creada.id, 1)
    assert cambio.base == base
    assert cambio.nuevo == vista.version.contenido
    assert cambio.origenes == (1, None)
    assert revisor.bloqueada == [True]  # corrio con el bloqueo de la definicion tomado


@pytest.mark.parametrize("base", [1, 3])
def test_criterio_20_otra_version_base_es_409_sin_revisor_y_sin_escribir(engine, base) -> None:
    revisor = Revisor(engine)
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    servicio.agregar_version(creada.id, _dato())
    revisor.cambios.clear()
    antes = _estado(engine, creada.id)

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(creada.id, _dato(), version_base=base)

    assert (error.value.version_base, error.value.vigente) == (base, 2)
    assert revisor.cambios == []
    assert _estado(engine, creada.id) == antes


def test_criterio_20_un_origen_invalido_no_escribe_ni_corre_el_revisor(engine) -> None:
    revisor = Revisor(engine)
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    antes = _estado(engine, creada.id)

    for origenes in ((0, 2), (0, 0), (-1, None)):
        columnas = [
            _columna(nombre, orden, **({} if o is None else {"origen": o}))
            for orden, (nombre, o) in enumerate(zip(("destino", "otra"), origenes, strict=True))
        ]
        with pytest.raises(DefinicionInvalida) as error:
            servicio.agregar_version(creada.id, _dato(*columnas))
        assert [(p.campo, p.problema.codigo) for p in error.value.problemas] == [
            ("origen", CodigoTexto.DEFINICION_INVALIDA)
        ]

    assert revisor.cambios == []
    assert _estado(engine, creada.id) == antes


def test_criterio_20_el_veto_de_la_plataforma_no_escribe_nada(engine) -> None:
    revisor = Revisor(engine, [ProblemaDeCambio("macro_en_uso", "En uso", 1, {"macro": "[$M1$]"})])
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    antes = _estado(engine, creada.id)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(creada.id, _dato(), version_base=1)

    [problema] = error.value.problemas
    assert problema.problema.codigo is CodigoTexto.REGLA_DE_LA_PLATAFORMA
    assert problema.problema.codigo_contexto == "macro_en_uso"
    assert problema.problema.parametros == {"macro": "[$M1$]"}
    assert problema.columna == 1
    assert len(revisor.cambios) == 1
    assert _estado(engine, creada.id) == antes  # ni la version ni `actualizado_en`


# --- Criterio 19: bajo el bloqueo --------------------------------------------------------------


def _guardar_en_hilo(servicio, id_, dato, **extra) -> tuple[threading.Thread, dict]:
    resultado: dict[str, object] = {}

    def guardar() -> None:
        try:
            resultado["vista"] = servicio.agregar_version(id_, dato, **extra)
        except Exception as error:
            resultado["error"] = error

    return threading.Thread(target=guardar, daemon=True), resultado


def test_criterio_19_el_guardado_espera_el_bloqueo_y_el_revisor_no_corre_antes(engine) -> None:
    revisor = Revisor(engine)
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    hilo, resultado = _guardar_en_hilo(servicio, creada.id, _dato(), version_base=1)

    otra = engine.connect()
    try:
        otra.execute(
            select(_DEFINICION.c.id).where(_DEFINICION.c.id == creada.id).with_for_update()
        )
        hilo.start()
        hilo.join(1.0)
        assert hilo.is_alive(), "el guardado no espero el bloqueo de la otra conexion"
        assert revisor.cambios == [], "el revisor corrio sin tener el bloqueo"
    finally:
        otra.commit()
        otra.close()
    hilo.join(PLAZO)

    assert resultado["vista"].version.numero == 2, resultado
    assert len(revisor.cambios) == 1 and revisor.bloqueada == [True]


def test_criterio_19_si_otra_conexion_guarda_antes_la_misma_base_es_409_y_no_corre_el_revisor(
    engine,
) -> None:
    revisor = Revisor(engine)
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    hilo, resultado = _guardar_en_hilo(servicio, creada.id, _dato(), version_base=1)

    otra = engine.connect()
    try:
        otra.execute(
            select(_DEFINICION.c.id).where(_DEFINICION.c.id == creada.id).with_for_update()
        )
        otra.execute(
            insert(_VERSION).values(
                definicion_id=creada.id, numero=2, contenido={"columnas": [{"nombre": "x"}]}
            )
        )
        hilo.start()
        hilo.join(1.0)
        assert hilo.is_alive()
    finally:
        otra.commit()
        otra.close()
    hilo.join(PLAZO)

    error = resultado.get("error")
    assert isinstance(error, VersionVigenteCambio), resultado
    assert (error.version_base, error.vigente) == (1, 2)
    assert revisor.cambios == []
    assert _estado(engine, creada.id)[1] == [1, 2]


def test_criterio_19_sin_version_base_el_revisor_recibe_la_base_leida_bajo_el_bloqueo(
    engine,
) -> None:
    revisor = Revisor(engine)
    servicio = _servicio(engine, revisor)
    creada = servicio.crear(_dato()).definicion
    # Lo que otra conexion guarda mientras este guardado espera: una sola columna.
    nueva = {"columnas": [{"nombre": "destino"}]}
    hilo, resultado = _guardar_en_hilo(servicio, creada.id, _dato(_columna("destino", 0, origen=0)))

    otra = engine.connect()
    try:
        otra.execute(
            select(_DEFINICION.c.id).where(_DEFINICION.c.id == creada.id).with_for_update()
        )
        otra.execute(insert(_VERSION).values(definicion_id=creada.id, numero=2, contenido=nueva))
        hilo.start()
        hilo.join(1.0)
        assert hilo.is_alive()
    finally:
        otra.commit()
        otra.close()
    hilo.join(PLAZO)

    assert resultado["vista"].version.numero == 3, resultado
    (cambio,) = revisor.cambios
    assert (cambio.version_base, cambio.base, cambio.origenes) == (2, nueva, (0,))
