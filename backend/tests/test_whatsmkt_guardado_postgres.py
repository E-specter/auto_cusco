"""El guardado conjunto del mensaje de WhatsMKT contra PostgreSQL real (T-WM-B11; RF-WM-48).

La corre `architec` con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada, que
`conftest.py` exige). Lo que solo se ve con la base: que el candado sea de verdad un lock de
PostgreSQL que otra conexion respeta y que se suelta al salir, el orden de escritura (la definicion
queda antes que el mensaje), el 409 con las versiones reales y la carrera de dos conexiones. Va por
la API con las dependencias reales. Limpia lo que crea y restituye la configuracion. Datos
sinteticos.
"""

import os
import threading
import time
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, func, select, text

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.adapters.persistence.repositorio_whatsmkt_postgres import (
    CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE,
    RepositorioWhatsmktPostgres,
)
from app.core.entities.nombres import normalizar_nombre
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.plataformas.whatsmkt.contexto import CLAVE_CONTEXTO_MENSAJE
from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.ayudas.guardado_whatsmkt import definicion_inicial, expresion, texto, variable

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba wmb11 "
_DEFINICION = DefinicionCargaGuardada.__table__
NUEVO = "/whatsmkt/mensajes/guardar-con-columnas"
RESUMEN = "/whatsmkt/mensajes/resumen-guardado"


class Base:
    """La base real con una definicion por defecto de prueba."""

    def __init__(self, engine) -> None:
        self.engine = engine
        self.whatsmkt = RepositorioWhatsmktPostgres(engine)
        self.repo_definiciones = RepositorioDefinicionesPostgres(engine)
        definiciones = DefinicionesColumnasService(
            self.repo_definiciones,
            contexto_cartera(CatalogoCartera()),
            RegistroPlataformas([REGLAS_WHATSMKT]),
        )
        self.original = self.whatsmkt.obtener_configuracion()
        dato = {**definicion_inicial(), "nombre": f"{PREFIJO}definicion"}
        self.definicion_id = definiciones.crear(dato).definicion.id
        self.whatsmkt.guardar_configuracion(
            replace(self.original, definicion_defecto_id=self.definicion_id)
        )

    def vigente(self) -> int:
        return self.repo_definiciones.obtener(self.definicion_id).vigente.numero

    def columnas(self) -> list[dict]:
        return self.repo_definiciones.obtener(self.definicion_id).vigente.contenido["columnas"]

    def mensajes(self) -> dict[str, dict]:
        """Los mensajes de la prueba: nombre -> {texto, version, creado_en}."""
        with self.engine.connect() as cx:
            filas = cx.execute(
                text(
                    "SELECT t.nombre, v.numero, v.contenido, v.creado_en "
                    "FROM texto_guardado t JOIN texto_guardado_version v ON v.texto_id = t.id "
                    "WHERE t.contexto = :contexto AND t.nombre LIKE :prefijo"
                ),
                {"contexto": CLAVE_CONTEXTO_MENSAJE, "prefijo": f"{PREFIJO}%"},
            ).all()
        return {
            f.nombre: {"texto": f.contenido["texto"], "version": f.numero, "creado_en": f.creado_en}
            for f in filas
        }

    def pedido(self, *nodos, nombre: str, base: int | None = None, **extra) -> dict:
        return {
            "expresion": expresion(*nodos),
            "nombre": f"{PREFIJO}{nombre}",
            "definicion_id": self.definicion_id,
            "version_base": self.vigente() if base is None else base,
            **extra,
        }

    def limpiar(self) -> None:
        self.whatsmkt.guardar_configuracion(self.original)
        with self.engine.begin() as cx:
            cx.execute(
                text("DELETE FROM texto_guardado WHERE contexto = :c AND nombre LIKE :p"),
                {"c": CLAVE_CONTEXTO_MENSAJE, "p": f"{PREFIJO}%"},
            )
            cx.execute(
                delete(_DEFINICION).where(
                    _DEFINICION.c.nombre_normalizado.startswith(normalizar_nombre(PREFIJO))
                )
            )


@pytest.fixture
def base():
    engine = get_engine()
    estado = Base(engine)
    try:
        yield estado
    finally:
        estado.limpiar()


def _esperando_el_candado(engine) -> int:
    with engine.connect() as cx:
        return cx.execute(
            text(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE wait_event_type = 'Lock' AND wait_event = 'advisory'"
            )
        ).scalar_one()


def _esperar_a(engine, esperando: int) -> None:
    """Hasta que `esperando` sesiones estan detenidas en el candado: sincroniza por la base, no por
    el tiempo."""
    limite = time.monotonic() + 15
    while _esperando_el_candado(engine) < esperando:
        assert time.monotonic() < limite, "nadie llego a esperar el candado"
        time.sleep(0.05)


def _en_un_hilo(resultados: dict, clave: str, ruta: str, cuerpo: dict) -> threading.Thread:
    def pedir() -> None:
        resultados[clave] = TestClient(app).post(ruta, json=cuerpo)

    hilo = threading.Thread(target=pedir)
    hilo.start()
    return hilo


