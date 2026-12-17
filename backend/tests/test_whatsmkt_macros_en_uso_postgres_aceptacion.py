"""Aceptacion de T-WM-B16 (fase 1, corregida en fase 2): el veto y los bloqueos con PostgreSQL real,
criterios 20 a 24.

La corre `leader_architec` con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada). Lo que
solo se ve con la base: que el veto no escribe nada cuando veta, que el constructor no espera el
candado del guardado conjunto, que el revisor no espera la fila del mensaje, y que dos escrituras
cruzadas sobre la definicion terminan sin interbloqueo, en los dos orden de llegada.

Las conexiones se sincronizan por la base: `pg_stat_activity` dice cuando una sesion espera un
bloqueo, y una conexion propia tiene el bloqueo que la prueba suelta. Ningun paso espera por el
tiempo. Cada espera de hilo tiene plazo (PLAZO), y cada conexion del motor de la app espera un
bloqueo como mucho PLAZO_DE_BLOQUEO segundos: un interbloqueo que PostgreSQL no ve (el revisor
espera en su segunda conexion, cruzada con la primera) falla con error y no cuelga la corrida ni
la limpieza. Limpia lo que crea y restituye la configuracion. Datos sinteticos.
"""

import os
import threading
import time
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete, event, func, select, text

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.adapters.persistence.repositorio_textos_guardados_postgres import (
    RepositorioTextosGuardadosPostgres,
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
from tests.test_whatsmkt_macros_en_uso_aceptacion import (
    col,
    cuota,
    numero,
    pedido,
    saldo,
    titular,
    txt,
    var,
    vencimiento,
)

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba wmb16 "
PLAZO = 20  # segundos por espera de hilo: un hilo que no termina falla aqui
PLAZO_DE_BLOQUEO = 10  # segundos que una conexion de la app espera un bloqueo antes de fallar
NUEVO = "/whatsmkt/mensajes/guardar-con-columnas"
RUTA_VERSIONES = "/definiciones-columnas/{definicion_id}/versiones"
NOMBRE_DEFINICION = f"{PREFIJO}definicion"
NOMBRE_NUEVO = f"{PREFIJO}nuevo"
NOMBRE_PREVENTIVO = f"{PREFIJO}preventivo"
_DEFINICION = DefinicionCargaGuardada.__table__


class Base:
    """La definicion de prueba (macros 1, 2, 3 y 4) con su mensaje «Preventivo», que usa las macros
    1 y 3, y la configuracion apuntando a ella. Al limpiar restituye la configuracion original."""

    def __init__(self, engine) -> None:
        self.engine = engine
        self.whatsmkt = RepositorioWhatsmktPostgres(engine)
        self.repo_definiciones = RepositorioDefinicionesPostgres(engine)
        self.repo_textos = RepositorioTextosGuardadosPostgres(engine)
        self.original = self.whatsmkt.obtener_configuracion()
        servicio = DefinicionesColumnasService(
            self.repo_definiciones,
            contexto_cartera(CatalogoCartera()),
            RegistroPlataformas([REGLAS_WHATSMKT]),
        )
        self.definicion_id = servicio.crear(
            {
                "nombre": NOMBRE_DEFINICION,
                "plataforma": "whatsmkt",
                **pedido(numero(), titular(), vencimiento(), cuota(), saldo()),
            }
        ).definicion.id
        self.mensaje_id = self.repo_textos.crear(
            CLAVE_CONTEXTO_MENSAJE, NOMBRE_PREVENTIVO, {"texto": "Hola [$MACRO1$] cuota [$MACRO3$]"}
        ).id
        self.whatsmkt.guardar_configuracion(
            replace(self.original, definicion_defecto_id=self.definicion_id)
        )

    def vigente(self) -> int:
        return self.repo_definiciones.obtener(self.definicion_id).vigente.numero

    def versiones(self) -> int:
        return len(self.repo_definiciones.obtener(self.definicion_id).versiones)

    def columnas(self) -> list:
        return self.repo_definiciones.obtener(self.definicion_id).vigente.contenido["columnas"]

    def nombres_de_mensajes(self) -> set[str]:
        with self.engine.connect() as cx:
            filas = cx.execute(
                text(
                    "SELECT nombre FROM texto_guardado "
                    "WHERE contexto = :contexto AND nombre LIKE :prefijo"
                ),
                {"contexto": CLAVE_CONTEXTO_MENSAJE, "prefijo": f"{PREFIJO}%"},
            ).all()
        return {fila.nombre for fila in filas}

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


@pytest.fixture(autouse=True)
def plazo_de_bloqueo():
    """Cada conexion del motor de la app espera un bloqueo como mucho PLAZO_DE_BLOQUEO segundos.
    Es el motor global: sus conexiones abiertas se cierran al entrar y al salir, y el evento se
    quita al terminar."""
    motor = get_engine()

    def al_conectar(conexion, _registro) -> None:
        cursor = conexion.cursor()
        cursor.execute(f"SET lock_timeout = '{PLAZO_DE_BLOQUEO}s'")
        cursor.close()
        conexion.commit()  # un SET sin confirmar se deshace al devolver la conexion

    motor.dispose()
    event.listen(motor, "connect", al_conectar)
    try:
        yield
    finally:
        event.remove(motor, "connect", al_conectar)
        motor.dispose()


@pytest.fixture
def base():
    estado = Base(get_engine())
    try:
        yield estado
    finally:
        estado.limpiar()


def cliente() -> TestClient:
    """Un 500 (p. ej. un lock_timeout dentro del revisor) llega como respuesta, no como excepcion
    dentro del hilo: la prueba falla con el codigo, y la corrida sigue."""
    return TestClient(app, raise_server_exceptions=False)


def cuerpo_de_version(*columnas: dict, version_base: int = 1) -> dict:
    return {
        "nombre": NOMBRE_DEFINICION,
        "plataforma": "whatsmkt",
        **pedido(*columnas),
        "version_base": version_base,
    }


def guardado_nuevo(base: Base, *nodos: dict, version_base: int = 1) -> dict:
    return {
        "expresion": {"nodos": list(nodos)},
        "nombre": NOMBRE_NUEVO,
        "definicion_id": base.definicion_id,
        "version_base": version_base,
    }


def _en_un_hilo(resultados: dict, clave: str, ruta: str, cuerpo: dict) -> threading.Thread:
    def pedir() -> None:
        resultados[clave] = cliente().post(ruta, json=cuerpo)

    hilo = threading.Thread(target=pedir, daemon=True)
    hilo.start()
    return hilo


def _esperando_un_bloqueo(engine) -> int:
    with engine.connect() as cx:
        return cx.execute(
            text(
                "SELECT count(*) FROM pg_stat_activity "
                "WHERE wait_event_type = 'Lock' AND datname = current_database() "
                "AND pid <> pg_backend_pid()"
            )
        ).scalar_one()


def _candados_del_guardado(engine) -> int:
    """Los candados consultivos que tienen otras sesiones: el del guardado conjunto, si lo tiene."""
    with engine.connect() as cx:
        return cx.execute(
            text(
                "SELECT count(*) FROM pg_locks "
                "WHERE locktype = 'advisory' AND granted AND pid <> pg_backend_pid()"
            )
        ).scalar_one()


def _esperar_bloqueos(engine, cuantos: int) -> None:
    """Hasta que `cuantos` sesiones estan detenidas en un bloqueo: sincroniza por la base."""
    limite = time.monotonic() + PLAZO
    while _esperando_un_bloqueo(engine) < cuantos:
        assert time.monotonic() < limite, f"no llegaron {cuantos} sesiones a esperar un bloqueo"
        time.sleep(0.05)


def _fila_de_la_definicion(base: Base):
    return select(_DEFINICION.c.id).where(_DEFINICION.c.id == base.definicion_id).with_for_update()


def _ruta(base: Base) -> str:
    return RUTA_VERSIONES.format(definicion_id=base.definicion_id)


# --- Criterio 20: el veto y el guardado permitido con los repositorios reales ------------------


def test_criterio_20_el_veto_con_repositorios_reales_responde_400_y_no_escribe(base: Base) -> None:
    respuesta = cliente().post(
        _ruta(base), json=cuerpo_de_version(numero(0), titular(1), vencimiento(2), saldo(4))
    )

    assert respuesta.status_code == 400, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_invalida"
    (problema,) = cuerpo["problemas"]
    assert problema["codigo"] == "regla_de_la_plataforma"
    assert problema["codigo_contexto"] == "macro_en_uso_borrar"
    assert problema["parametros"]["n"] == 4
    assert f"«{NOMBRE_PREVENTIVO}»" in problema["parametros"]["lista"]
    assert base.vigente() == 1 and base.versiones() == 1


def test_criterio_20_el_constructor_guarda_si_no_mueve_ninguna_macro(base: Base) -> None:
    respuesta = cliente().post(
        _ruta(base),
        json=cuerpo_de_version(
            numero(0),
            titular(1),
            vencimiento(2),
            cuota(3),
            saldo(4),
            col("extra", txt("x"), origen=None),
        ),
    )

    assert respuesta.status_code == 201, respuesta.text
    assert base.vigente() == 2


def test_criterio_20_el_guardado_conjunto_con_macro_en_uso_guarda_sus_columnas(base: Base) -> None:
    respuesta = cliente().post(
        NUEVO, json=guardado_nuevo(base, txt("Hola "), var("titular"), txt(" en "), var("agencia"))
    )

    assert respuesta.status_code == 200, respuesta.text
    assert base.vigente() == 2
    assert NOMBRE_NUEVO in base.nombres_de_mensajes()


# --- Criterio 21: el constructor no espera el candado del guardado conjunto --------------------


def test_criterio_21_con_el_candado_tomado_el_constructor_responde_sin_esperar(base: Base) -> None:
    resultados: dict = {}
    mueve_la_cuota = cuerpo_de_version(numero(0), titular(1), vencimiento(2), saldo(4), cuota(3))

    with base.engine.connect() as ocupada:
        ocupada.execute(select(func.pg_advisory_xact_lock(CLAVE_BLOQUEO_GUARDADO_DE_MENSAJE)))
        hilo = _en_un_hilo(resultados, "constructor", _ruta(base), mueve_la_cuota)
        hilo.join(PLAZO)
        sin_esperar = not hilo.is_alive()
        ocupada.rollback()  # suelta el candado en cualquier caso
    hilo.join(PLAZO)

    assert sin_esperar, "el constructor espero el candado del guardado conjunto"
    respuesta = resultados["constructor"]
    assert respuesta.status_code == 400, respuesta.text
    problema = respuesta.json()["problemas"][0]
    assert problema["codigo_contexto"] == "macro_en_uso_mover"
    assert problema["parametros"]["n"] == 4
    assert base.versiones() == 1


# --- Criterio 22: el revisor lee el texto con su fila bloqueada, sin esperar --------------------


def test_criterio_22_con_la_fila_del_mensaje_bloqueada_el_revisor_responde_sin_esperar(
    base: Base,
) -> None:
    resultados: dict = {}
    borra_la_cuota = cuerpo_de_version(numero(0), titular(1), vencimiento(2), saldo(4))

    with base.engine.connect() as ocupada:
        ocupada.execute(
            text("SELECT id FROM texto_guardado WHERE id = :id FOR UPDATE"),
            {"id": base.mensaje_id},
        )
        hilo = _en_un_hilo(resultados, "constructor", _ruta(base), borra_la_cuota)
        hilo.join(PLAZO)
        sin_esperar = not hilo.is_alive()
        ocupada.rollback()
    hilo.join(PLAZO)

    assert sin_esperar, "el revisor espero la fila del mensaje"
    respuesta = resultados["constructor"]
    assert respuesta.status_code == 400, respuesta.text
    problema = respuesta.json()["problemas"][0]
    assert problema["codigo_contexto"] == "macro_en_uso_borrar"
    assert problema["parametros"]["n"] == 4
    assert base.versiones() == 1


# --- Criterio 23: dos escrituras cruzadas sobre la misma definicion ----------------------------

CODIGO_CON_VICTORIA = {"constructor": 201, "guardado": 200}


def test_criterio_23_guardado_y_constructor_cruzados_terminan_sin_interbloqueo_y_gana_uno(
    base: Base,
) -> None:
    resultados: dict = {}
    agrega_columna = cuerpo_de_version(
        numero(0),
        titular(1),
        vencimiento(2),
        cuota(3),
        saldo(4),
        col("extra", txt("x"), origen=None),
    )
    nuevo = guardado_nuevo(base, txt("Hola "), var("agencia"))

    with base.engine.connect() as cerrojo:
        # La fila de la definicion queda bloqueada: los dos llegan a esperarla, cada uno en su
        # conexion, y ninguno puede escribir hasta que la prueba suelte.
        cerrojo.execute(_fila_de_la_definicion(base))
        hilos = [
            _en_un_hilo(resultados, "guardado", NUEVO, nuevo),
            _en_un_hilo(resultados, "constructor", _ruta(base), agrega_columna),
        ]
        _esperar_bloqueos(base.engine, 2)
        cerrojo.rollback()
    for hilo in hilos:
        hilo.join(PLAZO)

    assert not any(hilo.is_alive() for hilo in hilos), "hubo interbloqueo o una espera sin plazo"
    ganadores = [k for k, r in resultados.items() if r.status_code in (200, 201)]
    perdedores = [k for k, r in resultados.items() if r.status_code == 409]
    assert len(ganadores) == 1 and len(perdedores) == 1, {k: r.text for k, r in resultados.items()}
    ganador, perdedor = ganadores[0], perdedores[0]
    assert resultados[ganador].status_code == CODIGO_CON_VICTORIA[ganador], resultados[ganador].text
    esperado = (
        "version_desactualizada" if perdedor == "constructor" else "definicion_desactualizada"
    )
    assert resultados[perdedor].json()["codigo"] == esperado
    assert base.versiones() == 2, "una sola version nueva"
    assert len(base.columnas()) == 6, "la base (5) mas la columna del ganador"
    assert (NOMBRE_NUEVO in base.nombres_de_mensajes()) == (ganador == "guardado")


def test_criterio_23_constructor_que_mueve_en_cola_primero_no_se_interbloquea(
    base: Base,
) -> None:
    # El orden inverso: el constructor entra primero a la cola de la fila y su revisor lee los
    # textos bajo ese bloqueo; el guardado conjunto ya tiene el candado y espera la misma fila. Si
    # el revisor tomara el candado, cada uno espera al otro desde conexiones distintas: PostgreSQL
    # no lo ve, y la prueba falla por el plazo de bloqueo, sin colgarse.
    resultados: dict = {}
    mueve_la_cuota = cuerpo_de_version(numero(0), titular(1), vencimiento(2), saldo(4), cuota(3))
    nuevo = guardado_nuevo(base, txt("Hola "), var("agencia"))

    with base.engine.connect() as cerrojo:
        cerrojo.execute(_fila_de_la_definicion(base))
        hilos = [_en_un_hilo(resultados, "constructor", _ruta(base), mueve_la_cuota)]
        _esperar_bloqueos(base.engine, 1)  # el constructor queda primero en la cola de la fila
        hilos.append(_en_un_hilo(resultados, "guardado", NUEVO, nuevo))
        _esperar_bloqueos(base.engine, 2)  # el guardado ya tomo el candado y espera la fila
        assert _candados_del_guardado(base.engine) >= 1, "el guardado conjunto no tomo el candado"
        cerrojo.rollback()
    for hilo in hilos:
        hilo.join(PLAZO)

    assert not any(hilo.is_alive() for hilo in hilos), "hubo interbloqueo o una espera sin plazo"
    constructor = resultados["constructor"]
    # Un 500 aqui suele ser el lock_timeout del revisor (la respuesta no trae el motivo).
    assert constructor.status_code == 400, constructor.text
    problema = constructor.json()["problemas"][0]
    assert problema["codigo_contexto"] == "macro_en_uso_mover"
    assert problema["parametros"]["n"] == 4
    assert resultados["guardado"].status_code == 200, resultados["guardado"].text
    assert base.versiones() == 2, "solo la version del guardado conjunto"
    assert len(base.columnas()) == 6, "la base (5) mas «agencia»"
    assert NOMBRE_NUEVO in base.nombres_de_mensajes()


# --- Criterio 24: el 409 del criterio 16 con dos conexiones reales -----------------------------


def test_criterio_24_con_dos_conexiones_el_guardado_desde_la_version_vieja_recibe_409(
    base: Base,
) -> None:
    resultados: dict = {}
    agrega_columna = cuerpo_de_version(
        numero(0),
        titular(1),
        vencimiento(2),
        cuota(3),
        saldo(4),
        col("extra", txt("x"), origen=None),
    )
    nuevo = guardado_nuevo(base, txt("Hola "), var("agencia"), version_base=1)

    with base.engine.connect() as cerrojo:
        cerrojo.execute(_fila_de_la_definicion(base))
        constructor = _en_un_hilo(resultados, "constructor", _ruta(base), agrega_columna)
        _esperar_bloqueos(base.engine, 1)  # el constructor queda primero en la cola de la fila
        guardado = _en_un_hilo(resultados, "guardado", NUEVO, nuevo)
        _esperar_bloqueos(base.engine, 2)  # el guardado ya leyo la version 1 y espera la misma fila
        cerrojo.rollback()
    for hilo in (constructor, guardado):
        hilo.join(PLAZO)

    assert resultados["constructor"].status_code == 201, resultados["constructor"].text
    respuesta = resultados["guardado"]
    assert respuesta.status_code == 409, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_desactualizada"
    assert (cuerpo["definicion_id"], cuerpo["nombre"], cuerpo["version"]) == (
        base.definicion_id,
        NOMBRE_DEFINICION,
        2,
    )
    assert base.versiones() == 2, "solo la version del constructor"
    assert len(base.columnas()) == 6, "la base (5) mas la columna del constructor"
    assert NOMBRE_NUEVO not in base.nombres_de_mensajes(), "el mensaje no se escribio"
