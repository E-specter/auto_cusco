"""El archivo de cada campana lleva solo las macros de su mensaje (T-WM-F12, RF-WM-53).

`ArchivoContactosService.armar` sobre el generador real y una cartera en memoria. La definicion
tiene `número` y 4 macros: titular (1), vencimiento (2), cuota (3) y saldo (4). Datos sinteticos.
"""

from app.core.entities.mapeo import CampoSalida, DefinicionCarga
from app.core.entities.whatsmkt import CodigoWhatsmkt
from tests.test_whatsmkt_contactos import armar, producto


def macro(n: int, campo: str, etiqueta: str, **cambios) -> CampoSalida:
    return CampoSalida(
        nombre=f"[$MARCRO{n}$]", plantilla=f"[@{campo}]", etiqueta=etiqueta, **cambios
    )


def definicion4(**cambios) -> DefinicionCarga:
    campos = [
        CampoSalida(nombre="número", plantilla="51[@telefono]"),
        macro(1, "titular", "Titular"),
        macro(2, "region", "Vencimiento"),
        macro(3, "agencia", "Cuota"),
        macro(4, "analista_asignacion", "Saldo"),
    ]
    for posicion, campo in cambios.items():  # m2=CampoSalida(...) reemplaza la macro 2
        campos[int(posicion[1:])] = campo
    return DefinicionCarga(nombre="x", campos=tuple(campos))


def p(i: int, dias: int | None = 0, **cambios) -> dict:
    extra = {"region": f"Vence {i}", "agencia": f"Cuota {i}", "analista_asignacion": f"Saldo {i}"}
    return producto(i, dias, **{**extra, **cambios})


def usando(*macros: int):
    return lambda clave: macros


def un_archivo(productos, macros, **kw):
    [archivo] = armar(
        productos, definicion_=definicion4(), macros_de=usando(*macros), **kw
    ).archivos
    return archivo


# --- Columnas -----------------------------------------------------------------------------------


def test_el_archivo_lleva_numero_y_solo_las_macros_usadas_numeradas_sin_saltos() -> None:
    archivo = un_archivo([p(1)], (1, 2, 4), supervisores=())

    assert archivo.tabla.cabeceras == ("número", "[$MARCRO1$]", "[$MARCRO2$]", "[$MARCRO3$]")
    assert archivo.macros == (1, 2, 4)
    assert archivo.renumeradas is True
    assert list(archivo.tabla.filas[0].values()) == [
        "51900000001",
        "Titular 1",
        "Vence 1",
        "Saldo 1",
    ]


def test_las_columnas_siguen_el_orden_de_aparicion_en_el_mensaje_y_no_el_de_la_definicion() -> None:
    archivo = un_archivo([p(1)], (3, 2, 1), supervisores=())

    assert archivo.macros == (3, 2, 1)
    assert archivo.tabla.cabeceras == ("número", "[$MARCRO1$]", "[$MARCRO2$]", "[$MARCRO3$]")
    assert list(archivo.tabla.filas[0].values())[1:] == ["Cuota 1", "Vence 1", "Titular 1"]
    assert archivo.renumeradas is True  # saldo no va, y las demas cambian de lugar


def test_las_cuatro_macros_en_otro_orden_tambien_estan_renumeradas() -> None:
    # D2: el archivo lleva todas, pero un numero del archivo difiere del de la definicion.
    archivo = un_archivo([p(1)], (4, 3, 2, 1))

    assert archivo.macros == (4, 3, 2, 1)
    assert archivo.renumeradas is True
    assert un_archivo([p(1)], (1, 2, 4, 3)).renumeradas is True


def test_una_macro_repetida_en_el_mensaje_es_una_sola_columna() -> None:
    assert un_archivo([p(1)], (2, 2, 2)).macros == (2,)


def test_un_mensaje_sin_macros_da_un_archivo_solo_con_numero_tambien_en_supervision() -> None:
    archivo = un_archivo([p(1)], ())

    assert archivo.tabla.cabeceras == ("número",)
    assert [list(f) for f in archivo.tabla.filas] == [["número"]] * 3
    assert archivo.macros == ()
    assert archivo.renumeradas is True


