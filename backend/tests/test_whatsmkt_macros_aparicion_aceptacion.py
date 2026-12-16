"""Aceptacion de T-WM-B15 (fase 1): las macros del archivo, por orden de aparicion (RF-WM-53).

Criterios 1 a 9 del corte, en el nucleo: `marcadores_del_texto`, `renumerar`, `validar_macros`,
`validar_tope_macros` y `ArchivoContactosService.armar`, con `macros_de` y `texto_de` como los pasa
la previsualizacion. Lo que cruza HTTP (la previsualizacion, la ficha y el detalle) va en
`test_whatsmkt_macros_campana_aceptacion.py`, y el uso de cada macro, en
`test_api_whatsmkt_uso_macros_aceptacion.py`. El criterio 10 (campanas ya creadas) no cambia: lo
cubre `test_una_campana_de_antes_conserva_su_archivo_y_su_mensaje_y_no_renumera`.

Definicion del ejemplo del corte: titular (macro 1), vencimiento (2), cuota (3) y saldo (4).
Datos sinteticos: telefonos 900000xxx.
"""

import itertools
from datetime import date

import pytest

from app.core.entities.gestiones_digitales import Supervisor
from app.core.entities.mapeo import CampoSalida, DefinicionCarga
from app.core.entities.whatsmkt import SEGMENTOS_POR_DEFECTO, CodigoWhatsmkt, ErrorWhatsmkt
from app.core.services.generacion_cargas.servicio import GeneracionCargasService
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.mensaje import (
    marcadores_del_texto,
    renumerar,
    validar_macros,
    validar_tope_macros,
    vista,
)
from app.core.services.seleccion_cartera.servicio import ConsultaCarteraService

CORTE = date(2026, 11, 2)
PROCEDENCIAS = ("Caja Cusco", "nuestra empresa")
SUPERVISORES = (
    Supervisor("900000901", "nuestra empresa"),
    Supervisor("900000902", "Caja Cusco"),
)
# RF-37 (supervision.documentos_asignados): primero los de la primera procedencia, que es
# "Caja Cusco" (902), y luego los de la segunda.
NUMEROS_SUPERVISORES = ["51900000902", "51900000901"]
WHATSAPP = "51900000123"

TITULAR = "titular"
VENCIMIENTO = "fecha_vencimiento_cuota"
CUOTA = "monto_cuota"
SALDO = "saldo_capital_pendiente"
MACROS = (TITULAR, VENCIMIENTO, CUOTA, SALDO)  # la macro n de la definicion es MACROS[n - 1]
ETIQUETAS = {TITULAR: "Titular", VENCIMIENTO: "Vencimiento", CUOTA: "Cuota", SALDO: "Saldo"}


def m(n: int) -> str:
    """El marcador de la macro n del texto guardado, como `[$MACRO3$]`."""
    return f"[$MACRO{n}$]"


def enc(n: int) -> str:
    """El encabezado por defecto de la columna n del archivo (con la errata MARCRO, RF-WM-11)."""
    return f"[$MARCRO{n}$]"


class RepositorioCartera:
    """Devuelve los productos tal como se le dan, respetando limite y desplazamiento."""

    def __init__(self, productos: list[dict]) -> None:
        self.productos = productos

    def hay_version_vigente(self, fecha_corte):
        return True

    def consultar(self, fecha_corte, filtros, orden, limite, desplazamiento):
        pagina = self.productos[desplazamiento : desplazamiento + limite]
        return len(self.productos), [dict(p) for p in pagina]

    def metricas(self, fecha_corte, filtros, indicadores):  # pragma: no cover
        raise AssertionError("el archivo no pide metricas")

    def segmentar(self, fecha_corte, campo, filtros):  # pragma: no cover
        raise AssertionError("el archivo no segmenta")


def definicion(encabezados: dict[str, str] | None = None) -> DefinicionCarga:
    """`numero` y las cuatro macros del ejemplo, con su encabezado por defecto salvo los dados."""
    encabezados = encabezados or {}
    campos = [CampoSalida(nombre="número", plantilla="51[@telefono]")]
    for n, campo in enumerate(MACROS, 1):
        campos.append(
            CampoSalida(
                nombre=encabezados.get(campo, enc(n)),
                plantilla=f"[@{campo}]",
                etiqueta=ETIQUETAS[campo],
            )
        )
    return DefinicionCarga(nombre="WhatsMKT aparicion", campos=tuple(campos))


