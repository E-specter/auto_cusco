"""Criterios 7 a 10 de T-GES-B2 contra PostgreSQL real: el repositorio de gestiones.

Corre solo con AUTO_CUSCO_DB_TESTS=1 y la base migrada. Lo esperado sale de la vista `gestion`:
se filtra en Python lo que devuelve un SELECT sobre ella con el mismo criterio, y se compara con
`buscar()`, incluidos el orden y el total. Los documentos se resuelven con las cargas vigentes,
que se leen con SQL. Datos: una campana de MOWA MES (`cliente`), dos de WhatsMKT (`Entorno`) y dos
sabanas con fechas de corte distintas, una de ellas reemplazada. Datos sinteticos.
"""

import io
import os
from datetime import date

import openpyxl
import pytest
from sqlalchemy import text

from app.adapters.input.lector_tabla import LectorTabla
from app.adapters.persistence.repositorio_cargas_postgres import RepositorioCargasPostgres
from app.adapters.persistence.repositorio_gestiones_postgres import RepositorioGestionesPostgres
from app.core.entities.gestiones import CanalGestion, EstadoGestion, FiltroGestiones
from app.core.entities.whatsmkt import CodigoWhatsmkt, ExclusionContacto
from app.core.entities.whatsmkt_campana import FilaNueva
from app.core.entities.whatsmkt_informe import InformeWhatsmkt, ReporteNuevo
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from tests import test_mowa_mes_campanas_postgres as base
from tests.test_mowa_mes_campanas_postgres import _crear_campana
from tests.test_sabana_cabeceras import CABECERAS_10_09
from tests.test_sabana_normalizador import _fila_sintetica
from tests.test_whatsmkt_campanas_postgres import Entorno

# La sabana de `cliente` y su limpieza son las de MOWA MES (como en T-GES-B1).
cliente = base.cliente

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

FECHA_OTRA = date(2099, 7, 1)  # fecha de corte de la segunda sabana: la prueba la limpia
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
IDX = {nombre: i for i, nombre in enumerate(COLUMNAS)}
HUELLA = "a" * 64
TODO_2099 = FiltroGestiones(desde=date(2099, 1, 1), hasta=date(2099, 12, 31))


# --- Datos ------------------------------------------------------------------------------------


@pytest.fixture
def wm():
    entorno = Entorno()
    try:
        yield entorno
    finally:
        entorno.limpiar()


def _libro(productos: list[dict]) -> bytes:
    libro = openpyxl.Workbook()
    hoja = libro.active
    hoja.title = "VENCIDA"
    hoja.append(CABECERAS_10_09)
    for cambios in productos:
        hoja.append(_fila_sintetica(**cambios))
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


def _con_documentos(documentos: dict[int, float]) -> list[dict]:
    """Los productos de la sabana de la base, con otro documento por cada pagare de `documentos`."""
    productos = [dict(p) for p in base.PRODUCTOS]
    for pagare, documento in documentos.items():
        indice = next(k for k, p in enumerate(productos) if p["Pagare"] == f"{pagare:018d}")
        productos[indice] = {**productos[indice], "DniRuc": documento}
    return productos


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


def _campana_whatsapp(wm: Entorno):
    """Dos productos, en el 51900000101 y el 51900000102, y dos supervisores; envio 2099-06-03."""
    return wm.campana(
        fecha_corte=date(2099, 6, 1),
        fecha_envio=date(2099, 6, 3),
        filas=(
            FilaNueva(1, "51900000901", None, True, ("Ana", None)),
            FilaNueva(2, "51900000902", None, True, ("Ana", None)),
            FilaNueva(3, "51900000101", f"{1:018d}", False, ("Ana", None)),
            FilaNueva(4, "51900000102", f"{2:018d}", False, ("Ana", None)),
        ),
        cantidad=4,
        productos=2,
        exclusiones=(
            ExclusionContacto(9, f"{9:018d}", CodigoWhatsmkt.SIN_TELEFONO, "Sin telefono"),
        ),
    )


def _limpiar_fecha(engine, fecha: date) -> None:
    with engine.begin() as cx:
        cx.execute(text("DELETE FROM carga WHERE fecha_corte = :f"), {"f": fecha})
        cx.execute(text("DELETE FROM carga_auditoria WHERE fecha_corte = :f"), {"f": fecha})


