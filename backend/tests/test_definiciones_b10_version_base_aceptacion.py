"""Aceptacion de T-HI-B10 (fase 1): la version base y el origen de cada columna, y el 409.

Cubre los criterios 1 a 10 y 21 (contrato): el nucleo sobre el repositorio en memoria, la API con
TestClient y `contratos/openapi.json`. Los criterios del gancho de plataforma (11 a 17) estan en
`test_definiciones_b10_revisor_aceptacion.py`; el 18, en
  `test_definiciones_b10_codigos_aceptacion.py`;
la carrera y PostgreSQL (19 y 20), en `test_definiciones_b10_postgres_aceptacion.py`.

Usa solo la interfaz publica del corte: `DefinicionesColumnasService.agregar_version(id, dato,
version_base=...)` con un `origen` por columna en `dato`, `DefinicionInvalida`,
  `VersionVigenteCambio`
y la ruta `POST /definiciones-columnas/{id}/versiones`. Datos sinteticos.
"""

import json
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.definiciones_columnas import VersionVigenteCambio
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
RUTA_CREAR = "/definiciones-columnas"
RUTA_VERSIONES = "/definiciones-columnas/{definicion_id}/versiones"


def _columna(nombre: str, orden: int, **extra: Any) -> dict:
    """Una columna de texto; `extra` lleva el `origen` cuando el criterio lo pide."""
    variable = {"tipo": "variable", "nombre": "titular", "funciones": []}
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": [variable]}, **extra}


def _dato(nombre: str | None = "SMS", *columnas: dict, **extra: Any) -> dict:
    cuerpo = {"columnas": list(columnas) or [_columna("a", 0)], **extra}
    if nombre is not None:
        cuerpo["nombre"] = nombre
    return cuerpo


def _servicio(repositorio=None) -> tuple[DefinicionesColumnasService, Any]:
    repo = repositorio if repositorio is not None else RepositorioEnMemoria()
    return DefinicionesColumnasService(repo, CARTERA), repo


def _problemas(llamada) -> list[tuple]:
    """Los problemas de una llamada que debe fallar, como (codigo, columna, segmento, campo)."""
    with pytest.raises(DefinicionInvalida) as error:
        llamada()
    return [(p.problema.codigo, p.columna, p.segmento, p.campo) for p in error.value.problemas]


def _instantanea(repo: RepositorioEnMemoria, definicion_id: int) -> tuple:
    definicion = repo.obtener(definicion_id)
    return definicion.versiones, definicion.actualizado_en


# --- Criterio 1: sin version base ni origen, como hoy -----------------------------------------


def test_criterio_1_sin_version_base_ni_origen_la_version_siguiente_queda_vigente() -> None:
    servicio, _ = _servicio()
    id_ = servicio.crear(_dato()).definicion.id

    vista = servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)))

    assert vista.version.numero == 2
    assert vista.definicion.vigente.numero == 2
    assert [v.numero for v in vista.definicion.versiones] == [1, 2]


# --- Criterio 2: version base igual a la vigente ----------------------------------------------


def test_criterio_2_version_base_igual_a_la_vigente_guarda_la_siguiente() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato("SMS", _columna("a", 0))).definicion.id
    actualizado_antes = repo.obtener(id_).actualizado_en

    primera = servicio.agregar_version(
        id_, _dato("SMS", _columna("b", 0, origen=0)), version_base=1
    )
    segunda = servicio.agregar_version(
        id_, _dato("SMS", _columna("c", 0, origen=0)), version_base=2
    )

    assert (primera.version.numero, segunda.version.numero) == (2, 3)
    assert segunda.definicion.vigente.numero == 3
    assert repo.obtener(id_).actualizado_en > actualizado_antes


# --- Criterio 3: version base distinta de la vigente ------------------------------------------


def test_criterio_3_version_base_menor_que_la_vigente_lanza_el_cambio() -> None:
    servicio, _ = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)))  # ahora la vigente es la 2

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(id_, _dato("SMS", _columna("c", 0)), version_base=1)

    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (id_, 1, 2)


def test_criterio_3_version_base_mayor_que_la_vigente_lanza_el_cambio() -> None:
    servicio, _ = _servicio()
    id_ = servicio.crear(_dato()).definicion.id

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(id_, _dato("SMS", _columna("b", 0)), version_base=3)

    assert (error.value.definicion_id, error.value.version_base, error.value.vigente) == (id_, 3, 1)


def test_criterio_3_con_version_base_distinta_no_se_escribe_nada() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    antes = _instantanea(repo, id_)

    with pytest.raises(VersionVigenteCambio):
        servicio.agregar_version(id_, _dato("SMS", _columna("b", 0, origen=0)), version_base=7)

    assert _instantanea(repo, id_) == antes


