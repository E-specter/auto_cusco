"""Armado del archivo de contactos de WhatsMKT (RF-WM-13 a RF-WM-16).

Lo hace el mismo generador que «Generar carga» (RF-12, `GeneracionCargasService`), sin un armado
propio del modulo: aqui solo se agrega lo que es de WhatsMKT.

- Una fila por producto (RF-WM-13): un telefono con dos productos sale dos veces.
- Exclusiones, con UN solo codigo por producto y en este orden (RF-WM-15): `sin_telefono`,
  `telefono_invalido` (RF-02), `sin_dias_atraso` (lo decide la campana, en el modo por segmento) y
  `macro_vacia` (una macro USADA por el mensaje que queda vacia en una columna sin valor por
  defecto; con valor por defecto el generador ya lo uso).
- El archivo lleva `número` y solo las macros que usa el mensaje de su campana, en el orden en que
  el texto las nombra por primera vez y numeradas desde 1 (RF-WM-53). El mensaje lo da quien llama
  con `macros_de`, y solo se pide para una campana cuando un producto llega a ella. Sin mensaje
  (None), el archivo lleva todas las macros en el orden de la definicion. El encabezado por
  defecto de una macro (`[$MARCRO{n}$]`) se renumera con su posicion en el archivo; uno editado se
  conserva.
- Los supervisores van primero (RF-WM-14): `número` es `51` mas el numero del supervisor y las
  macros copian las de la primera fila de productos DEL ARCHIVO (RF-40). En un lote por segmento
  los lleva SOLO el primer archivo (T-WM-F13).
- En un lote por segmento (RF-WM-23) sale un archivo por grupo de segmentos con productos, segun
  los dias de atraso ajustados a la fecha de envio (RF-55) y los 6 rangos de Cartera. Los
  segmentos con el mismo texto no nulo van juntos, sean rangos seguidos o no (RF-WM-54); los
  archivos van en el orden del primer rango de cada uno.

Para saber el telefono, el pagare y los dias de cada fila el generador recibe tres columnas
auxiliares que se quitan de la salida: asi el producto se evalua una sola vez y con las mismas
reglas que cualquier carga.
"""

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass, replace
from datetime import date
from decimal import Decimal, InvalidOperation
from typing import Any

from app.core.entities.cartera import Filtro, Orden
from app.core.entities.exportacion import Tabla
from app.core.entities.gestiones_digitales import Supervisor
from app.core.entities.mapeo import CampoSalida, DefinicionCarga, ErrorGeneracion, FilaExcluida
from app.core.entities.telefono import numero_valido
from app.core.entities.valores import vacia
from app.core.entities.whatsmkt import CodigoWhatsmkt, ExclusionContacto, SegmentoWhatsmkt
from app.core.services.fecha_envio import DIAS_AJUSTADOS
from app.core.services.generacion_cargas.servicio import (
    CANTIDAD_POR_DEFECTO,
    GeneracionCargasService,
)
from app.core.services.gestiones_digitales import supervision
from app.core.services.plataformas.whatsmkt.plataforma import ENCABEZADO_MACRO, PREFIJO_PAIS
from app.core.services.plataformas.whatsmkt.segmentos import segmento_de

# Columnas auxiliares: no salen en el archivo. Nombres que ninguna definicion usaria.
_TELEFONO, _PAGARE, _DIAS = "__whatsmkt_telefono", "__whatsmkt_pagare", "__whatsmkt_dias"
_AUXILIARES = (
    CampoSalida(nombre=_TELEFONO, plantilla="[@telefono]"),
    CampoSalida(nombre=_PAGARE, plantilla="[@pagare]"),
    CampoSalida(nombre=_DIAS, plantilla=f"[@{DIAS_AJUSTADOS}]"),
)


@dataclass(frozen=True)
class SeleccionCampana:
    """La seleccion de la campana tal como se guardo: lo mismo que pide «Generar carga»."""

    fecha_corte: date
    fecha_envio: date | None = None  # sin ella, hoy en Lima (RF-55)
    filtros: Sequence[Filtro] = ()
    orden: Orden | None = None
    cantidad: int = CANTIDAD_POR_DEFECTO


