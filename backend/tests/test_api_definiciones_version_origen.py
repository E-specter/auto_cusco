"""`POST /definiciones-columnas/{id}/versiones` con `version_base` y `origen` (T-HI-B10).

API con `TestClient` y el repositorio en memoria: criterios 1 a 10 y 12. El 409 y el veto, contra
PostgreSQL, en `test_definiciones_version_origen_postgres.py`.
"""

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.mapeo import TipoSalida
from app.core.entities.plataformas import ColumnaFija, ProblemaDeCambio, ReglasPlataforma
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria

CARTERA = contexto_cartera(CatalogoCartera())
CON_REVISOR = ReglasPlataforma(
    clave="con_revisor",
    etiqueta="Con revisor",
    columnas_fijas=(ColumnaFija(1, "destino", None, TipoSalida.TEXTO),),
    tipo_resto=TipoSalida.TEXTO,
)


def _columna(nombre: str, orden: int, **extra) -> dict:
    return {
        "nombre": nombre,
        "orden": orden,
        "tipo": "texto",
        "expresion": {"nodos": [{"tipo": "texto", "valor": "x"}]},
        **extra,
    }


def _dato(*columnas: dict, **extra) -> dict:
    return {
        "nombre": "Carga",
        "columnas": list(columnas) or [_columna("destino", 0), _columna("otra", 1)],
        **extra,
    }


class Cliente:
    def __init__(self, revisor=None) -> None:
        self.llamadas: list = []
        registro = RegistroPlataformas()
        registro.registrar(CON_REVISOR, self._revisor(revisor) if revisor is not None else None)
        self.repositorio = RepositorioEnMemoria()
        servicio = DefinicionesColumnasService(self.repositorio, CARTERA, registro)
        app.dependency_overrides[obtener_servicio_definiciones] = lambda: servicio
        app.dependency_overrides[obtener_registro_plataformas] = lambda: registro
        self.http = TestClient(app)

    def _revisor(self, problemas):
        def revisor(cambio):
            self.llamadas.append(cambio)
            return problemas

        return revisor

    def crear(self, **extra) -> int:
        respuesta = self.http.post("/definiciones-columnas", json=_dato(**extra))
        assert respuesta.status_code == 201, respuesta.text
        return respuesta.json()["id"]

    def versionar(self, id_: int, cuerpo: dict):
        return self.http.post(f"/definiciones-columnas/{id_}/versiones", json=cuerpo)

    def estado(self, id_: int):
        definicion = self.repositorio.obtener(id_)
        return definicion.actualizado_en, [v.numero for v in definicion.versiones]


@pytest.fixture
def cliente():
    creados: list[Cliente] = []

    def _crear(revisor=None) -> Cliente:
        creados.append(Cliente(revisor))
        return creados[-1]

    try:
        yield _crear
    finally:
        app.dependency_overrides.clear()


# --- la version base (1 a 4) --------------------------------------------------------------------


def test_sin_version_base_ni_origen_responde_201_con_la_vigente_mas_uno(cliente) -> None:
    c = cliente()
    id_ = c.crear()

    respuesta = c.versionar(id_, _dato())

    assert respuesta.status_code == 201
    assert respuesta.json()["version"]["numero"] == 2 == respuesta.json()["version_vigente"]


def test_con_version_base_igual_a_la_vigente_responde_201(cliente) -> None:
    c = cliente()
    id_ = c.crear()

    respuesta = c.versionar(id_, _dato(version_base=1))

    assert respuesta.status_code == 201
    assert respuesta.json()["version"]["numero"] == 2


@pytest.mark.parametrize("base", [1, 3])
def test_con_otra_version_base_responde_409_con_los_dos_numeros_y_no_escribe(cliente, base) -> None:
    c = cliente()
    id_ = c.crear()
    c.versionar(id_, _dato())
    antes = c.estado(id_)

    respuesta = c.versionar(id_, _dato(version_base=base))

    assert respuesta.status_code == 409
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "version_desactualizada"
    assert (cuerpo["version_base"], cuerpo["vigente"]) == (base, 2)
    assert isinstance(cuerpo["detail"], str) and cuerpo["detail"]
    assert c.estado(id_) == antes


# --- los origenes (5 a 9) -----------------------------------------------------------------------


@pytest.mark.parametrize("origen", [2, -1])
def test_un_origen_fuera_de_rango_es_400_con_el_problema_en_su_columna(cliente, origen) -> None:
    c = cliente()
    id_ = c.crear()
    antes = c.estado(id_)

    respuesta = c.versionar(
        id_, _dato(_columna("destino", 0, origen=0), _columna("b", 1, origen=origen))
    )

    assert respuesta.status_code == 400
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_invalida"
    [problema] = cuerpo["problemas"]
    assert (problema["codigo"], problema["campo"], problema["columna"]) == (
        "definicion_invalida",
        "origen",
        1,
    )
    assert c.estado(id_) == antes