def test_criterio_3_api_version_base_distinta_responde_409_con_los_dos_numeros(cliente) -> None:
    id_ = _crear(cliente)
    assert (
        _versionar(cliente, id_, _dato("SMS", _columna("b", 0)), version_base=1).status_code == 201
    )

    respuesta = _versionar(cliente, id_, _dato("SMS", _columna("c", 0)), version_base=1)

    assert respuesta.status_code == 409, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "version_desactualizada"
    assert (cuerpo["version_base"], cuerpo["vigente"]) == (1, 2)


def test_criterio_3_api_el_409_no_escribe_nada(cliente) -> None:
    id_ = _crear(cliente)
    antes = cliente.get(f"/definiciones-columnas/{id_}").json()

    respuesta = _versionar(cliente, id_, _dato("SMS", _columna("b", 0)), version_base=5)

    assert respuesta.status_code == 409
    despues = cliente.get(f"/definiciones-columnas/{id_}").json()
    assert despues["versiones"] == antes["versiones"]
    assert despues["actualizado_en"] == antes["actualizado_en"]


# --- Criterio 4: el 409 trae siempre dos enteros y su esquema es el de la regla ---------------


def test_criterio_4_el_409_trae_version_base_y_vigente_como_enteros(cliente) -> None:
    id_ = _crear(cliente)

    cuerpo = _versionar(cliente, id_, _dato("SMS", _columna("b", 0)), version_base=4).json()

    assert type(cuerpo["version_base"]) is int
    assert type(cuerpo["vigente"]) is int
    assert "detail" in cuerpo


def test_criterio_4_el_esquema_del_409_se_llama_detalle_version_desactualizada_columnas() -> None:
    documento = app.openapi()
    esquemas = documento["components"]["schemas"]

    assert "DetalleVersionDesactualizadaColumnas" in esquemas
    esquema = esquemas["DetalleVersionDesactualizadaColumnas"]
    assert {"version_base", "vigente"} <= set(esquema.get("required", []))
    assert esquema["properties"]["version_base"]["type"] == "integer"
    assert esquema["properties"]["vigente"]["type"] == "integer"
    # Hereda de DetalleErrorTexto: lleva el motivo y el codigo.
    assert {"detail", "codigo"} <= set(esquema["properties"])
    respuesta_409 = documento["paths"][RUTA_VERSIONES]["post"]["responses"]["409"]
    assert "DetalleVersionDesactualizadaColumnas" in json.dumps(respuesta_409)


# --- Criterio 5: origen fuera de rango --------------------------------------------------------


@pytest.mark.parametrize("origen", [2, 7, -1])
def test_criterio_5_origen_fuera_de_rango_es_400_en_la_columna_que_lo_trae(origen: int) -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), _columna("b", 1))).definicion.id
    antes = _instantanea(repo, id_)
    dato = _dato("SMS", _columna("a", 0, origen=0), _columna("c", 1, origen=origen))

    problemas = _problemas(lambda: servicio.agregar_version(id_, dato, version_base=1))

    assert ("definicion_invalida", 1, None, "origen") in problemas
    assert _instantanea(repo, id_) == antes


def test_criterio_5_origen_fuera_de_rango_en_la_api_es_400_y_no_escribe(cliente) -> None:
    id_ = _crear(cliente, _dato("SMS", _columna("a", 0), _columna("b", 1)))
    dato = _dato("SMS", _columna("a", 0, origen=0), _columna("c", 1, origen=2))

    respuesta = _versionar(cliente, id_, dato)

    assert respuesta.status_code == 400, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_invalida"
    problema = next(p for p in cuerpo["problemas"] if p["campo"] == "origen")
    assert (problema["codigo"], problema["columna"]) == ("definicion_invalida", 1)
    assert cliente.get(f"/definiciones-columnas/{id_}").json()["version_vigente"] == 1


# --- Criterio 6: origen repetido; varios null son validos -------------------------------------


def test_criterio_6_dos_columnas_con_el_mismo_origen_es_400_en_la_segunda() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), _columna("b", 1))).definicion.id
    antes = _instantanea(repo, id_)
    dato = _dato("SMS", _columna("a", 0, origen=0), _columna("c", 1, origen=0))

    problemas = _problemas(lambda: servicio.agregar_version(id_, dato, version_base=1))

    assert ("definicion_invalida", 1, None, "origen") in problemas
    assert _instantanea(repo, id_) == antes


