"""Criterios 1 a 6 de T-GES-B2 contra PostgreSQL real: la vista `gestion`.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base migrada a la revision de la vista. Las campanas se
crean con las fixtures de MOWA MES (`cliente`) y de WhatsMKT (`Entorno`), y los cambios de estado
pasan por los repositorios de cada canal. Lo esperado sale de `conciliar()` de cada canal con los
mismos datos, y cada caso comprueba que tiene los estados que le tocan para que no pase vacio.
Datos sinteticos: telefonos 900000xxx (MOWA MES) y 51900000xxx (WhatsMKT).
"""

import io
import os
import re
from collections import Counter
from datetime import date

import openpyxl
import pytest
from sqlalchemy import text

from app.adapters.persistence.repositorio_campanas_mowa_mes_postgres import (
    RepositorioCampanasMowaMesPostgres,
)
from app.adapters.persistence.repositorio_campanas_whatsmkt_postgres import (
    RepositorioCampanasWhatsmktPostgres,
)
from app.core.entities.mowa_mes_reporte import FilaReporte
from app.core.entities.whatsmkt import CodigoWhatsmkt, ExclusionContacto
from app.core.entities.whatsmkt_campana import FilaNueva
from app.core.entities.whatsmkt_informe import InformeWhatsmkt, ReporteNuevo
from app.core.services.plataformas.mowa_mes.conciliacion import conciliar as conciliar_mes
from app.core.services.plataformas.mowa_mes.reportes import enviados_de
from app.core.services.plataformas.whatsmkt.conciliacion import conciliar as conciliar_wm
from tests import test_mowa_mes_campanas_postgres as base
from tests.test_mowa_mes_campanas_postgres import (
    MES_IDS,
    _como_mes,
    _crear_campana,
    _filas_de_la_campana,
    _importar,
    _producto,
    _reporte,
)
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica
from tests.test_whatsmkt_campanas_postgres import Entorno

# La sabana, la limpieza y las campanas de MOWA MES se toman de su prueba (como en T-GES-B1).
cliente = base.cliente

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

COLUMNAS = (
    "canal",
    "plataforma",
    "campana_id",
    "posicion",
    "campana",
    "pagare",
    "numero",
    "fecha",
    "estado",
)
MES, WM = "mowa_mes", "whatsmkt"
HUELLA = "a" * 64


# --- Fixtures y datos -------------------------------------------------------------------------


@pytest.fixture
def wm():
    entorno = Entorno()
    try:
        yield entorno
    finally:
        entorno.limpiar()


def _sabana_con_telefono_repetido() -> bytes:
    """La sabana de la base con el producto 3 en el telefono, DNI y mensaje del 1."""
    productos = [
        *base.PRODUCTOS[:2],
        _producto(
            3,
            **{
                "Teléfono": 900_000_101.0,
                "DniRuc": 10_000_001.0,
                "Titular": "ZZPRUEBA/SINTETICO,NOMBRE 1",
                "Dias Atraso Hoy": 4.0,
            },
        ),
        *base.PRODUCTOS[3:],
    ]
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(CABECERAS_10_09)
    for cambios in productos:
        hoja.append(_fila_sintetica(**cambios))
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


@pytest.fixture
def sabana_con_telefono_repetido(monkeypatch):
    """Cambia la sabana que arma `cliente`. Debe pedirse ANTES de `cliente` en la firma de la
    prueba: el fixture de la base la lee al armarse."""
    monkeypatch.setattr(base, "_sabana", _sabana_con_telefono_repetido)


def _informe(*numeros: str) -> ReporteNuevo:
    return ReporteNuevo(
        "informe.xlsx",
        HUELLA,
        InformeWhatsmkt(
            fecha_informada=date(2099, 6, 3),
            total_informado=len(numeros),
            campana="zz campana de prueba",
            tipo_envio="CAMPAÑA DE TEXTO",
            numeros=tuple(numeros),
        ),
    )


