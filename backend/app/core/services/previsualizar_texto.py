"""Casos de uso del motor de texto enriquecido para la interfaz (RF-44, RF-47): catalogo, validacion
y previsualizacion. Solo lectura: no guardan nada.

La interfaz no evalua ni valida reglas de negocio: pide el catalogo para armar sus menus, la
validacion despues de cada cambio y la previsualizacion para ver el resultado con una muestra.
Una expresion o definicion con problemas no es un error de la peticion: la respuesta los trae con su
ubicacion (nodo, funcion, parametro; columna y variante en una definicion).

La muestra de la previsualizacion es una de tres:

- `ejemplo`: el registro de ejemplo del contexto.
- `ejemplos_por_segmento` (la de por defecto): una fila por segmento, con el registro de ejemplo y
  un valor sintetico de dias que cae en cada rango de la tabla (de la tabla, no escrito a mano). Con
  un criterio por campo, una fila por cada valor que alguna columna contempla.
- `producto_real`: un producto de la cartera, por fecha de corte y pagare.
- `primeros_de_seleccion`: los primeros productos de una seleccion de la cartera.

Las dos muestras de la cartera real llevan una fecha de envio (RF-55): la pedida o, sin ella, hoy en
Lima, nunca anterior a la fecha de corte (`FechaEnvioAnterior`). El producto llega al contexto con
`dias_atraso_ajustados` ya calculado, y `fecha_envio` se pliega como constante de la carga; la
respuesta dice cual se uso. Las muestras de ejemplo no tienen fecha de envio.

Por bloques (T-HI-B15) cada fila usa el bloque de su segmento, y se puede pedir solo las de uno.
"""

from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, replace
from datetime import date
from itertools import islice
from typing import Any

from app.core.entities.cartera import Filtro, Operador
from app.core.entities.contexto_texto import ContextoTexto
from app.core.entities.mapeo import CampoSalida, DefinicionCarga, FilaExcluida, TipoSalida
from app.core.entities.segmentacion import CriterioCalculado, RangoDias
from app.core.entities.texto_enriquecido import (
    LIMITES,
    ExpresionInvalida,
    LimitesExpresion,
    MotivoSinCota,
    Problema,
    TipoValor,
)
from app.core.services.contextos_texto import ContextoDisponible, RegistroContextos
from app.core.services.fecha_envio import (
    DIAS_AJUSTADOS,
    DIAS_ATRASO,
    EnvioDeCarga,
    Reloj,
    hoy_en_lima,
)
from app.core.services.mapeo_campos.diagnostico import diagnosticar_leida
from app.core.services.mapeo_campos.generador import GeneradorCargas
from app.core.services.mapeo_campos.serializacion import (
    DefinicionIlegible,
    DefinicionLeida,
    ProblemaDeDefinicion,
    definicion_desde_dict,
)
from app.core.services.seleccion_cartera import expresiones
from app.core.services.seleccion_cartera.recorrido import SeleccionPaginada
from app.core.services.seleccion_cartera.servicio import CANTIDAD_MAXIMA, ConsultaCarteraService
from app.core.services.selecciones.servicio import SeleccionesService
from app.core.services.texto_enriquecido import catalogo, evaluador
from app.core.services.texto_enriquecido.evaluador import NodoEvaluado
from app.core.services.texto_enriquecido.serializacion import expresion_desde_dict
from app.core.services.texto_enriquecido.uso import problemas_de_funciones

COLUMNA_DE_UNA_EXPRESION = "texto"

# Una fila de `ejemplos_por_segmento`: la etiqueta y la CLAVE del segmento que representa. La clave
# se informa aunque la definicion no tenga segmentacion (una expresion suelta): es lo que permite
# asociar la fila con su segmento.
Representado = tuple[str, str]

# El producto real que una fila representa: su pagare y la fecha de corte de la sabana de la que
# sale. Solo lo tienen las muestras de producto real y de seleccion (B11).
ProductoDeMuestra = tuple[str, date]


# (lo que la fila representa, el registro que se evalua, el producto real de la muestra o None)
_Registro = tuple[Representado | None, dict[str, Any], ProductoDeMuestra | None]


class ProductoNoEncontrado(Exception):
    def __init__(self, fecha_corte: date, pagare: str) -> None:
        super().__init__(f"El pagare {pagare!r} no esta en la cartera del {fecha_corte}")
        self.fecha_corte = fecha_corte
        self.pagare = pagare