def test_un_mensaje_que_usa_todas_las_macros_no_se_renumera() -> None:
    archivo = un_archivo([p(1)], (1, 2, 3, 4))

    assert archivo.macros == (1, 2, 3, 4)
    assert archivo.renumeradas is False
    assert archivo.tabla.cabeceras == tuple(c.nombre for c in definicion4().campos)


def test_una_definicion_sin_macros_nunca_esta_renumerada() -> None:
    solo_numero = DefinicionCarga(
        nombre="x", campos=(CampoSalida(nombre="número", plantilla="51[@telefono]"),)
    )

    [archivo] = armar([p(1)], definicion_=solo_numero, macros_de=usando()).archivos

    assert (archivo.macros, archivo.renumeradas) == ((), False)


def test_una_macro_que_no_existe_no_agrega_columna() -> None:
    # D3: el marcador inexistente queda en el texto; el archivo lleva las que existen.
    archivo = un_archivo([p(1)], (1, 9, 0))

    assert archivo.macros == (1,)
    assert archivo.tabla.cabeceras == ("número", "[$MARCRO1$]")


def test_sin_mensaje_el_archivo_lleva_todas_las_macros_de_la_definicion() -> None:
    # D2: `macros_de` devuelve None cuando la campana no tiene mensaje.
    [archivo] = armar([p(1)], definicion_=definicion4(), macros_de=lambda clave: None).archivos

    assert archivo.macros == (1, 2, 3, 4)
    assert archivo.renumeradas is False


def test_sin_macros_de_el_archivo_es_el_de_siempre() -> None:
    [archivo] = armar([p(1)], definicion_=definicion4()).archivos

    assert archivo.macros == (1, 2, 3, 4)


def test_los_supervisores_copian_las_macros_ya_reducidas_de_la_primera_fila() -> None:
    archivo = un_archivo([p(1, telefono=None), p(2)], (4, 2))

    primera = archivo.tabla.filas[archivo.supervisores]
    for supervisor in archivo.tabla.filas[: archivo.supervisores]:
        assert list(supervisor) == ["número", "[$MARCRO1$]", "[$MARCRO2$]"]
        assert list(supervisor.values())[1:] == ["Saldo 2", "Vence 2"] == list(primera.values())[1:]


def test_cada_segmento_tiene_las_columnas_de_su_mensaje() -> None:
    mensajes = {"1_a_8": (1,), "9_a_30": (4, 3)}

    resultado = armar(
        [p(1, 5), p(2, 20)],
        por_segmento=True,
        supervisores=(),
        definicion_=definicion4(),
        macros_de=lambda clave: mensajes[clave],
    )

    por_clave = {a.segmento: a for a in resultado.archivos}
    assert por_clave["1_a_8"].tabla.cabeceras == ("número", "[$MARCRO1$]")
    assert por_clave["9_a_30"].tabla.cabeceras == ("número", "[$MARCRO1$]", "[$MARCRO2$]")
    assert list(por_clave["9_a_30"].tabla.filas[0].values()) == [
        "51900000002",
        "Saldo 2",
        "Cuota 2",
    ]


def test_el_mensaje_se_pide_solo_para_los_segmentos_que_llegan_a_tener_productos() -> None:
    pedidos = []

    def macros_de(clave):
        pedidos.append(clave)
        return (1,)

    armar(
        [p(1, 5), p(2, 20, telefono=None), p(3, None)],
        por_segmento=True,
        definicion_=definicion4(),
        macros_de=macros_de,
    )

    # `9_a_30` solo tiene un producto sin telefono y el 3 no cae en ningun segmento.
    assert set(pedidos) == {"1_a_8"}


# --- Encabezados (D6) ---------------------------------------------------------------------------


def test_el_encabezado_por_defecto_se_renumera_y_el_editado_se_conserva() -> None:
    definicion = definicion4(m3=CampoSalida(nombre="Cuota mensual", plantilla="[@agencia]"))

    [archivo] = armar([p(1)], definicion_=definicion, macros_de=usando(2, 3, 4)).archivos

    assert archivo.tabla.cabeceras == ("número", "[$MARCRO1$]", "Cuota mensual", "[$MARCRO3$]")