def _campana_con_numeros(wm: Entorno, **cambios):
    """Dos supervisores y cuatro productos: dos en el 51900000101, uno en el 103 y uno en el 104.
    El producto 1 y el 2 comparten telefono; el 3 no figura en los informes de las pruebas."""
    base_wm = dict(
        fecha_corte=date(2099, 6, 1),
        fecha_envio=date(2099, 6, 3),
        filas=(
            FilaNueva(1, "51900000901", None, True, ("Ana", None)),
            FilaNueva(2, "51900000902", None, True, ("Ana", None)),
            FilaNueva(3, "51900000101", f"{1:018d}", False, ("Ana", None)),
            FilaNueva(4, "51900000101", f"{2:018d}", False, ("Ana", None)),
            FilaNueva(5, "51900000103", f"{3:018d}", False, ("Ana", None)),
            FilaNueva(6, "51900000104", f"{4:018d}", False, ("Ana", None)),
        ),
        cantidad=6,
        productos=4,
        exclusiones=(
            ExclusionContacto(9, f"{9:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono"),
        ),
    )
    return wm.campana(**{**base_wm, **cambios})


# --- Lectura de la vista y de las tablas de cada canal ----------------------------------------


def _vista(engine, plataforma: str, campana_id: int) -> list[dict]:
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                "SELECT * FROM gestion WHERE plataforma = :p AND campana_id = :c ORDER BY posicion"
            ),
            {"p": plataforma, "c": campana_id},
        ).mappings()
        return [dict(fila) for fila in filas]


def _filas_en_base_mes(engine, campana_id: int) -> list[dict]:
    """Las filas cargadas de MOWA MES en su orden, sin la marca `enviado`."""
    # La marca `enviado` no entra en la comparacion: la escribe el reporte, no la carga.
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                "SELECT posicion, numero, dni, mensaje, supervision, pagare "
                "FROM mowa_mes_fila_cargada WHERE campana_id = :c ORDER BY posicion"
            ),
            {"c": campana_id},
        ).mappings()
        return [dict(fila) for fila in filas]


def _filas_en_base_wm(engine, campana_id: int) -> list[dict]:
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                "SELECT posicion, numero, pagare, supervision FROM whatsmkt_fila_cargada "
                "WHERE campana_id = :c ORDER BY posicion"
            ),
            {"c": campana_id},
        ).mappings()
        return [dict(fila) for fila in filas]


def _valores(engine, sql: str, **parametros) -> set:
    with engine.connect() as cx:
        return set(cx.execute(text(sql), parametros).scalars())


def _esperado_mes(engine, repo: RepositorioCampanasMowaMesPostgres, campana_id: int) -> dict:
    """posicion -> estado de cada producto, por `conciliar()` de MOWA MES con los mismos datos."""
    filas = _filas_en_base_mes(engine, campana_id)
    cargadas = repo.filas_cargadas(campana_id)
    assert [(f.numero, f.dni, f.mensaje, f.supervision) for f in cargadas] == [
        (f["numero"], f["dni"], f["mensaje"], f["supervision"]) for f in filas
    ], "el repositorio debe leer las filas en el mismo orden que la base"
    if not repo.reportes(campana_id):
        return {f["posicion"]: "sin_reporte" for f in filas if not f["supervision"]}
    marcas = conciliar_mes(cargadas, repo.filas_reporte(campana_id)).enviadas
    return {
        f["posicion"]: "realizada" if marca else "no_realizada"
        for f, marca in zip(filas, marcas, strict=True)
        if not f["supervision"]
    }


def _esperado_wm(engine, repo: RepositorioCampanasWhatsmktPostgres, campana_id: int) -> dict:
    """posicion -> estado de cada producto, por `conciliar()` de WhatsMKT con los mismos datos."""
    filas = _filas_en_base_wm(engine, campana_id)
    cargadas = repo.filas_cargadas(campana_id)
    assert [(f.numero, f.pagare, f.supervision) for f in cargadas] == [
        (f["numero"], f["pagare"], f["supervision"]) for f in filas
    ], "el repositorio debe leer las filas en el mismo orden que la base"
    reporte = repo.obtener_reporte(campana_id)
    if reporte is None:
        return {f["posicion"]: "sin_reporte" for f in filas if not f["supervision"]}
    enviados = {
        f.pagare for f in conciliar_wm(cargadas, reporte.informe.numeros).productos_enviados
    }
    return {
        f["posicion"]: "realizada" if f["pagare"] in enviados else "no_realizada"
        for f in filas
        if not f["supervision"]
    }


def _estados(vista: list[dict]) -> dict:
    """posicion -> estado; una fila repetida en la vista es un fallo, no se oculta."""
    assert len({f["posicion"] for f in vista}) == len(vista), "una gestion sale mas de una vez"
    return {f["posicion"]: f["estado"] for f in vista}


# --- Criterio 1: cada producto una vez, con sus nueve columnas --------------------------------


