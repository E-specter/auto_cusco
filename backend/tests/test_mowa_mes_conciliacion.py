"""Pruebas de la conciliacion de cargados y enviados (RF-MM-22, C-3, C-5), con datos sinteticos."""

from datetime import date

import pytest

from app.core.entities.mowa_mes import CodigoMowaMes, Segmento
from app.core.entities.mowa_mes_campana import FilaCarga
from app.core.entities.mowa_mes_reporte import FilaReporte
from app.core.services.plataformas.mowa_mes import speech
from app.core.services.plataformas.mowa_mes.conciliacion import conciliar, normalizar_mensaje
from app.core.services.texto_enriquecido.gsm7 import a_gsm7
from tests.speech_congelado import a_v2

MES_ID = 70001


def _enviada(fila: int, cargada: FilaCarga, mes_id: int = MES_ID, **cambios) -> FilaReporte:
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


SUPERVISION = FilaCarga("900000001", "ZZPRUEBA te informa que tu cuota venció", "00000001", True)
PRODUCTO = FilaCarga("900000101", "ZZPRUEBA te informa que tu cuota venció", "12345678")
OTRO = FilaCarga("900000102", " ZZPRUEBA acércate, Más INFO", "87654321")


@pytest.mark.parametrize(
    ("texto", "normalizado"),
    [
        ("venció acércate a través Más día", "vencio acercate a traves Mas dia"),
        ("  ZZPRUEBA pingüino  ", "ZZPRUEBA pinguino"),
        ("Muñoz ÑANDÚ", "Munoz NANDU"),  # C-3: la n con virgulilla queda n
        ("sin cambios", "sin cambios"),
    ],
)
def test_normalizar_mensaje(texto, normalizado) -> None:
    assert normalizar_mensaje(texto) == normalizado


def test_mes_quita_tildes_y_recorta_espacios_y_aun_asi_coincide() -> None:
    enviada = _enviada(2, OTRO, mensaje="ZZPRUEBA acercate, Mas INFO")

    resultado = conciliar([OTRO], [enviada])

    assert (resultado.total.enviados, resultado.sin_correspondencia) == (1, 0)


def test_la_normalizacion_se_aplica_a_los_dos_lados() -> None:
    sin_tilde_cargado = FilaCarga("900000103", "ZZPRUEBA vencio", "11111111")

    resultado = conciliar(
        [sin_tilde_cargado], [_enviada(2, sin_tilde_cargado, mensaje="ZZPRUEBA venció")]
    )

    assert resultado.total.enviados == 1


# --- Mensaje en GSM-7 (RF-MM-27, T-MM-B9): la conciliacion no cambia de codigo -------------------
#
# Los mensajes nuevos se guardan ya normalizados y `normalizar_mensaje` es idempotente sobre ellos;
# una campana anterior, con tildes guardadas, sigue conciliando como siempre.

_EMOJI = "\N{THUMBS UP SIGN}"
_NBSP = "\N{NO-BREAK SPACE}"
_ANGULAR_I = "\N{LEFT-POINTING DOUBLE ANGLE QUOTATION MARK}"
_ANGULAR_D = "\N{RIGHT-POINTING DOUBLE ANGLE QUOTATION MARK}"
_EURO = "\N{EURO SIGN}"


def _mensaje_nuevo_de_mowa_mes() -> str:
    """El mensaje tal como lo arma MOWA MES hoy: un emoji que se borra, una guillemet que se
    transliteran, un espacio duro, tildes y el euro, que pasa a `EUR` (RF-MM-27, 2026-10-26)."""
    partes = {
        "segmento": Segmento.DE_1_A_8.value,
        "parte_1": f" tu cuota venció {_EMOJI}{_ANGULAR_I}mañana{_ANGULAR_D}{_NBSP}paga {_EURO}10",
        "parte_2": " gracias",
    }
    return speech.ConstructorMensajes(a_v2([partes]), None).mensaje_de(
        Segmento.DE_1_A_8, "ZZPRUEBA", date(2026, 9, 5)
    )


def test_la_campana_nueva_normalizada_concilia_contra_un_reporte_con_el_mismo_texto() -> None:
    mensaje = _mensaje_nuevo_de_mowa_mes()
    nueva = FilaCarga("900000104", mensaje, "22222222")

    resultado = conciliar([nueva], [_enviada(2, nueva)])

    # T-MTE-B19: el euro ya no se conserva: sale `EUR` (antes `€10`). Es el cambio de este literal.
    assert mensaje == 'ZZPRUEBA tu cuota vencio "manana" paga EUR10' + "05/09/2026 gracias"
    assert (resultado.total.enviados, resultado.sin_correspondencia) == (1, 0)


