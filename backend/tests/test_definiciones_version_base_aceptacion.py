"""Aceptacion de T-HI-B9 (fase 1): la version base y validar sin escribir, sin base de datos.

Cubre los criterios 1 a 6, 9 y 10 (nucleo, sobre el repositorio en memoria) y el 11 (API con
TestClient y el contrato `contratos/openapi.json`). Los criterios 7 y 8, con PostgreSQL y la
carrera, estan en `test_definiciones_version_base_postgres_aceptacion.py`.

Usa solo la interfaz publica del corte: `DefinicionesColumnasService` (`agregar_version` con
`version_base`, `validar_version`), `VersionVigenteCambio` y el repositorio en memoria de las
pruebas. Datos sinteticos.
"""

import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.definiciones_columnas import DefinicionNoEncontrada
from app.core.entities.mapeo import TipoSalida
from app.core.entities.plataformas import ColumnaFija, ReglasPlataforma
from app.core.entities.texto_enriquecido import CodigoTexto
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria

RAIZ = Path(__file__).resolve().parents[2]
CARTERA = contexto_cartera(CatalogoCartera())
RUTA_VERSIONES = "/definiciones-columnas/{definicion_id}/versiones"

# Plataforma sintetica (RF-72): la columna 1 es «destino», fija y de texto; no admite mas columnas.
REGLA = ReglasPlataforma(
    clave="b9_una_fija",
    etiqueta="B9 una fija",
    columnas_fijas=(ColumnaFija(1, "destino", None, TipoSalida.TEXTO),),
    tipo_resto=TipoSalida.TEXTO,
    admite_mas_columnas=False,
)


def _version_vigente_cambio():
    # Import perezoso: en fase 1 la excepcion aun no existe. Asi solo fallan las pruebas que la
    # usan, no el archivo entero. TODO fase 2: pasar a import de cabecera.
    from app.core.entities.definiciones_columnas import VersionVigenteCambio

    return VersionVigenteCambio


def _servicio(*reglas: ReglasPlataforma, repositorio=None):
    repo = repositorio if repositorio is not None else RepositorioEnMemoria()
    return DefinicionesColumnasService(repo, CARTERA, RegistroPlataformas(reglas)), repo


def _columna(nombre: str, orden: int) -> dict:
    variable = {"tipo": "variable", "nombre": "titular", "funciones": []}
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": [variable]}}


def _dato(nombre: str | None = "SMS", *columnas: dict, **extra) -> dict:
    cuerpo = {"columnas": list(columnas) or [_columna("a", 0)], **extra}
    if nombre is not None:
        cuerpo["nombre"] = nombre
    return cuerpo


def _problemas(llamada) -> list[tuple]:
    """Los problemas de una llamada que debe fallar, como (codigo, columna, segmento, campo)."""
    with pytest.raises(DefinicionInvalida) as error:
        llamada()
    return [(p.problema.codigo, p.columna, p.segmento, p.campo) for p in error.value.problemas]


def _instantanea(repo: RepositorioEnMemoria, definicion_id: int) -> tuple:
    definicion = repo.obtener(definicion_id)
    return definicion.versiones, definicion.actualizado_en


# --- Criterio 1: sin version base, como hoy -------------------------------------------------------


def test_criterio_1_sin_version_base_la_version_siguiente_queda_vigente() -> None:
    servicio, _ = _servicio()
    id_ = servicio.crear(_dato()).definicion.id

    vista = servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)))

    assert vista.version.numero == 2
    assert vista.definicion.vigente.numero == 2
    assert vista.definicion.vigente.contenido["columnas"][0]["nombre"] == "b"
    assert [v.numero for v in vista.definicion.versiones] == [1, 2]


# --- Criterio 2: version base igual a la vigente --------------------------------------------------


def test_criterio_2_version_base_igual_a_la_vigente_guarda_la_siguiente() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    actualizado_antes = repo.obtener(id_).actualizado_en

    primera = servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)), version_base=1)
    segunda = servicio.agregar_version(id_, _dato("SMS", _columna("c", 0)), version_base=2)

    assert (primera.version.numero, segunda.version.numero) == (2, 3)
    assert segunda.definicion.vigente.numero == 3
    assert [v.numero for v in segunda.definicion.versiones] == [1, 2, 3]
    # Lo contrario del criterio 4: guardar una version si mueve actualizado_en.
    assert repo.obtener(id_).actualizado_en > actualizado_antes


