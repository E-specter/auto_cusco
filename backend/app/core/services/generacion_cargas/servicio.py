"""Caso de uso: generar la tabla de carga de una seleccion de cartera (RF-09, RF-15).

La seleccion se lee por paginas y las filas de salida se van construyendo sobre
la marcha, asi una carga de decenas de miles de productos no obliga a tener en
memoria la cartera entera: solo la pagina en curso y las columnas que la
definicion pide.

El resultado se entrega como `Tabla`, lista para que un exportador la escriba
en XLSX, CSV o JSON (RF-13). Este servicio no elige el formato.

La carga tiene una fecha de envio (RF-55): la pedida o, sin ella, hoy en Lima, nunca anterior a la
fecha de corte. Con ella la cartera ofrece `fecha_envio` (una constante de la carga) y
`dias_atraso_ajustados` (por producto), y una segmentacion calculada puede usarlos.

Por bloques (T-HI-B15) la carga puede ser de varios archivos (`archivos_de`). Se genera uno a la
vez; la previsualizacion cuenta los de toda la seleccion por segmento, sin evaluar sus columnas, y
evalua solo una muestra de cada uno.
"""

from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Any

from app.core.entities.cartera import ConsultaInvalida, Filtro, Orden
from app.core.entities.definiciones_columnas import CodigoBloques
from app.core.entities.exportacion import Tabla
from app.core.entities.mapeo import DefinicionCarga, ErrorGeneracion, FilaExcluida
from app.core.services.fecha_envio import (
    DIAS_AJUSTADOS,
    VARIABLES_DE_ENVIO,
    EnvioDeCarga,
    Reloj,
    hoy_en_lima,
)
from app.core.services.mapeo_campos.bloques import ArchivoDeDefinicion, archivos_de
from app.core.services.mapeo_campos.generador import CargaGenerada, GeneradorCargas
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.seleccion_cartera.recorrido import SeleccionPaginada
from app.core.services.seleccion_cartera.servicio import (
    CANTIDAD_MAXIMA,
    ConsultaCarteraService,
)

CANTIDAD_POR_DEFECTO = 1_000


class ArchivoNoValido(Exception):
    """No se dijo cual de los `archivos` descargar, o el pedido no existe o no tiene productos."""

    def __init__(self, codigo: CodigoBloques, archivos: int, detalle: str) -> None:
        super().__init__(detalle)
        self.codigo = codigo
        self.archivos = archivos


@dataclass(frozen=True)
class ArchivoGenerado:
    """Un archivo de una previsualizacion con varios: la muestra y cuantas filas tendra."""

    numero: int
    segmentos: tuple[str | None, ...]
    tabla: Tabla
    generados: int  # en toda la seleccion pedida


@dataclass(frozen=True)
class ResultadoGeneracion:
    """La tabla generada y lo que el usuario necesita saber sobre ella.

    Los numeros cierran asi: de los `solicitados` se evaluan `min(disponibles, solicitados)`
    productos y cada uno o sale en la tabla o se excluye con su motivo (RF-50), es decir
    `generados + excluidos == min(disponibles, solicitados)`. `suficiente` habla de la seleccion
    (habia productos para lo pedido), no de la tabla: con exclusiones puede ser verdadero y haber
    menos `generados` que `solicitados`.
    """

    tabla: Tabla
    disponibles: int
    solicitados: int
    errores: tuple[ErrorGeneracion, ...]
    fecha_envio: date  # la que se uso: la pedida o, sin ella, hoy en Lima (RF-55)
    exclusiones: tuple[FilaExcluida, ...] = ()
    columnas_texto: frozenset[str] = frozenset()  # las de este archivo, en celda de texto (RF-73)
    # Solo en la previsualizacion de varios archivos, y la `tabla` de arriba va entonces vacia.
    # None es que no hay varios; vacia, que hay varios y ninguno tiene filas
    archivos: tuple[ArchivoGenerado, ...] | None = None

    @property
    def generados(self) -> int:
        if self.archivos is not None:
            return sum(archivo.generados for archivo in self.archivos)
        return self.tabla.cantidad

    @property
    def excluidos(self) -> int:
        return len(self.exclusiones)

    @property
    def suficiente(self) -> bool:
        """Habia al menos tantos productos como se pidieron (RF-08)."""
        return self.disponibles >= self.solicitados

    @property
    def completa(self) -> bool:
        return not self.errores