# --- Catalogo -----------------------------------------------------------------------------------


@dataclass(frozen=True)
class CatalogoTexto:
    contexto: ContextoTexto
    funciones: tuple[catalogo.FuncionCatalogo, ...]
    familias: tuple[str, ...]
    patrones_fecha: tuple[catalogo.PatronFecha, ...]
    marcas_fecha: tuple[catalogo.MarcaFecha, ...]
    limites: LimitesExpresion


# --- Validacion ---------------------------------------------------------------------------------


@dataclass(frozen=True)
class ValidacionTexto:
    """`tipo`, `cota` y `variables` solo existen si la expresion es valida; `sin_cota` explica por
    que no hay largo maximo cuando la expresion es valida y `cota` es None."""

    problemas: tuple[Problema, ...]
    tipo: TipoValor | None
    cota: int | None
    sin_cota: MotivoSinCota | None
    variables: tuple[str, ...]


# --- Previsualizacion ---------------------------------------------------------------------------


@dataclass(frozen=True)
class MuestraEjemplo:
    pass


@dataclass(frozen=True)
class MuestraEjemplosPorSegmento:
    pass


@dataclass(frozen=True)
class MuestraProductoReal:
    fecha_corte: date
    pagare: str
    fecha_envio: date | None = None  # por defecto, hoy en Lima (RF-55)


MAXIMO_MUESTRA = 5  # los primeros N de una seleccion: lo bastante para ver, poco para esperar
MUESTRA_POR_DEFECTO = 5


@dataclass(frozen=True)
class MuestraPrimerosDeSeleccion:
    """Los primeros `cantidad` productos de una seleccion, en el orden y con el desempate de la
    carga. La seleccion es `filtros` y `orden` (la sintaxis de `/cartera`) o una guardada
    (`seleccion_id`), no las dos."""

    fecha_corte: date
    filtros: tuple[str, ...] = ()
    orden: str | None = None
    seleccion_id: int | None = None
    cantidad: int = MUESTRA_POR_DEFECTO
    fecha_envio: date | None = None  # por defecto, hoy en Lima (RF-55)


Muestra = (
    MuestraEjemplo | MuestraEjemplosPorSegmento | MuestraProductoReal | MuestraPrimerosDeSeleccion
)


@dataclass(frozen=True)
class ColumnaPrevia:
    nombre: str
    tipo: TipoSalida
    texto: str
    valor: Any
    nodos: tuple[NodoEvaluado, ...]
    cota: int | None
    sin_cota: MotivoSinCota | None
    usa_variante: bool
    problemas: tuple[Problema, ...]
    # El largo de `texto` en la unidad del contexto (`ContextoTexto.medida`): la misma con que se
    # calcula la cota y se comparan el umbral y el limite.
    largo: int


@dataclass(frozen=True)
class FilaPrevia:
    numero: int
    etiqueta: str | None
    segmento: str | None  # la clave que representa la fila; si no, la que calcula la definicion
    excluida: FilaExcluida | None
    columnas: tuple[ColumnaPrevia, ...]
    # El producto real que la fila representa, para que el editor lo fije como muestra: solo en
    # las muestras de producto real y de seleccion (None en las de ejemplo).
    pagare: str | None = None
    fecha_corte: date | None = None


@dataclass(frozen=True)
class Previsualizacion:
    """O `problemas` (la expresion o la definicion no compila y no hay filas) o `filas`."""

    problemas: tuple[ProblemaDeDefinicion, ...]
    filas: tuple[FilaPrevia, ...]
    limite_largo: int | None
    umbral_advertencia: int | None
    disponibles: int | None = None  # el total de la seleccion, si la muestra es una seleccion
    # La fecha de envio con la que se evaluo: solo si la muestra es de la cartera real (RF-55).
    fecha_envio: date | None = None


