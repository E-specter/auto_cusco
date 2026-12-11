"""Aceptacion de T-NUC-B1: al arrancar, la API procesa en segundo plano las versiones en cola.

La aplicacion se arranca con `TestClient` como contexto. El servicio de ingesta que
usa el arranque (`app.main.crear_servicio_ingesta`) se sustituye por un
`IngestaSabanaService` real sobre un repositorio en memoria y un lector falso. Las
esperas sondean el estado con un tope de segundos; nunca duermen un tiempo fijo largo.
Solo datos sinteticos.
"""

import logging
import os
import threading
import time
from collections.abc import Callable
from contextlib import contextmanager
from datetime import date

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import delete

import app.main as principal
from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.api.health import get_health_service
from app.core.entities.carga import EstadoCarga
from app.core.entities.lectura_tabla import FormatoTabla, OpcionesLectura, TablaLeida
from app.core.entities.sabana import ArchivoIlegible, HojaSabana
from app.core.services.health_service import HealthStatus
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from tests.test_ingesta_servicio import RepositorioEnMemoria, _hoja, _pagare
from tests.test_sabana_normalizador import _fila_sintetica

TERMINADA = EstadoCarga.TERMINADA
FALLIDA = EstadoCarga.FALLIDA
EN_COLA = EstadoCarga.EN_COLA
PROCESANDO = EstadoCarga.PROCESANDO


class RepositorioArranque(RepositorioEnMemoria):
    """Repositorio en memoria con la consulta de la cola del puerto.

    Las versiones de la cola salen ordenadas por id, como promete el puerto. El registro de
    consultas vive fuera de `__dict__`: `transaccion()` restaura `__dict__` al fallar, y la
    consulta puede hacerse dentro de una transaccion que falla a proposito.
    """

    _consultas: list[list[int]] = []

    def __init__(self) -> None:
        super().__init__()
        self.falla_cola: Exception | None = None

    @property
    def consultas_cola(self) -> list[list[int]]:
        return RepositorioArranque._consultas

    def ids_en_cola(self) -> list[int]:
        ids = sorted(cid for cid, c in self.cargas.items() if c["estado"] is EN_COLA)
        RepositorioArranque._consultas.append(ids)
        if self.falla_cola is not None:
            raise self.falla_cola
        return ids


class LectorArranque:
    """Lector falso: la hoja y el error dependen del contenido del archivo."""

    def __init__(self) -> None:
        self.hojas: dict[bytes, HojaSabana] = {}
        self.errores: dict[bytes, Exception] = {}
        self.bloqueos: dict[bytes, threading.Event] = {}
        self.al_leer: Callable[[bytes], None] | None = None
        self.llamadas: list[bytes] = []
        self.entrado = threading.Event()
        self.max_simultaneas = 0
        self._activas = 0
        self._cerrojo = threading.Lock()

    def leer(
        self, contenido: bytes, nombre_archivo: str, opciones: OpcionesLectura = OpcionesLectura()
    ) -> TablaLeida:
        with self._cerrojo:
            self.llamadas.append(contenido)
            self._activas += 1
            self.max_simultaneas = max(self.max_simultaneas, self._activas)
        try:
            # Ventana corta para que dos lecturas se solapen si el recorrido fuera paralelo.
            time.sleep(0.02)
            if self.al_leer is not None:
                self.al_leer(contenido)
            if contenido in self.bloqueos:
                self.entrado.set()
                self.bloqueos[contenido].wait(timeout=10)
            if contenido in self.errores:
                raise self.errores[contenido]
            hoja = self.hojas.get(contenido) or _hoja(_fila_sintetica(Pagare=_pagare(1)))
            return TablaLeida(
                formato=FormatoTabla.XLSX,
                hojas=(hoja.nombre,),
                hoja=hoja.nombre,
                separador=None,
                codificacion=None,
                fila_cabecera=hoja.fila_cabecera,
                cabeceras=hoja.cabeceras,
                filas=hoja.filas,
            )
        finally:
            with self._cerrojo:
                self._activas -= 1


class _MapeadorSinVencidos:
    def descartar_vencidos(self) -> int:
        return 0


class _SaludOk:
    def check(self) -> HealthStatus:
        return HealthStatus(api=True, database=True)