@pytest.fixture
def datos(cliente, wm):
    """Una campana de MOWA MES sin reporte, dos de WhatsMKT (la segunda con informe) y dos sabanas.

    La sabana de `cliente` (version 1 de FECHA) la reemplaza la version 2, con otro documento para
    el pagare 3: asi el documento viejo queda en una version reemplazada. La de FECHA_OTRA es
    vigente y tiene otros documentos para los pagares 3 y 6, de modo que el documento viejo del 3
    no sale en ninguna vigente. El pagare 1 queda en dos vigentes con el mismo documento."""
    client, engine = cliente
    ingesta = IngestaSabanaService(RepositorioCargasPostgres(engine), LectorTabla())
    _limpiar_fecha(engine, FECHA_OTRA)  # una corrida anterior fallida pudo dejarla
    try:
        mes = _crear_campana(client)
        version_2 = ingesta.registrar_carga(
            base.FECHA, "sintetica.xlsx", _libro(_con_documentos({3: 20_000_003.0}))
        ).carga
        ingesta.procesar_carga(version_2.id)
        ingesta.asignar_vigente(version_2.id)
        otra = ingesta.registrar_carga(
            FECHA_OTRA, "otra.xlsx", _libro(_con_documentos({3: 30_000_003.0, 6: 30_000_006.0}))
        ).carga
        assert ingesta.procesar_carga(otra.id).vigente
        [campana] = wm.crear(_campana_whatsapp(wm)).campanas
        wm.repo.reemplazar_reporte(campana.id, _informe("51900000101"))
        yield {
            "mes": mes["id"],
            "wm": campana.id,
            "doc_vigente_3": _documento(engine, 3, base.FECHA, vigente=True),
            "doc_reemplazado_3": _documento(engine, 3, base.FECHA, vigente=False),
            "doc_otra_6": _documento(engine, 6, FECHA_OTRA, vigente=True),
        }
    finally:
        _limpiar_fecha(engine, FECHA_OTRA)


def _documento(engine, pagare: int, fecha: date, vigente: bool) -> str:
    with engine.connect() as cx:
        return cx.execute(
            text(
                "SELECT cf.documento_numero FROM carga_fila cf JOIN carga c ON c.id = cf.carga_id "
                "WHERE cf.pagare = :p AND c.fecha_corte = :f AND c.vigente = :v"
            ),
            {"p": f"{pagare:018d}", "f": fecha, "v": vigente},
        ).scalar_one()


# --- El oraculo: la vista, filtrada en Python con el mismo criterio ---------------------------


def _vista(engine) -> list[tuple]:
    with engine.connect() as cx:
        filas = cx.execute(
            text(
                "SELECT canal, plataforma, campana_id, posicion, campana, pagare, numero, "
                "fecha, estado FROM gestion"
            )
        ).all()
    return [tuple(fila) for fila in filas]


def _pagares_del_documento(engine, documento: str) -> set[str]:
    """Los pagares de las cargas VIGENTES de cualquier fecha con ese documento."""
    with engine.connect() as cx:
        return set(
            cx.execute(
                text(
                    "SELECT DISTINCT cf.pagare FROM carga_fila cf "
                    "JOIN carga c ON c.id = cf.carga_id "
                    "WHERE c.vigente AND cf.documento_numero = :d"
                ),
                {"d": documento},
            ).scalars()
        )


def _esperadas(engine, filtro: FiltroGestiones) -> list[tuple]:
    """Lo que debe devolver `buscar()` con el filtro, en su orden: fecha descendente y luego
    plataforma, campana_id y posicion."""
    if filtro.pagares == ():
        return []
    filas = _vista(engine)
    if filtro.pagares is not None:
        filas = [f for f in filas if f[IDX["pagare"]] in set(filtro.pagares)]
    if filtro.documento is not None:
        permitidos = _pagares_del_documento(engine, filtro.documento)
        filas = [f for f in filas if f[IDX["pagare"]] in permitidos]
    if filtro.numero is not None:
        filas = [f for f in filas if f[IDX["numero"]] == filtro.numero]
    if filtro.canales:
        filas = [f for f in filas if f[IDX["canal"]] in set(filtro.canales)]
    if filtro.desde is not None:
        filas = [f for f in filas if f[IDX["fecha"]] >= filtro.desde]
    if filtro.hasta is not None:
        filas = [f for f in filas if f[IDX["fecha"]] <= filtro.hasta]
    if filtro.estados:
        filas = [f for f in filas if f[IDX["estado"]] in set(filtro.estados)]
    por_ubicacion = sorted(
        filas, key=lambda f: (f[IDX["plataforma"]], f[IDX["campana_id"]], f[IDX["posicion"]])
    )
    return sorted(por_ubicacion, key=lambda f: f[IDX["fecha"]], reverse=True)


def _buscar(
    repo: RepositorioGestionesPostgres, filtro: FiltroGestiones, limite=1000, desplazamiento=0
):
    pagina = repo.buscar(filtro, limite, desplazamiento)
    return pagina.total, [tuple(getattr(g, c) for c in COLUMNAS) for g in pagina.gestiones]


# --- Criterio 7: por uno o varios pagares, por documento y por numero -------------------------


