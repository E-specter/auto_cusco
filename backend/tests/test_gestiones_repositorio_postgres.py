"""`RepositorioGestionesPostgres` contra PostgreSQL real (T-GES-B2, criterios 7 a 10).

La corre `architec` con `-ConBase` (AUTO_CUSCO_DB_TESTS=1 y la base `_test` migrada). Arma, con los
repositorios y el SQL de las pruebas de cada canal, cinco gestiones en septiembre de 2099 y tres
cargas con documentos; los pagares empiezan por `ZZGES` para no cruzarse con otros datos. Toda
busqueda va acotada a esas fechas o a esos pagares.

    fecha        canal     campana  posicion  pagare  numero     estado
    2099-09-12   sms       M2       1         P1      900000001  sin_reporte
    2099-09-10   sms       M1       1         P1      900000001  realizada
    2099-09-10   sms       M1       2         P2      900000002  no_realizada
    2099-09-10   whatsapp  W1       3         P1      900000001  realizada
    2099-09-10   whatsapp  W1       4         P3      900000003  no_realizada

Documentos: D1 es de P1 y P3 (carga vigente), de P5 (otra fecha) y de P2 solo en una version
reemplazada; D2 es de P2. Telefonos 900000xxx.
"""

import os
from datetime import date

import pytest
from sqlalchemy import text

from app.adapters.persistence.repositorio_gestiones_postgres import RepositorioGestionesPostgres
from app.core.entities.gestiones import (
    CanalGestion,
    EstadoGestion,
    FiltroGestiones,
)
from app.core.entities.whatsmkt_campana import FilaNueva
from tests import test_mowa_mes_campanas_postgres as base
from tests.test_whatsmkt_campanas_postgres import PREFIJO, Entorno
from tests.test_whatsmkt_informes_postgres import informe

pytestmark = [
    pytest.mark.postgres,
    pytest.mark.skipif(
        os.environ.get("AUTO_CUSCO_DB_TESTS") != "1",
        reason="Requiere AUTO_CUSCO_DB_TESTS=1 y PostgreSQL migrado",
    ),
]

P1, P2, P3, P4, P5 = (f"ZZGES{i:013d}" for i in range(1, 6))
SEPTIEMBRE = {"desde": date(2099, 9, 1), "hasta": date(2099, 9, 30)}
FECHAS_CARGAS = (date(2099, 9, 1), date(2099, 9, 3))


def _carga(cx, fecha: date, version: int, vigente: bool, filas: dict[str, str]) -> None:
    carga_id = cx.execute(
        text(
            "INSERT INTO carga (fecha_corte, version, vigente, parte, parte_clave, estado, "
            "nombre_archivo, huella_archivo, tamano_bytes) VALUES "
            "(:f, :v, :vig, 'zz', 'zz', 'terminada', 'zz.xlsx', :h, 1) RETURNING id"
        ),
        {"f": fecha, "v": version, "vig": vigente, "h": "b" * 64},
    ).scalar_one()
    for numero_fila, (pagare, documento) in enumerate(filas.items(), 1):
        cx.execute(
            text(
                "INSERT INTO carga_fila (carga_id, pagare, numero_fila, documento_numero) "
                "VALUES (:c, :p, :n, :d)"
            ),
            {"c": carga_id, "p": pagare, "n": numero_fila, "d": documento},
        )


def _fila_mowa_mes(cx, campana_id: int, posicion: int, pagare, numero, enviado, supervision=False):
    cx.execute(
        text(
            "INSERT INTO mowa_mes_fila_cargada (campana_id, posicion, archivo, numero, dni, "
            "mensaje, supervision, pagare, enviado) VALUES "
            "(:c, :pos, 1, :n, '10000001', 'zz', :s, :p, :e)"
        ),
        {
            "c": campana_id,
            "pos": posicion,
            "n": numero,
            "s": supervision,
            "p": pagare,
            "e": enviado,
        },
    )


