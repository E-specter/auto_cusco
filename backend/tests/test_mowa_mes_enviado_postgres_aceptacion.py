"""Criterios 4 a 8 de T-GES-B1 contra PostgreSQL real: la marca de enviado por fila cargada.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base migrada. Usa la cadena de
`test_mowa_mes_campanas_postgres.py` (fixture `cliente`, sabana sintetica de 2099) y lee la columna
`mowa_mes_fila_cargada.enviado` con SQL: la API no la expone (criterio 13). Las filas se comparan
por su numero de telefono, que es unico en la campana. Datos sinteticos: 900000xxx y 990000xxx.
"""

import os

import pytest
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.adapters.persistence.repositorio_campanas_mowa_mes_postgres import (
    RepositorioCampanasMowaMesPostgres,
)
from app.core.entities.mowa_mes_reporte import FilaReporte
from app.core.services.plataformas.mowa_mes.reportes import enviados_de
from tests import test_mowa_mes_campanas_postgres as base
from tests.test_mowa_mes_campanas_postgres import (
    MES_IDS,
    _crear_campana,
    _filas_de_la_campana,
    _guardado,
    _importar,
    _reporte,
)

# El fixture de la base (sabana, supervisores y limpieza) se toma de la prueba de campanas.
cliente = base.cliente

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

FILAS_DE_LA_CAMPANA = 11


def _marcas(engine, campana_id: int) -> list[tuple[str, str, bool | None]]:
    """(numero, dni, enviado) de cada fila cargada, en su posicion."""
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                "SELECT numero, dni, enviado FROM mowa_mes_fila_cargada "
                "WHERE campana_id = :campana ORDER BY posicion"
            ),
            {"campana": campana_id},
        ).all()
    return [tuple(fila) for fila in filas]


def _marcas_por_numero(engine, campana_id: int) -> dict[str, bool | None]:
    marcas = _marcas(engine, campana_id)
    numeros = [numero for numero, _, _ in marcas]
    assert len(set(numeros)) == len(numeros), "el numero debe ser unico en la campana"
    return {numero: enviado for numero, _, enviado in marcas}


def _verdaderas(engine, campana_id: int) -> int:
    with engine.connect() as cx:
        return cx.execute(
            text(
                "SELECT count(*) FROM mowa_mes_fila_cargada "
                "WHERE campana_id = :campana AND enviado IS TRUE"
            ),
            {"campana": campana_id},
        ).scalar_one()


def _estado(engine, repositorio: RepositorioCampanasMowaMesPostgres, campana_id: int) -> tuple:
    """Todo lo que una importacion fallida no debe cambiar."""
    return (
        _marcas(engine, campana_id),
        _guardado(engine, campana_id)["enviados_conciliados"],
        repositorio.reportes(campana_id),
        repositorio.filas_reporte(campana_id),
    )


def _marcador_que_falla(cargadas, reportes):
    raise RuntimeError("el marcador falla despues de guardar el reporte")


def _nuevas_filas() -> dict[int, list[FilaReporte]]:
    return {
        MES_IDS[0]: [
            FilaReporte(
                2, MES_IDS[0], "900000101", "otro", "02/06/99", "10000001", "fallido", "L", "u"
            )
        ]
    }


# --- Criterio 4: al importar, cada fila queda en verdadero o falso, en su fila ---


def test_al_importar_todas_las_filas_quedan_en_verdadero_o_falso_y_cada_una_en_su_fila(cliente):
    client, engine = cliente
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)
    assert len(filas) == FILAS_DE_LA_CAMPANA
    # Reporte parcial y desordenado respecto a la carga, con estados mezclados.
    orden = [7, 2, 10, 0, 5]
    estados = {7: "enviado", 2: "fallido", 10: "enviado", 0: "enviado", 5: "rechazado"}
    reporte = _reporte(
        [(MES_IDS[0], filas[i]) for i in orden],
        estado_de=lambda posicion: estados[orden[posicion]],
    )

    assert _importar(client, campana["id"], reporte).status_code == 201

    por_numero = _marcas_por_numero(engine, campana["id"])
    esperado = [i in {0, 7, 10} for i in range(len(filas))]
    assert None not in por_numero.values()
    assert [por_numero[str(fila[0])] for fila in filas] == esperado