# --- El candado -------------------------------------------------------------------------------


def test_otra_conexion_con_el_lock_hace_esperar_al_guardado_y_se_suelta_al_salir(base) -> None:
    resultados: dict = {}
    pedido = base.pedido(variable("agencia"), nombre="espera")

    with base.engine.connect() as ocupada:
        ocupada.execute(select(func.pg_advisory_xact_lock(CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE)))
        hilo = _en_un_hilo(resultados, "a", NUEVO, pedido)
        _esperar_a(base.engine, 1)
        assert "a" not in resultados and base.mensajes() == {}  # esperando: no escribio nada
        ocupada.rollback()  # suelta el lock

    hilo.join(30)
    assert not hilo.is_alive() and resultados["a"].status_code == 200, resultados["a"].text
    # Al salir del guardado el lock quedo libre: otra conexion lo toma sin esperar.
    with base.engine.begin() as cx:
        libre = cx.execute(
            select(func.pg_try_advisory_xact_lock(CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE))
        ).scalar_one()
    assert libre is True


def test_si_algo_falla_dentro_del_candado_el_lock_se_suelta(base) -> None:
    with pytest.raises(RuntimeError):
        with base.whatsmkt.bloquear_guardado_de_mensaje():
            raise RuntimeError("fallo dentro del candado")

    with base.engine.begin() as cx:
        libre = cx.execute(
            select(func.pg_try_advisory_xact_lock(CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE))
        ).scalar_one()
    assert libre is True


# --- El orden y el 409 ------------------------------------------------------------------------


def test_la_definicion_queda_guardada_antes_que_el_mensaje_y_el_mensaje_apunta_a_su_columna(
    base,
) -> None:
    pedido = base.pedido(
        texto("Debes en "), variable("agencia"), nombre="orden", etiquetas={"1": "Agencia"}
    )
    previo = TestClient(app).post(RESUMEN, json=pedido)

    respuesta = TestClient(app).post(NUEVO, json=pedido)

    assert respuesta.status_code == 200, respuesta.text
    guardado, resumen = respuesta.json(), previo.json()
    # Lo guardado es el resumen previo, mas el id del mensaje nuevo, que antes no existia.
    assert resumen["mensaje"].pop("id") is None and isinstance(guardado["mensaje"].pop("id"), int)
    assert guardado == resumen
    assert base.vigente() == 2 and base.columnas()[3]["etiqueta"] == "Agencia"
    version = base.repo_definiciones.obtener(base.definicion_id).vigente
    mensaje = base.mensajes()[f"{PREFIJO}orden"]
    assert mensaje["texto"] == "Debes en [$MACRO3$]" and mensaje["version"] == 1
    assert version.creado_en < mensaje["creado_en"]  # la definicion se escribio primero


def test_con_una_version_base_vieja_el_409_trae_la_version_real_y_no_escribe(base) -> None:
    viejo = base.pedido(variable("agencia"), nombre="viejo")
    TestClient(app).post(NUEVO, json=base.pedido(variable("region"), nombre="primero"))
    columnas = base.columnas()

    respuesta = TestClient(app).post(NUEVO, json=viejo)

    assert respuesta.status_code == 409
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_desactualizada"
    assert (cuerpo["definicion_id"], cuerpo["nombre"], cuerpo["version"]) == (
        base.definicion_id,
        f"{PREFIJO}definicion",
        2,
    )
    assert base.columnas() == columnas and list(base.mensajes()) == [f"{PREFIJO}primero"]


# --- La carrera con dos conexiones ------------------------------------------------------------


def test_dos_guardados_desde_la_misma_base_terminan_en_200_y_409_sin_pisarse(base) -> None:
    resultados: dict = {}
    en_agencia = base.pedido(variable("agencia"), nombre="agencia")
    en_region = base.pedido(variable("region"), nombre="region")

    with base.engine.connect() as ocupada:
        ocupada.execute(select(func.pg_advisory_xact_lock(CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE)))
        hilos = [
            _en_un_hilo(resultados, "agencia", NUEVO, en_agencia),
            _en_un_hilo(resultados, "region", NUEVO, en_region),
        ]
        _esperar_a(base.engine, 2)  # los dos listos, cada uno en su conexion
        ocupada.rollback()
    for hilo in hilos:
        hilo.join(30)

    estados = sorted(r.status_code for r in resultados.values())
    assert estados == [200, 409], {k: r.text for k, r in resultados.items()}
    ganador = next(k for k, r in resultados.items() if r.status_code == 200)
    perdedor = next(k for k, r in resultados.items() if r.status_code == 409)
    assert resultados[perdedor].json()["version"] == 2
    columnas = base.columnas()
    assert len(columnas) == 4 and base.vigente() == 2
    assert columnas[3]["expresion"]["nodos"][0]["nombre"] == ganador
    mensajes = base.mensajes()
    assert list(mensajes) == [f"{PREFIJO}{ganador}"]
    assert mensajes[f"{PREFIJO}{ganador}"]["texto"] == "[$MACRO3$]"