def test_criterio_6_varios_origenes_null_son_validos() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato("SMS", _columna("a", 0))).definicion.id

    vista = servicio.agregar_version(
        id_,
        _dato(
            "SMS",
            _columna("n1", 0, origen=None),
            _columna("n2", 1, origen=None),
            _columna("n3", 2, origen=None),
        ),
        version_base=1,
    )

    assert vista.version.numero == 2


# --- Criterio 7: sin version base, el rango se mide contra la vigente del bloqueo -------------


class RepositorioConOtraVersion(RepositorioEnMemoria):
    """Doble: otro guardado escribe una version de tres columnas justo antes del nuestro, y nuestro
    guardado no trae version base. El servicio ya leyo la version anterior (de dos columnas)."""

    def __init__(self) -> None:
        super().__init__()
        self.ajenas = 0

    def agregar_version(self, definicion_id, contenido, *args, **kwargs):
        if self.ajenas == 0:
            self.ajenas += 1
            super().agregar_version(
                definicion_id, {"columnas": [{"nombre": n} for n in ("x", "y", "z")]}
            )
        return super().agregar_version(definicion_id, contenido, *args, **kwargs)


def test_criterio_7_sin_version_base_el_rango_se_mide_contra_la_vigente_del_bloqueo() -> None:
    repo = RepositorioConOtraVersion()
    servicio, _ = _servicio(repo)
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), _columna("b", 1))).definicion.id
    # Tres columnas con origen 0, 1 y 2: validas contra la vigente de tres columnas que otro guardo
    # justo antes; invalidas contra la de dos que el servicio leyo al empezar.
    dato = _dato(
        "SMS",
        _columna("a", 0, origen=0),
        _columna("b", 1, origen=1),
        _columna("c", 2, origen=2),
    )

    vista = servicio.agregar_version(id_, dato)

    assert vista.version.numero == 3


# --- Criterio 8: el orden de las comprobaciones -----------------------------------------------


def test_criterio_8_dato_invalido_gana_a_la_version_base_desactualizada() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato()).definicion.id
    antes = _instantanea(repo, id_)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, {"nombre": "SMS", "columnas": []}, version_base=9)

    assert error.value.problemas
    assert _instantanea(repo, id_) == antes


def test_criterio_8_dato_valido_con_base_desactualizada_y_origen_fuera_de_rango_es_409() -> None:
    servicio, repo = _servicio()
    id_ = servicio.crear(_dato("SMS", _columna("a", 0))).definicion.id
    dato = _dato("SMS", _columna("b", 0, origen=5))

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(id_, dato, version_base=9)

    assert (error.value.version_base, error.value.vigente) == (9, 1)
    assert [v.numero for v in repo.obtener(id_).versiones] == [1]


def test_criterio_8_api_dato_invalido_con_base_desactualizada_es_400(cliente) -> None:
    id_ = _crear(cliente)

    respuesta = _versionar(cliente, id_, {"nombre": "SMS", "columnas": []}, version_base=9)

    assert respuesta.status_code == 400
    assert respuesta.json()["codigo"] == "definicion_invalida"


def test_criterio_8_api_dato_valido_con_origen_fuera_de_rango_y_base_desactualizada_es_409(
    cliente,
) -> None:
    id_ = _crear(cliente)

    respuesta = _versionar(cliente, id_, _dato("SMS", _columna("b", 0, origen=5)), version_base=9)

    assert respuesta.status_code == 409, respuesta.text
    assert respuesta.json()["codigo"] == "version_desactualizada"


# --- Criterio 9: version base y origen no se guardan ------------------------------------------


def test_criterio_9_version_base_y_origen_no_se_guardan() -> None:
    repo_con, repo_sin = RepositorioEnMemoria(), RepositorioEnMemoria()
    servicio_con, _ = _servicio(repo_con)
    servicio_sin, _ = _servicio(repo_sin)
    id_con = servicio_con.crear(_dato("SMS", _columna("a", 0), _columna("b", 1))).definicion.id
    id_sin = servicio_sin.crear(_dato("SMS", _columna("a", 0), _columna("b", 1))).definicion.id

    servicio_con.agregar_version(
        id_con,
        _dato("SMS", _columna("a", 0, origen=0), _columna("c", 1, origen=None)),
        version_base=1,
    )
    servicio_sin.agregar_version(id_sin, _dato("SMS", _columna("a", 0), _columna("c", 1)))

    guardado = repo_con.obtener(id_con).vigente.contenido
    assert guardado == repo_sin.obtener(id_sin).vigente.contenido
    texto = json.dumps(guardado)
    assert '"origen"' not in texto
    assert '"version_base"' not in texto


# --- Criterio 10: crear no cambia su contrato -------------------------------------------------