# --- Campanas anteriores a B19: guardaron los extendidos tal cual (T-MTE-B19) -------------------
#
# `normalizar_mensaje` NO usa `a_gsm7` y no cambia: una fila cargada antes de B19, con `€` o `[` en
# el mensaje, concilia contra un reporte de MES con el mismo texto crudo. Si la conciliacion usara
# `a_gsm7`, la clave del reporte («EUR10») ya no coincidiria con la de lo cargado («€10»).

_ANTERIOR_A_B19 = "ZZPRUEBA paga \N{EURO SIGN}10 [ya] {x} a|b ~ \\ ^"


def test_una_campana_anterior_a_b19_con_extendidos_concilia_contra_el_mismo_texto_crudo() -> None:
    anterior = FilaCarga("900000107", _ANTERIOR_A_B19, "33333333")

    resultado = conciliar([anterior], [_enviada(2, anterior)])

    assert (resultado.total.enviados, resultado.sin_correspondencia) == (1, 0)


def test_la_clave_de_la_conciliacion_no_transliteran_los_extendidos() -> None:
    assert normalizar_mensaje(_ANTERIOR_A_B19) == _ANTERIOR_A_B19
    assert normalizar_mensaje(a_gsm7(_ANTERIOR_A_B19)) != normalizar_mensaje(_ANTERIOR_A_B19)


def test_la_campana_anterior_y_la_nueva_concilian_cada_una_contra_su_texto() -> None:
    anterior = FilaCarga("900000108", _ANTERIOR_A_B19, "44444444")
    nueva = FilaCarga("900000109", a_gsm7(_ANTERIOR_A_B19), "55555555")  # «EUR10 (ya) (x)...»
    reporte = [_enviada(2, anterior), _enviada(3, nueva)]

    resultado = conciliar([anterior, nueva], reporte)

    assert nueva.mensaje != anterior.mensaje
    assert (resultado.total.enviados, resultado.sin_correspondencia) == (2, 0)


def test_la_campana_nueva_y_la_anterior_con_tildes_concilian_igual() -> None:
    texto_enviado = "ZZPRUEBA te informa que tu cuota vencio, acercate"  # lo que MES devuelve
    anterior = FilaCarga("900000105", "ZZPRUEBA te informa que tu cuota venció, acércate", "1")
    nueva = FilaCarga("900000106", a_gsm7(anterior.mensaje), "2")
    reporte = [
        _enviada(2, anterior, mensaje=texto_enviado),
        _enviada(3, nueva, mensaje=texto_enviado),
    ]

    resultado = conciliar([anterior, nueva], reporte)

    assert nueva.mensaje != anterior.mensaje  # una se guardo con tildes y la otra normalizada
    assert (resultado.total.enviados, resultado.sin_correspondencia) == (2, 0)


def test_normalizar_mensaje_es_idempotente_sobre_un_mensaje_ya_normalizado() -> None:
    mensaje = _mensaje_nuevo_de_mowa_mes()

    assert normalizar_mensaje(mensaje) == normalizar_mensaje(normalizar_mensaje(mensaje))
    assert normalizar_mensaje(mensaje) == mensaje.strip()


def test_un_mismo_telefono_con_el_mismo_mensaje_se_empareja_una_fila_por_fila() -> None:
    cargadas = [PRODUCTO, PRODUCTO]

    resultado = conciliar(cargadas, [_enviada(2, PRODUCTO)])

    assert (resultado.productos.cargados, resultado.productos.enviados) == (2, 1)
    assert resultado.productos.no_enviados == 1
    assert resultado.sin_correspondencia == 0


def test_supervision_y_productos_van_aparte_y_suman_el_total() -> None:
    cargadas = [SUPERVISION, PRODUCTO, OTRO]
    reporte = [_enviada(2, SUPERVISION), _enviada(3, PRODUCTO, estado="fallido")]

    resultado = conciliar(cargadas, reporte)

    assert (resultado.supervision.cargados, resultado.supervision.enviados) == (1, 1)
    # E-1: el producto emparejado como fallido no cuenta como enviado.
    assert (resultado.productos.cargados, resultado.productos.enviados) == (2, 0)
    assert resultado.productos.por_estado == {"fallido": 1}
    assert (resultado.total.cargados, resultado.total.enviados) == (3, 1)
    assert resultado.total.por_estado == {"enviado": 1, "fallido": 1}


def test_filas_del_reporte_sin_correspondencia() -> None:
    ajena = FilaCarga("900000999", "ZZPRUEBA de otra campana", "99999999")

    resultado = conciliar(
        [PRODUCTO], [_enviada(2, PRODUCTO), _enviada(3, ajena, estado="rechazado")]
    )

    assert resultado.sin_correspondencia == 1
    assert resultado.sin_correspondencia_por_estado == {"rechazado": 1}


