"""Criterios 1 a 3 de T-GES-B1: una marca de enviado por fila cargada, sin base.

`conciliar().enviadas` es la unica definicion de «enviado» por fila (supervision incluida), y
`reportes.enviados_de` la devuelve tal cual. Datos sinteticos: telefonos 900000xxx, ids de MES
990000xxx.
"""

import pytest

from app.core.entities.mowa_mes_campana import FilaCarga
from app.core.entities.mowa_mes_reporte import FilaReporte
from app.core.services.plataformas.mowa_mes.conciliacion import conciliar
from app.core.services.plataformas.mowa_mes.reportes import enviados_de

MES_A = 990_000_001
MES_B = 990_000_002
MES_C = 990_000_003
MENSAJE = "ZZPRUEBA te informa que tu cuota venció"
SUPERVISION = FilaCarga("900000001", MENSAJE, "00000001", True)
PRODUCTO = FilaCarga("900000101", MENSAJE, "12345678")
OTRO = FilaCarga("900000102", " ZZPRUEBA acércate, Más INFO", "87654321")
AJENA = FilaCarga("900000199", "ZZPRUEBA de otra campana", "99999999")


def _fila(fila: int, cargada: FilaCarga, mes_id: int = MES_A, **cambios) -> FilaReporte:
    datos = {
        "fila": fila,
        "mes_id": mes_id,
        "celular": cargada.numero,
        "mensaje": cargada.mensaje,
        "fecha_envio": "14/09/26",
        "dni": cargada.dni,
        "estado": "enviado",
        "salida": "Nro. LARGO",
        "usuario": "usuario_sintetico",
    }
    datos.update(cambios)
    return FilaReporte(**datos)


CASOS = {
    "con_supervision": (
        [SUPERVISION, PRODUCTO, OTRO],
        [_fila(2, SUPERVISION), _fila(3, PRODUCTO), _fila(4, OTRO, estado="fallido")],
    ),
    "filas_identicas": ([PRODUCTO, PRODUCTO, PRODUCTO], [_fila(2, PRODUCTO)]),
    "sin_correspondencia_y_sobrantes": (
        [PRODUCTO, OTRO],
        [_fila(2, PRODUCTO), _fila(3, AJENA), _fila(4, AJENA, estado="fallido")],
    ),
    "varios_ids": (
        [SUPERVISION, PRODUCTO, OTRO],
        [
            _fila(2, SUPERVISION, mes_id=MES_A),
            _fila(3, PRODUCTO, mes_id=MES_B),
            _fila(4, OTRO, mes_id=MES_C, estado="rechazado"),
            _fila(5, AJENA, mes_id=MES_C),
        ],
    ),
    "sin_reporte": ([SUPERVISION, PRODUCTO], []),
}


# --- Criterio 1: una marca por fila, en orden, y las sumas cuadran ---


@pytest.mark.parametrize(("cargadas", "reporte"), CASOS.values(), ids=CASOS.keys())
def test_una_marca_por_fila_y_las_sumas_cuadran(cargadas, reporte) -> None:
    resultado = conciliar(cargadas, reporte)

    assert len(resultado.enviadas) == len(cargadas)
    assert sum(resultado.enviadas) == resultado.total.enviados
    pares = list(zip(resultado.enviadas, cargadas, strict=True))
    marcas_de_supervision = [marca for marca, cargada in pares if cargada.supervision]
    marcas_de_producto = [marca for marca, cargada in pares if not cargada.supervision]
    assert sum(marcas_de_supervision) == resultado.supervision.enviados
    assert sum(marcas_de_producto) == resultado.productos.enviados


@pytest.mark.parametrize(("cargadas", "reporte"), CASOS.values(), ids=CASOS.keys())
def test_enviados_de_devuelve_las_mismas_marcas_que_conciliar(cargadas, reporte) -> None:
    assert list(enviados_de(cargadas, reporte)) == list(conciliar(cargadas, reporte).enviadas)


def test_las_marcas_siguen_el_orden_de_la_carga_no_el_del_reporte() -> None:
    cargadas = [PRODUCTO, SUPERVISION, OTRO]
    reporte = [
        _fila(1, OTRO, estado=" ENVIADO "),
        _fila(2, SUPERVISION),
        _fila(3, PRODUCTO, estado="fallido"),
    ]

    assert conciliar(cargadas, reporte).enviadas == (False, True, True)


# --- Criterio 2: que cuenta como enviado por fila ---


@pytest.mark.parametrize("cargada", [PRODUCTO, SUPERVISION])
@pytest.mark.parametrize("estado", ["fallido", "rechazado", "pendiente", "no enviado"])
def test_una_fila_emparejada_con_otro_estado_queda_en_falso(cargada, estado) -> None:
    assert conciliar([cargada], [_fila(2, cargada, estado=estado)]).enviadas == (False,)


@pytest.mark.parametrize("cargada", [PRODUCTO, SUPERVISION])
@pytest.mark.parametrize("estado", ["enviado", "ENVIADO", " enviado ", " Enviado "])
def test_enviado_no_distingue_mayusculas_ni_espacios_en_los_extremos(cargada, estado) -> None:
    assert conciliar([cargada], [_fila(2, cargada, estado=estado)]).enviadas == (True,)


# --- Criterio 3: filas identicas, emparejadas en orden ---


def test_filas_identicas_con_un_solo_envio_marcan_la_primera_de_la_carga() -> None:
    assert conciliar([PRODUCTO, PRODUCTO], [_fila(2, PRODUCTO)]).enviadas == (True, False)


def test_filas_identicas_con_fallido_y_enviado_cada_fila_cuenta_en_orden() -> None:
    reporte = [_fila(2, PRODUCTO, estado="fallido"), _fila(3, PRODUCTO)]

    assert conciliar([PRODUCTO, PRODUCTO], reporte).enviadas == (False, True)


def test_el_orden_del_reporte_manda_aunque_el_enviado_vaya_primero() -> None:
    reporte = [_fila(2, PRODUCTO), _fila(3, PRODUCTO, estado="fallido")]

    assert conciliar([PRODUCTO, PRODUCTO], reporte).enviadas == (True, False)
