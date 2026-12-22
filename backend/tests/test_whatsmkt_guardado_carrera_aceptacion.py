"""Aceptacion de T-WM-B11 (fase 1): la carrera del 409, criterio 14, en memoria.

Dos guardados conjuntos a la vez, desde la misma version base y con columnas distintas. Un doble
de la definicion detiene la escritura de la primera hasta que la prueba suelta la puerta, para que
la segunda llegue mientras la primera tiene el candado. Con `threading.Lock` como candado, la
segunda espera y responde 409 sin escribir. La prueba falla si se quita el candado (la segunda
llega a escribir) o si se quita la comparacion de versiones (la segunda escribe despues).

Usa el montaje de `test_api_whatsmkt_guardado_aceptacion.py` (asuncion A1). Datos sinteticos.
"""

import threading
import time

from fastapi.testclient import TestClient

from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria
from tests.test_api_whatsmkt_guardado_aceptacion import (
    GUARDAR_EXISTENTE,
    crear_mundo,
    f,
    guardado_de,
    t,
    v,
)

PLAZO = 10  # segundos para cada espera: una prueba colgada falla en vez de bloquear
VENTANA = 1.0  # segundos que se espera para ver si la segunda escritura llega a la definicion


class DefinicionesBloqueantes(RepositorioEnMemoria):
    """Doble: cada escritura de version se detiene hasta que la prueba suelta la puerta. Cuenta
    cuantas han llegado a la escritura."""

    def __init__(self) -> None:
        super().__init__()
        self.puerta = threading.Event()
        self.primera_llego = threading.Event()
        self.llegadas = 0
        self._cuenta = threading.Lock()

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        with self._cuenta:
            self.llegadas += 1
        self.primera_llego.set()
        self.puerta.wait(timeout=PLAZO)
        return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)


def _pedir(url: str, cuerpo: dict, salida: dict, clave: str) -> None:
    salida[clave] = TestClient(app).post(url, json=cuerpo)


def test_criterio_14_dos_guardados_a_la_vez_desde_la_misma_version_gana_uno() -> None:
    candado = threading.Lock()
    defs = DefinicionesBloqueantes()
    mundo = crear_mundo(defs=defs, candado=lambda: candado)
    otro = mundo.textos.crear("whatsmkt.mensaje", "Cobranza", {"texto": "Cuota [$MACRO1$]"})

    a = guardado_de(mundo, mundo.preventivo, t("Hola "), v("titular", f("primeros", 4)))
    b = guardado_de(mundo, otro.id, t("Cuota "), v("telefono"))
    url_b = GUARDAR_EXISTENTE.format(texto_id=otro.id)
    url_a = GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo)
    respuestas: dict = {}

    primero = threading.Thread(target=_pedir, args=(url_a, a, respuestas, "a"), daemon=True)
    primero.start()
    assert defs.primera_llego.wait(PLAZO), "el primer guardado no llego a escribir"

    segundo = threading.Thread(target=_pedir, args=(url_b, b, respuestas, "b"), daemon=True)
    segundo.start()
    # Con el candado, el segundo espera fuera de la escritura. Sin el, llega a la definicion.
    limite = time.monotonic() + VENTANA
    while time.monotonic() < limite and defs.llegadas < 2:
        time.sleep(0.02)
    segunda_escritura_llego_mientras_la_primera_escribe = defs.llegadas >= 2

    defs.puerta.set()
    primero.join(PLAZO)
    segundo.join(PLAZO)

    assert not segunda_escritura_llego_mientras_la_primera_escribe, "el candado no ordena"
    assert respuestas["a"].status_code == 200
    assert respuestas["b"].status_code == 409
    assert respuestas["b"].json()["codigo"] == "definicion_desactualizada"
    assert respuestas["b"].json()["version"] == 2, "el 409 da la version que gano"

    vigente = defs.obtener(mundo.base).vigente
    assert vigente.numero == 2, "una sola version nueva"
    assert len(vigente.contenido["columnas"]) == 4, "la columna que queda es la del primero"
    assert mundo.textos.obtener(mundo.preventivo).vigente.contenido["texto"] == ("Hola [$MACRO3$]")
    assert mundo.textos.obtener(otro.id).vigente.numero == 1, "el perdedor no toco su mensaje"