# --- Criterio 5: despues de cada paso, verdaderas = enviados_conciliados = total.enviados ---


def test_las_verdaderas_coinciden_con_el_conteo_guardado_y_con_la_conciliacion(cliente):
    client, engine = cliente

    def comprobar(campana_id: int, esperado: int) -> None:
        conciliacion = client.get(f"/mowa-mes/campanas/{campana_id}/conciliacion").json()
        assert _verdaderas(engine, campana_id) == esperado
        assert _guardado(engine, campana_id)["enviados_conciliados"] == esperado
        assert conciliacion["total"]["enviados"] == esperado

    a = _crear_campana(client)
    b = _crear_campana(client)
    filas = _filas_de_la_campana(client, a)  # b tiene las mismas filas

    # 1) Importar el primer id: 6 filas, todas enviadas.
    _importar(client, a["id"], _reporte([(MES_IDS[0], f) for f in filas[:6]]))
    comprobar(a["id"], 6)
    # 2) Un segundo id de MES para las otras 5 filas.
    _importar(client, a["id"], _reporte([(MES_IDS[1], f) for f in filas[6:]]))
    comprobar(a["id"], 11)
    # 3) Reemplazar el primer id con 2 enviadas de sus 6.
    _importar(
        client,
        a["id"],
        _reporte(
            [(MES_IDS[0], f) for f in filas[:6]],
            estado_de=lambda i: "enviado" if i < 2 else "fallido",
        ),
        reemplazar=True,
    )
    comprobar(a["id"], 7)
    # 4) Mover el primer id a b: a pierde sus 2 enviadas.
    _importar(client, b["id"], _reporte([(MES_IDS[0], f) for f in filas[:6]]), reemplazar=True)
    comprobar(b["id"], 6)
    comprobar(a["id"], 5)


def test_un_reporte_con_cero_enviados_deja_todas_las_filas_en_falso_y_el_total_en_cero(cliente):
    client, engine = cliente
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)

    _importar(
        client,
        campana["id"],
        _reporte([(MES_IDS[0], f) for f in filas], estado_de=lambda i: "fallido"),
    )

    assert _verdaderas(engine, campana["id"]) == 0
    assert all(enviado is False for _, _, enviado in _marcas(engine, campana["id"]))
    assert _guardado(engine, campana["id"])["enviados_conciliados"] == 0


# --- Criterio 6: reemplazar recalcula las dos campanas; sin reporte, todo vuelve a nulo ---


def test_reemplazar_un_reporte_recalcula_las_dos_campanas_y_sin_reporte_vuelve_a_nulo(cliente):
    client, engine = cliente
    a = _crear_campana(client)
    b = _crear_campana(client)
    c = _crear_campana(client)
    filas = _filas_de_la_campana(client, a)
    numeros = [str(fila[0]) for fila in filas]
    _importar(client, a["id"], _reporte([(MES_IDS[0], f) for f in filas[:6]]))
    _importar(client, a["id"], _reporte([(MES_IDS[1], f) for f in filas[6:]]))
    _importar(
        client,
        c["id"],
        _reporte(
            [(MES_IDS[2], f) for f in filas], estado_de=lambda i: "fallido" if i % 2 else "enviado"
        ),
    )
    marcas_de_c = _marcas(engine, c["id"])

    # El id 0 pasa de a a b, con 2 enviadas: a se queda con el id 1 (5 filas enviadas).
    _importar(
        client,
        b["id"],
        _reporte(
            [(MES_IDS[0], f) for f in filas[:6]],
            estado_de=lambda i: "enviado" if i < 2 else "fallido",
        ),
        reemplazar=True,
    )
    por_numero_a = _marcas_por_numero(engine, a["id"])
    por_numero_b = _marcas_por_numero(engine, b["id"])
    assert [por_numero_a[n] for n in numeros] == [False] * 6 + [True] * 5
    assert [por_numero_b[n] for n in numeros] == [True, True] + [False] * 9
    assert _guardado(engine, a["id"])["enviados_conciliados"] == 5
    assert _guardado(engine, b["id"])["enviados_conciliados"] == 2
    assert _marcas(engine, c["id"]) == marcas_de_c

    # El id 1 pasa tambien a b: a se queda sin reporte, y todas sus filas vuelven a nulo.
    _importar(client, b["id"], _reporte([(MES_IDS[1], f) for f in filas[6:]]), reemplazar=True)
    assert all(enviado is None for _, _, enviado in _marcas(engine, a["id"]))
    assert _guardado(engine, a["id"])["enviados_conciliados"] is None
    assert client.get(f"/mowa-mes/campanas/{a['id']}/conciliacion").json()["reportes"] == []
    por_numero_b = _marcas_por_numero(engine, b["id"])
    assert [por_numero_b[n] for n in numeros] == [True, True] + [False] * 4 + [True] * 5
    assert _guardado(engine, b["id"])["enviados_conciliados"] == 7
    assert _marcas(engine, c["id"]) == marcas_de_c