def test_busca_por_uno_o_varios_pagares(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    uno = FiltroGestiones(pagares=(f"{1:018d}",))
    total, gestiones = _buscar(repo, uno)
    assert gestiones, "el pagare 1 debe tener gestiones en MOWA MES y en WhatsMKT"
    assert {g[IDX["plataforma"]] for g in gestiones} == {"mowa_mes", "whatsmkt"}
    assert (total, gestiones) == (len(_esperadas(engine, uno)), _esperadas(engine, uno))

    varios = FiltroGestiones(pagares=(f"{1:018d}", f"{2:018d}"))
    assert _buscar(repo, varios) == (len(_esperadas(engine, varios)), _esperadas(engine, varios))
    assert len(_buscar(repo, varios)[1]) > len(gestiones)


def test_documento_y_numero_se_cumplen_los_dos(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    documento = FiltroGestiones(documento=_documento(engine, 1, base.FECHA, vigente=True))
    assert _buscar(repo, documento)[1]
    assert _buscar(repo, documento)[1] == _esperadas(engine, documento)

    # El 900000101 es el telefono del pagare 1: con el documento del 1 se cumplen los dos.
    ambos = FiltroGestiones(documento=documento.documento, numero="900000101")
    assert _buscar(repo, ambos)[1] == _esperadas(engine, ambos)
    assert _buscar(repo, ambos)[1], "el caso debe tener filas"

    # Con el documento del 1 y el telefono de otro pagare no debe salir nada.
    ninguno = FiltroGestiones(documento=documento.documento, numero="900000102")
    assert _buscar(repo, ninguno) == (0, [])
    assert _esperadas(engine, ninguno) == []


# --- Criterio 8: el documento sale de las cargas vigentes de cualquier fecha -------------------


def test_el_documento_se_resuelve_con_la_carga_vigente_no_con_la_reemplazada(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    assert datos["doc_reemplazado_3"] != datos["doc_vigente_3"], "el caso necesita dos documentos"

    # El documento de la version reemplazada no esta en ninguna carga vigente: no resuelve nada,
    # aunque esa version siga en la base. Sin el filtro de vigencia saldrian las gestiones del 3.
    reemplazado = FiltroGestiones(documento=datos["doc_reemplazado_3"])
    assert _pagares_del_documento(engine, datos["doc_reemplazado_3"]) == set()
    assert _buscar(repo, reemplazado) == (0, [])
    assert _esperadas(engine, reemplazado) == []

    vigente = FiltroGestiones(documento=datos["doc_vigente_3"])
    total, gestiones = _buscar(repo, vigente)
    assert gestiones, "el documento vigente debe sacar las gestiones del pagare 3"
    assert {g[IDX["pagare"]] for g in gestiones} == {f"{3:018d}"}
    assert (total, gestiones) == (len(_esperadas(engine, vigente)), _esperadas(engine, vigente))


def test_el_documento_se_resuelve_con_cargas_vigentes_de_cualquier_fecha(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    otra_fecha = FiltroGestiones(documento=datos["doc_otra_6"])
    total, gestiones = _buscar(repo, otra_fecha)
    assert gestiones, "la sabana de otra fecha tambien resuelve documentos"
    assert {g[IDX["pagare"]] for g in gestiones} == {f"{6:018d}"}
    assert total == len(_esperadas(engine, otra_fecha))


def test_un_documento_con_su_pagare_en_dos_cargas_vigentes_no_repite_ni_infla(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    # El pagare 1 esta en la carga vigente del 1 y en la de FECHA_OTRA, con el mismo documento.
    documento = _documento(engine, 1, base.FECHA, vigente=True)
    assert _documento(engine, 1, FECHA_OTRA, vigente=True) == documento
    assert _pagares_del_documento(engine, documento) == {f"{1:018d}"}

    por_documento = FiltroGestiones(documento=documento)
    total, gestiones = _buscar(repo, por_documento)
    assert gestiones, "el pagare 1 tiene gestiones en los dos canales"
    assert (total, gestiones) == _buscar(repo, FiltroGestiones(pagares=(f"{1:018d}",)))
    assert (total, gestiones) == (
        len(_esperadas(engine, por_documento)),
        _esperadas(engine, por_documento),
    )
    ubicaciones = {
        (g[IDX["plataforma"]], g[IDX["campana_id"]], g[IDX["posicion"]]) for g in gestiones
    }
    assert len(ubicaciones) == len(gestiones), "una gestion no puede salir dos veces"


def test_un_documento_desconocido_o_pagares_vacios_dan_total_cero(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    desconocido = FiltroGestiones(documento="99999999")
    assert _buscar(repo, desconocido) == (0, [])
    assert _esperadas(engine, desconocido) == []

    vacio = FiltroGestiones(pagares=())
    assert _buscar(repo, vacio) == (0, [])
    assert _buscar(repo, FiltroGestiones(pagares=(), numero="900000101")) == (0, [])
    assert _buscar(repo, FiltroGestiones(pagares=(), documento=datos["doc_vigente_3"])) == (0, [])


# --- Criterio 9: canal, fechas y estado, solos y combinados -----------------------------------

CASOS_CRITERIO_9 = {
    "canal_sms": dict(canales=(CanalGestion("sms"),)),
    "canal_whatsapp": dict(canales=(CanalGestion("whatsapp"),)),
    "ambos_canales": dict(canales=(CanalGestion("sms"), CanalGestion("whatsapp"))),
    "fecha_inicio_y_fin_iguales": dict(desde=date(2099, 6, 2), hasta=date(2099, 6, 2)),
    "solo_desde": dict(desde=date(2099, 6, 3)),
    "solo_hasta": dict(hasta=date(2099, 6, 2)),
    "estado_sin_reporte": dict(estados=(EstadoGestion("sin_reporte"),)),
    "estado_realizada": dict(estados=(EstadoGestion("realizada"),)),
    "estado_no_realizada": dict(estados=(EstadoGestion("no_realizada"),)),
    "dos_estados": dict(estados=(EstadoGestion("realizada"), EstadoGestion("no_realizada"))),
    "canal_fecha_y_estado": dict(
        canales=(CanalGestion("whatsapp"),),
        desde=date(2099, 6, 3),
        hasta=date(2099, 6, 3),
        estados=(EstadoGestion("realizada"),),
    ),
}


@pytest.mark.parametrize("caso", CASOS_CRITERIO_9, ids=list(CASOS_CRITERIO_9))
def test_filtra_por_canal_fechas_y_estado_solos_y_combinados(datos, cliente, caso):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    filtro = FiltroGestiones(**CASOS_CRITERIO_9[caso])

    esperadas = _esperadas(engine, filtro)
    assert esperadas, "cada caso debe tener filas, o no prueba nada"
    assert _buscar(repo, filtro) == (len(esperadas), esperadas)


def test_el_canal_y_el_estado_que_no_coinciden_salen_como_la_vista(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    filtro = FiltroGestiones(
        canales=(CanalGestion("sms"),), estados=(EstadoGestion("no_realizada"),)
    )
    esperadas = _esperadas(engine, filtro)
    assert _buscar(repo, filtro) == (len(esperadas), esperadas)


# --- Criterio 10: el total es de todo el filtro y las paginas no repiten ni saltan -----------


def _todas_las_paginas(repo, filtro: FiltroGestiones, limite: int):
    total, recogidas = _buscar(repo, filtro, limite, 0)
    desplazamiento = limite
    while desplazamiento < total:
        _, pagina = _buscar(repo, filtro, limite, desplazamiento)
        assert pagina, "una pagina dentro del total no puede salir vacia"
        recogidas.extend(pagina)
        desplazamiento += limite
    return total, recogidas


@pytest.mark.parametrize("limite", [1, 2, 4])
def test_las_paginas_no_repiten_ni_saltan_y_el_total_es_de_todo_el_filtro(datos, cliente, limite):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    esperadas = _esperadas(engine, TODO_2099)
    assert len(esperadas) > limite, "el caso debe tener mas filas que una pagina"
    # Varias gestiones con la misma fecha: el orden de desempate es el que se fija aqui.
    assert len({f[IDX["fecha"]] for f in esperadas}) < len(esperadas)

    total, recogidas = _todas_las_paginas(repo, TODO_2099, limite)

    assert total == len(esperadas)
    assert recogidas == esperadas
    assert len(
        {(g[IDX["plataforma"]], g[IDX["campana_id"]], g[IDX["posicion"]]) for g in recogidas}
    ) == len(recogidas)


def test_el_total_cuenta_todo_el_filtro_aunque_la_pagina_sea_de_una_fila(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    filtro = FiltroGestiones(canales=(CanalGestion("sms"),), desde=date(2099, 1, 1))
    esperadas = _esperadas(engine, filtro)
    assert len(esperadas) > 1
    total, pagina = _buscar(repo, filtro, limite=1, desplazamiento=0)
    assert total == len(esperadas)
    assert pagina == esperadas[:1]


def test_una_pagina_mas_alla_del_final_conserva_el_total(datos, cliente):
    _, engine = cliente
    repo = RepositorioGestionesPostgres(engine)
    esperadas = _esperadas(engine, TODO_2099)
    total, pagina = _buscar(repo, TODO_2099, limite=2, desplazamiento=len(esperadas) + 10)
    assert pagina == []
    assert total == len(esperadas)
