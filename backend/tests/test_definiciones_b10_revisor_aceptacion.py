"""Aceptacion de T-HI-B10 (fase 1): el gancho de la plataforma al guardar una version (criterios 11
  a 17).

Una plataforma de prueba registra un revisor con `RegistroPlataformas.registrar(reglas,
revisar_cambio=...)`. El revisor corre dentro del guardado, despues de comparar la version base y de
revisar los origenes, y veta el cambio con sus propios problemas (`ProblemaDeCambio`). Ninguna
plataforma real registra revisor en este corte.

Usa `CambioDeVersion`, `ProblemaDeCambio` y `RegistroPlataformas.registrar(..., revisar_cambio=)`
(forma en el corte). Lo que se comprueba bajo el bloqueo (criterio 19) esta en el archivo
  `@postgres`.
Datos sinteticos.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.definiciones_columnas import VersionVigenteCambio
from app.core.entities.plataformas import CambioDeVersion, ProblemaDeCambio, ReglasPlataforma
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria

CARTERA = contexto_cartera(CatalogoCartera())
RUTA_VERSIONES = "/definiciones-columnas/{definicion_id}/versiones"
RUTA_CREAR = "/definiciones-columnas"

# Plataformas sinteticas, sin columnas fijas: cualquier contenido de texto cumple su regla.
REVISADA = ReglasPlataforma(clave="b10_revisada", etiqueta="B10 revisada")
OTRA = ReglasPlataforma(clave="b10_otra", etiqueta="B10 otra")
SIN_REVISOR = ReglasPlataforma(clave="b10_sin_revisor", etiqueta="B10 sin revisor")


class Revisor:
    """Doble: anota cada llamada y devuelve los problemas que se le dan."""

    def __init__(self, *problemas) -> None:
        self.problemas = problemas
        self.llamadas: list = []

    def __call__(self, cambio):
        self.llamadas.append(cambio)
        return list(self.problemas)


def _columna(nombre: str, orden: int, **extra) -> dict:
    variable = {"tipo": "variable", "nombre": "titular", "funciones": []}
    return {"nombre": nombre, "orden": orden, "expresion": {"nodos": [variable]}, **extra}


def _dato(nombre: str | None = "SMS", *columnas: dict, **extra) -> dict:
    cuerpo = {"columnas": list(columnas) or [_columna("a", 0)], **extra}
    if nombre is not None:
        cuerpo["nombre"] = nombre
    return cuerpo


def _registro(revisores: dict[ReglasPlataforma, object]) -> RegistroPlataformas:
    """Un registro con cada plataforma; las que tienen revisor lo registran con `revisar_cambio`."""
    registro = RegistroPlataformas()
    for reglas, revisor in revisores.items():
        if revisor is None:
            registro.registrar(reglas)
        else:
            registro.registrar(reglas, revisar_cambio=revisor)
    return registro


def _servicio(registro: RegistroPlataformas, repo: RepositorioEnMemoria | None = None):
    repo = repo if repo is not None else RepositorioEnMemoria()
    return DefinicionesColumnasService(repo, CARTERA, registro), repo


def _problemas_de(llamada) -> list:
    with pytest.raises(DefinicionInvalida) as error:
        llamada()
    return list(error.value.problemas)


# --- Criterio 11: el revisor recibe el cambio completo ----------------------------------------


def test_criterio_11_el_revisor_recibe_el_cambio_con_base_nuevo_y_origenes() -> None:
    revisor = Revisor()
    servicio, repo = _servicio(_registro({REVISADA: revisor}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_revisada")).definicion.id
    base_antes = dict(repo.obtener(id_).vigente.contenido)
    assert revisor.llamadas == [], "crear una definicion no corre la revision de versiones"

    servicio.agregar_version(
        id_,
        _dato(
            "SMS",
            _columna("a", 0, origen=0),
            _columna("c", 1, origen=None),
            plataforma="b10_revisada",
        ),
        version_base=1,
    )

    (cambio,) = revisor.llamadas
    assert isinstance(cambio, CambioDeVersion)
    assert cambio.definicion_id == id_
    assert cambio.version_base == 1
    assert dict(cambio.base) == base_antes
    assert dict(cambio.nuevo) == repo.obtener(id_).vigente.contenido
    assert tuple(cambio.origenes) == (0, None)


def test_criterio_11_los_origenes_siguen_el_orden_de_las_columnas_nuevas() -> None:
    revisor = Revisor()
    servicio, repo = _servicio(_registro({REVISADA: revisor}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_revisada")).definicion.id

    # La columna nueva va primero en el pedido, pero se guarda por su orden: su origen va con ella.
    servicio.agregar_version(
        id_,
        _dato(
            "SMS",
            _columna("c", 1, origen=None),
            _columna("a", 0, origen=0),
            plataforma="b10_revisada",
        ),
        version_base=1,
    )

    (cambio,) = revisor.llamadas
    assert [c["nombre"] for c in cambio.nuevo["columnas"]] == ["a", "c"]
    assert tuple(cambio.origenes) == (0, None)


# --- Criterio 12: el veto sale con sus problemas y no escribe ---------------------------------


def test_criterio_12_el_veto_da_un_problema_por_cada_uno_con_su_contexto_y_no_escribe() -> None:
    veto = ProblemaDeCambio(
        codigo_contexto="macro_en_uso_borrar",
        detalle="Una macro en uso no se puede borrar",
        columna=1,
        parametros={"macro": "[$MACRO1$]"},
    )
    servicio, repo = _servicio(_registro({REVISADA: Revisor(veto)}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_revisada")).definicion.id
    antes = (repo.obtener(id_).versiones, repo.obtener(id_).actualizado_en)

    problemas = _problemas_de(
        lambda: servicio.agregar_version(
            id_,
            _dato("SMS", _columna("a", 0, origen=0), _columna("b", 1), plataforma="b10_revisada"),
            version_base=1,
        )
    )

    assert len(problemas) == 1
    problema = problemas[0]
    assert problema.problema.codigo == "regla_de_la_plataforma"
    assert problema.problema.codigo_contexto == "macro_en_uso_borrar"
    assert problema.problema.detalle == "Una macro en uso no se puede borrar"
    assert problema.columna == 1
    assert dict(problema.problema.parametros) == {"macro": "[$MACRO1$]"}
    assert (repo.obtener(id_).versiones, repo.obtener(id_).actualizado_en) == antes


def test_criterio_12_un_veto_sin_columna_ni_parametros_lleva_null() -> None:
    veto = ProblemaDeCambio(codigo_contexto="otra_regla", detalle="Sobre toda la definicion")
    servicio, _ = _servicio(_registro({REVISADA: Revisor(veto)}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_revisada")).definicion.id

    (problema,) = _problemas_de(
        lambda: servicio.agregar_version(
            id_, _dato("SMS", _columna("a", 0, origen=0), plataforma="b10_revisada"), version_base=1
        )
    )

    assert problema.columna is None
    assert problema.problema.parametros is None


def test_criterio_12_api_el_veto_responde_400_con_los_campos_de_la_regla(
    cliente_con_revisor,
) -> None:
    cliente, revisor = cliente_con_revisor(
        Revisor(
            ProblemaDeCambio(
                codigo_contexto="macro_en_uso_borrar",
                detalle="Una macro en uso no se puede borrar",
                columna=0,
                parametros={"macro": "[$MACRO1$]"},
            )
        )
    )
    id_ = _crear(cliente, _dato("SMS", _columna("a", 0), plataforma="b10_revisada"))

    respuesta = _versionar(
        cliente,
        id_,
        _dato("SMS", _columna("a", 0, origen=0), plataforma="b10_revisada"),
        version_base=1,
    )

    assert respuesta.status_code == 400, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_invalida"
    (problema,) = cuerpo["problemas"]
    assert problema["codigo"] == "regla_de_la_plataforma"
    assert problema["codigo_contexto"] == "macro_en_uso_borrar"
    assert problema["columna"] == 0
    assert problema["parametros"] == {"macro": "[$MACRO1$]"}
    assert problema["detalle"] == "Una macro en uso no se puede borrar"
    assert cliente.get(f"/definiciones-columnas/{id_}").json()["version_vigente"] == 1
    assert len(revisor.llamadas) == 1


def test_criterio_12_api_un_veto_sin_columna_manda_null_y_sin_parametros(
    cliente_con_revisor,
) -> None:
    cliente, _ = cliente_con_revisor(
        Revisor(ProblemaDeCambio(codigo_contexto="otra_regla", detalle="Toda la definicion"))
    )
    id_ = _crear(cliente, _dato("SMS", _columna("a", 0), plataforma="b10_revisada"))

    respuesta = _versionar(
        cliente,
        id_,
        _dato("SMS", _columna("a", 0, origen=0), plataforma="b10_revisada"),
        version_base=1,
    )

    assert respuesta.status_code == 400
    (problema,) = respuesta.json()["problemas"]
    assert problema["columna"] is None
    # `parametros` sin valor: null o ausente; los dos dicen que no hay parametros.
    assert problema.get("parametros") is None


# --- Criterio 13: sin problemas, el guardado es el de hoy -------------------------------------


def test_criterio_13_el_revisor_sin_problemas_deja_guardar_201() -> None:
    revisor = Revisor()
    servicio, repo = _servicio(_registro({REVISADA: revisor}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_revisada")).definicion.id

    vista = servicio.agregar_version(
        id_, _dato("SMS", _columna("b", 0, origen=0), plataforma="b10_revisada"), version_base=1
    )

    assert vista.version.numero == 2
    assert [v.numero for v in repo.obtener(id_).versiones] == [1, 2]
    assert len(revisor.llamadas) == 1


def test_criterio_13_api_sin_problemas_responde_201(cliente_con_revisor) -> None:
    cliente, revisor = cliente_con_revisor(Revisor())
    id_ = _crear(cliente, _dato("SMS", _columna("a", 0), plataforma="b10_revisada"))

    respuesta = _versionar(
        cliente,
        id_,
        _dato("SMS", _columna("b", 0, origen=0), plataforma="b10_revisada"),
        version_base=1,
    )

    assert respuesta.status_code == 201, respuesta.text
    assert len(revisor.llamadas) == 1


# --- Criterio 14: el revisor no corre si el contenido, la base o un origen fallan -------------


@pytest.mark.parametrize(
    "caso",
    ["contenido_invalido", "base_desactualizada", "origen_invalido"],
)
def test_criterio_14_el_revisor_no_corre_si_el_guardado_falla_antes(caso: str) -> None:
    revisor = Revisor()
    servicio, repo = _servicio(_registro({REVISADA: revisor}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_revisada")).definicion.id
    antes = repo.obtener(id_).versiones

    if caso == "contenido_invalido":
        dato = {"nombre": "SMS", "columnas": [], "plataforma": "b10_revisada"}
        llamada = lambda: servicio.agregar_version(id_, dato, version_base=1)  # noqa: E731
        esperado = DefinicionInvalida
    elif caso == "base_desactualizada":
        dato = _dato("SMS", _columna("b", 0, origen=0), plataforma="b10_revisada")
        llamada = lambda: servicio.agregar_version(id_, dato, version_base=9)  # noqa: E731
        esperado = VersionVigenteCambio
    else:
        dato = _dato("SMS", _columna("b", 0, origen=4), plataforma="b10_revisada")
        llamada = lambda: servicio.agregar_version(id_, dato, version_base=1)  # noqa: E731
        esperado = DefinicionInvalida

    with pytest.raises(esperado):
        llamada()

    assert revisor.llamadas == []
    assert repo.obtener(id_).versiones == antes


# --- Criterio 15: sin plataforma, o con una plataforma sin revisor, no corre ninguno ----------


def test_criterio_15_una_definicion_libre_no_corre_ningun_revisor() -> None:
    revisor = Revisor()
    servicio, repo = _servicio(_registro({REVISADA: revisor}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0))).definicion.id

    vista = servicio.agregar_version(id_, _dato("SMS", _columna("b", 0, origen=0)), version_base=1)

    assert vista.version.numero == 2
    assert revisor.llamadas == []


def test_criterio_15_una_plataforma_sin_revisor_no_corre_el_de_otra() -> None:
    revisor_de_otra = Revisor()
    servicio, _ = _servicio(_registro({SIN_REVISOR: None, REVISADA: revisor_de_otra}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_sin_revisor")).definicion.id

    vista = servicio.agregar_version(
        id_, _dato("SMS", _columna("b", 0, origen=0), plataforma="b10_sin_revisor"), version_base=1
    )

    assert vista.version.numero == 2
    assert revisor_de_otra.llamadas == []


# --- Criterio 16: el revisor corre solo para su plataforma ------------------------------------


def test_criterio_16_el_revisor_de_una_plataforma_no_corre_para_otra() -> None:
    revisor_revisada = Revisor()
    revisor_otra = Revisor()
    servicio, _ = _servicio(_registro({REVISADA: revisor_revisada, OTRA: revisor_otra}))
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_otra")).definicion.id

    servicio.agregar_version(
        id_, _dato("SMS", _columna("b", 0, origen=0), plataforma="b10_otra"), version_base=1
    )

    assert len(revisor_otra.llamadas) == 1
    assert revisor_revisada.llamadas == []


# --- Criterio 17: el registro sin revisor queda como hoy --------------------------------------


def test_criterio_17_registrar_sin_revisor_no_da_revisor_y_guarda_como_hoy() -> None:
    registro = RegistroPlataformas()
    registro.registrar(SIN_REVISOR)

    assert registro.revisor("b10_sin_revisor") is None
    servicio, _ = _servicio(registro)
    id_ = servicio.crear(_dato("SMS", _columna("a", 0), plataforma="b10_sin_revisor")).definicion.id
    vista = servicio.agregar_version(
        id_, _dato("SMS", _columna("b", 0, origen=0), plataforma="b10_sin_revisor"), version_base=1
    )
    assert vista.version.numero == 2


def test_criterio_17_el_revisor_registrado_es_el_que_devuelve_revisor() -> None:
    revisor = Revisor()
    registro = RegistroPlataformas()
    registro.registrar(REVISADA, revisar_cambio=revisor)

    assert registro.revisor("b10_revisada") is revisor
    # Una clave que no esta registrada no tiene revisor: `None`, sin error.
    assert registro.revisor("b10_no_registrada") is None


def test_criterio_17_registrar_la_misma_clave_dos_veces_sigue_siendo_value_error() -> None:
    registro = RegistroPlataformas()
    registro.registrar(REVISADA)

    with pytest.raises(ValueError):
        registro.registrar(REVISADA)
    with pytest.raises(ValueError):
        registro.registrar(REVISADA, revisar_cambio=Revisor())


# --- API con TestClient y un revisor de prueba ------------------------------------------------


@pytest.fixture
def cliente_con_revisor():
    """Devuelve una fabrica: `cliente_con_revisor(revisor) -> (cliente, revisor)`. La plataforma
    `b10_revisada` de la API usa ese revisor."""

    def fabrica(revisor):
        registro = _registro({REVISADA: revisor})
        servicio = DefinicionesColumnasService(RepositorioEnMemoria(), CARTERA, registro)
        app.dependency_overrides[obtener_servicio_definiciones] = lambda: servicio
        app.dependency_overrides[obtener_registro_plataformas] = lambda: registro
        return TestClient(app), revisor

    try:
        yield fabrica
    finally:
        app.dependency_overrides.clear()


def _crear(cliente: TestClient, dato: dict) -> int:
    respuesta = cliente.post(RUTA_CREAR, json=dato)
    assert respuesta.status_code == 201, respuesta.text
    return respuesta.json()["id"]


def _versionar(cliente: TestClient, id_: int, dato: dict, version_base: int | None = None):
    cuerpo = dict(dato)
    if version_base is not None:
        cuerpo["version_base"] = version_base
    return cliente.post(RUTA_VERSIONES.format(definicion_id=id_), json=cuerpo)