def producto(i: int, dias: int | None = 0, **cambios) -> dict:
    base = {
        "pagare": f"{i:018d}",
        "telefono": f"900000{i:03d}",
        TITULAR: f"Titular {i}",
        VENCIMIENTO: f"{i:02d}/11/2026",
        CUOTA: f"{i}0.50",
        SALDO: f"{i}00.00",
        "dias_atraso": dias,
    }
    return {**base, **cambios}


def armar(
    productos: list[dict],
    *,
    textos: dict | None = None,
    definicion_: DefinicionCarga | None = None,
    por_segmento: bool = False,
    supervisores: tuple = (),
):
    """El armado real sobre cartera en memoria. `textos` va por clave de segmento, y la clave None
    es el mensaje global. Sin texto para una clave, el archivo lleva todas las macros."""
    textos = textos or {}

    def texto_de(clave):
        return None if clave is None else textos.get(clave)

    def macros_de(clave):
        texto = textos.get(clave)
        return None if texto is None else marcadores_del_texto(texto).macros

    servicio = ArchivoContactosService(
        GeneracionCargasService(ConsultaCarteraService(RepositorioCartera(productos)))
    )
    return servicio.armar(
        SeleccionCampana(fecha_corte=CORTE, fecha_envio=CORTE, cantidad=1000),
        definicion_ or definicion(),
        SEGMENTOS_POR_DEFECTO,
        supervisores,
        PROCEDENCIAS,
        por_segmento,
        macros_de=macros_de,
        texto_de=texto_de,
    )


def cabeceras(archivo) -> list[str]:
    return list(archivo.tabla.cabeceras)


def filas_de_productos(archivo) -> list[dict]:
    return list(archivo.tabla.filas[archivo.supervisores :])


def valores(fila: dict) -> list:
    """Los valores de la fila en el orden de sus columnas, sin el `número`."""
    return list(fila.values())[1:]


# --- Criterio 1: el orden de aparicion ------------------------------------------------------------


def test_criterio_01_el_orden_de_aparicion_da_cuota_vencimiento_y_titular_sin_saldo() -> None:
    texto = f"Tu cuota de {m(3)} vence el {m(2)}, {m(1)}"
    p = producto(1)

    [archivo] = armar([p], textos={None: texto}).archivos

    assert archivo.macros == (3, 2, 1), "las macros van en el orden en que el texto las nombra"
    assert cabeceras(archivo) == ["número", enc(1), enc(2), enc(3)]
    [fila] = filas_de_productos(archivo)
    assert list(fila.values()) == ["51900000001", p[CUOTA], p[VENCIMIENTO], p[TITULAR]]
    assert p[SALDO] not in fila.values(), "el saldo no va: el mensaje no lo usa"


# --- Criterio 2: el mensaje renumerado ------------------------------------------------------------


def test_criterio_02_el_mensaje_renumerado_es_el_del_ejemplo_del_corte() -> None:
    texto = f"Tu cuota de {m(3)} vence el {m(2)}, {m(1)}"

    [archivo] = armar([producto(1)], textos={None: texto}).archivos

    assert renumerar(texto, archivo.macros) == f"Tu cuota de {m(1)} vence el {m(2)}, {m(3)}"


def test_criterio_02_una_macro_repetida_conserva_su_numero_y_whatsapp_no_cambia() -> None:
    texto = f"Tu cuota de {m(3)} vence el {m(2)}, {m(1)}. Otra vez {m(3)} y [whatsapp]"

    [archivo] = armar([producto(1)], textos={None: texto}).archivos

    assert renumerar(texto, archivo.macros) == (
        f"Tu cuota de {m(1)} vence el {m(2)}, {m(3)}. Otra vez {m(1)} y [whatsapp]"
    )


# --- Criterio 3: encabezados ----------------------------------------------------------------------


def test_criterio_03_el_encabezado_por_defecto_se_renumera_y_el_editado_se_conserva() -> None:
    texto = f"Tu cuota de {m(3)} vence el {m(2)}, {m(1)}"

    [archivo] = armar(
        [producto(1)], textos={None: texto}, definicion_=definicion({CUOTA: "Cuota X"})
    ).archivos

    assert cabeceras(archivo) == ["número", "Cuota X", enc(2), enc(3)]


def test_criterio_03_un_encabezado_editado_nunca_repite_el_nombre_de_otra_columna() -> None:
    # El vencimiento lleva editado el nombre que el saldo tendria al renumerarse (la macro 3).
    texto = f"{m(1)} {m(2)} {m(4)}"

    # Sin cuota en el archivo: su encabezado editado solo evita repetidos en la definicion.
    [archivo] = armar(
        [producto(1)],
        textos={None: texto},
        definicion_=definicion({VENCIMIENTO: enc(3), CUOTA: "Cuota X"}),
    ).archivos

    nombres = cabeceras(archivo)
    assert nombres == ["número", enc(1), enc(3), enc(4)], "el saldo se queda con su encabezado"
    assert len(set(nombres)) == len(nombres)