def test_un_encabezado_renombrado_que_chocaria_conserva_el_original() -> None:
    # La macro 2 pasaria a `[$MARCRO1$]`, que ya es el encabezado editado de la macro 3.
    definicion = definicion4(
        m1=CampoSalida(nombre="Titular", plantilla="[@titular]"),
        m3=macro(1, "agencia", "Cuota"),
    )

    [archivo] = armar([p(1)], definicion_=definicion, macros_de=usando(2, 3)).archivos

    assert archivo.tabla.cabeceras == ("número", "[$MARCRO2$]", "[$MARCRO1$]")
    assert len(set(archivo.tabla.cabeceras)) == 3


def test_las_columnas_de_texto_siguen_los_encabezados_renombrados() -> None:
    definicion = definicion4(m4=macro(4, "analista_asignacion", "Saldo", celda_texto=True))

    [archivo] = armar([p(1)], definicion_=definicion, macros_de=usando(4)).archivos

    assert archivo.tabla.cabeceras == ("número", "[$MARCRO1$]")
    assert archivo.columnas_texto == frozenset({"número", "[$MARCRO1$]"})


# --- macro_vacia (D5) y orden de las exclusiones ------------------------------------------------


def test_macro_vacia_solo_cuenta_las_macros_que_usa_el_mensaje() -> None:
    productos = [p(1, agencia=None), p(2, analista_asignacion=None)]  # macro 3 y macro 4 vacias

    resultado = armar(productos, supervisores=(), definicion_=definicion4(), macros_de=usando(1, 4))

    [exclusion] = resultado.exclusiones
    assert (exclusion.fila, exclusion.codigo) == (2, CodigoWhatsmkt.MACRO_VACIA)
    assert [a.productos for a in resultado.archivos] == [1]


def test_macro_vacia_dice_el_numero_en_el_archivo_y_la_etiqueta_de_la_columna() -> None:
    resultado = armar(
        [p(1, analista_asignacion=None)],
        supervisores=(),
        definicion_=definicion4(),
        macros_de=usando(2, 4),
    )

    [exclusion] = resultado.exclusiones
    assert (exclusion.macro, exclusion.etiqueta) == (2, "Saldo")  # la 4 de la definicion
    assert "La macro 2 (Saldo)" in exclusion.detalle


def test_macro_vacia_cuenta_la_posicion_de_aparicion() -> None:
    # La cuota (macro 3 de la definicion) va primera en el mensaje: es la macro 1 del archivo.
    resultado = armar(
        [p(1, agencia=None)], supervisores=(), definicion_=definicion4(), macros_de=usando(3, 2, 1)
    )

    [exclusion] = resultado.exclusiones
    assert (exclusion.macro, exclusion.etiqueta) == (1, "Cuota")


def test_con_valor_por_defecto_una_macro_usada_vacia_no_excluye() -> None:
    definicion = definicion4(m4=macro(4, "analista_asignacion", "Saldo", valor_por_defecto="0.00"))

    [archivo] = armar(
        [p(1, analista_asignacion=None)], definicion_=definicion, macros_de=usando(4)
    ).archivos

    assert archivo.tabla.filas[-1]["[$MARCRO1$]"] == "0.00"


def test_sin_mensaje_macro_vacia_revisa_todas_las_macros_de_la_definicion() -> None:
    resultado = armar([p(1, agencia=None)], definicion_=definicion4(), macros_de=lambda clave: None)

    [exclusion] = resultado.exclusiones
    assert (exclusion.codigo, exclusion.macro) == (CodigoWhatsmkt.MACRO_VACIA, 3)


def test_un_producto_sin_rango_con_una_macro_usada_vacia_sale_como_sin_dias_de_atraso() -> None:
    resultado = armar(
        [p(1, None, titular=None)],
        por_segmento=True,
        supervisores=(),
        definicion_=definicion4(),
        macros_de=usando(1),
    )

    assert resultado.exclusiones == ()
    assert [s.fila for s in resultado.sin_segmento] == [1]


def test_el_telefono_se_revisa_antes_que_el_segmento_y_que_la_macro() -> None:
    resultado = armar(
        [p(1, None, telefono=None, titular=None)],
        por_segmento=True,
        supervisores=(),
        definicion_=definicion4(),
        macros_de=usando(1),
    )

    assert [e.codigo for e in resultado.exclusiones] == [CodigoWhatsmkt.SIN_TELEFONO]
    assert resultado.sin_segmento == ()