def test_un_origen_repetido_es_400_en_la_segunda_y_varios_null_son_validos(cliente) -> None:
    c = cliente()
    id_ = c.crear()

    repetido = c.versionar(id_, _dato(_columna("destino", 0, origen=1), _columna("b", 1, origen=1)))
    nulos = c.versionar(
        id_, _dato(_columna("destino", 0, origen=None), _columna("b", 1, origen=None))
    )

    [problema] = repetido.json()["problemas"]
    assert (repetido.status_code, problema["campo"], problema["columna"]) == (400, "origen", 1)
    assert nulos.status_code == 201


def test_con_contenido_invalido_y_base_desactualizada_gana_el_400_de_contenido(cliente) -> None:
    c = cliente()
    id_ = c.crear()

    invalido = c.versionar(id_, {"nombre": "Carga", "columnas": [], "version_base": 9})
    orden = c.versionar(id_, _dato(_columna("destino", 0, origen=9), version_base=9))

    assert invalido.status_code == 400 and invalido.json()["codigo"] == "definicion_invalida"
    assert orden.status_code == 409  # la base se compara antes que los origenes


def test_version_base_y_origen_no_se_guardan(cliente) -> None:
    c = cliente()
    id_ = c.crear()
    c.versionar(id_, _dato())
    sin = c.repositorio.obtener(id_).vigente.contenido

    c.versionar(
        id_,
        _dato(_columna("destino", 0, origen=0), _columna("otra", 1, origen=1), version_base=2),
    )
    con = c.repositorio.obtener(id_).vigente.contenido
    cuerpo = c.http.get(f"/definiciones-columnas/{id_}").json()

    assert con == sin
    assert "origen" not in str(cuerpo["version"]["contenido"])
    assert "version_base" not in str(cuerpo["version"]["contenido"])


# --- crear no cambia (10) -----------------------------------------------------------------------


def test_crear_no_admite_version_base_ni_origen(cliente) -> None:
    c = cliente()

    con_base = c.http.post("/definiciones-columnas", json=_dato(version_base=1))
    con_origen = c.http.post("/definiciones-columnas", json=_dato(_columna("destino", 0, origen=0)))

    assert con_base.status_code == 400
    assert con_origen.status_code == 400
    esquema = app.openapi()["components"]["schemas"]
    assert "version_base" not in esquema["DefinicionColumnasEntrada"]["properties"]
    assert "origen" not in esquema["ColumnaEntrada"]["properties"]
    assert "version_base" in esquema["DefinicionVersionEntrada"]["properties"]
    assert "origen" in esquema["ColumnaVersionEntrada"]["properties"]


def test_el_409_se_documenta_con_los_dos_numeros_requeridos() -> None:
    esquema = app.openapi()
    respuesta = esquema["paths"]["/definiciones-columnas/{definicion_id}/versiones"]["post"][
        "responses"
    ]["409"]["content"]["application/json"]["schema"]
    detalle = esquema["components"]["schemas"]["DetalleVersionDesactualizadaColumnas"]

    assert respuesta == {"$ref": "#/components/schemas/DetalleVersionDesactualizadaColumnas"}
    assert {"detail", "codigo", "version_base", "vigente"} <= set(detalle["required"])
    assert detalle["properties"]["version_base"]["type"] == "integer"
    assert detalle["properties"]["vigente"]["type"] == "integer"


# --- el veto de la plataforma (12) --------------------------------------------------------------


def test_el_veto_de_la_plataforma_es_400_con_un_problema_por_cada_regla_y_no_escribe(
    cliente,
) -> None:
    c = cliente(
        [
            ProblemaDeCambio("macro_en_uso", "Esa macro esta en uso", 1, {"macro": "[$M1$]"}),
            ProblemaDeCambio("otra_regla", "Otra"),
        ]
    )
    id_ = c.crear(plataforma="con_revisor")
    antes = c.estado(id_)

    respuesta = c.versionar(id_, _dato(_columna("destino", 0, origen=0), _columna("b", 1)))

    assert respuesta.status_code == 400
    cuerpo = respuesta.json()
    assert cuerpo["codigo"] == "definicion_invalida"
    primero, segundo = cuerpo["problemas"]
    assert (primero["codigo"], primero["codigo_contexto"], primero["columna"]) == (
        "regla_de_la_plataforma",
        "macro_en_uso",
        1,
    )
    assert primero["parametros"] == {"macro": "[$M1$]"}
    assert primero["detalle"] == "Esa macro esta en uso"
    assert (segundo["codigo"], segundo["codigo_contexto"], segundo["columna"]) == (
        "regla_de_la_plataforma",
        "otra_regla",
        None,
    )
    assert not segundo.get("parametros")  # sin parametros no viajan: ausente o null
    assert c.estado(id_) == antes
    assert [cambio.origenes for cambio in c.llamadas] == [(0, None)]


def test_un_revisor_sin_problemas_responde_201(cliente) -> None:
    c = cliente([])
    id_ = c.crear(plataforma="con_revisor")

    respuesta = c.versionar(id_, _dato(version_base=1))

    assert respuesta.status_code == 201
    assert len(c.llamadas) == 1