def test_la_vista_tiene_las_nueve_columnas_en_ese_orden(cliente):
    _, engine = cliente
    with engine.connect() as cx:
        columnas = tuple(cx.execute(text("SELECT * FROM gestion LIMIT 0")).keys())
    assert columnas == COLUMNAS


def test_mowa_mes_cada_producto_sale_una_vez_y_no_salen_supervision_excluidos_ni_descartadas(
    cliente,
):
    client, engine = cliente
    repo = RepositorioCampanasMowaMesPostgres(engine)
    activa = _crear_campana(client)
    descartada = _crear_campana(client)
    repo.descartar(descartada["id"])

    filas = _filas_en_base_mes(engine, activa["id"])
    productos = {f["pagare"] for f in filas if not f["supervision"]}
    assert any(f["supervision"] for f in filas), "la campana debe traer registros de supervision"
    excluidos = _valores(
        engine,
        "SELECT pagare FROM mowa_mes_exclusion WHERE campana_id = :c",
        c=activa["id"],
    )
    assert excluidos, "la campana debe tener productos excluidos"

    vista = _vista(engine, MES, activa["id"])
    assert len(vista) == len(productos)
    assert {f["pagare"] for f in vista} == productos
    assert not {f["pagare"] for f in vista} & excluidos
    assert _vista(engine, MES, descartada["id"]) == []


def test_whatsmkt_cada_producto_sale_una_vez_y_no_salen_supervision_excluidos_ni_descartadas(wm):
    [activa] = wm.crear().campanas
    [descartada] = wm.crear().campanas
    wm.repo.descartar(descartada.id)

    filas = _filas_en_base_wm(wm.engine, activa.id)
    productos = {f["pagare"] for f in filas if not f["supervision"]}
    assert any(f["supervision"] for f in filas), "la campana debe traer registros de supervision"
    excluidos = _valores(
        wm.engine,
        "SELECT pagare FROM whatsmkt_exclusion WHERE campana_id = :c",
        c=activa.id,
    )
    assert excluidos, "la campana debe tener productos excluidos"

    vista = _vista(wm.engine, WM, activa.id)
    assert len(vista) == len(productos)
    assert {f["pagare"] for f in vista} == productos
    assert not {f["pagare"] for f in vista} & excluidos
    assert _vista(wm.engine, WM, descartada.id) == []


# --- Criterio 2: MOWA MES da lo mismo que su conciliar(), producto por producto ---------------


def test_mowa_mes_la_vista_da_lo_que_conciliar_producto_por_producto(
    sabana_con_telefono_repetido, cliente
):
    client, engine = cliente
    repo = RepositorioCampanasMowaMesPostgres(engine)
    campana = _crear_campana(client)
    # El speech ya sale en GSM-7, sin tildes: solo las campanas anteriores las conservan.
    with engine.begin() as cx:
        cx.execute(
            text(
                "UPDATE mowa_mes_fila_cargada SET mensaje = 'José: ' || mensaje "
                "WHERE campana_id = :c"
            ),
            {"c": campana["id"]},
        )
    filas = _filas_en_base_mes(engine, campana["id"])
    productos = [f for f in filas if not f["supervision"]]

    # El caso: un telefono con dos productos y el mismo mensaje, mensajes con tildes, una fila del
    # reporte con otro estado y una que no figura en la campana.
    repetidos = [
        clave
        for clave, n in Counter((f["numero"], f["dni"], f["mensaje"]) for f in productos).items()
        if n > 1
    ]
    assert repetidos, "el caso necesita dos productos con el mismo telefono, DNI y mensaje"
    assert any(not c.isascii() for f in productos for c in f["mensaje"]), (
        "el caso necesita mensajes con tildes"
    )

    def fila_del_archivo(numero: str):
        return next((f["numero"], f["mensaje"], f["dni"]) for f in filas if f["numero"] == numero)

    marcadas = [
        (fila_del_archivo("900000101"), "enviado"),  # una sola de las dos filas iguales
        (fila_del_archivo("900000102"), "fallido"),  # otro estado
        (fila_del_archivo("900000106"), " ENVIADO "),  # E-1: sin distinguir mayusculas ni espacios
        (("900000999", "sobra", "99999999"), "enviado"),  # no esta en la campana
    ]
    reporte = _reporte([(MES_IDS[0], t) for t, _ in marcadas], estado_de=lambda i: marcadas[i][1])
    assert _importar(client, campana["id"], reporte).status_code == 201

    esperado = _esperado_mes(engine, repo, campana["id"])
    assert set(esperado.values()) == {"realizada", "no_realizada"}
    repetidas_por_posicion = {f["posicion"] for f in productos if f["numero"] == "900000101"}
    assert {esperado[p] for p in repetidas_por_posicion} == {"realizada", "no_realizada"}, (
        "las dos filas iguales deben repartirse: una realizada y otra no"
    )

    assert _estados(_vista(engine, MES, campana["id"])) == esperado