def test_el_dni_y_el_numero_tambien_cuentan() -> None:
    reporte = [_enviada(2, PRODUCTO, dni="00000000"), _enviada(3, PRODUCTO, celular="900000555")]

    resultado = conciliar([PRODUCTO], reporte)

    assert (resultado.total.enviados, resultado.sin_correspondencia) == (0, 2)


def test_varios_id_se_cuentan_por_separado_y_se_advierte_el_que_no_coincide() -> None:
    ajena = FilaCarga("900000999", "ZZPRUEBA de otra campana", "99999999")
    reporte = [
        _enviada(2, SUPERVISION, mes_id=70001),
        _enviada(3, PRODUCTO, mes_id=70002),
        _enviada(4, ajena, mes_id=70003),
    ]

    resultado = conciliar([SUPERVISION, PRODUCTO], reporte)

    assert [(i.mes_id, i.filas, i.con_correspondencia) for i in resultado.por_id] == [
        (70001, 1, 1),
        (70002, 1, 1),
        (70003, 1, 0),
    ]
    (advertencia,) = resultado.advertencias
    assert (advertencia.codigo, advertencia.mes_id) == (CodigoMowaMes.ID_SIN_CORRESPONDENCIA, 70003)


def test_sin_reporte_nada_se_envio() -> None:
    resultado = conciliar([SUPERVISION, PRODUCTO], [])

    assert (resultado.total.cargados, resultado.total.enviados, resultado.total.no_enviados) == (
        2,
        0,
        2,
    )
    assert resultado.por_id == () and resultado.advertencias == ()


# --- Que cuenta como enviado (E-1) --------------------------------------


def test_una_fila_emparejada_con_otro_estado_no_cuenta_como_enviada() -> None:
    reporte = [
        _enviada(2, SUPERVISION, estado="fallido"),
        _enviada(3, PRODUCTO, estado=" Enviado "),
        _enviada(4, OTRO, estado="rechazado"),
    ]

    resultado = conciliar([SUPERVISION, PRODUCTO, OTRO], reporte)

    assert (resultado.supervision.enviados, resultado.supervision.no_enviados) == (0, 1)
    assert resultado.supervision.por_estado == {"fallido": 1}
    assert (resultado.productos.enviados, resultado.productos.no_enviados) == (1, 1)
    assert resultado.productos.por_estado == {"Enviado": 1, "rechazado": 1}
    assert (resultado.total.cargados, resultado.total.enviados) == (3, 1)
    assert resultado.total.no_enviados == 2
    assert resultado.sin_correspondencia == 0


def test_las_cifras_por_id_cuentan_las_emparejadas_con_cualquier_estado() -> None:
    reporte = [_enviada(2, PRODUCTO, estado="fallido")]

    resultado = conciliar([PRODUCTO], reporte)

    assert [(i.mes_id, i.filas, i.con_correspondencia) for i in resultado.por_id] == [
        (MES_ID, 1, 1)
    ]
    assert resultado.advertencias == ()


# --- Una marca de enviado por fila cargada (T-GES-B1) ----------------------


def test_las_marcas_siguen_el_orden_de_la_carga_y_suman_las_cifras() -> None:
    cargadas = [PRODUCTO, SUPERVISION, OTRO, FilaCarga("900000103", "sin reporte", "11111111")]
    reporte = [
        _enviada(1, OTRO, estado=" ENVIADO "),
        _enviada(2, SUPERVISION),
        _enviada(3, PRODUCTO, estado="fallido"),
        _enviada(4, FilaCarga("900000104", "sobrante", "22222222")),
    ]

    resultado = conciliar(cargadas, reporte)

    assert resultado.enviadas == (False, True, True, False)
    assert sum(resultado.enviadas) == resultado.total.enviados == 2
    assert resultado.enviadas[1] == resultado.supervision.enviados == 1
    assert sum(resultado.enviadas) - resultado.enviadas[1] == resultado.productos.enviados == 1


def test_filas_identicas_con_un_envio_marcan_la_primera_de_la_carga() -> None:
    assert conciliar([PRODUCTO, PRODUCTO], [_enviada(1, PRODUCTO)]).enviadas == (True, False)


def test_filas_identicas_con_fallido_y_enviado_se_emparejan_en_orden() -> None:
    reporte = [_enviada(1, PRODUCTO, estado="fallido"), _enviada(2, PRODUCTO)]

    assert conciliar([PRODUCTO, PRODUCTO], reporte).enviadas == (False, True)
