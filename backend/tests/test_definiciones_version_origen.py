"""El origen de cada columna y el gancho de la plataforma al guardar una version (T-HI-B10).

Nucleo con el repositorio en memoria: criterios 5 a 9 y 11 a 17. La misma regla contra PostgreSQL,
con el bloqueo, en `test_definiciones_version_origen_postgres.py`. Ninguna plataforma real registra
un revisor: aqui hay una de prueba (`CON_REVISOR`).
"""

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.definiciones_columnas import VersionVigenteCambio
from app.core.entities.mapeo import TipoSalida
from app.core.entities.plataformas import (
    CambioDeVersion,
    ColumnaFija,
    ProblemaDeCambio,
    ReglasPlataforma,
)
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

CARTERA = contexto_cartera(CatalogoCartera())


def _reglas(clave: str) -> ReglasPlataforma:
    return ReglasPlataforma(
        clave=clave,
        etiqueta=clave,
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
    return {"nombre": "Carga", "columnas": list(columnas) or [_columna("destino", 0)], **extra}


class Revisor:
    """Un revisor de prueba: guarda lo que recibe y devuelve los problemas que se le pidan."""

    def __init__(self, problemas=()) -> None:
        self.problemas = list(problemas)
        self.cambios: list[CambioDeVersion] = []

    def __call__(self, cambio: CambioDeVersion):
        self.cambios.append(cambio)
        return self.problemas


def _servicio(revisor=None, plataforma="con_revisor"):
    """Un servicio con `con_revisor` (con `revisor`) y `sin_revisor`; la definicion nace con
    `plataforma` y dos columnas, `destino` y `otra`."""
    registro = RegistroPlataformas()
    registro.registrar(_reglas("con_revisor"), revisor)
    registro.registrar(_reglas("sin_revisor"))
    registro.registrar(_reglas("otra_con_revisor"), Revisor())
    repositorio = RepositorioEnMemoria()
    servicio = DefinicionesColumnasService(repositorio, CARTERA, registro)
    extra = {} if plataforma is None else {"plataforma": plataforma}
    id_ = servicio.crear(_dato(_columna("destino", 0), _columna("otra", 1), **extra)).definicion.id
    return servicio, repositorio, id_


def _estado(repositorio, id_):
    definicion = repositorio.obtener(id_)
    return definicion.actualizado_en, [v.numero for v in definicion.versiones]


def _tres(origenes: tuple, **extra) -> dict:
    """Tres columnas con el `origen` de cada una (`None` = sin origen)."""
    columnas = [
        _columna(nombre, orden, **({} if o is None else {"origen": o}))
        for orden, (nombre, o) in enumerate(zip(("destino", "b", "c"), origenes, strict=True))
    ]
    return _dato(*columnas, **extra)


# --- los origenes (5 a 9) -----------------------------------------------------------------------


@pytest.mark.parametrize("origen", [2, 7, -1, True, "0"])
def test_un_origen_que_no_es_columna_de_la_base_es_invalido_en_su_columna(origen) -> None:
    servicio, repositorio, id_ = _servicio(plataforma=None)  # la base tiene 2 columnas
    antes = _estado(repositorio, id_)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, _tres((0, origen, None)))

    (problema,) = error.value.problemas
    assert problema.problema.codigo is CodigoTexto.DEFINICION_INVALIDA
    assert (problema.campo, problema.columna) == ("origen", 1)
    assert _estado(repositorio, id_) == antes


def test_un_origen_repetido_es_invalido_en_la_segunda_columna() -> None:
    servicio, repositorio, id_ = _servicio(plataforma=None)
    antes = _estado(repositorio, id_)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, _tres((1, None, 1)))

    (problema,) = error.value.problemas
    assert (problema.campo, problema.columna) == ("origen", 2)
    assert _estado(repositorio, id_) == antes


def test_varios_origenes_nulos_no_son_repetidos_y_los_validos_guardan() -> None:
    servicio, _, id_ = _servicio(plataforma=None)

    vista = servicio.agregar_version(id_, _tres((1, None, None)))

    assert vista.version.numero == 2


def test_sin_version_base_el_origen_se_mide_contra_la_vigente_de_ahora() -> None:
    servicio, _, id_ = _servicio(plataforma=None)
    servicio.agregar_version(id_, _tres((None, None, None)))  # la vigente pasa a tener 3 columnas

    vista = servicio.agregar_version(id_, _tres((2, None, None)))  # 2 ya cabe

    assert vista.version.numero == 3


def test_un_dato_invalido_gana_a_la_version_base_desactualizada() -> None:
    servicio, repositorio, id_ = _servicio(plataforma=None)
    antes = _estado(repositorio, id_)

    with pytest.raises(DefinicionInvalida):
        servicio.agregar_version(id_, {"nombre": "Carga", "columnas": []}, version_base=9)

    assert _estado(repositorio, id_) == antes