class PrevisualizacionTextoService:
    def __init__(
        self,
        contextos: RegistroContextos,
        cartera: ConsultaCarteraService | None = None,
        selecciones: SeleccionesService | None = None,
        hoy: Reloj = hoy_en_lima,
    ) -> None:
        self._contextos = contextos
        self._cartera = cartera
        self._selecciones = selecciones
        self._hoy = hoy

    # --- catalogo ---

    def contextos_disponibles(self) -> tuple[ContextoDisponible, ...]:
        return self._contextos.listado()

    def catalogo(self, contexto: str) -> CatalogoTexto:
        return CatalogoTexto(
            contexto=self._contextos.obtener(contexto),
            funciones=catalogo.catalogo_de_funciones(),
            familias=catalogo.familias(),
            patrones_fecha=catalogo.patrones_de_fecha(),
            marcas_fecha=catalogo.marcas_de_fecha(),
            limites=LIMITES,
        )

    # --- validacion ---

    def validar(self, contexto: str, expresion: Any) -> ValidacionTexto:
        ctx = self._contextos.obtener(contexto)
        try:
            leida = expresion_desde_dict(expresion)
            if not ctx.admite_funciones and (rechazadas := problemas_de_funciones(leida)):
                return ValidacionTexto(rechazadas, None, None, None, ())
            compilada = evaluador.compilar(leida, ctx.tipos, medida=ctx.medida)
        except ExpresionInvalida as error:
            return ValidacionTexto(error.problemas, None, None, None, ())
        return ValidacionTexto(
            (), compilada.tipo, compilada.cota, compilada.motivo_sin_cota, compilada.variables
        )

    # --- previsualizacion ---

    def previsualizar(
        self,
        contexto: str,
        muestra: Muestra,
        expresion: Any = None,
        definicion: Any = None,
        solo_segmento: tuple[str | None, ...] = (),
    ) -> Previsualizacion:
        """Una `expresion` o una `definicion` (la forma JSON de cada una), no las dos.

        Con una muestra de la cartera real, `FechaEnvioAnterior` si la fecha de envio es anterior
        a la de corte: se rechaza antes de leer la definicion o la cartera.

        `solo_segmento`, con una definicion por bloques, deja las filas que se arman con el bloque
        de ese segmento (None es el comun o el global); vacio es no pedir ninguno.
        """
        if (expresion is None) == (definicion is None):
            raise ValueError("Se pide la previsualizacion de una expresion o de una definicion")
        ctx = self._contextos.obtener(contexto)
        envio = self._envio(muestra)

        def sin_filas(problemas: tuple[ProblemaDeDefinicion, ...]) -> Previsualizacion:
            return Previsualizacion(
                problemas, (), ctx.limite_largo, ctx.umbral_advertencia, None, _fecha(envio)
            )

        try:
            if expresion is not None:
                leida = DefinicionLeida(
                    DefinicionCarga(
                        "",
                        (
                            CampoSalida(
                                COLUMNA_DE_UNA_EXPRESION,
                                "",
                                TipoSalida.TEXTO,
                                expresion=expresion_desde_dict(expresion),
                            ),
                        ),
                    ),
                    (0,),
                )
            else:
                leida = definicion_desde_dict(definicion, ctx.tabla_rangos, ctx.variable_dias)
        except ExpresionInvalida as error:
            return sin_filas(tuple(ProblemaDeDefinicion(p) for p in error.problemas))
        except DefinicionIlegible as error:
            return sin_filas(error.problemas)
        definicion_leida = leida.definicion
        problemas = diagnosticar_leida(leida, ctx.tipos)
        if not ctx.admite_funciones:
            problemas = (*_funciones_no_admitidas(leida), *problemas)
        if problemas:
            # Una expresion suelta no tiene columnas: sus problemas no llevan `columna`.
            if expresion is not None:
                problemas = tuple(replace(p, columna=None) for p in problemas)
            return sin_filas(problemas)

        constantes = {} if envio is None else envio.constantes(ctx.tipos)
        # El contexto manda la unidad del largo y lo que se le hace al texto (RF-MM-27): el editor
        # y la tabla del conector miden y muestran lo mismo.
        generador = GeneradorCargas(
            definicion_leida, ctx.tipos, constantes, medida=ctx.medida, salida=ctx.salida
        )
        admite = None
        if solo_segmento:

            def admite(fila: _Registro) -> bool:
                segmento, exclusion = generador.bloque_de(fila[1], 0)
                return exclusion is None and segmento in solo_segmento

        registros, disponibles = self._registros(ctx, definicion_leida, muestra, envio, admite)
        filas = tuple(
            self._fila(generador, ctx.medida, numero, representado, registro, producto)
            for numero, (representado, registro, producto) in enumerate(registros, 1)
        )
        return Previsualizacion(
            (), filas, ctx.limite_largo, ctx.umbral_advertencia, disponibles, _fecha(envio)
        )

    def _envio(self, muestra: Muestra) -> EnvioDeCarga | None:
        """La fecha de envio de una muestra de la cartera real; None en las de ejemplo."""
        if isinstance(muestra, (MuestraProductoReal, MuestraPrimerosDeSeleccion)):
            return EnvioDeCarga.de(muestra.fecha_corte, muestra.fecha_envio, self._hoy)
        return None

    @staticmethod
    def _fila(
        generador: GeneradorCargas,
        medida: Callable[[str], int],
        numero: int,
        representado: Representado | None,
        registro: Mapping[str, Any],
        producto: ProductoDeMuestra | None = None,
    ) -> FilaPrevia:
        detalle = generador.detallar_fila(registro, numero)
        etiqueta, clave = (None, None) if representado is None else representado
        pagare, fecha_corte = (None, None) if producto is None else producto
        return FilaPrevia(
            numero=numero,
            etiqueta=etiqueta,
            segmento=clave if clave is not None else detalle.segmento,
            excluida=detalle.exclusion,
            columnas=tuple(
                ColumnaPrevia(
                    nombre=celda.campo.nombre,
                    tipo=celda.campo.tipo,
                    texto=celda.texto,
                    valor=celda.valor,
                    nodos=celda.nodos,
                    cota=celda.cota,
                    sin_cota=celda.motivo_sin_cota,
                    usa_variante=celda.usa_variante,
                    problemas=celda.problemas,
                    largo=medida(celda.texto),
                )
                for celda in detalle.celdas
            ),
            pagare=pagare,
            fecha_corte=fecha_corte,
        )

    # --- muestras ---

    def _registros(
        self,
        contexto: ContextoTexto,
        definicion: DefinicionCarga,
        muestra: Muestra,
        envio: EnvioDeCarga | None,
        admite: Callable[[_Registro], bool] | None = None,
    ) -> tuple[list[_Registro], int | None]:
        """Los registros de la muestra y, si es una seleccion, cuantos productos tiene. Cada uno
        lleva, ademas, el producto real que representa (None en las muestras de ejemplo)."""

        def registro(producto: Mapping[str, Any]) -> dict[str, Any]:
            # Los dias de atraso se ajustan a la fecha de envio ANTES de que el contexto arme el
            # registro, para cualquier contexto que los declare (la cartera, el speech de MOWA MES).
            if envio is not None and DIAS_AJUSTADOS in contexto.tipos:
                producto = envio.ajustar(producto)
            return contexto.registro_de_producto(producto)

        disponibles = None
        if isinstance(muestra, MuestraProductoReal):
            producto = self._producto(muestra)
            origen = _origen(producto, muestra.fecha_corte, muestra.pagare)
            filas: Iterable[_Registro] = [(None, registro(producto), origen)]
        elif isinstance(muestra, MuestraPrimerosDeSeleccion):
            # Los de un segmento pueden estar mas alla de los primeros: se recorre toda la
            # seleccion, pagina a pagina, y se corta al completar la cantidad.
            cantidad = min(max(muestra.cantidad, 1), MAXIMO_MUESTRA)
            recorrido = self._recorrido(muestra, CANTIDAD_MAXIMA if admite else cantidad)
            disponibles = recorrido.disponibles
            filas = ((None, registro(p), _origen(p, muestra.fecha_corte)) for p in recorrido)
        elif isinstance(muestra, MuestraEjemplosPorSegmento):
            filas = [(r, reg, None) for r, reg in _ejemplos_por_segmento(contexto, definicion)]
        else:
            filas = [(None, dict(contexto.ejemplo), None)]
        if admite is not None:
            filas = filter(admite, filas)
        if isinstance(muestra, MuestraPrimerosDeSeleccion):
            filas = islice(filas, cantidad)  # no pide otra pagina despues del ultimo
        return list(filas), disponibles

    def _recorrido(self, muestra: MuestraPrimerosDeSeleccion, cantidad: int) -> SeleccionPaginada:
        """Los primeros productos de la seleccion, con el recorrido de la carga.

        `ConsultaInvalida` si un filtro o el orden no valen; `SeleccionNoEncontrada` si la
        guardada no existe; `SinVersionVigente` si la fecha no tiene sabana.
        """
        if self._cartera is None:
            raise RuntimeError("La previsualizacion con una seleccion necesita la cartera")
        filtros, orden = muestra.filtros, muestra.orden
        if muestra.seleccion_id is not None:
            if self._selecciones is None:
                raise RuntimeError("La previsualizacion con una seleccion guardada la necesita")
            datos = self._selecciones.obtener(muestra.seleccion_id).seleccion.datos
            filtros, orden = datos.filtros, datos.orden
        return SeleccionPaginada(
            self._cartera,
            muestra.fecha_corte,
            [expresiones.parsear_filtro(crudo, self._cartera.catalogo) for crudo in filtros],
            expresiones.parsear_orden(orden),
            cantidad,
        )

    def _producto(self, muestra: MuestraProductoReal) -> Mapping[str, Any]:
        if self._cartera is None:
            raise RuntimeError("La previsualizacion con un producto real necesita la cartera")
        pagina = self._cartera.consultar(
            muestra.fecha_corte, [Filtro("pagare", Operador.IGUAL, (muestra.pagare,))], None, 1
        )
        if not pagina.filas:
            raise ProductoNoEncontrado(muestra.fecha_corte, muestra.pagare)
        return pagina.filas[0]


