"""Aceptacion de T-NUC-B2: una cabecera vacia se guarda como "" y no como "None".

Criterios 1 a 8 de docs/modulos/herramientas/cortes/T-NUC-B2.md, contra `IngestaSabanaService`
(procesar_carga, comparar_cabeceras) y `comparar_formatos`, con el repositorio en memoria. Dos
caminos: una hoja falsa con la cabecera exacta (criterios de forma) y el lector real con un
archivo .xlsx generado en memoria (borrador con asignaciones). Solo datos sinteticos. No hay
pruebas de base real: ninguna lleva el marcador `postgres`.

El corte dice que una celda vacia de la fila de cabeceras llega como None. El lector real de
.xlsx (python-calamine) la entrega como "" (`test_el_lector_real...`, guardia). Por eso los caminos
con lector usan `_LectorConNulo`, el lector real con esas cabeceras en None: es la premisa del corte
y es la que reproduce el fallo.
"""

import io
from dataclasses import replace
from datetime import UTC, date, datetime

import openpyxl
import pytest

from app.adapters.input.lector_tabla import LectorTabla
from app.core.entities.carga import EstadoCarga
from app.core.entities.lectura_tabla import OpcionesLectura
from app.core.entities.sabana import FilaCruda, HojaSabana
from app.core.services.borradores_carga.servicio import MapeadorService
from app.core.services.ingesta_sabana.cabeceras import huella_formato
from app.core.services.ingesta_sabana.comparacion_cabeceras import comparar_formatos
from app.core.services.ingesta_sabana.mapeable import CATALOGO_SABANA_MAPEABLE
from app.core.services.ingesta_sabana.servicio import IngestaSabanaService
from tests.test_ingesta_servicio import LectorFalso, RepositorioEnMemoria, _servicio
from tests.test_mapeador_ciclo import SABANA, aceptar_todo

FECHA = date(2026, 9, 10)
AHORA = datetime(2026, 9, 10, 9, 0, tzinfo=UTC)

# Huella de `huella_formato` para CABECERAS_CON_VACIAS, calculada con el codigo de `main`
# (ba9117c). Es la huella que guardan las versiones de hoy y no debe cambiar con el corte.
HUELLA_DE_MAIN = "b1655947837fc9ff22000f3bd925e3d406b6d92ec213792fe5b54170e162f9f0"

# Cabeceras con una vacia intercalada (posicion 2) y otra al final (posicion 7).
CABECERAS_CON_VACIAS = ["Pagare", None, "Titular", "Región", "Teléfono", "Observación libre", None]
GUARDADAS_CON_VACIAS = ["Pagare", "", "Titular", "Región", "Teléfono", "Observación libre", ""]
FILA_CON_VACIAS = [
    "000000000000000001",
    "dato sintetico",
    "APELLIDO/NOMBRE FICTICIO",
    "REGION PRUEBA",
    "900000001",
    "nota",
    None,
]

# Para los caminos con .xlsx: openpyxl no escribe las celdas vacias del final de la fila, asi que
# la cabecera vacia va intercalada y la ultima columna tiene texto.
CABECERAS_XLSX = ["Pagare", None, "Titular", "Región", "Teléfono", None, "Observación libre"]
GUARDADAS_XLSX = ["Pagare", "", "Titular", "Región", "Teléfono", "", "Observación libre"]
FILA_XLSX = [
    "000000000000000001",
    "dato sintetico",
    "APELLIDO/NOMBRE FICTICIO",
    "REGION PRUEBA",
    "900000001",
    "dato sintetico",
    "nota",
]
FILA_CORTA = ["000000000000000001", "dato sintetico", "APELLIDO/NOMBRE FICTICIO"]


def _hoja(cabeceras: list, *filas: list) -> HojaSabana:
    return HojaSabana(
        nombre="VENCIDA",
        fila_cabecera=1,
        cabeceras=list(cabeceras),
        filas=[FilaCruda(numero_fila=i + 2, celdas=list(f)) for i, f in enumerate(filas)],
    )