@pytest.fixture
def gestiones():
    entorno = Entorno()
    engine = entorno.engine
    base._limpiar(engine)  # las campanas anteriores de MOWA MES son de `base.FECHA`
    try:
        m1 = base._campana_anterior(engine, date(2099, 9, 10))
        m2 = base._campana_anterior(engine, date(2099, 9, 12))
        supervisores = ("51900000901", "51900000902")
        filas = tuple(
            FilaNueva(i, n, None, True, ("Ana", None)) for i, n in enumerate(supervisores, 1)
        )
        filas += (
            FilaNueva(3, "51900000001", P1, False, ("Ana", None)),
            FilaNueva(4, "51900000003", P3, False, ("Ana", None)),
        )
        w1 = (
            entorno.crear(
                entorno.campana(
                    nombre=PREFIJO + "gestiones",
                    filas=filas,
                    cantidad=4,
                    productos=2,
                    supervisores=supervisores,
                    exclusiones=(),
                    fecha_envio=date(2099, 9, 10),
                )
            )
            .campanas[0]
            .id
        )
        entorno.repo.reemplazar_reporte(w1, informe("51900000001"))
        with engine.begin() as cx:
            _fila_mowa_mes(cx, m1, 1, P1, "900000001", True)
            _fila_mowa_mes(cx, m1, 2, P2, "900000002", False)
            _fila_mowa_mes(cx, m1, 3, None, "900000901", None, supervision=True)
            _fila_mowa_mes(cx, m2, 1, P1, "900000001", None)
            _carga(cx, FECHAS_CARGAS[0], 1, True, {P1: "D1", P3: "D1", P2: "D2"})
            _carga(cx, FECHAS_CARGAS[1], 1, False, {P2: "D1"})  # reemplazada
            _carga(cx, FECHAS_CARGAS[1], 2, True, {P2: "D2", P5: "D1"})
        ids = {"M1": m1, "M2": m2, "W1": w1}
        yield RepositorioGestionesPostgres(engine), ids
    finally:
        with engine.begin() as cx:
            # Una lista: psycopg manda una tupla como un registro, no como un arreglo.
            cx.execute(
                text("DELETE FROM carga WHERE fecha_corte = ANY(:f)"), {"f": list(FECHAS_CARGAS)}
            )
        base._limpiar(engine)
        entorno.limpiar()


def _claves(pagina, ids) -> list[tuple[str, int]]:
    # Con la plataforma: los dos canales numeran sus campanas por separado y los ids se repiten.
    nombres = {("whatsmkt" if k[0] == "W" else "mowa_mes", v): k for k, v in ids.items()}
    return [(nombres[g.plataforma, g.campana_id], g.posicion) for g in pagina.gestiones]


TODAS = [("M2", 1), ("M1", 1), ("M1", 2), ("W1", 3), ("W1", 4)]


def test_la_pagina_trae_las_nueve_columnas_ordenadas_por_fecha_plataforma_campana_y_posicion(
    gestiones,
) -> None:
    repo, ids = gestiones

    pagina = repo.buscar(FiltroGestiones(**SEPTIEMBRE), 50)

    assert (pagina.total, _claves(pagina, ids)) == (5, TODAS)
    primera, ultima = pagina.gestiones[0], pagina.gestiones[-1]
    assert (primera.canal, primera.plataforma, primera.pagare, primera.numero) == (
        CanalGestion.SMS,
        "mowa_mes",
        P1,
        "900000001",
    )
    assert (primera.fecha, primera.estado) == (date(2099, 9, 12), EstadoGestion.SIN_REPORTE)
    assert (ultima.canal, ultima.plataforma, ultima.pagare, ultima.numero) == (
        CanalGestion.WHATSAPP,
        "whatsmkt",
        P3,
        "900000003",
    )
    assert ultima.estado == EstadoGestion.NO_REALIZADA


def test_busca_por_uno_o_varios_pagares_por_numero_y_con_dos_criterios_se_cumplen_los_dos(
    gestiones,
) -> None:
    repo, ids = gestiones

    uno = repo.buscar(FiltroGestiones(pagares=(P2,)), 50)
    varios = repo.buscar(FiltroGestiones(pagares=(P2, P3)), 50)
    numero = repo.buscar(FiltroGestiones(numero="900000001", **SEPTIEMBRE), 50)
    con_prefijo = repo.buscar(FiltroGestiones(numero="51900000001", **SEPTIEMBRE), 50)
    los_dos = repo.buscar(FiltroGestiones(pagares=(P2, P3), numero="900000003"), 50)
    ninguno = repo.buscar(FiltroGestiones(pagares=(P2,), numero="900000003"), 50)

    assert _claves(uno, ids) == [("M1", 2)]
    assert _claves(varios, ids) == [("M1", 2), ("W1", 4)]
    assert _claves(numero, ids) == [("M2", 1), ("M1", 1), ("W1", 3)]
    assert _claves(con_prefijo, ids) == _claves(numero, ids)
    assert _claves(los_dos, ids) == [("W1", 4)]
    assert (ninguno.total, ninguno.gestiones) == (0, ())