def _montar() -> tuple[IngestaSabanaService, RepositorioArranque, LectorArranque]:
    RepositorioArranque._consultas.clear()
    repo = RepositorioArranque()
    lector = LectorArranque()
    return IngestaSabanaService(repo, lector), repo, lector


@contextmanager
def _aplicacion(monkeypatch, fabrica: Callable[[], object], lector: LectorArranque):
    """Arranca la API con `TestClient` y el servicio sustituido. Al salir libera los bloqueos."""
    monkeypatch.setattr(principal, "crear_servicio_ingesta", fabrica)
    monkeypatch.setattr(principal, "crear_servicio_mapeador", _MapeadorSinVencidos)
    monkeypatch.setitem(principal.app.dependency_overrides, get_health_service, _SaludOk)
    try:
        with TestClient(principal.app) as cliente:
            yield cliente
    finally:
        for evento in lector.bloqueos.values():
            evento.set()


def _esperar(condicion: Callable[[], bool], segundos: float = 5.0) -> bool:
    limite = time.monotonic() + segundos
    while not condicion():
        if time.monotonic() > limite:
            return False
        time.sleep(0.01)
    return True


def _estado(repo: RepositorioArranque, carga_id: int) -> EstadoCarga | None:
    return repo.cargas.get(carga_id, {}).get("estado")


def _en_cola(servicio: IngestaSabanaService, dia: int, contenido: bytes) -> int:
    fecha = date(2026, 9, dia)
    return servicio.registrar_carga(fecha, f"sabana-{dia}.xlsb", contenido).carga.id


def _errores_logueados(caplog) -> list[logging.LogRecord]:
    return [r for r in caplog.records if r.levelno >= logging.ERROR]


def _avisos_logueados(caplog) -> list[logging.LogRecord]:
    return [r for r in caplog.records if r.levelno >= logging.WARNING]


# ---------- criterios 1 y 2: lo que quedo a medias o en cola ----------


def test_arranque_procesa_una_version_que_quedo_en_procesando(monkeypatch) -> None:
    servicio, repo, lector = _montar()
    cid = _en_cola(servicio, 1, b"sabana-uno")
    repo.tomar_para_procesar(cid)  # como si el proceso se hubiera cortado a mitad

    with _aplicacion(monkeypatch, lambda: servicio, lector):
        assert _esperar(lambda: _estado(repo, cid) is TERMINADA), "no quedo terminada"

    assert lector.llamadas == [b"sabana-uno"]


def test_arranque_procesa_una_version_que_ya_estaba_en_cola(monkeypatch) -> None:
    servicio, repo, lector = _montar()
    cid = _en_cola(servicio, 1, b"sabana-uno")

    with _aplicacion(monkeypatch, lambda: servicio, lector):
        assert _esperar(lambda: _estado(repo, cid) is TERMINADA), "no quedo terminada"

    assert lector.llamadas == [b"sabana-uno"]


# ---------- criterio 3: de a una y de la mas vieja a la mas nueva ----------


def test_versiones_en_cola_se_procesan_de_a_una_y_por_id(monkeypatch) -> None:
    servicio, repo, lector = _montar()
    vieja = _en_cola(servicio, 1, b"sabana-1")
    repo.tomar_para_procesar(vieja)  # la mas vieja vuelve a la cola al arrancar
    media = _en_cola(servicio, 2, b"sabana-2")
    nueva = _en_cola(servicio, 3, b"sabana-3")

    with _aplicacion(monkeypatch, lambda: servicio, lector):
        assert _esperar(
            lambda: all(_estado(repo, c) is TERMINADA for c in (vieja, media, nueva))
        ), "no todas quedaron terminadas"

    assert lector.llamadas == [b"sabana-1", b"sabana-2", b"sabana-3"]
    assert lector.max_simultaneas == 1


# ---------- criterio 4: una que falla no frena a las demas ----------