def _resuelto(nodo: Any, componentes: dict) -> Any:
    """El esquema con sus `$ref` sustituidos, para ver todas las propiedades que alcanza."""
    if isinstance(nodo, dict):
        if "$ref" in nodo:
            return _resuelto(componentes[nodo["$ref"].rsplit("/", 1)[1]], componentes)
        return {clave: _resuelto(valor, componentes) for clave, valor in nodo.items()}
    if isinstance(nodo, list):
        return [_resuelto(valor, componentes) for valor in nodo]
    return nodo


def _claves_de_propiedades(nodo: Any) -> set[str]:
    claves: set[str] = set()
    if isinstance(nodo, dict):
        claves |= set(nodo.get("properties", {}))
        for valor in nodo.values():
            claves |= _claves_de_propiedades(valor)
    elif isinstance(nodo, list):
        for valor in nodo:
            claves |= _claves_de_propiedades(valor)
    return claves


def _cuerpo_de(ruta: str, metodo: str = "post") -> Any:
    documento = app.openapi()
    cuerpo = documento["paths"][ruta][metodo]["requestBody"]["content"]["application/json"]
    return _resuelto(cuerpo["schema"], documento["components"]["schemas"])


def test_criterio_10_crear_no_acepta_version_base_ni_origen_en_su_esquema() -> None:
    claves = _claves_de_propiedades(_cuerpo_de(RUTA_CREAR))

    assert "version_base" not in claves
    assert "origen" not in claves


def test_criterio_10_versiones_si_lleva_version_base_y_origen_solo_ahi() -> None:
    claves = _claves_de_propiedades(_cuerpo_de(RUTA_VERSIONES))

    assert {"version_base", "origen"} <= claves


def test_criterio_10_el_contrato_de_crear_no_cambia() -> None:
    contrato = json.loads((RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8"))

    assert app.openapi()["paths"][RUTA_CREAR] == contrato["paths"][RUTA_CREAR]


# --- Criterio 21: el contrato y el esquema de la API coinciden --------------------------------


def test_criterio_21_contratos_openapi_json_tiene_el_409_y_la_ruta_de_versiones() -> None:
    contrato = json.loads((RAIZ / "contratos" / "openapi.json").read_text(encoding="utf-8"))
    documento = app.openapi()

    assert (
        contrato["components"]["schemas"]["DetalleVersionDesactualizadaColumnas"]
        == documento["components"]["schemas"]["DetalleVersionDesactualizadaColumnas"]
    )
    assert contrato["paths"][RUTA_VERSIONES] == documento["paths"][RUTA_VERSIONES]


# --- API con TestClient -----------------------------------------------------------------------


@pytest.fixture
def cliente():
    registro = RegistroPlataformas()
    servicio = DefinicionesColumnasService(RepositorioEnMemoria(), CARTERA, registro)
    app.dependency_overrides[obtener_servicio_definiciones] = lambda: servicio
    app.dependency_overrides[obtener_registro_plataformas] = lambda: registro
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


def _crear(cliente: TestClient, dato: dict | None = None) -> int:
    respuesta = cliente.post(
        RUTA_CREAR, json=dato if dato is not None else _dato("SMS", _columna("a", 0))
    )
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def _versionar(cliente: TestClient, id_: int, dato: dict, version_base: int | None = None):
    cuerpo = dict(dato)
    if version_base is not None:
        cuerpo["version_base"] = version_base
    return cliente.post(RUTA_VERSIONES.format(definicion_id=id_), json=cuerpo)


def test_criterio_1_api_sin_version_base_responde_201_y_la_vigente_mas_uno(cliente) -> None:
    id_ = _crear(cliente)

    respuesta = cliente.post(
        RUTA_VERSIONES.format(definicion_id=id_), json=_dato("SMS", _columna("b", 0))
    )

    assert respuesta.status_code == 201, respuesta.text
    assert (respuesta.json()["version_vigente"], respuesta.json()["version"]["numero"]) == (2, 2)


def test_criterio_2_api_version_base_igual_responde_201(cliente) -> None:
    id_ = _crear(cliente)

    respuesta = _versionar(cliente, id_, _dato("SMS", _columna("b", 0, origen=0)), version_base=1)

    assert respuesta.status_code == 201, respuesta.text
    assert respuesta.json()["version_vigente"] == 2


def test_criterio_1_api_una_definicion_inexistente_responde_404(cliente) -> None:
    respuesta = cliente.post(
        RUTA_VERSIONES.format(definicion_id=999), json=_dato("SMS", _columna("b", 0))
    )

    assert respuesta.status_code == 404