def test_el_documento_se_resuelve_con_las_cargas_vigentes_de_cualquier_fecha(gestiones) -> None:
    repo, ids = gestiones

    d1 = repo.buscar(FiltroGestiones(documento="D1"), 50)
    d2 = repo.buscar(FiltroGestiones(documento="D2"), 50)
    con_numero = repo.buscar(FiltroGestiones(documento="D1", numero="900000003"), 50)
    cruzado = repo.buscar(FiltroGestiones(documento="D1", pagares=(P2,)), 50)

    # P1 y P3 (carga vigente del 1) y P5 (la del 3): P2 era de D1 solo en la version reemplazada.
    assert _claves(d1, ids) == [("M2", 1), ("M1", 1), ("W1", 3), ("W1", 4)]
    assert _claves(d2, ids) == [("M1", 2)]
    assert _claves(con_numero, ids) == [("W1", 4)]
    assert cruzado.total == 0


def test_un_documento_desconocido_o_sin_pagares_devuelve_total_cero(gestiones) -> None:
    repo, _ = gestiones

    desconocido = repo.buscar(FiltroGestiones(documento="ZZ-NO-EXISTE"), 50)
    sin_pagares = repo.buscar(FiltroGestiones(pagares=()), 50)

    assert (desconocido.total, desconocido.gestiones) == (0, ())
    assert (sin_pagares.total, sin_pagares.gestiones) == (0, ())


def test_filtra_por_canal_fechas_con_los_dos_extremos_y_estado_solos_y_combinados(
    gestiones,
) -> None:
    repo, ids = gestiones

    def claves(**filtro) -> list[tuple[str, int]]:
        return _claves(repo.buscar(FiltroGestiones(**{**SEPTIEMBRE, **filtro}), 50), ids)

    assert claves(canales=(CanalGestion.SMS,)) == [("M2", 1), ("M1", 1), ("M1", 2)]
    assert claves(canales=(CanalGestion.WHATSAPP,)) == [("W1", 3), ("W1", 4)]
    assert claves(canales=(CanalGestion.SMS, CanalGestion.WHATSAPP)) == TODAS
    assert claves(desde=date(2099, 9, 10), hasta=date(2099, 9, 10)) == TODAS[1:]
    assert claves(desde=date(2099, 9, 12)) == [("M2", 1)]
    assert claves(hasta=date(2099, 9, 11)) == TODAS[1:]
    assert claves(estados=(EstadoGestion.REALIZADA,)) == [("M1", 1), ("W1", 3)]
    assert claves(estados=(EstadoGestion.SIN_REPORTE,)) == [("M2", 1)]
    assert claves(estados=(EstadoGestion.NO_REALIZADA, EstadoGestion.SIN_REPORTE)) == [
        ("M2", 1),
        ("M1", 2),
        ("W1", 4),
    ]
    assert claves(
        canales=(CanalGestion.WHATSAPP,),
        estados=(EstadoGestion.REALIZADA,),
        desde=date(2099, 9, 10),
        hasta=date(2099, 9, 10),
    ) == [("W1", 3)]


def test_el_total_cuenta_todo_y_las_paginas_no_repiten_ni_saltan_con_fechas_iguales(
    gestiones,
) -> None:
    repo, ids = gestiones
    filtro = FiltroGestiones(**SEPTIEMBRE)

    paginas = [repo.buscar(filtro, 2, desplazamiento) for desplazamiento in (0, 2, 4)]
    pasada = repo.buscar(filtro, 2, 10)

    assert [p.total for p in paginas] == [5, 5, 5]
    assert [len(p.gestiones) for p in paginas] == [2, 2, 1]
    assert [c for p in paginas for c in _claves(p, ids)] == TODAS  # cuatro comparten la fecha
    assert (pasada.total, pasada.gestiones) == (5, ())