class GeneracionCargasService:
    def __init__(self, consulta: ConsultaCarteraService, hoy: Reloj = hoy_en_lima) -> None:
        self._consulta = consulta
        self._hoy = hoy

    @property
    def catalogo(self) -> CatalogoCartera:
        """El catalogo de campos con el que se arman filtros y columnas."""
        return self._consulta.catalogo

    def generar(
        self,
        fecha_corte: date,
        definicion: DefinicionCarga,
        filtros: Sequence[Filtro] = (),
        orden: Orden | None = None,
        cantidad: int = CANTIDAD_POR_DEFECTO,
        fecha_envio: date | None = None,
        archivo: int | None = None,
        muestra: int | None = None,
    ) -> ResultadoGeneracion:
        """Aplica la definicion a los primeros `cantidad` productos de la seleccion.

        `fecha_envio` por defecto es hoy en Lima; si es anterior a `fecha_corte` lanza
        `FechaEnvioAnterior` (con las dos fechas) antes de tocar la base de datos.

        `muestra` es la previsualizacion: con un solo archivo se leen y generan solo esos primeros
        productos; con varios, se cuenta toda la seleccion y se evaluan las primeras `muestra` filas
        de cada uno. Sin `muestra` se genera un archivo: el unico, o el `archivo` pedido, que con
        varios es obligatorio (`ArchivoNoValido`).
        """
        if not 1 <= cantidad <= CANTIDAD_MAXIMA:
            raise ConsultaInvalida(f"La cantidad debe estar entre 1 y {CANTIDAD_MAXIMA}")
        envio = EnvioDeCarga.de(fecha_corte, fecha_envio, self._hoy)
        # Compilar antes de consultar: una plantilla mal escrita se rechaza sin
        # haber tocado la base de datos.
        variables = {**self._consulta.catalogo.tipos(), **VARIABLES_DE_ENVIO}
        generador = GeneradorCargas(definicion, variables, envio.constantes(variables))
        archivos = archivos_de(definicion)
        varios = len(archivos) > 1
        if archivo is not None and not 1 <= archivo <= len(archivos):
            raise _inexistente(len(archivos), f"No existe el archivo {archivo}")
        if varios and archivo is None and muestra is None:
            raise ArchivoNoValido(
                CodigoBloques.ARCHIVO_NO_ELEGIDO,
                len(archivos),
                f"La carga tiene {len(archivos)} archivos: indique cual descargar",
            )
        if muestra is not None and not varios:
            cantidad = min(cantidad, muestra)
        seleccion = SeleccionPaginada(self._consulta, fecha_corte, filtros, orden, cantidad)
        # Los dias ajustados se calculan por producto, y solo si la definicion los usa.
        usa_dias = DIAS_AJUSTADOS in generador.campos_de_origen()
        productos = envio.ajustar_todos(seleccion) if usa_dias else seleccion
        generados: tuple[ArchivoGenerado, ...] | None = None
        if not varios:
            carga = generador.generar(productos)
            tabla = Tabla(nombre=definicion.nombre, cabeceras=carga.cabeceras, filas=carga.filas)
        else:
            evaluados = archivos if archivo is None else (archivos[archivo - 1],)
            tope = muestra if archivo is None else cantidad
            carga, filas, cuentas = _repartir(generador, productos, archivos, evaluados, tope)
            if archivo is None:
                tabla = Tabla(nombre=definicion.nombre, cabeceras=(), filas=())
                generados = tuple(
                    ArchivoGenerado(
                        a.numero,
                        a.segmentos,
                        _tabla_de(definicion, a, filas[a.numero]),
                        cuentas[a.numero],
                    )
                    for a in archivos
                    if cuentas[a.numero]
                )
            elif cuentas[archivo]:
                tabla = _tabla_de(definicion, evaluados[0], filas[archivo])
            else:
                raise _inexistente(
                    len(archivos), f"El archivo {archivo} ya no tiene productos en la seleccion"
                )
        primero = archivos[archivo - 1 if archivo else 0]
        return ResultadoGeneracion(
            tabla=tabla,
            disponibles=seleccion.disponibles,
            solicitados=cantidad,
            errores=carga.errores,
            fecha_envio=envio.fecha_envio,
            exclusiones=carga.exclusiones,
            columnas_texto=frozenset(c.nombre for c in primero.campos if c.celda_texto),
            archivos=generados,
        )


def _inexistente(archivos: int, detalle: str) -> ArchivoNoValido:
    return ArchivoNoValido(CodigoBloques.ARCHIVO_INEXISTENTE, archivos, detalle)


def _repartir(
    generador: GeneradorCargas,
    productos: Iterable[Mapping[str, Any]],
    archivos: Sequence[ArchivoDeDefinicion],
    evaluados: Sequence[ArchivoDeDefinicion],
    tope: int,
) -> tuple[CargaGenerada, dict[int, list[dict[str, Any]]], dict[int, int]]:
    """Cuenta las filas de cada archivo por el segmento de cada producto y genera solo las primeras
    `tope` de los `evaluados`. La carga devuelta trae los errores y las exclusiones; sus filas van
    aparte, por numero de archivo."""
    numero_de = {segmento: a.numero for a in archivos for segmento in a.segmentos}
    filas: dict[int, list[dict[str, Any]]] = {a.numero: [] for a in archivos}
    cuentas = dict.fromkeys(filas, 0)
    quiere = {a.numero for a in evaluados}
    errores: list[ErrorGeneracion] = []
    exclusiones: list[FilaExcluida] = []
    for numero_fila, producto in enumerate(productos, start=1):
        segmento, exclusion = generador.bloque_de(producto, numero_fila)
        if exclusion is not None:
            exclusiones.append(exclusion)
            continue
        numero = numero_de[segmento]
        cuentas[numero] += 1
        if numero in quiere and len(filas[numero]) < tope:
            fila, errores_fila = generador.generar_fila(producto, numero_fila)
            errores.extend(errores_fila)
            filas[numero].append(fila)  # type: ignore[arg-type]
    return CargaGenerada((), (), tuple(errores), tuple(exclusiones)), filas, cuentas


def _tabla_de(
    definicion: DefinicionCarga, archivo: ArchivoDeDefinicion, filas: list[dict[str, Any]]
) -> Tabla:
    """El numero va primero porque el nombre del archivo se recorta por el final."""
    segmentos = " ".join(segmento or "sin_segmento" for segmento in archivo.segmentos)
    return Tabla(
        nombre=f"{archivo.numero} {segmentos} {definicion.nombre}",
        cabeceras=tuple(campo.nombre for campo in archivo.campos),
        filas=tuple(filas),
    )