# --- Criterio 3: version base distinta de la vigente ----------------------------------------------


def test_criterio_3_version_base_menor_que_la_vigente_lanza_el_cambio() -> None:
    servicio, _ = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)))  # ahora la vigente es la 2

    with pytest.raises(_version_vigente_cambio()) as error:
        servicio.agregar_version(id_, _dato("SMS", _columna("c", 0)), version_base=1)

    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (
        id_,
        1,
        2,
    )


def test_criterio_3_version_base_mayor_que_la_vigente_lanza_el_cambio() -> None:
    servicio, _ = _servicio()
    id_ = servicio.crear(_dato()).definicion.id

    with pytest.raises(_version_vigente_cambio()) as error:
        servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)), version_base=3)

    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (
        id_,
        3,
        1,
    )


# --- Criterio 4: con version base distinta no se escribe nada -------------------------------------


def test_criterio_4_con_version_base_distinta_no_se_escribe_nada() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    antes = _instantanea(repo, id_)

    with pytest.raises(_version_vigente_cambio()):
        servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)), version_base=7)

    assert _instantanea(repo, id_) == antes


# --- Criterio 5: definicion inexistente -----------------------------------------------------------


@pytest.mark.parametrize("version_base", [None, 1])
def test_criterio_5_definicion_inexistente_da_no_encontrada(version_base: int | None) -> None:
    servicio, _ = _servicio()

    with pytest.raises(DefinicionNoEncontrada) as error:
        servicio.agregar_version(99, _dato("SMS", _columna("b", 0)), version_base=version_base)

    assert error.value.definicion_id == 99


# --- Criterio 6: el dato invalido gana a la version base desactualizada ---------------------------


def test_criterio_6_dato_invalido_gana_a_una_version_base_desactualizada() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    antes = _instantanea(repo, id_)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, {"nombre": "SMS", "columnas": []}, version_base=9)

    assert error.value.problemas
    assert _instantanea(repo, id_) == antes


# --- Criterio 9: validar un dato valido no escribe ------------------------------------------------


def test_criterio_9_validar_un_dato_valido_devuelve_none_y_no_escribe() -> None:
    servicio, repo = _servicio()
    definicion = servicio.crear(_dato()).definicion
    antes = _instantanea(repo, definicion.id)

    resultado = servicio.validar_version(definicion, _dato("SMS", _columna("b", 0)))

    assert resultado is None
    assert _instantanea(repo, definicion.id) == antes
    assert [v.numero for v in repo.obtener(definicion.id).versiones] == [1]
    # Nada quedo consumido: la siguiente version sigue siendo la 2.
    assert (
        servicio.agregar_version(definicion.id, _dato("SMS", _columna("b", 0))).version.numero == 2
    )


# --- Criterio 10: validar un dato invalido da los problemas de agregar ----------------------------


def test_criterio_10_validar_con_nombre_distinto_da_los_problemas_de_agregar() -> None:
    servicio, repo = _servicio()
    definicion = servicio.crear(_dato()).definicion
    dato = _dato("Otro nombre", _columna("b", 0))

    validados = _problemas(lambda: servicio.validar_version(definicion, dato))
    agregados = _problemas(lambda: servicio.agregar_version(definicion.id, dato))

    assert validados == agregados
    assert "nombre" in [t[3] for t in validados]
    assert [v.numero for v in repo.obtener(definicion.id).versiones] == [1]


def test_criterio_10_validar_con_otra_plataforma_da_los_problemas_de_agregar() -> None:
    servicio, repo = _servicio(REGLA)
    definicion = servicio.crear(
        _dato("SMS", _columna("destino", 0), plataforma="b9_una_fija")
    ).definicion
    dato = _dato("SMS", _columna("destino", 0), plataforma="otra")

    validados = _problemas(lambda: servicio.validar_version(definicion, dato))
    agregados = _problemas(lambda: servicio.agregar_version(definicion.id, dato))

    assert validados == agregados
    assert "plataforma" in [t[3] for t in validados]
    assert [v.numero for v in repo.obtener(definicion.id).versiones] == [1]