def _procesar(hoja: HojaSabana):
    """Registra y procesa una version con la hoja dada. Devuelve (resultado, formato guardado)."""
    servicio, repo = _servicio(hoja)
    carga = servicio.registrar_carga(FECHA, "sabana.xlsx", b"sabana").carga
    resultado = servicio.procesar_carga(carga.id)
    return resultado, repo.obtener_formato(carga.id)


def _xlsx(filas: list[list]) -> bytes:
    libro = openpyxl.Workbook()
    libro.active.title = "VENCIDA"
    for fila in filas:
        libro.active.append(fila)
    buffer = io.BytesIO()
    libro.save(buffer)
    return buffer.getvalue()


class _LectorConNulo(LectorTabla):
    """El lector real, con las cabeceras vacias en None (la premisa del corte)."""

    def leer(self, contenido, nombre_archivo, opciones=OpcionesLectura()):  # noqa: B008
        tabla = super().leer(contenido, nombre_archivo, opciones)
        return replace(tabla, cabeceras=[None if c == "" else c for c in tabla.cabeceras])


class _Entorno:
    """El flujo publico: borrador, confirmacion y procesamiento, con el lector dado."""

    def __init__(self, lector: LectorTabla | None = None) -> None:
        lector = lector or _LectorConNulo()
        self.repo = RepositorioEnMemoria()
        self.mapeador = MapeadorService(
            self.repo, lector, [CATALOGO_SABANA_MAPEABLE], lambda: AHORA
        )
        self.ingesta = IngestaSabanaService(self.repo, lector, lambda: AHORA)

    def confirmar(self, contenido: bytes):
        analizado = self.mapeador.crear_borrador(
            SABANA, "sabana.xlsx", contenido, OpcionesLectura()
        )
        asignaciones = aceptar_todo(analizado)
        return self.ingesta.registrar_desde_borrador(
            analizado.borrador.id, FECHA, asignaciones
        ).carga


# ---------- criterio 1: cabeceras vacias intercaladas y al final ----------


def test_una_cabecera_vacia_intercalada_y_otra_al_final_se_guardan_como_texto_vacio() -> None:
    resultado, formato = _procesar(_hoja(CABECERAS_CON_VACIAS, FILA_CON_VACIAS))

    assert resultado.estado is EstadoCarga.TERMINADA
    assert formato.cabeceras_originales == GUARDADAS_CON_VACIAS


# ---------- criterio 2: blanco y NULL ----------


@pytest.mark.parametrize("vacia", [None, "", "   ", "NULL"])
def test_una_cabecera_en_blanco_o_nula_se_guarda_como_texto_vacio(vacia) -> None:
    _, formato = _procesar(_hoja(["Pagare", vacia, "Titular"], FILA_CORTA))

    assert formato.cabeceras_originales == ["Pagare", "", "Titular"]


# ---------- criterio 3: el texto «None» se conserva ----------


def test_una_cabecera_que_se_llama_None_se_guarda_como_none_de_texto() -> None:
    _, formato = _procesar(_hoja(["Pagare", "None", "Titular"], FILA_CORTA))

    assert formato.cabeceras_originales == ["Pagare", "None", "Titular"]


# ---------- criterio 1 (complemento): las demas guardan su texto como hoy ----------


def test_una_cabecera_con_espacios_o_no_textual_se_guarda_como_hoy() -> None:
    _, formato = _procesar(_hoja(["  Titular ", None, 2026], FILA_CORTA))

    assert formato.cabeceras_originales == ["  Titular ", "", "2026"]


# ---------- criterio 4: el camino del mapeo guardado invalido ----------