def test_la_version_base_desactualizada_gana_a_un_origen_fuera_de_rango() -> None:
    servicio, repositorio, id_ = _servicio(plataforma=None)
    antes = _estado(repositorio, id_)

    with pytest.raises(VersionVigenteCambio) as error:
        servicio.agregar_version(id_, _tres((0, 9, None)), version_base=7)

    assert (error.value.version_base, error.value.vigente) == (7, 1)
    assert _estado(repositorio, id_) == antes


def test_version_base_y_origen_no_se_guardan() -> None:
    servicio, repositorio, id_ = _servicio(plataforma=None)
    columnas = (_columna("destino", 0), _columna("otra", 1))
    servicio.agregar_version(id_, _dato(*columnas))
    sin = repositorio.obtener(id_).vigente.contenido

    servicio.agregar_version(
        id_,
        _dato(*(_columna(c["nombre"], c["orden"], origen=i) for i, c in enumerate(columnas))),
        version_base=2,
    )
    con = repositorio.obtener(id_).vigente.contenido

    assert con == sin
    assert all("origen" not in columna for columna in con["columnas"])


# --- el gancho de la plataforma (11 a 17) -------------------------------------------------------


def test_el_revisor_recibe_la_base_la_version_comparada_el_nuevo_y_los_origenes() -> None:
    revisor = Revisor()
    servicio, repositorio, id_ = _servicio(revisor)
    base = repositorio.obtener(id_).vigente.contenido

    servicio.agregar_version(id_, _tres((1, None, 0)), version_base=1)

    (cambio,) = revisor.cambios
    assert cambio.definicion_id == id_
    assert cambio.version_base == 1
    assert cambio.base == base
    assert [c["nombre"] for c in cambio.nuevo["columnas"]] == ["destino", "b", "c"]
    assert cambio.nuevo == repositorio.obtener(id_).vigente.contenido
    assert cambio.origenes == (1, None, 0)


def test_sin_version_base_el_revisor_recibe_la_vigente_de_ahora() -> None:
    revisor = Revisor()
    servicio, _, id_ = _servicio(revisor)
    servicio.agregar_version(id_, _dato(_columna("destino", 0)))
    revisor.cambios.clear()

    servicio.agregar_version(id_, _dato(_columna("destino", 0)))

    assert revisor.cambios[0].version_base == 2
    assert revisor.cambios[0].origenes == (None,)


def test_los_origenes_van_en_el_orden_de_las_columnas_nuevas_no_en_el_del_pedido() -> None:
    revisor = Revisor()
    servicio, _, id_ = _servicio(revisor)

    # En el pedido la columna `b` va primera pero su `orden` la deja segunda.
    servicio.agregar_version(
        id_, _dato(_columna("b", 1, origen=1), _columna("destino", 0, origen=0))
    )

    (cambio,) = revisor.cambios
    assert [c["nombre"] for c in cambio.nuevo["columnas"]] == ["destino", "b"]
    assert cambio.origenes == (0, 1)


def test_los_problemas_del_revisor_son_un_400_con_el_codigo_de_la_plataforma_y_no_escriben() -> (
    None
):
    revisor = Revisor(
        [
            ProblemaDeCambio("macro_en_uso", "Esa macro esta en uso", 1, {"macro": "[$M1$]"}),
            ProblemaDeCambio("otra_regla", "Otra"),
        ]
    )
    servicio, repositorio, id_ = _servicio(revisor)
    antes = _estado(repositorio, id_)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, _dato(_columna("destino", 0), _columna("otra", 1)))

    primero, segundo = error.value.problemas
    assert primero.problema.codigo is CodigoTexto.REGLA_DE_LA_PLATAFORMA
    assert primero.problema.codigo_contexto == "macro_en_uso"
    assert primero.problema.detalle == "Esa macro esta en uso"
    assert primero.problema.parametros == {"macro": "[$M1$]"}
    assert primero.columna == 1
    assert segundo.problema.codigo is CodigoTexto.REGLA_DE_LA_PLATAFORMA
    assert (segundo.columna, segundo.problema.parametros) == (None, None)
    assert _estado(repositorio, id_) == antes


def test_la_columna_del_veto_es_la_del_pedido_aunque_el_orden_la_mueva() -> None:
    # El revisor ubica la columna en `nuevo["columnas"]` (orden 0 = `destino`); el pedido la trajo
    # en la posicion 1.
    revisor = Revisor([ProblemaDeCambio("x", "Falla", 0)])
    servicio, _, id_ = _servicio(revisor)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, _dato(_columna("b", 1), _columna("destino", 0)))

    assert error.value.problemas[0].columna == 1