def test_criterio_10_validar_contra_la_regla_de_la_plataforma_rf72() -> None:
    servicio, repo = _servicio(REGLA)
    definicion = servicio.crear(
        _dato("SMS", _columna("destino", 0), plataforma="b9_una_fija")
    ).definicion
    incumple = _dato("SMS", _columna("otra", 0))  # sin «destino» y con una columna de mas

    validados = _problemas(lambda: servicio.validar_version(definicion, incumple))
    agregados = _problemas(lambda: servicio.agregar_version(definicion.id, incumple))

    assert validados == agregados
    codigos = [t[0] for t in validados]
    assert CodigoTexto.PLATAFORMA_COLUMNA_FIJA_AUSENTE in codigos
    assert CodigoTexto.PLATAFORMA_COLUMNAS_DE_MAS in codigos
    assert [v.numero for v in repo.obtener(definicion.id).versiones] == [1]

    cumple = _dato("SMS", _columna("destino", 0), plataforma="b9_una_fija")
    assert servicio.validar_version(definicion, cumple) is None


# --- La comparacion se hace con la vigente del momento de escribir --------------------------------


class RepositorioConOtroGuardado(RepositorioEnMemoria):
    """Doble: otro guardado (sin version base) escribe una version justo antes de la escritura que
    prueba la prueba. Es la carrera que cierra el corte: el servicio ya tiene la vigente de antes y
    otro guardado la cambia antes de que la version base se compare."""

    def __init__(self) -> None:
        super().__init__()
        self.ajenas = 0

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        if self.ajenas == 0:
            self.ajenas += 1
            super().agregar_version(definicion_id, {"columnas": [{"nombre": "ajena"}]})
        return super().agregar_version(
            definicion_id, contenido, version_base=version_base, bajo_bloqueo=bajo_bloqueo
        )


def test_la_comparacion_usa_la_vigente_del_momento_de_escribir() -> None:
    repo = RepositorioConOtroGuardado()
    servicio, _ = _servicio(repositorio=repo)
    id_ = servicio.crear(_dato()).definicion.id

    with pytest.raises(_version_vigente_cambio()) as error:
        servicio.agregar_version(id_, _dato("SMS", _columna("c", 0)), version_base=1)

    assert error.value.vigente == 2
    versiones = repo.obtener(id_).versiones
    assert [v.numero for v in versiones] == [
        1,
        2,
    ]  # la del otro guardado; la nuestra no se escribio
    assert versiones[1].contenido["columnas"][0]["nombre"] == "ajena"


# --- Criterio 11: la API responde igual y el contrato no cambia -----------------------------------


@pytest.fixture
def cliente():
    registro = RegistroPlataformas([REGLA])
    servicio = DefinicionesColumnasService(RepositorioEnMemoria(), CARTERA, registro)
    app.dependency_overrides[obtener_servicio_definiciones] = lambda: servicio
    app.dependency_overrides[obtener_registro_plataformas] = lambda: registro
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _crear(cliente: TestClient) -> int:
    respuesta = cliente.post("/definiciones-columnas", json=_dato("SMS", _columna("a", 0)))
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def test_criterio_11_una_version_nueva_responde_201_y_queda_vigente(cliente) -> None:
    id_ = _crear(cliente)

    respuesta = cliente.post(
        RUTA_VERSIONES.format(definicion_id=id_), json=_dato("SMS", _columna("b", 0))
    )

    assert respuesta.status_code == 201
    assert (respuesta.json()["version_vigente"], respuesta.json()["version"]["numero"]) == (2, 2)


def test_criterio_11_una_version_invalida_responde_400(cliente) -> None:
    id_ = _crear(cliente)

    respuesta = cliente.post(RUTA_VERSIONES.format(definicion_id=id_), json={"columnas": []})

    assert respuesta.status_code == 400


def test_criterio_11_una_definicion_inexistente_responde_404(cliente) -> None:
    respuesta = cliente.post(
        RUTA_VERSIONES.format(definicion_id=999), json=_dato("SMS", _columna("b", 0))
    )

    assert respuesta.status_code == 404


def test_criterio_11_la_ruta_de_versiones_sigue_igual_que_el_contrato() -> None:
    contrato = json.loads((RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8"))

    assert app.openapi()["paths"][RUTA_VERSIONES] == contrato["paths"][RUTA_VERSIONES]