@dataclass(frozen=True)
class SinSegmento:
    """Un producto sin dias de atraso: no cae en ningun segmento (RF-WM-20 los supone siempre).

    No es una exclusion de las del catalogo (no hay codigo para ella): lo decide la campana.
    """

    fila: int
    pagare: str | None


@dataclass(frozen=True)
class ArchivoContactos:
    """Un archivo listo para escribir: los supervisores primero y luego los productos.

    `segmentos` son las claves de sus segmentos con productos, en el orden de los rangos (vacia en
    una campana global). `cantidad` son las filas del archivo, supervisores incluidos: es la que
    WhatsMKT pide declarar (S-WM-4).
    """

    segmentos: tuple[str, ...]
    tabla: Tabla
    productos: int
    supervisores: int
    columnas_texto: frozenset[str]
    # Los numeros, en la definicion, de las macros que lleva el archivo (en su orden), y si algun
    # numero del archivo difiere del de la definicion (deja fuera alguna o cambia el orden): la
    # campana esta renumerada (RF-WM-53).
    macros: tuple[int, ...] = ()
    renumeradas: bool = False
    # El pagare de cada producto, en el orden de las filas de productos (las que vienen despues
    # de los supervisores): lo que concilia el informe (RF-WM-39).
    pagares: tuple[str | None, ...] = ()

    @property
    def segmento(self) -> str | None:
        """El primer segmento: la clave de la campana (None si es global)."""
        return self.segmentos[0] if self.segmentos else None

    @property
    def cantidad(self) -> int:
        return self.tabla.cantidad


@dataclass(frozen=True)
class ResultadoContactos:
    archivos: tuple[ArchivoContactos, ...]
    exclusiones: tuple[ExclusionContacto, ...]
    sin_segmento: tuple[SinSegmento, ...]
    errores: tuple[ErrorGeneracion, ...]
    exclusiones_de_la_definicion: tuple[FilaExcluida, ...]
    disponibles: int
    solicitados: int
    fecha_envio: date


def _con_auxiliares(definicion: DefinicionCarga) -> DefinicionCarga:
    usados = {c.nombre for c in definicion.campos} & {c.nombre for c in _AUXILIARES}
    if usados:
        raise ValueError(f"La definicion usa nombres reservados: {sorted(usados)}")
    return replace(definicion, campos=(*definicion.campos, *_AUXILIARES))


def _dias(texto: Any) -> int | None:
    if vacia(texto):
        return None
    try:
        return int(Decimal(str(texto).strip()))
    except (InvalidOperation, ValueError):
        return None


# La clave del segmento (None: la global) a las macros que usa el mensaje de su campana, o None si
# la campana no tiene mensaje.
MacrosDelMensaje = Callable[[str | None], Sequence[int] | None]
# La clave del segmento al texto de su mensaje, o None si no tiene: los que lo comparten se unen.
TextoDelMensaje = Callable[[str], str | None]


def _encabezados(campos: Sequence[CampoSalida], macros: Sequence[int]) -> list[str]:
    """Los encabezados del archivo (RF-WM-53): el por defecto de una macro pasa a su posicion en
    el archivo; si chocara con otro encabezado, se conserva el original (nunca hay dos iguales)."""
    originales = [c.nombre for c in campos]
    finales = [
        ENCABEZADO_MACRO.format(n=posicion) if nombre == ENCABEZADO_MACRO.format(n=n) else nombre
        for posicion, (n, nombre) in enumerate(zip(macros, originales[1:], strict=True), 1)
    ]
    finales = [originales[0], *finales]
    while repetidos := [
        i for i, f in enumerate(finales) if finales.count(f) > 1 and f != originales[i]
    ]:
        for i in repetidos:
            finales[i] = originales[i]
    return finales