def test_el_mapeo_guardado_invalido_tambien_guarda_texto_vacio_en_las_posiciones_vacias() -> None:
    entorno = _Entorno()
    carga = entorno.confirmar(_xlsx([CABECERAS_XLSX, FILA_XLSX]))
    # Despues de confirmar, el archivo cambia: la columna 3 ya no es «Titular».
    entorno.repo.archivos[carga.id] = _xlsx(
        [
            ["Pagare", None, "Nombre Cliente", "Región", "Teléfono", None, "Observación libre"],
            FILA_XLSX,
        ]
    )

    resultado = entorno.ingesta.procesar_carga(carga.id)

    assert resultado.estado is EstadoCarga.FALLIDA
    assert "ya no es la misma" in resultado.motivo_fallo
    formato = entorno.repo.obtener_formato(carga.id)
    assert formato.cabeceras_originales == [
        "Pagare",
        "",
        "Nombre Cliente",
        "Región",
        "Teléfono",
        "",
        "Observación libre",
    ]


# ---------- criterio 5: la huella guardada no cambia ----------


def test_la_huella_guardada_con_cabeceras_vacias_es_la_de_hoy() -> None:
    _, formato = _procesar(_hoja(CABECERAS_CON_VACIAS, FILA_CON_VACIAS))

    assert formato.huella_formato == huella_formato(CABECERAS_CON_VACIAS)
    assert formato.huella_formato == HUELLA_DE_MAIN


# ---------- criterio 6: un borrador con asignaciones sobre una cabecera vacia termina ----------


def test_un_borrador_con_asignaciones_sobre_una_cabecera_vacia_termina_terminada() -> None:
    entorno = _Entorno()
    carga = entorno.confirmar(_xlsx([CABECERAS_XLSX, FILA_XLSX]))
    assert carga.asignaciones is not None  # el procesamiento usa el mapeo guardado

    resultado = entorno.ingesta.procesar_carga(carga.id)

    assert resultado.estado is EstadoCarga.TERMINADA
    assert resultado.motivo_fallo is None
    assert entorno.repo.obtener_formato(carga.id).cabeceras_originales == GUARDADAS_XLSX


# ---------- guardia: el lector real de .xlsx ya entrega "" ----------


def test_el_lector_real_de_xlsx_ya_entrega_la_cabecera_vacia_como_texto_vacio() -> None:
    entorno = _Entorno(LectorTabla())
    carga = entorno.confirmar(_xlsx([CABECERAS_XLSX, FILA_XLSX]))

    resultado = entorno.ingesta.procesar_carga(carga.id)

    assert resultado.estado is EstadoCarga.TERMINADA
    assert entorno.repo.obtener_formato(carga.id).cabeceras_originales == GUARDADAS_XLSX


# ---------- criterio 7: la comparacion de F4 no muestra «None» ni vacios ----------


def test_la_comparacion_de_cabeceras_entre_dos_versiones_no_muestra_None_ni_vacios() -> None:
    repo = RepositorioEnMemoria()
    con_vacia = _hoja(["Pagare", None, "Titular", "Región"], ["000000000000000001", "x", "y", "z"])
    sin_ella = _hoja(["Pagare", "Titular", "Región"], ["000000000000000002", "y", "z"])
    ids = []
    for hoja, contenido in ((con_vacia, b"con"), (sin_ella, b"sin")):
        servicio = IngestaSabanaService(repo, LectorFalso(hoja))
        carga = servicio.registrar_carga(FECHA, "sabana.xlsx", contenido).carga
        servicio.procesar_carga(carga.id)
        ids.append(carga.id)
    primera, segunda = ids

    for consultada, comparada in (
        (repo.obtener_formato(segunda), repo.obtener_formato(primera)),
        (repo.obtener_formato(primera), repo.obtener_formato(segunda)),
    ):
        diferencia = comparar_formatos(consultada, comparada)
        assert (diferencia.agregadas, diferencia.quitadas, diferencia.renombradas) == ((), (), ())

    frente = servicio.comparar_cabeceras(segunda).frente_dia
    assert frente.carga_id == primera
    assert frente.diferencia.agregadas == frente.diferencia.quitadas == ()
    assert frente.diferencia.renombradas == ()