# --- Criterio 4: macro_vacia ----------------------------------------------------------------------


def test_criterio_04_macro_vacia_da_el_numero_en_el_archivo_y_la_etiqueta_de_su_columna() -> None:
    texto = f"Tu cuota de {m(3)} vence el {m(2)}, {m(1)}"

    resultado = armar([producto(1, **{CUOTA: ""}), producto(2)], textos={None: texto})

    [exclusion] = resultado.exclusiones
    assert (exclusion.fila, exclusion.codigo, exclusion.macro, exclusion.etiqueta) == (
        1,
        CodigoWhatsmkt.MACRO_VACIA,
        1,
        "Cuota",
    ), "la cuota es la macro 1 del archivo, no la 3 de la definicion"
    [archivo] = resultado.archivos
    assert archivo.productos == 1


# --- Criterio 5: los supervisores -----------------------------------------------------------------


def test_criterio_05_los_supervisores_copian_la_primera_fila_en_el_orden_nuevo() -> None:
    texto = f"Tu cuota de {m(3)} vence el {m(2)}, {m(1)}"
    p1 = producto(1)

    [archivo] = armar([p1, producto(2)], textos={None: texto}, supervisores=SUPERVISORES).archivos

    assert archivo.supervisores == len(SUPERVISORES)
    supervision = archivo.tabla.filas[: archivo.supervisores]
    assert [fila["número"] for fila in supervision] == NUMEROS_SUPERVISORES
    primera = archivo.tabla.filas[archivo.supervisores]
    assert valores(primera) == [p1[CUOTA], p1[VENCIMIENTO], p1[TITULAR]]
    assert all(valores(fila) == valores(primera) for fila in supervision)


# --- Criterio 6: lote por segmento ----------------------------------------------------------------


def test_criterio_06_en_un_lote_cada_carga_sigue_el_orden_de_su_mensaje() -> None:
    textos = {
        "preventiva": f"Saldo {m(4)} y titular {m(1)}",
        "1_a_8": f"Vence {m(2)}",
        "9_a_30": f"Vence {m(2)}",
    }
    p1, p2, p3 = producto(1, dias=-3), producto(2, dias=5), producto(3, dias=20)

    archivos = armar([p1, p2, p3], textos=textos, por_segmento=True).archivos

    por_segmentos = {a.segmentos: a for a in archivos}
    assert set(por_segmentos) == {("preventiva",), ("1_a_8", "9_a_30")}
    preventiva = por_segmentos[("preventiva",)]
    assert preventiva.macros == (4, 1), "el saldo va primero porque su mensaje lo nombra primero"
    assert cabeceras(preventiva) == ["número", enc(1), enc(2)]
    assert valores(filas_de_productos(preventiva)[0]) == [p1[SALDO], p1[TITULAR]]
    assert renumerar(textos["preventiva"], preventiva.macros) == (f"Saldo {m(1)} y titular {m(2)}")
    junta = por_segmentos[("1_a_8", "9_a_30")]
    assert junta.macros == (2,)
    assert [valores(f) for f in filas_de_productos(junta)] == [[p2[VENCIMIENTO]], [p3[VENCIMIENTO]]]


# --- Criterio 7: macros_renumeradas (D2) ----------------------------------------------------------


@pytest.mark.parametrize(
    ("texto", "esperado"),
    [
        pytest.param(f"{m(3)} {m(2)} {m(1)}", True, id="cambia_el_orden_y_deja_saldo"),
        pytest.param(f"{m(1)} {m(2)} {m(3)} {m(4)}", False, id="todas_en_orden"),
        pytest.param(f"{m(4)} {m(3)} {m(2)} {m(1)}", True, id="todas_en_otro_orden"),
        pytest.param(f"{m(1)} {m(3)} {m(4)} {m(2)}", True, id="todas_con_un_cambio"),
        pytest.param(f"{m(2)} {m(1)} {m(3)} {m(4)}", True, id="solo_dos_cambian_de_lugar"),
        pytest.param(f"{m(1)} {m(2)}", True, id="deja_fuera_dos"),
        pytest.param(f"{m(1)} {m(1)} {m(2)} {m(3)} {m(4)}", False, id="repetida_en_orden"),
        pytest.param("Hola [whatsapp]", True, id="sin_macros_con_definicion_que_tiene"),
    ],
)
def test_criterio_07_renumeradas_es_verdadero_si_deja_fuera_o_cambia_el_orden(
    texto: str, esperado: bool
) -> None:
    [archivo] = armar([producto(1)], textos={None: texto}).archivos

    assert archivo.renumeradas is esperado