def _funciones_no_admitidas(leida: DefinicionLeida) -> tuple[ProblemaDeDefinicion, ...]:
    """Las funciones de cada columna y variante de una definicion, para un contexto sin ellas."""
    encontrados: list[ProblemaDeDefinicion] = []
    for bloque, vista in zip(leida.definicion.bloques, leida.bloques, strict=True):
        encontrados += (
            replace(p, segmento=bloque.segmento, campo="expresion")
            for p in _funciones_no_admitidas(vista)
        )
    for indice, campo in enumerate(leida.definicion.campos):
        contenidos = [(campo.expresion, None)]
        contenidos += [(v.expresion, v.segmento) for v in campo.variantes]
        for expresion, segmento in contenidos:
            if expresion is not None:
                encontrados += (
                    ProblemaDeDefinicion(p, leida.posiciones[indice], segmento)
                    for p in problemas_de_funciones(expresion)
                )
    return tuple(encontrados)


def _fecha(envio: EnvioDeCarga | None) -> date | None:
    return None if envio is None else envio.fecha_envio


def _origen(
    producto: Mapping[str, Any], fecha_corte: date, pagare: str | None = None
) -> ProductoDeMuestra | None:
    """El pagare y la fecha de corte del producto real; None si el producto no trae pagare."""
    de_la_cartera = producto.get("pagare", pagare)
    return None if de_la_cartera is None else (str(de_la_cartera), fecha_corte)