@pytest.mark.parametrize(
    "error, estado_esperado",
    [
        (ArchivoIlegible("archivo sintetico ilegible"), FALLIDA),
        (RuntimeError("falla inesperada sintetica"), None),
    ],
    ids=["archivo_ilegible", "excepcion_inesperada"],
)
def test_una_version_que_falla_no_frena_a_las_siguientes(
    monkeypatch, error: Exception, estado_esperado: EstadoCarga | None
) -> None:
    servicio, repo, lector = _montar()
    mala = _en_cola(servicio, 1, b"sabana-mala")
    buena_1 = _en_cola(servicio, 2, b"sabana-buena-1")
    buena_2 = _en_cola(servicio, 3, b"sabana-buena-2")
    lector.errores[b"sabana-mala"] = error

    with _aplicacion(monkeypatch, lambda: servicio, lector):
        assert _esperar(lambda: _estado(repo, buena_2) is TERMINADA), "la cola se frenó"

    assert _estado(repo, buena_1) is TERMINADA
    assert lector.llamadas == [b"sabana-mala", b"sabana-buena-1", b"sabana-buena-2"]
    if estado_esperado is not None:
        assert _estado(repo, mala) is estado_esperado
    else:
        assert _estado(repo, mala) is not TERMINADA


# ---------- criterio 5: las que ya no estan en cola se saltan ----------


@pytest.mark.parametrize("como", ["tomada_por_otra_subida", "eliminada"])
def test_una_version_que_ya_no_esta_en_cola_se_salta_sin_error(
    monkeypatch, caplog, como: str
) -> None:
    servicio, repo, lector = _montar()
    primera = _en_cola(servicio, 1, b"sabana-uno")
    saltada = _en_cola(servicio, 2, b"sabana-dos")
    ultima = _en_cola(servicio, 3, b"sabana-tres")

    def cambiar_la_segunda(contenido: bytes) -> None:
        # Mientras se procesa la primera, otra subida toma la segunda o se borra.
        if contenido != b"sabana-uno":
            return
        if como == "eliminada":
            repo.eliminar_carga(saltada)
        else:
            repo.tomar_para_procesar(saltada)

    lector.al_leer = cambiar_la_segunda
    caplog.set_level(logging.DEBUG)

    with _aplicacion(monkeypatch, lambda: servicio, lector):
        assert _esperar(lambda: _estado(repo, ultima) is TERMINADA), "el recorrido se frenó"

    assert _estado(repo, primera) is TERMINADA
    assert b"sabana-dos" not in lector.llamadas
    assert _errores_logueados(caplog) == []
    if como == "eliminada":
        assert saltada not in repo.cargas
    else:
        assert _estado(repo, saltada) is PROCESANDO


# ---------- criterio 6: el arranque no se bloquea ----------


def test_el_arranque_no_se_bloquea_mientras_un_procesamiento_espera(monkeypatch) -> None:
    servicio, repo, lector = _montar()
    lenta = _en_cola(servicio, 1, b"sabana-lenta")
    despues = _en_cola(servicio, 2, b"sabana-despues")
    liberar = threading.Event()
    lector.bloqueos[b"sabana-lenta"] = liberar

    inicio = time.monotonic()
    with _aplicacion(monkeypatch, lambda: servicio, lector) as cliente:
        arranque = time.monotonic() - inicio
        assert arranque < 3, f"el arranque esperó al procesamiento ({arranque:.1f} s)"
        assert lector.entrado.wait(5), "el procesamiento nunca llegó a la lectura"
        assert _estado(repo, lenta) is PROCESANDO, "la versión no quedó esperando"

        respuesta = cliente.get("/health")
        assert respuesta.status_code == 200

        liberar.set()

    assert _esperar(lambda: _estado(repo, lenta) is TERMINADA)
    assert _esperar(lambda: _estado(repo, despues) is TERMINADA)


# ---------- criterio 7: la base no responde al arrancar ----------


def test_base_caida_al_crear_el_servicio_la_api_arranca_igual(monkeypatch, caplog) -> None:
    _, _, lector = _montar()

    def fabrica_caida():
        raise RuntimeError("base sintetica caida MARCA-BASE-7A")

    caplog.set_level(logging.DEBUG)
    with _aplicacion(monkeypatch, fabrica_caida, lector) as cliente:
        respuesta = cliente.get("/health")

    assert respuesta.status_code == 200
    assert _avisos_logueados(caplog), "no quedo ningun aviso en el log"
    assert "RuntimeError" in caplog.text
    assert "MARCA-BASE-7A" not in caplog.text


