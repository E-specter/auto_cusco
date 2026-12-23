"""T-HI-B15 en PostgreSQL: los bloques viajan en JSONB, y la cadena guardar, previsualizar y
descargar con varios archivos cuenta sobre toda la seleccion.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base migrada (`alembic upgrade head`). Los nombres llevan
el prefijo PREFIJO y las cargas de prueba usan fechas de 2099 (fuera del rango operativo). Al
terminar se borran las definiciones, cargas y auditorias que la prueba creo.
"""

import io
import os
from datetime import date

import openpyxl
import pytest
from sqlalchemy import delete

from app.adapters.persistence.db import get_engine
from app.adapters.persistence.modelos import Carga, CargaAuditoria, DefinicionCargaGuardada
from app.adapters.persistence.repositorio_definiciones_postgres import (
    RepositorioDefinicionesPostgres,
)
from tests.hi_b15_comun import (
    CarteraSintetica,
    aplicacion,
    guardada,
    nuevo_servicio,
    peticion,
    plataformas_de_prueba,
    registro_contextos_de_prueba,
)
from tests.test_hi_b15_definiciones_aceptacion import (
    CAMPO_EXCLUIR,
    bloque,
    con_fijas,
    definicion,
    x,
)

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="requiere AUTO_CUSCO_DB_TESTS=1 y la base migrada",
    ),
]

PREFIJO = "zz prueba hi b15 "
FECHA = date(2099, 5, 1)
ENVIO = "2099-05-02"
_DEFINICION = DefinicionCargaGuardada.__table__
CARGA, AUDITORIA = Carga.__table__, CargaAuditoria.__table__


def _limpiar(engine) -> None:
    with engine.begin() as cx:
        cx.execute(delete(_DEFINICION).where(_DEFINICION.c.nombre_normalizado.startswith(PREFIJO)))
        cx.execute(delete(CARGA).where(CARGA.c.fecha_corte == FECHA))
        cx.execute(delete(AUDITORIA).where(AUDITORIA.c.fecha_corte == FECHA))


@pytest.fixture
def base():
    engine = get_engine()
    _limpiar(engine)
    try:
        yield RepositorioDefinicionesPostgres(engine)
    finally:
        _limpiar(engine)


