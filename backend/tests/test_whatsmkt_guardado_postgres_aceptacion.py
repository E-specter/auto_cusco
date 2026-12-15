"""Aceptacion de T-WM-B11 (fase 1): el guardado conjunto contra PostgreSQL real (`@postgres`).

Criterios 9, 12, 14 y 15 por el camino real: el servicio que arma la aplicacion (sin sustituir sus
dependencias), el candado de PostgreSQL y las tablas de verdad. La carrera del criterio 14 se
corre con dos clientes en hilos, cada uno con su conexion. Sus datos llevan el prefijo propio y se
borran al terminar; la configuracion de WhatsMKT se restaura.

No la corre quien escribe el codigo: la corre leader_architec sobre `auto_cusco_test`
(`AUTO_CUSCO_DB_TESTS=1`). Datos sinteticos.
"""

import os
import threading
from dataclasses import replace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import DefinicionCargaGuardada, TextoGuardado
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from app.adapters.persistence.repositorio_textos_guardados_postgres import (
    RepositorioTextosGuardadosPostgres,
)
from app.adapters.persistence.repositorio_whatsmkt_postgres import RepositorioWhatsmktPostgres
from app.core.entities.texto_enriquecido import LlamadaFuncion, NodoVariable
from app.core.services.mapeo_campos.serializacion import definicion_a_dict
from app.main import app
from tests.test_whatsmkt_macros_aceptacion import columna_de_macro, columna_numero, definicion

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

PREFIJO = "zz prueba guardado "
CONTEXTO = "whatsmkt.mensaje"
PLAZO = 20  # segundos: una prueba colgada falla en vez de bloquear
BASE = definicion(
    columna_numero(),
    columna_de_macro(1, NodoVariable("titular", (), False)),
    columna_de_macro(2, NodoVariable("region", (LlamadaFuncion("primeros", (8,)),), False)),
)
CONTENIDO_BASE = definicion_a_dict(BASE, con_nombre=False)


def t(valor: str) -> dict:
    return {"tipo": "texto", "valor": valor}


def v(nombre: str, *funciones: dict) -> dict:
    return {"tipo": "variable", "nombre": nombre, "funciones": list(funciones)}


def f(nombre: str, *args: object) -> dict:
    return {"nombre": nombre, "args": list(args)}


def cuerpo(texto_id: int, definicion_id: int, version_base: int, *nodos: dict) -> dict:
    return {
        "texto_id": texto_id,
        "nombre": None,
        "expresion": {"nodos": list(nodos)},
        "definicion_id": definicion_id,
        "version_base": version_base,
    }


class Entorno:
    """Lo que la prueba crea en la base real, con el prefijo, y la configuracion previa."""

    def __init__(self) -> None:
        self.engine = get_engine()
        self.defs = RepositorioDefinicionesPostgres(self.engine)
        self.textos = RepositorioTextosGuardadosPostgres(self.engine)
        self.whatsmkt = RepositorioWhatsmktPostgres(self.engine)
        self.configuracion_previa = self.whatsmkt.obtener_configuracion()
        self.base = self.defs.crear(PREFIJO + "definicion", CONTENIDO_BASE, "whatsmkt")
        self.preventivo = self.textos.crear(
            CONTEXTO, PREFIJO + "preventivo", {"texto": "Hola [$MACRO1$]"}
        )
        self.cobranza = self.textos.crear(
            CONTEXTO, PREFIJO + "cobranza", {"texto": "Cuota [$MACRO1$]"}
        )
        self.whatsmkt.guardar_configuracion(
            replace(self.configuracion_previa, definicion_defecto_id=self.base.id)
        )

    def limpiar(self) -> None:
        self.whatsmkt.guardar_configuracion(self.configuracion_previa)
        with self.engine.begin() as cx:
            cx.execute(
                delete(TextoGuardado.__table__).where(TextoGuardado.nombre.like(PREFIJO + "%"))
            )
            cx.execute(
                delete(DefinicionCargaGuardada.__table__).where(
                    DefinicionCargaGuardada.nombre.like(PREFIJO + "%")
                )
            )

    def versiones_definicion(self) -> int:
        return len(self.defs.obtener(self.base.id).versiones)


