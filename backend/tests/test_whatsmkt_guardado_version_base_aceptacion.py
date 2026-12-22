"""Aceptacion de T-WM-B16 (fase 1): el guardado conjunto usa la version base, criterios 15 a 19.

Por HTTP, con el montaje de `test_api_whatsmkt_guardado_aceptacion.py` (sus helpers, no sus
pruebas) y el registro real de `obtener_registro_plataformas()`. Los dobles de la definicion anotan
la firma con la que llega cada escritura (`version_base`), y los de los textos anotan las lecturas
que ocurren mientras se escribe la definicion: son las del revisor (D7 y D8).

El criterio 18 es estatico: lee `guardado.py` con `ast`, sin importarlo. Datos sinteticos.
"""

import ast
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api import definiciones_columnas
from app.api.definiciones_columnas import obtener_registro_plataformas
from app.core.entities.plataformas import CambioDeVersion
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria
from tests.test_api_whatsmkt_guardado_aceptacion import (
    CONTENIDO_BASE,
    GUARDAR_EXISTENTE,
    REGISTRO,
    crear_mundo,
    f,
    guardado_de,
    t,
    v,
    versiones_de,
)
from tests.textos_memoria import RepositorioTextosEnMemoria

BACKEND = Path(__file__).resolve().parents[1]
RUTA_GUARDADO = BACKEND / "app" / "core" / "services" / "plataformas" / "whatsmkt" / "guardado.py"
FIRMA_DEL_PUERTO = ["definicion_id", "contenido", "version_base", "bajo_bloqueo"]
NOMBRE_BASE = "Contactos WhatsMKT"


def nodos_con_columnas_nuevas() -> tuple:
    return (
        t("Hola "),
        v("titular", f("primeros", 4)),
        t(", tu cuota vence el "),
        v("region", f("primeros", 8)),
    )


@pytest.fixture
def http() -> TestClient:
    return TestClient(app)


class DefinicionesEspia(RepositorioEnMemoria):
    """Doble: anota el `version_base` con el que llega cada escritura de version."""

    def __init__(self) -> None:
        super().__init__()
        self.version_bases: list = []

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        self.version_bases.append(version_base)
        return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)


def test_criterio_15_con_columnas_nuevas_la_definicion_recibe_la_version_base(http) -> None:
    defs = DefinicionesEspia()
    mundo = crear_mundo(defs=defs)

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos_con_columnas_nuevas(), version_base=1),
    )

    assert respuesta.status_code == 200, respuesta.text
    assert defs.version_bases == [1]


def test_criterio_15_la_version_base_es_la_del_plan_si_la_definicion_ya_iba_en_dos(http) -> None:
    defs = DefinicionesEspia()
    mundo = crear_mundo(defs=defs)
    # Una version previa escrita sin pasar por el espia: la vigente pasa a ser la 2.
    RepositorioEnMemoria.agregar_version(defs, mundo.base, CONTENIDO_BASE)

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos_con_columnas_nuevas(), version_base=2),
    )

    assert respuesta.status_code == 200, respuesta.text
    assert defs.version_bases == [2]


class DefinicionesQueCambian(RepositorioEnMemoria):
    """Doble: otra escritura llega entre la comparacion del guardado y su escritura. Antes de la
    primera escritura con `version_base` (la del guardado), otra escribe la version 2."""

    def __init__(self) -> None:
        super().__init__()
        self.otra: dict | None = None

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        if version_base is not None and self.otra is None:
            vigente = self.definiciones[definicion_id].vigente.contenido
            columnas = [*vigente["columnas"]]
            columnas.append({**columnas[-1], "nombre": "otra", "orden": len(columnas)})
            self.otra = {**vigente, "columnas": columnas}
            RepositorioEnMemoria.agregar_version(self, definicion_id, self.otra)
        return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)


def test_criterio_16_si_la_definicion_cambia_antes_de_escribir_es_409_y_no_escribe_nada(
    http,
) -> None:
    defs = DefinicionesQueCambian()
    mundo = crear_mundo(defs=defs)

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos_con_columnas_nuevas(), version_base=1),
    )

    assert respuesta.status_code == 409, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_desactualizada"
    assert (cuerpo["definicion_id"], cuerpo["nombre"], cuerpo["version"]) == (
        mundo.base,
        NOMBRE_BASE,
        2,
    ), "los datos de la definicion de ahora"
    assert versiones_de(mundo) == (2, 1), "solo la version de la otra escritura; el mensaje, igual"
    assert defs.obtener(mundo.base).vigente.contenido == defs.otra, "ninguna columna del guardado"
    assert mundo.textos.obtener(mundo.preventivo).vigente.numero == 1


class Vigilia:
    """Lo que el revisor lee de los textos mientras se escribe una version de definicion."""

    def __init__(self) -> None:
        self.dentro = False
        self.lecturas = 0