def test_criterio_07_sin_mensaje_no_se_renumera_y_lleva_todas_en_orden_de_definicion() -> None:
    [archivo] = armar([producto(1)], textos={}).archivos

    assert archivo.macros == (1, 2, 3, 4)
    assert archivo.renumeradas is False
    assert cabeceras(archivo) == ["número", enc(1), enc(2), enc(3), enc(4)]


def test_criterio_07_una_definicion_sin_macros_con_mensaje_sin_macros_no_esta_renumerada() -> None:
    solo_numero = DefinicionCarga(
        nombre="x", campos=(CampoSalida(nombre="número", plantilla="51[@telefono]"),)
    )

    [archivo] = armar(
        [producto(1)], textos={None: "Hola [whatsapp]"}, definicion_=solo_numero
    ).archivos

    assert (archivo.macros, archivo.renumeradas) == ((), False)


# --- Criterio 8: la invariante, para cada orden posible -------------------------------------------


def test_criterio_08_la_vista_con_las_macros_del_archivo_es_la_de_todas_las_columnas() -> None:
    # Un valor que parece un marcador: la vista lo deja tal cual, en una sola pasada.
    productos = [producto(1), producto(2, **{TITULAR: "[$MACRO2$]"})]
    casos = 0
    fallos = []
    for k in range(len(MACROS) + 1):
        for usadas in itertools.permutations(range(1, len(MACROS) + 1), k):
            # Cada macro usada aparece otra vez al final: la primera aparicion es la que manda.
            texto = " ".join([m(n) for n in (*usadas, *usadas[:1])] + ["[whatsapp]"])
            [archivo] = armar(productos, textos={None: texto}).archivos
            casos += 1
            assert archivo.macros == usadas, f"orden {usadas}: el archivo no sigue el del texto"
            renumerado = renumerar(texto, archivo.macros)
            filas = filas_de_productos(archivo)
            for original, fila in zip(productos, filas, strict=True):
                esperado = vista(texto, [original[c] for c in MACROS], WHATSAPP)
                obtenido = vista(renumerado, valores(fila), WHATSAPP)
                if obtenido != esperado:
                    fallos.append((usadas, obtenido, esperado))

    assert fallos == [], f"{len(fallos)} vistas distintas; la primera: {fallos[:1]}"
    assert casos == 65, "1 + 4 + 12 + 24 + 24: todos los ordenes de hasta cuatro macros"


# --- Criterio 9: lo que no cambia -----------------------------------------------------------------


def test_criterio_09_sin_mensaje_el_archivo_lleva_todas_y_no_se_renumera_ni_se_reordena() -> None:
    p = producto(1)

    [archivo] = armar([p], textos={}).archivos

    assert archivo.renumeradas is False
    assert list(archivo.tabla.filas[0].values()) == [
        "51900000001",
        p[TITULAR],
        p[VENCIMIENTO],
        p[CUOTA],
        p[SALDO],
    ]


def test_criterio_09_una_macro_inexistente_no_entra_y_su_marcador_queda() -> None:
    texto = f"Hola {m(7)} y {m(3)}"

    [archivo] = armar([producto(1)], textos={None: texto}).archivos

    assert archivo.macros == (3,), "la macro 7 no existe en la definicion: no tiene columna"
    assert cabeceras(archivo) == ["número", enc(1)]
    assert renumerar(texto, archivo.macros) == f"Hola {m(7)} y {m(1)}"


def test_criterio_09_la_validacion_usa_la_numeracion_de_la_definicion() -> None:
    validar_macros(
        f"Hola {m(4)}", 4
    )  # la macro 4 existe en la definicion, aunque el archivo no la lleve

    with pytest.raises(ErrorWhatsmkt) as error:
        validar_macros(f"Hola {m(5)}", 4)
    assert error.value.codigo == CodigoWhatsmkt.MACRO_INEXISTENTE
    assert error.value.parametros == {"macro": m(5), "n": 4}


def test_criterio_09_el_tope_de_cinco_no_depende_del_orden() -> None:
    validar_tope_macros(" ".join(m(n) for n in (5, 4, 3, 2, 1)))

    with pytest.raises(ErrorWhatsmkt) as error:
        validar_tope_macros(" ".join(m(n) for n in (6, 5, 4, 3, 2, 1)))
    assert error.value.codigo == CodigoWhatsmkt.DEMASIADAS_MACROS
    assert error.value.parametros == {"n": 6, "maximo": 5}