@pytest.fixture
def entorno():
    e = Entorno()
    try:
        yield e
    finally:
        e.limpiar()


def _guardar(http: TestClient, texto_id: int, cuerpo_: dict):
    return http.post(f"/whatsmkt/mensajes/{texto_id}/guardar-con-columnas", json=cuerpo_)


def test_criterio_09_guarda_con_el_resumen_previo_en_la_base_real(entorno) -> None:
    http = TestClient(app)
    nodos = (t("Hola "), v("titular", f("primeros", 4)))
    pedido = cuerpo(entorno.preventivo.id, entorno.base.id, 1, *nodos)

    resumen = http.post("/whatsmkt/mensajes/resumen-guardado", json=pedido).json()
    guardado = _guardar(http, entorno.preventivo.id, pedido)

    assert guardado.status_code == 200
    assert guardado.json() == resumen
    assert entorno.versiones_definicion() == 2
    vigente = entorno.textos.obtener(entorno.preventivo.id).vigente
    assert vigente.numero == 2
    assert vigente.contenido["texto"] == "Hola [$MACRO3$]"


def test_criterio_12_el_409_real_con_la_version_vieja(entorno) -> None:
    http = TestClient(app)
    nodos = (t("Hola "), v("titular", f("primeros", 4)))
    primero = _guardar(
        http, entorno.preventivo.id, cuerpo(entorno.preventivo.id, entorno.base.id, 1, *nodos)
    )
    assert primero.status_code == 200

    viejo = _guardar(
        http, entorno.cobranza.id, cuerpo(entorno.cobranza.id, entorno.base.id, 1, *nodos)
    )

    assert viejo.status_code == 409
    assert viejo.json()["codigo"] == "definicion_desactualizada"
    assert viejo.json()["version"] == 2
    assert entorno.versiones_definicion() == 2, "el 409 no escribe"
    assert entorno.textos.obtener(entorno.cobranza.id).vigente.numero == 1


def test_criterio_14_dos_conexiones_a_la_vez_gana_una_y_la_otra_da_409(entorno) -> None:
    respuestas: dict = {}

    def pedir(clave: str, texto_id: int, nodos: tuple) -> None:
        respuestas[clave] = _guardar(
            TestClient(app), texto_id, cuerpo(texto_id, entorno.base.id, 1, *nodos)
        )

    hilos = [
        threading.Thread(
            target=pedir,
            args=("a", entorno.preventivo.id, (t("Hola "), v("titular", f("primeros", 4)))),
            daemon=True,
        ),
        threading.Thread(
            target=pedir,
            args=("b", entorno.cobranza.id, (t("Cuota "), v("telefono"))),
            daemon=True,
        ),
    ]
    for hilo in hilos:
        hilo.start()
    for hilo in hilos:
        hilo.join(PLAZO)

    codigos = sorted(r.status_code for r in respuestas.values())
    assert codigos == [200, 409], "dos guardados desde la misma version: uno gana"
    assert entorno.versiones_definicion() == 2, "una sola version nueva"
    perdedor = next(r for r in respuestas.values() if r.status_code == 409)
    assert perdedor.json()["codigo"] == "definicion_desactualizada"


def test_criterio_15_crear_guarda_un_mensaje_nuevo_en_la_base_real(entorno) -> None:
    http = TestClient(app)
    nombre = PREFIJO + "nuevo"

    respuesta = http.post(
        "/whatsmkt/mensajes/guardar-con-columnas",
        json={
            "texto_id": None,
            "nombre": nombre,
            "expresion": {"nodos": [t("Hola "), v("titular", f("primeros", 4))]},
            "definicion_id": entorno.base.id,
            "version_base": 1,
        },
    )

    assert respuesta.status_code == 200
    creado = entorno.textos.obtener(respuesta.json()["mensaje"]["id"])
    assert (creado.contexto, creado.nombre, creado.vigente.numero) == (CONTEXTO, nombre, 1)