def _dias_de_ejemplo(rango: RangoDias) -> int:
    """Un valor de dias que cae en el rango: su inicio, o su fin si no tiene inicio."""
    if rango.desde is not None:
        return rango.desde
    return rango.hasta if rango.hasta is not None else 0


def _ejemplos_por_segmento(
    contexto: ContextoTexto, definicion: DefinicionCarga
) -> list[tuple[Representado | None, dict[str, Any]]]:
    criterio = (
        definicion.segmentacion.criterio
        if definicion.segmentacion is not None
        else CriterioCalculado(contexto.tabla_rangos, contexto.variable_dias)
    )
    filas: list[tuple[Representado | None, dict[str, Any]]] = []
    if isinstance(criterio, CriterioCalculado):
        for rango in criterio.tabla:
            registro = dict(contexto.ejemplo)
            if contexto.tipos.get(criterio.variable_dias) is TipoValor.NUMERO:
                dias = _dias_de_ejemplo(rango)
                registro[criterio.variable_dias] = dias
                # Un ejemplo no tiene fecha de envio: los dias ajustados son los de la sabana, asi
                # que una columna que muestre `dias_atraso` ve los mismos dias que la segmentacion.
                if criterio.variable_dias == DIAS_AJUSTADOS and DIAS_ATRASO in contexto.tipos:
                    registro[DIAS_ATRASO] = dias
            filas.append(((rango.etiqueta, rango.clave), registro))
        return filas
    claves = dict.fromkeys(v.segmento for c in definicion.campos for v in c.variantes)
    claves.update(dict.fromkeys(b.segmento for b in definicion.bloques if b.segmento is not None))
    for clave in claves:
        registro = dict(contexto.ejemplo)
        registro[criterio.campo] = _valor_de_clave(clave, contexto.tipos.get(criterio.campo))
        filas.append(((clave, clave), registro))
    return filas


def _valor_de_clave(clave: str, tipo: TipoValor | None) -> Any:
    """El valor cuyo texto es la clave: el criterio por campo compara `str(valor)`."""
    if tipo is TipoValor.NUMERO and clave.lstrip("-").isdigit():
        return int(clave)
    return clave