class DefinicionesVigiladas(RepositorioEnMemoria):
    def __init__(self, vigilia: Vigilia) -> None:
        super().__init__()
        self.vigilia = vigilia

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        self.vigilia.dentro = True
        try:
            return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)
        finally:
            self.vigilia.dentro = False


class TextosVigilados(RepositorioTextosEnMemoria):
    def __init__(self, vigilia: Vigilia) -> None:
        super().__init__()
        self.vigilia = vigilia

    def _contar(self) -> None:
        if self.vigilia.dentro:
            self.vigilia.lecturas += 1

    def listar(self, contexto, incluir_deshabilitados=False):
        self._contar()
        return super().listar(contexto, incluir_deshabilitados)

    def obtener(self, texto_id):
        self._contar()
        return super().obtener(texto_id)


def _leer_con(monkeypatch, mundo) -> None:
    """El revisor real pide sus textos a la fabrica del registro (la base de datos): aqui, a los
    textos del doble, para que cada lectura del revisor pase por el contador."""
    monkeypatch.setattr(
        definiciones_columnas,
        "obtener_servicio_textos_guardados",
        lambda *_: TextosGuardadosService(mundo.textos, REGISTRO),
    )


def test_criterio_17_con_el_registro_real_agregar_columnas_no_veta_ni_lee_los_textos(
    http, monkeypatch
) -> None:
    vigilia = Vigilia()
    # «Preventivo» usa la macro 1 (el titular): hay macros en uso y el cambio no las mueve.
    mundo = crear_mundo(defs=DefinicionesVigiladas(vigilia), textos=TextosVigilados(vigilia))
    _leer_con(monkeypatch, mundo)

    respuesta = http.post(
        GUARDAR_EXISTENTE.format(texto_id=mundo.preventivo),
        json=guardado_de(mundo, mundo.preventivo, *nodos_con_columnas_nuevas(), version_base=1),
    )

    assert respuesta.status_code == 200, respuesta.text
    assert mundo.defs.obtener(mundo.base).vigente.numero == 2
    assert vigilia.lecturas == 0, "el revisor no debe leer los textos si nada se borra ni se mueve"


def test_criterio_17_control_el_revisor_del_registro_si_lee_los_textos_al_borrar(
    monkeypatch,
) -> None:
    # Sin este control, el 0 de arriba podria ser un contador que nunca cuenta.
    vigilia = Vigilia()
    mundo = crear_mundo(textos=TextosVigilados(vigilia))
    _leer_con(monkeypatch, mundo)
    nombres = ("número", "titular", "vencimiento", "cuota", "saldo")
    cambio = CambioDeVersion(
        definicion_id=mundo.base,
        version_base=1,
        base={"columnas": [{"nombre": n} for n in nombres]},
        nuevo={"columnas": [{"nombre": n} for n in nombres if n != "cuota"]},
        origenes=(0, 1, 2, 4),
    )
    vigilia.dentro = True

    obtener_registro_plataformas().revisor("whatsmkt")(cambio)

    assert vigilia.lecturas >= 1, "el revisor real debe leer los textos cuando se borra una columna"


def test_criterio_18_guardado_llama_a_validar_version_y_a_ningun_validar_ajeno() -> None:
    arbol = ast.parse(RUTA_GUARDADO.read_text(encoding="utf-8"))
    atributos = [nodo for nodo in ast.walk(arbol) if isinstance(nodo, ast.Attribute)]

    ajenos = [
        nodo.lineno
        for nodo in atributos
        if nodo.attr.startswith("_validar")
        and not (isinstance(nodo.value, ast.Name) and nodo.value.id == "self")
    ]
    assert ajenos == [], "guardado.py no usa el _validar de otro servicio"
    assert any(nodo.attr == "validar_version" for nodo in atributos), (
        "el plan valida con validar_version"
    )


def test_criterio_19_ningun_doble_whatsmkt_de_definiciones_se_queda_con_dos_argumentos() -> None:
    tests = BACKEND / "tests"
    archivos = [
        *sorted(tests.glob("test_*whatsmkt*.py")),
        *sorted((tests / "ayudas").glob("*whatsmkt*.py")),
    ]
    assert archivos, "no hay archivos de WhatsMKT que revisar"

    incumplen = []
    for ruta in archivos:
        arbol = ast.parse(ruta.read_text(encoding="utf-8"))
        for nodo in ast.walk(arbol):
            if not (isinstance(nodo, ast.FunctionDef) and nodo.name == "agregar_version"):
                continue
            nombres = [a.arg for a in nodo.args.args][1:]  # sin self
            if nombres[:1] == ["definicion_id"] and nombres[:4] != FIRMA_DEL_PUERTO:
                incumplen.append(f"{ruta.name}:{nodo.lineno}")

    assert incumplen == [], f"dobles con la firma de dos argumentos: {incumplen}"