# --- Criterio 3: WhatsMKT da lo mismo que su conciliar(), producto por producto ---------------


def test_whatsmkt_la_vista_da_lo_que_conciliar_producto_por_producto(wm):
    [campana] = wm.crear(_campana_con_numeros(wm)).campanas
    # El 101 cubre dos productos y viene dos veces en el informe; el 104 viene una vez; el 103 no.
    wm.repo.reemplazar_reporte(campana.id, _informe("51900000101", "51900000101", "51900000104"))

    esperado = _esperado_wm(wm.engine, wm.repo, campana.id)
    assert set(esperado.values()) == {"realizada", "no_realizada"}, "el caso necesita los dos"
    # Los dos productos del 101 comparten numero: `conciliar()` los cuenta igual en los dos.
    filas = _filas_en_base_wm(wm.engine, campana.id)
    del101 = {f["posicion"] for f in filas if f["numero"] == "51900000101"}
    assert len(del101) == 2
    assert {esperado[p] for p in del101} == {"realizada"}

    vista = _vista(wm.engine, WM, campana.id)
    assert len(vista) == len(esperado), "un numero repetido en el informe no duplica filas"
    assert _estados(vista) == esperado


def test_whatsmkt_un_numero_que_solo_figura_en_el_informe_de_otra_campana_no_da_realizada(wm):
    [campana] = wm.crear(_campana_con_numeros(wm)).campanas
    [otra] = wm.crear(
        wm.campana(
            fecha_corte=date(2099, 6, 1),
            fecha_envio=date(2099, 6, 3),
            filas=(
                FilaNueva(1, "51900000901", None, True, ("Ana", None)),
                FilaNueva(2, "51900000902", None, True, ("Ana", None)),
                FilaNueva(3, "51900000103", f"{7:018d}", False, ("Ana", None)),
            ),
            cantidad=3,
            productos=1,
            exclusiones=(),
        )
    ).campanas
    # El 103 es producto de la primera campana y viene en el informe de la segunda. El informe de la
    # primera solo trae el 101: su 103 no puede salir realizada.
    wm.repo.reemplazar_reporte(campana.id, _informe("51900000101"))
    wm.repo.reemplazar_reporte(otra.id, _informe("51900000103"))

    assert _estados(_vista(wm.engine, WM, otra.id)) == {3: "realizada"}, "la otra necesita su envio"
    estados = _estados(_vista(wm.engine, WM, campana.id))
    assert estados[5] == "no_realizada"
    assert estados == _esperado_wm(wm.engine, wm.repo, campana.id)


# --- Criterio 4: sin reporte es sin_reporte en los dos canales --------------------------------


def test_una_campana_sin_reporte_da_sin_reporte_y_un_informe_ajeno_da_no_realizada(cliente, wm):
    client, engine = cliente
    repo_mes = RepositorioCampanasMowaMesPostgres(engine)
    mes = _crear_campana(client)
    vista_mes = _vista(engine, MES, mes["id"])
    assert vista_mes
    assert {f["estado"] for f in vista_mes} == {"sin_reporte"}
    assert _estados(vista_mes) == _esperado_mes(engine, repo_mes, mes["id"])

    [campana] = wm.crear().campanas
    vista_wm = _vista(engine, WM, campana.id)
    assert vista_wm
    assert {f["estado"] for f in vista_wm} == {"sin_reporte"}

    wm.repo.reemplazar_reporte(campana.id, _informe("51900000999"))
    vista_wm = _vista(engine, WM, campana.id)
    assert vista_wm
    assert {f["estado"] for f in vista_wm} == {"no_realizada"}
    assert _estados(vista_wm) == _esperado_wm(engine, wm.repo, campana.id)


# --- Criterio 5: descartar, restaurar, eliminar y reemplazar, sin escribir nada mas -----------