@pytest.mark.parametrize("columna", [-1, 2, 99])
def test_una_columna_del_revisor_que_no_es_indice_se_informa_en_la_definicion(columna) -> None:
    # `nuevo["columnas"]` tiene 2 columnas: -1 no es la ultima, 2 y 99 no existen. Sin 500.
    revisor = Revisor([ProblemaDeCambio("x", "Falla", columna, {"k": "v"})])
    servicio, _, id_ = _servicio(revisor)

    with pytest.raises(DefinicionInvalida) as error:
        servicio.agregar_version(id_, _dato(_columna("destino", 0), _columna("otra", 1)))

    (problema,) = error.value.problemas
    assert problema.columna is None
    assert problema.problema.codigo is CodigoTexto.REGLA_DE_LA_PLATAFORMA
    assert (problema.problema.codigo_contexto, problema.problema.parametros) == ("x", {"k": "v"})


@pytest.mark.parametrize("columna", [-1, 2])
def test_por_la_api_una_columna_del_revisor_invalida_es_400_y_no_500(columna) -> None:
    revisor = Revisor([ProblemaDeCambio("x", "Falla", columna)])
    servicio, _, id_ = _servicio(revisor)
    registro = servicio._plataformas
    app.dependency_overrides[obtener_servicio_definiciones] = lambda: servicio
    app.dependency_overrides[obtener_registro_plataformas] = lambda: registro
    try:
        respuesta = TestClient(app).post(
            f"/definiciones-columnas/{id_}/versiones",
            json=_dato(_columna("destino", 0), _columna("otra", 1)),
        )
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 400
    assert respuesta.json()["problemas"][0]["columna"] is None


def test_un_revisor_sin_problemas_deja_guardar_como_sin_revisor() -> None:
    servicio, _, id_ = _servicio(Revisor())

    assert servicio.agregar_version(id_, _dato(_columna("destino", 0))).version.numero == 2


@pytest.mark.parametrize(
    "dato, version_base",
    [
        ({"nombre": "Carga", "columnas": []}, None),  # el contenido es invalido
        (_dato(_columna("destino", 0)), 5),  # la base esta desactualizada (409)
        (_tres((9, None, None)), None),  # un origen es invalido
    ],
)
def test_el_revisor_no_corre_si_antes_falla_otra_comprobacion(dato, version_base) -> None:
    revisor = Revisor([ProblemaDeCambio("x", "no debio correr")])
    servicio, _, id_ = _servicio(revisor)

    with pytest.raises((DefinicionInvalida, VersionVigenteCambio)) as error:
        servicio.agregar_version(id_, dato, version_base=version_base)

    assert revisor.cambios == []
    assert all(
        p.problema.codigo is not CodigoTexto.REGLA_DE_LA_PLATAFORMA
        for p in getattr(error.value, "problemas", ())
    )


@pytest.mark.parametrize("plataforma", [None, "sin_revisor"])
def test_sin_plataforma_o_con_una_sin_revisor_no_corre_ninguno(plataforma) -> None:
    revisor = Revisor([ProblemaDeCambio("x", "no debio correr")])
    servicio, _, id_ = _servicio(revisor, plataforma)

    assert servicio.agregar_version(id_, _dato(_columna("destino", 0))).version.numero == 2
    assert revisor.cambios == []


def test_el_revisor_de_una_plataforma_no_corre_para_la_definicion_de_otra() -> None:
    ajeno = Revisor([ProblemaDeCambio("x", "no debio correr")])
    registro = RegistroPlataformas()
    registro.registrar(_reglas("mia"), Revisor())
    registro.registrar(_reglas("ajena"), ajeno)
    servicio = DefinicionesColumnasService(RepositorioEnMemoria(), CARTERA, registro)
    id_ = servicio.crear(_dato(plataforma="mia")).definicion.id

    servicio.agregar_version(id_, _dato())

    assert ajeno.cambios == []


# --- el registro (17) ---------------------------------------------------------------------------


def test_registrar_sin_revisor_deja_todo_como_hoy_y_dos_veces_la_misma_clave_sigue_siendo_error():
    registro = RegistroPlataformas([_reglas("a")])
    revisor = Revisor()
    registro.registrar(_reglas("b"), revisor)

    assert registro.revisor("a") is None
    assert registro.revisor("b") is revisor
    assert registro.revisor("no_existe") is None
    assert [r.clave for r in registro.disponibles()] == ["a", "b"]
    with pytest.raises(ValueError):
        registro.registrar(_reglas("b"), revisor)
    with pytest.raises(ValueError):
        registro.registrar(_reglas("a"))


def test_sin_base_origen_ni_revisor_el_repositorio_recibe_la_firma_y_se_guarda():
    recibido = {}

    class RepositorioEspia(RepositorioEnMemoria):
        def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
            recibido["version_base"] = version_base
            recibido["bajo_bloqueo"] = bajo_bloqueo
            return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)

    registro = RegistroPlataformas()
    registro.registrar(_reglas("sin_revisor"))
    servicio = DefinicionesColumnasService(RepositorioEspia(), CARTERA, registro)
    id_ = servicio.crear(_dato(plataforma="sin_revisor")).definicion.id

    vista = servicio.agregar_version(id_, _dato())

    assert vista.version.numero == 2
    assert recibido["version_base"] is None
    assert callable(recibido["bajo_bloqueo"])