class ArchivoContactosService:
    def __init__(self, generacion: GeneracionCargasService) -> None:
        self._generacion = generacion

    def armar(
        self,
        seleccion: SeleccionCampana,
        definicion: DefinicionCarga,
        segmentos: Sequence[SegmentoWhatsmkt],
        supervisores: Sequence[Supervisor],
        procedencias: Sequence[str],
        por_segmento: bool = False,
        macros_de: MacrosDelMensaje | None = None,
        texto_de: TextoDelMensaje | None = None,
    ) -> ResultadoContactos:
        """Los archivos de la campana: uno (global) o uno por grupo de segmentos con el mismo texto
        (sin `texto_de`, uno por segmento con productos)."""
        if not definicion.campos:
            raise ValueError("La definicion no tiene columnas")
        generado = self._generacion.generar(
            seleccion.fecha_corte,
            _con_auxiliares(definicion),
            seleccion.filtros,
            seleccion.orden,
            seleccion.cantidad,
            seleccion.fecha_envio,
        )
        total = len(definicion.campos) - 1
        columnas: dict[str | None, tuple[int, ...]] = {}

        def macros_del_archivo(clave: str | None) -> tuple[int, ...]:
            if clave not in columnas:
                usadas = None if macros_de is None else macros_de(clave)
                # Sin mensaje, todas. Una macro que no existe no tiene columna (RF-WM-25).
                columnas[clave] = tuple(
                    range(1, total + 1)
                    if usadas is None
                    else dict.fromkeys(n for n in usadas if 1 <= n <= total)
                )
            return columnas[clave]

        exclusiones: list[ExclusionContacto] = []
        sin_segmento: list[SinSegmento] = []
        por_grupo: dict[Any, list[dict[str, Any]]] = {}
        pagares: dict[Any, list[str | None]] = {}
        claves: dict[Any, set[str | None]] = {}
        for posicion, fila in enumerate(generado.tabla.filas, 1):
            pagare = None if vacia(fila[_PAGARE]) else str(fila[_PAGARE])
            segmento = segmento_de(_dias(fila[_DIAS]), segmentos) if por_segmento else None
            clave = None if segmento is None else segmento.clave
            exclusion = _sin_telefono(posicion, pagare, fila[_TELEFONO])
            if exclusion is None and por_segmento and segmento is None:
                sin_segmento.append(SinSegmento(posicion, pagare))
                continue
            if exclusion is None:
                exclusion = _macro_vacia(
                    posicion, pagare, fila, definicion, macros_del_archivo(clave)
                )
            if exclusion is not None:
                exclusiones.append(replace(exclusion, segmento=clave))
                continue
            grupo = _grupo(clave, texto_de)
            por_grupo.setdefault(grupo, []).append(fila)
            pagares.setdefault(grupo, []).append(pagare)
            claves.setdefault(grupo, set()).add(clave)
        # Las claves de cada archivo en el orden de los rangos; el global es (None,).
        ordenadas = _en_orden(claves, segmentos)
        return ResultadoContactos(
            archivos=tuple(
                self._archivo(
                    ordenada,
                    por_grupo[grupo],
                    pagares[grupo],
                    definicion,
                    macros_del_archivo(ordenada[0]),
                    supervisores if n == 0 else (),
                    procedencias,
                )
                for n, (grupo, ordenada) in enumerate(ordenadas.items())
            ),
            exclusiones=tuple(exclusiones),
            sin_segmento=tuple(sin_segmento),
            errores=generado.errores,
            exclusiones_de_la_definicion=generado.exclusiones,
            disponibles=generado.disponibles,
            solicitados=generado.solicitados,
            fecha_envio=generado.fecha_envio,
        )

    @staticmethod
    def _archivo(
        claves: tuple[str | None, ...],
        filas: list[dict[str, Any]],
        pagares: list[str | None],
        definicion: DefinicionCarga,
        macros: tuple[int, ...],
        supervisores: Sequence[Supervisor],
        procedencias: Sequence[str],
    ) -> ArchivoContactos:
        campos = tuple(definicion.campos[n] for n in (0, *macros))
        cabeceras = _encabezados(campos, macros)
        columna_numero = cabeceras[0]
        productos = [
            {nueva: fila[c.nombre] for nueva, c in zip(cabeceras, campos, strict=True)}
            for fila in filas
        ]
        primera = productos[0]
        # RF-37: las procedencias dan el orden; el DNI no real de RF-39 no existe en WhatsMKT.
        ordenados = [s for s, _ in supervision.documentos_asignados(supervisores, procedencias)]
        filas_supervision = [
            {**primera, columna_numero: f"{PREFIJO_PAIS}{s.numero}"} for s in ordenados
        ]
        return ArchivoContactos(
            segmentos=tuple(c for c in claves if c is not None),
            tabla=Tabla(
                nombre=definicion.nombre,
                cabeceras=tuple(cabeceras),
                filas=(*filas_supervision, *productos),
            ),
            productos=len(productos),
            supervisores=len(filas_supervision),
            # RF-73: `número` va SIEMPRE en celda de texto, diga lo que diga la definicion guardada
            # (una definicion guardada por la API podria venir sin `celda_texto`).
            columnas_texto=frozenset(
                nueva for nueva, c in zip(cabeceras, campos, strict=True) if c.celda_texto
            )
            | {columna_numero},
            macros=macros,
            renumeradas=macros != tuple(range(1, len(definicion.campos))),
            pagares=tuple(pagares),
        )