def _segmentada(nombre: str, speech_cusco: str = "Hola ñandú [$X1$]") -> dict:
    """Dos bloques con el mismo marcador y speech distinto: dos archivos. El speech es el argumento
    `speech` del bloque; el contenido de cada columna va aparte."""
    return definicion(
        bloque("CUSCO", con_fijas(x(1, "para cusco")), speech=speech_cusco),
        bloque("PUNO", con_fijas(x(1, "para puno")), speech="Adiós [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        nombre=f"{PREFIJO}{nombre}",
    )


def _peticion(id_: int, **extra) -> dict:
    return peticion(
        definicion_guardada=guardada(id_),
        fecha_corte=FECHA.isoformat(),
        fecha_envio=ENVIO,
        **extra,
    )


def _servicio(repo):
    return nuevo_servicio(
        repositorio=repo,
        plataformas=plataformas_de_prueba(),
        contextos_guardados=registro_contextos_de_prueba(),
    )


def test_los_bloques_viajan_en_jsonb_sin_perder_nada(base) -> None:
    repo = base
    speech = "Cuota de S/ 1.5 — ñandú\nlínea [$X1$]"
    contenido_columna = "Precio: S/ 1.5 — ñandú"
    cuerpo = definicion(
        bloque("CUSCO", con_fijas(x(1, contenido_columna)), speech=speech),
        bloque("PUNO", con_fijas(x(1, "para puno")), speech="Adiós [$X1$]"),
        segmentacion=CAMPO_EXCLUIR,
        plataforma="prueba_speech",
        nombre=f"{PREFIJO}ida y vuelta",
    )
    with aplicacion(servicio=_servicio(repo), plataformas=plataformas_de_prueba()) as (
        client,
        _,
        _,
    ):
        creada = client.post("/definiciones-columnas", json=cuerpo)
        assert creada.status_code == 201, creada.text
        id_ = creada.json()["id"]
        leida = client.get(f"/definiciones-columnas/{id_}")

    assert leida.status_code == 200, leida.text
    bloques = leida.json()["version"]["contenido"]["bloques"]
    # Lo que se guardo vuelve igual: los mismos bloques en el mismo orden, con sus columnas.
    assert bloques == creada.json()["version"]["contenido"]["bloques"]
    assert [b["segmento"] for b in bloques] == ["CUSCO", "PUNO"]
    # Textos literales: con la ñ, la raya, el salto de linea y el marcador.
    assert bloques[0]["speech"] == speech
    assert bloques[1]["speech"] == "Adiós [$X1$]"
    nodos = bloques[0]["columnas"][2]["expresion"]["nodos"]
    assert [n["valor"] for n in nodos if n["tipo"] == "texto"] == [contenido_columna]
    assert repo.obtener(id_).nombre == cuerpo["nombre"]


def test_cadena_completa_con_varios_archivos_cuenta_sobre_toda_la_seleccion(base) -> None:
    repo = base
    consulta = CarteraSintetica(dias=(0,) * 30, regiones=("CUSCO",) * 22 + ("PUNO",) * 8)
    with aplicacion(
        consulta=consulta, servicio=_servicio(repo), plataformas=plataformas_de_prueba()
    ) as (
        client,
        _,
        _,
    ):
        id_ = client.post("/definiciones-columnas", json=_segmentada("cadena")).json()["id"]

        previa = client.post("/archivos-carga/previsualizacion", json=_peticion(id_, cantidad=30))
        assert previa.status_code == 200, previa.text
        cuerpo = previa.json()
        cusco, puno = cuerpo["archivos"]
        assert cuerpo["disponibles"] == 30
        assert cuerpo["generados"] + cuerpo["excluidos"] == 30
        assert cuerpo["generados"] == cusco["generados"] + puno["generados"]
        assert (cusco["generados"], puno["generados"]) == (22, 8)
        assert len(cusco["filas"]) == 20 and len(puno["filas"]) == 8

        for archivo, esperado in ((cusco, 22), (puno, 8)):
            bajada = client.post(
                "/archivos-carga",
                json=_peticion(id_, cantidad=30, formato="xlsx", archivo=archivo["numero"]),
            )
            assert bajada.status_code == 200, bajada.text
            assert bajada.headers["x-carga-generados"] == str(esperado)
            hoja = openpyxl.load_workbook(io.BytesIO(bajada.content)).active
            assert hoja.max_row - 1 == esperado

    assert repo.obtener(id_).versiones[-1].usada_en is not None


def test_la_seleccion_entera_cuenta_aunque_pase_de_las_20_filas_leidas(base) -> None:
    repo = base
    consulta = CarteraSintetica(dias=(0,) * 30, regiones=("PUNO",) * 30)
    with aplicacion(
        consulta=consulta, servicio=_servicio(repo), plataformas=plataformas_de_prueba()
    ) as (
        client,
        _,
        _,
    ):
        id_ = client.post("/definiciones-columnas", json=_segmentada("sin recorte")).json()["id"]
        respuesta = client.post(
            "/archivos-carga/previsualizacion", json=_peticion(id_, cantidad=30)
        )

    assert respuesta.status_code == 200, respuesta.text
    cuerpo = respuesta.json()
    assert cuerpo["disponibles"] == 30
    assert cuerpo["generados"] + cuerpo["excluidos"] == 30
    (puno,) = cuerpo["archivos"]
    assert (puno["numero"], puno["segmentos"], puno["generados"]) == (2, ["PUNO"], 30)
    assert len(puno["filas"]) == 20