def test_base_caida_durante_el_recorrido_no_tumba_la_api(monkeypatch, caplog) -> None:
    servicio, repo, lector = _montar()
    _en_cola(servicio, 1, b"sabana-uno")
    repo.falla_cola = RuntimeError("base sintetica caida MARCA-BASE-7B")
    caplog.set_level(logging.DEBUG)

    with _aplicacion(monkeypatch, lambda: servicio, lector) as cliente:
        assert _esperar(lambda: len(repo.consultas_cola) >= 1), "el recorrido no consulto la cola"
        respuesta = cliente.get("/health")

    assert respuesta.status_code == 200
    assert _avisos_logueados(caplog), "no quedo ningun aviso en el log"
    assert "RuntimeError" in caplog.text
    assert "MARCA-BASE-7B" not in caplog.text


# ---------- criterio 8: sin cola, nada que hacer ----------


def test_sin_versiones_en_cola_el_arranque_no_procesa_nada(monkeypatch, caplog) -> None:
    servicio, repo, lector = _montar()
    ok = _en_cola(servicio, 1, b"sabana-uno")
    rota = _en_cola(servicio, 2, b"sabana-rota")
    lector.errores[b"sabana-rota"] = ArchivoIlegible("archivo sintetico ilegible")
    servicio.procesar_carga(ok)
    servicio.procesar_carga(rota)
    assert (_estado(repo, ok), _estado(repo, rota)) == (TERMINADA, FALLIDA)
    lector.llamadas.clear()
    caplog.set_level(logging.DEBUG)

    with _aplicacion(monkeypatch, lambda: servicio, lector) as cliente:
        assert _esperar(lambda: len(repo.consultas_cola) >= 1), "el recorrido no consulto la cola"
        respuesta = cliente.get("/health")

    assert respuesta.status_code == 200
    assert lector.llamadas == []
    assert (_estado(repo, ok), _estado(repo, rota)) == (TERMINADA, FALLIDA)
    assert _errores_logueados(caplog) == []


# ---------- criterio 9: logs sin mensajes de excepcion ni valores de la sabana ----------


def test_los_logs_no_incluyen_mensajes_de_excepcion_ni_valores_de_la_sabana(
    monkeypatch, caplog
) -> None:
    servicio, repo, lector = _montar()
    mala = _en_cola(servicio, 1, b"sabana-mala")
    buena = _en_cola(servicio, 2, b"sabana-buena")
    lector.errores[b"sabana-mala"] = RuntimeError("MENSAJE-EXCEPCION-SINTETICO-77")
    lector.hojas[b"sabana-buena"] = _hoja(
        _fila_sintetica(Pagare=_pagare(5), Titular="VALOR-SABANA-SINTETICO-88")
    )
    caplog.set_level(logging.DEBUG)

    with _aplicacion(monkeypatch, lambda: servicio, lector):
        assert _esperar(lambda: _estado(repo, buena) is TERMINADA), "la cola se frenó"

    assert _estado(repo, mala) is not TERMINADA
    texto = caplog.text
    assert "RuntimeError" in texto, "el aviso debe llevar el tipo de la excepcion"
    assert "MENSAJE-EXCEPCION-SINTETICO-77" not in texto
    assert "VALOR-SABANA-SINTETICO-88" not in texto
    assert _pagare(5) not in texto


# ---------- puerto: ids_en_cola contra PostgreSQL (solo la corre leader_architec) ----------

FECHA_COLA_PG = date(2099, 2, 20)


def _limpiar_cola_pg(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(Carga.__table__).where(Carga.__table__.c.fecha_corte == FECHA_COLA_PG))
        cx.execute(
            delete(CargaAuditoria.__table__).where(
                CargaAuditoria.__table__.c.fecha_corte == FECHA_COLA_PG
            )
        )


@pytest.mark.postgres
@pytest.mark.skipif(
    os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
    reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
)
def test_ids_en_cola_en_postgres_devuelve_solo_las_en_cola_por_id() -> None:
    engine = get_engine()
    _limpiar_cola_pg(engine)
    try:
        repo = RepositorioCargasPostgres(engine)
        servicio = IngestaSabanaService(repo, LectorTabla())
        ids = [
            servicio.registrar_carga(
                FECHA_COLA_PG, f"sabana-{n}.xlsb", f"contenido-cola-{n}".encode()
            ).carga.id
            for n in range(1, 4)
        ]
        with repo.transaccion() as sesion:
            sesion.tomar_para_procesar(ids[0])  # sale de la cola
        with repo.transaccion() as sesion:
            en_cola = sesion.ids_en_cola()

        assert en_cola == sorted(en_cola)
        assert [i for i in en_cola if i in ids] == ids[1:]
    finally:
        _limpiar_cola_pg(engine)