def test_mowa_mes_descartar_restaurar_eliminar_y_reemplazar_cambian_la_vista_sin_escribir_mas(
    cliente,
):
    client, engine = cliente
    repo = RepositorioCampanasMowaMesPostgres(engine)
    campana = _crear_campana(client)
    otra = _crear_campana(client)
    archivo = _filas_de_la_campana(client, campana)
    primeras = _reporte([(MES_IDS[0], t) for t in archivo[:5]])
    assert _importar(client, campana["id"], primeras).status_code == 201
    antes = _vista(engine, MES, campana["id"])
    otra_antes = _vista(engine, MES, otra["id"])
    assert antes
    filas_antes = _filas_en_base_mes(engine, campana["id"])

    repo.descartar(campana["id"])
    assert _vista(engine, MES, campana["id"]) == []
    assert _filas_en_base_mes(engine, campana["id"]) == filas_antes
    assert _vista(engine, MES, otra["id"]) == otra_antes

    repo.restaurar(campana["id"])
    assert _vista(engine, MES, campana["id"]) == antes

    # Reemplazar: el reporte cambia los estados, y solo eso se escribe en las filas.
    nuevas = [
        FilaReporte(
            i + 2,
            MES_IDS[0],
            str(t[0]),
            _como_mes(t[1]),
            "02/06/99",
            str(t[2]),
            "fallido" if i % 2 else "enviado",
            "L",
            "u",
        )
        for i, t in enumerate(archivo)
    ]
    repo.guardar_reportes(campana["id"], "nuevo.xlsx", {MES_IDS[0]: nuevas}, enviados_de)
    despues = _vista(engine, MES, campana["id"])
    assert despues != antes
    assert _estados(despues) == _esperado_mes(engine, repo, campana["id"])
    assert _filas_en_base_mes(engine, campana["id"]) == filas_antes

    repo.descartar(campana["id"])
    assert repo.eliminar(campana["id"]) is True
    assert _vista(engine, MES, campana["id"]) == []
    assert _filas_en_base_mes(engine, campana["id"]) == []
    assert _vista(engine, MES, otra["id"]) == otra_antes


def test_whatsmkt_descartar_restaurar_eliminar_y_reemplazar_cambian_la_vista_sin_escribir_mas(wm):
    [campana] = wm.crear(_campana_con_numeros(wm)).campanas
    wm.repo.reemplazar_reporte(campana.id, _informe("51900000101"))
    antes = _vista(wm.engine, WM, campana.id)
    filas_antes = _filas_en_base_wm(wm.engine, campana.id)
    assert antes

    wm.repo.descartar(campana.id)
    assert _vista(wm.engine, WM, campana.id) == []
    assert _filas_en_base_wm(wm.engine, campana.id) == filas_antes

    wm.repo.restaurar(campana.id)
    assert _vista(wm.engine, WM, campana.id) == antes

    wm.repo.reemplazar_reporte(campana.id, _informe("51900000103", "51900000104"))
    despues = _vista(wm.engine, WM, campana.id)
    assert despues != antes
    assert _estados(despues) == _esperado_wm(wm.engine, wm.repo, campana.id)
    assert _filas_en_base_wm(wm.engine, campana.id) == filas_antes

    wm.repo.descartar(campana.id)
    assert wm.repo.eliminar_descartada(campana.id) is True
    assert _vista(wm.engine, WM, campana.id) == []
    assert _filas_en_base_wm(wm.engine, campana.id) == []


# --- Criterio 6: numero de nueve digitos y fecha de envio -----------------------------------


def test_numero_son_nueve_digitos_en_los_dos_canales_y_fecha_es_la_de_envio(cliente, wm):
    client, engine = cliente
    mes = _crear_campana(client)
    vista_mes = _vista(engine, MES, mes["id"])
    assert vista_mes
    assert all(re.fullmatch(r"\d{9}", f["numero"]) for f in vista_mes)
    envio_mes = _valores(
        engine, "SELECT fecha_envio FROM mowa_mes_campana WHERE id = :c", c=mes["id"]
    )
    assert envio_mes == {date(2099, 6, 2)}
    assert {f["fecha"] for f in vista_mes} == envio_mes

    [campana] = wm.crear(_campana_con_numeros(wm)).campanas
    vista_wm = _vista(wm.engine, WM, campana.id)
    productos = {
        f["posicion"]: f["numero"]
        for f in _filas_en_base_wm(wm.engine, campana.id)
        if not f["supervision"]
    }
    assert {f["posicion"]: f["numero"] for f in vista_wm} == {
        posicion: numero[-9:] for posicion, numero in productos.items()
    }
    assert all(re.fullmatch(r"\d{9}", f["numero"]) for f in vista_wm)
    assert {f["fecha"] for f in vista_wm} == {date(2099, 6, 3)}