# --- Criterio 7: una campana sin reporte tiene todas sus filas en nulo ---


def test_una_campana_recien_creada_sin_reporte_tiene_todas_sus_filas_en_nulo(cliente):
    client, engine = cliente
    campana = _crear_campana(client)

    marcas = _marcas(engine, campana["id"])

    assert len(marcas) == FILAS_DE_LA_CAMPANA
    assert all(enviado is None for _, _, enviado in marcas)


# --- Criterio 8: si la importacion falla, o el marcador da mas o menos marcas, no cambia nada ---


def test_si_el_marcador_falla_no_cambia_ni_el_reporte_ni_las_filas_ni_el_total(cliente):
    client, engine = cliente
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)
    assert (
        _importar(client, campana["id"], _reporte([(MES_IDS[0], f) for f in filas])).status_code
        == 201
    )
    repositorio = RepositorioCampanasMowaMesPostgres(engine)
    antes = _estado(engine, repositorio, campana["id"])

    with pytest.raises(RuntimeError):
        repositorio.guardar_reportes(
            campana["id"], "roto.xlsx", _nuevas_filas(), _marcador_que_falla
        )

    assert _estado(engine, repositorio, campana["id"]) == antes


def test_si_la_insercion_del_reporte_falla_no_cambia_nada(cliente):
    client, engine = cliente
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)
    assert (
        _importar(client, campana["id"], _reporte([(MES_IDS[0], f) for f in filas])).status_code
        == 201
    )
    repositorio = RepositorioCampanasMowaMesPostgres(engine)
    antes = _estado(engine, repositorio, campana["id"])
    # Un mensaje nulo no entra en la columna (NOT NULL): la insercion falla antes de contar.
    roto = {
        MES_IDS[0]: [
            FilaReporte(
                2, MES_IDS[0], "900000101", None, "02/06/99", "10000001", "enviado", "L", "u"
            )
        ]
    }

    with pytest.raises(IntegrityError):
        repositorio.guardar_reportes(campana["id"], "roto.xlsx", roto, enviados_de)

    assert _estado(engine, repositorio, campana["id"]) == antes


@pytest.mark.parametrize(
    "de_mas_o_de_menos",
    [1, -1],
    ids=["una_marca_de_mas", "una_marca_de_menos"],
)
def test_un_marcador_con_mas_o_menos_marcas_que_filas_no_cambia_nada(cliente, de_mas_o_de_menos):
    client, engine = cliente
    campana = _crear_campana(client)
    filas = _filas_de_la_campana(client, campana)
    assert (
        _importar(client, campana["id"], _reporte([(MES_IDS[0], f) for f in filas])).status_code
        == 201
    )
    repositorio = RepositorioCampanasMowaMesPostgres(engine)
    antes = _estado(engine, repositorio, campana["id"])

    def marcador(cargadas, reportes):
        return [True] * (len(cargadas) + de_mas_o_de_menos)

    with pytest.raises(Exception):  # noqa: B017  (el criterio no fija el tipo del error)
        repositorio.guardar_reportes(campana["id"], "roto.xlsx", _nuevas_filas(), marcador)

    assert _estado(engine, repositorio, campana["id"]) == antes