def _grupo(clave: str | None, texto_de: TextoDelMensaje | None) -> Any:
    """La unidad de un archivo: el texto del mensaje del segmento si lo tiene (los iguales se unen);
    si no, el segmento solo. Una tupla para que un texto nunca choque con una clave."""
    texto = None if clave is None or texto_de is None else texto_de(clave)
    return clave if texto is None else (texto,)


def _en_orden(
    claves: Mapping[Any, set[str | None]], segmentos: Sequence[SegmentoWhatsmkt]
) -> dict[Any, tuple[str | None, ...]]:
    """Cada grupo con sus claves en el orden de los rangos, y los grupos en el de su primer rango
    (de menor a mayor). El global es uno solo, con la clave None."""
    orden = [s.clave for s in segmentos]
    por_rango = {
        g: tuple(sorted(c, key=lambda c: orden.index(c) if c else 0)) for g, c in claves.items()
    }
    return dict(
        sorted(por_rango.items(), key=lambda par: orden.index(par[1][0]) if par[1][0] else 0)
    )


def _sin_telefono(fila: int, pagare: str | None, telefono: Any) -> ExclusionContacto | None:
    """`sin_telefono` y `telefono_invalido`: los primeros motivos del catalogo."""
    if vacia(telefono):
        return ExclusionContacto(
            fila, pagare, CodigoWhatsmkt.SIN_TELEFONO, "El producto no tiene telefono"
        )
    if not numero_valido(str(telefono)):
        return ExclusionContacto(
            fila,
            pagare,
            CodigoWhatsmkt.TELEFONO_INVALIDO,
            "El telefono debe tener 9 digitos y empezar con 9",
        )
    return None


def _macro_vacia(
    fila: int,
    pagare: str | None,
    celdas: Mapping[str, Any],
    definicion: DefinicionCarga,
    macros: Sequence[int],
) -> ExclusionContacto | None:
    """La primera macro del archivo que queda vacia en una columna sin valor por defecto. `macro`
    es su numero en el archivo (RF-WM-53) y `etiqueta`, la de su columna."""
    for posicion, n in enumerate(macros, 1):
        campo = definicion.campos[n]
        if campo.valor_por_defecto is None and vacia(celdas[campo.nombre]):
            etiqueta = campo.etiqueta or campo.nombre
            detalle = f"La macro {posicion} ({etiqueta}) queda vacia y su columna no tiene valor "
            return ExclusionContacto(
                fila,
                pagare,
                CodigoWhatsmkt.MACRO_VACIA,
                detalle + "por defecto",
                macro=posicion,
                etiqueta=etiqueta,
            )
    return None
