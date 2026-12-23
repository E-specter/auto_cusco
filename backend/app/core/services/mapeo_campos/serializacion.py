"""Forma JSON de una definicion de carga y su lectura estricta (seccion 8 del diseno, C-1 a C-10).

    {"nombre": "SMS",
     "proteger_formulas": true,
     "columnas": [
        {"nombre": "mensaje", "orden": 0, "expresion": {"nodos": [...]},
         "tipo": "texto", "formato_fecha": "dd/mm/aaaa", "formato_financiero": null,
         "valor_por_defecto": null,
         "variantes": [{"segmento": "1_a_8", "expresion": {"nodos": [...]}}]}],
     "segmentacion": {"criterio": {"tipo": "calculado", "variable_dias": null, "tabla": null},
                      "politica": "excluir"}}

Es la forma que guardan las definiciones (B4b) y que usa el constructor: columnas con `orden`
explicito, contenido solo como expresion (no hay `plantilla`) y el formato de fecha con marcas
legibles (`dd/mm/aaaa`), no con strftime. Todo lo que no es obligatorio puede faltar o ser `null`.
En un criterio calculado, una tabla o una variable de dias `null` se resuelven con las del contexto:
una definicion de MOWA MES no repite su tabla.

La columna se identifica por su posicion en la lista del pedido (`columna` de cada problema, desde
0); las columnas de la definicion salen ordenadas por `orden` y `DefinicionLeida.posiciones` dice
a que posicion del pedido corresponde cada una.

Al guardar (B4b) se admite ademas una `plantilla` (`[@campo]`) en lugar de la `expresion`, en la
columna y en cada variante: se convierte a expresion con la misma sintaxis de siempre y lo que se
guarda y se devuelve es siempre expresion (C-4). `definicion_a_dict` es la forma canonica que se
guarda: la lectura de su resultado da la misma definicion.

Como la expresion, la lectura no revienta con lo imposible: informa cada falla como un problema con
su columna, su variante y el campo (`ProblemaDeDefinicion`). Que las variables y funciones
existan, y los limites de tamano, los comprueba despues `diagnostico.diagnosticar`.

Por bloques (T-HI-B15), en lugar de `columnas` van `bloques`: `{"segmento", "speech", "columnas"}`,
cada uno con sus columnas. Aqui se rechazan las combinaciones de bloques que no tienen sentido; los
problemas de una columna de un bloque dicen su `segmento` y su posicion dentro de el. Un solo
bloque global sin speech se guarda como `columnas`, la forma de siempre.
"""

from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from typing import Any, NamedTuple

from app.core.entities.definiciones_columnas import LARGO_MAXIMO_ETIQUETA, MAXIMO_VARIANTES
from app.core.entities.mapeo import (
    BloqueCarga,
    CampoSalida,
    DefinicionCarga,
    FormatoFinanciero,
    TipoSalida,
    VarianteCampo,
)
from app.core.entities.segmentacion import (
    CriterioCalculado,
    CriterioCampo,
    PoliticaSinSegmento,
    RangoDias,
    Segmentacion,
)
from app.core.entities.texto_enriquecido import (
    CodigoTexto,
    Expresion,
    ExpresionInvalida,
    Problema,
)
from app.core.services.mapeo_campos.generador import limites_de_plantilla
from app.core.services.texto_enriquecido import sintaxis
from app.core.services.texto_enriquecido.funciones.fecha import validar_marcas
from app.core.services.texto_enriquecido.serializacion import (
    expresion_a_dict,
    expresion_desde_dict,
)


@dataclass(frozen=True)
class ProblemaDeDefinicion:
    """Un problema y donde esta.

    `columna` es la posicion de la columna en la lista del pedido (desde 0) y `segmento` la clave
    de la variante, o None si es del contenido por defecto. `campo` nombra el campo con el
    problema: de la columna (`nombre`, `orden`, `tipo`, `formato_fecha`...) o, sin columna, de la
    definicion (`definicion`, `nombre`, `columnas`, `segmentacion`, `proteger_formulas`).
    """

    problema: Problema
    columna: int | None = None
    segmento: str | None = None
    campo: str | None = None


class DefinicionLeida(NamedTuple):
    """La definicion con sus columnas ya ordenadas por `orden`.

    `posiciones[i]` es la posicion en el pedido de la columna `i` de la definicion y `ordenes[i]`
    su `orden` explicito.
    """

    definicion: DefinicionCarga
    posiciones: tuple[int, ...]
    ordenes: tuple[int, ...] = ()
    # La plataforma de destino (RF-72) que traia el pedido. NO es parte del contenido de una
    # version: se guarda con la definicion, al crearla, y `definicion_a_dict` no la escribe.
    plataforma: str | None = None
    # Por bloques (T-HI-B15): la vista de cada uno, en el orden de `definicion.bloques`, con sus
    # columnas, `posiciones` (dentro del bloque) y `ordenes`. Arriba van vacias.
    bloques: tuple["DefinicionLeida", ...] = ()


class DefinicionIlegible(Exception):
    """La definicion no tiene la forma JSON esperada. `problemas` dice donde esta cada falla."""

    def __init__(self, problemas: Sequence[ProblemaDeDefinicion]) -> None:
        super().__init__("; ".join(p.problema.detalle for p in problemas))
        self.problemas = tuple(problemas)


def definicion_desde_dict(
    dato: Any,
    tabla_por_defecto: Sequence[RangoDias],
    variable_dias_por_defecto: str,
    admitir_plantillas: bool = False,
) -> DefinicionLeida:
    """Lee la forma JSON. Si no la tiene, `DefinicionIlegible` con todos los problemas.

    Con `admitir_plantillas`, una `plantilla` ocupa el lugar de la `expresion` y se convierte.
    """
    problemas: list[ProblemaDeDefinicion] = []
    lector = _Lector(
        problemas, tuple(tabla_por_defecto), variable_dias_por_defecto, admitir_plantillas
    )
    leida = lector.definicion(dato)
    if problemas or leida is None:
        raise DefinicionIlegible(problemas)
    return leida


class _Lector:
    def __init__(
        self,
        problemas: list[ProblemaDeDefinicion],
        tabla: tuple[RangoDias, ...],
        variable_dias: str,
        admitir_plantillas: bool = False,
    ) -> None:
        self._problemas = problemas
        self._tabla = tabla
        self._variable_dias = variable_dias
        self._plantillas = admitir_plantillas

    def _falla(
        self,
        detalle: str,
        columna: int | None = None,
        segmento: str | None = None,
        campo: str | None = None,
        codigo: CodigoTexto = CodigoTexto.DEFINICION_INVALIDA,
        parametro: str | None = None,
    ) -> None:
        problema = Problema(codigo, detalle, parametro=parametro)
        self._problemas.append(ProblemaDeDefinicion(problema, columna, segmento, campo))

    def _claves(
        self,
        dato: Mapping[str, Any],
        permitidas: set[str],
        donde: str,
        columna: int | None = None,
        segmento: str | None = None,
        campo: str | None = None,
    ) -> None:
        sobran = set(dato) - permitidas
        if sobran:
            self._falla(f"{donde} no lleva {sorted(sobran)}", columna, segmento, campo)

    # --- definicion ---

    def definicion(self, dato: Any) -> DefinicionLeida | None:
        if not isinstance(dato, Mapping):
            self._falla(
                "Una definicion es un objeto con `nombre`, `columnas` y `segmentacion`",
                campo="definicion",
            )
            return None
        self._claves(
            dato,
            {"nombre", "columnas", "bloques", "segmentacion", "proteger_formulas", "plataforma"},
            "Una definicion",
            campo="definicion",
        )
        plataforma = dato.get("plataforma")
        if plataforma is not None and not (isinstance(plataforma, str) and plataforma.strip()):
            self._falla("`plataforma` es el texto de su clave", campo="plataforma")
            plataforma = None
        nombre = dato.get("nombre") or ""
        if not isinstance(nombre, str):
            self._falla("El `nombre` de la definicion es un texto", campo="nombre")
            nombre = ""
        proteger = dato.get("proteger_formulas")
        if proteger is None:
            proteger = True
        elif not isinstance(proteger, bool):
            self._falla("`proteger_formulas` es verdadero o falso", campo="proteger_formulas")
            proteger = True
        plataforma = plataforma.strip() if plataforma is not None else None
        crudos = dato.get("bloques")
        if crudos is None:
            campos, posiciones, ordenes = self._columnas(dato.get("columnas"))
            segmentacion = self._segmentacion(dato.get("segmentacion"))
            definicion = DefinicionCarga(nombre, campos, segmentacion, proteger)
            return DefinicionLeida(definicion, posiciones, ordenes, plataforma)
        if dato.get("columnas") not in (None, []):
            self._falla("Una definicion lleva `columnas` o `bloques`, no las dos", campo="bloques")
        segmentacion = self._segmentacion(dato.get("segmentacion"))
        pares = self._bloques(crudos, nombre, proteger)
        if pares and (segmentacion is None) == (dato.get("segmentacion") is None):
            self._combinacion([bloque.segmento for bloque, _ in pares], segmentacion)
        definicion = DefinicionCarga(
            nombre, (), segmentacion, proteger, tuple(bloque for bloque, _ in pares)
        )
        return DefinicionLeida(definicion, (), (), plataforma, tuple(vista for _, vista in pares))

    # --- bloques ---

    def _bloques(
        self, crudo: Any, nombre: str, proteger: bool
    ) -> list[tuple[BloqueCarga, DefinicionLeida]]:
        if not isinstance(crudo, list) or not crudo:
            self._falla("`bloques` es una lista con al menos un bloque", campo="bloques")
            return []
        if len(crudo) > MAXIMO_VARIANTES:
            self._falla(
                f"Una definicion admite hasta {MAXIMO_VARIANTES} bloques",
                campo="bloques",
                codigo=CodigoTexto.LIMITE_EXCEDIDO,
            )
            return []
        pares = []
        for numero, bloque in enumerate(crudo, start=1):
            if not isinstance(bloque, Mapping):
                self._falla(f"El bloque {numero} es un objeto", campo="bloques")
                continue
            segmento = bloque.get("segmento")
            if segmento is not None and not (isinstance(segmento, str) and segmento):
                self._falla(f"El `segmento` del bloque {numero} es un texto", campo="bloques")
                continue
            self._claves(
                bloque,
                {"segmento", "speech", "columnas"},
                "Un bloque",
                segmento=segmento,
                campo="bloques",
            )
            speech = bloque.get("speech")
            if speech is not None and not isinstance(speech, str):
                self._falla("`speech` es un texto", segmento=segmento, campo="speech")
                speech = None
            antes = len(self._problemas)
            campos, posiciones, ordenes = self._columnas(bloque.get("columnas"), en_bloque=True)
            # `campo` nunca es nulo en un bloque, y lo del contenido es siempre `expresion`
            self._problemas[antes:] = [
                replace(
                    p,
                    segmento=segmento,
                    campo="expresion" if p.campo in (None, "plantilla") else p.campo,
                )
                for p in self._problemas[antes:]
            ]
            speech = speech if speech and speech.strip() else None
            vista = DefinicionLeida(
                DefinicionCarga(nombre, campos, None, proteger), posiciones, ordenes
            )
            pares.append((BloqueCarga(segmento, campos, speech), vista))
        return pares

    def _combinacion(self, segmentos: list[str | None], segmentacion: Segmentacion | None) -> None:
        """Los segmentos de los bloques contra la segmentacion."""

        def falla(detalle: str, segmento: str | None = None) -> None:
            self._falla(detalle, segmento=segmento, campo="bloques")

        if segmentacion is None:
            if segmentos != [None]:
                falla("Sin segmentacion va un solo bloque, sin `segmento`")
            return
        for segmento in dict.fromkeys(s for i, s in enumerate(segmentos) if s in segmentos[:i]):
            cual = "el bloque comun" if segmento is None else f"el segmento {segmento!r}"
            falla(f"Se repite {cual}", segmento)
        criterio = segmentacion.criterio
        if isinstance(criterio, CriterioCalculado):
            claves = {rango.clave for rango in criterio.tabla}
            for segmento in segmentos:
                if segmento is not None and segmento not in claves:
                    falla(f"{segmento!r} no es un segmento de la tabla de rangos", segmento)
        elif all(segmento is None for segmento in segmentos):
            falla("La segmentacion por campo necesita al menos un bloque con `segmento`")
        if None in segmentos and segmentacion.politica is PoliticaSinSegmento.EXCLUIR:
            falla("Con la politica `excluir` no hay bloque comun")

    # --- columnas ---

    def _columnas(
        self, crudas: Any, en_bloque: bool = False
    ) -> tuple[tuple[CampoSalida, ...], tuple[int, ...], tuple[int, ...]]:
        """Las columnas de una lista, ordenadas por `orden`, con sus posiciones y sus ordenes."""
        columnas: list[tuple[int, int, CampoSalida]] = []  # (orden, posicion, columna)
        if not isinstance(crudas, list):
            self._falla("`columnas` es una lista de columnas", campo="columnas")
        else:
            nombres: set[str] = set()
            ordenes: set[int] = set()
            for posicion, cruda in enumerate(crudas):
                if en_bloque:
                    cruda = self._de_bloque(cruda, posicion)
                leida = self._columna(cruda, posicion, nombres, ordenes)
                if leida is not None:
                    columnas.append((leida[0], posicion, leida[1]))
        columnas.sort(key=lambda c: (c[0], c[1]))
        return (
            tuple(c[2] for c in columnas),
            tuple(c[1] for c in columnas),
            tuple(c[0] for c in columnas),
        )

    def _de_bloque(self, crudo: Any, indice: int) -> Any:
        """Una columna de un bloque no lleva `variantes` ni `origen`."""
        if not isinstance(crudo, Mapping):
            return crudo
        if crudo.get("variantes") not in (None, []):
            self._falla("Una columna de un bloque no lleva `variantes`", indice, campo="variantes")
        if crudo.get("origen") is not None:
            self._falla("`origen` no se admite en un bloque", indice, campo="origen")
        return {k: v for k, v in crudo.items() if k not in ("variantes", "origen")}

    def _columna(
        self, crudo: Any, indice: int, nombres: set[str], ordenes: set[int]
    ) -> tuple[int, CampoSalida] | None:
        if not isinstance(crudo, Mapping):
            self._falla(f"La columna {indice + 1} es un objeto", indice)
            return None
        antes = len(self._problemas)
        self._claves(
            crudo,
            {
                "nombre",
                "orden",
                "expresion",
                "tipo",
                "formato_fecha",
                "formato_financiero",
                "valor_por_defecto",
                "variantes",
                "celda_texto",
                "etiqueta",
                *(("plantilla",) if self._plantillas else ()),
            },
            "Una columna",
            indice,
        )
        nombre = self._nombre(crudo.get("nombre"), indice, nombres)
        orden = self._orden(crudo.get("orden"), indice, ordenes)
        por_defecto = self._texto(crudo, "valor_por_defecto", indice)
        patron_fecha = self._formato_fecha(crudo.get("formato_fecha"), indice)
        expresion = self._contenido(crudo, indice)
        tipo = self._tipo(crudo.get("tipo"), indice)
        financiero = self._financiero(crudo.get("formato_financiero"), indice)
        variantes = self._variantes(crudo.get("variantes"), indice)
        celda_texto = crudo.get("celda_texto", False)
        if celda_texto is None:
            celda_texto = False
        elif not isinstance(celda_texto, bool):
            self._falla("`celda_texto` es verdadero o falso", indice, campo="celda_texto")
        etiqueta = self._etiqueta(crudo.get("etiqueta"), indice)
        if len(self._problemas) > antes or nombre is None or orden is None:
            return None
        return orden, CampoSalida(
            nombre=nombre,
            plantilla="",
            tipo=tipo,
            patron_fecha=patron_fecha,
            formato_financiero=financiero,
            expresion=expresion,
            valor_por_defecto=por_defecto,
            variantes=variantes,
            celda_texto=celda_texto,
            etiqueta=etiqueta,
        )

    def _etiqueta(self, valor: Any, indice: int) -> str | None:
        """La etiqueta de la columna (RF-49): opcional, de 1 a 120 caracteres sin los extremos."""
        if valor is None:
            return None
        recortada = valor.strip() if isinstance(valor, str) else ""
        if not 1 <= len(recortada) <= LARGO_MAXIMO_ETIQUETA:
            self._falla(
                f"La `etiqueta` es un texto de 1 a {LARGO_MAXIMO_ETIQUETA} caracteres",
                indice,
                campo="etiqueta",
            )
            return None
        return recortada

    def _nombre(self, valor: Any, indice: int, vistos: set[str]) -> str | None:
        if not isinstance(valor, str) or not valor.strip():
            self._falla("La columna necesita un `nombre` con texto", indice, campo="nombre")
            return None
        if valor in vistos:
            self._falla(f"El nombre {valor!r} esta repetido", indice, campo="nombre")
            return None
        vistos.add(valor)
        return valor

    def _orden(self, valor: Any, indice: int, vistos: set[int]) -> int | None:
        if isinstance(valor, bool) or not isinstance(valor, int) or valor < 0:
            self._falla("El `orden` es un entero desde 0", indice, campo="orden")
            return None
        if valor in vistos:
            self._falla(f"El orden {valor} esta repetido", indice, campo="orden")
            return None
        vistos.add(valor)
        return valor

    def _texto(
        self, crudo: Mapping[str, Any], clave: str, columna: int, segmento: str | None = None
    ) -> str | None:
        valor = crudo.get(clave)
        if valor is None:
            return None
        if not isinstance(valor, str):
            self._falla(f"`{clave}` es un texto", columna, segmento, clave)
            return None
        return valor

    def _formato_fecha(self, valor: Any, columna: int) -> str | None:
        """Un patron de marcas: sin ninguna marca valida no es un formato, es un texto fijo."""
        if valor is None or (isinstance(valor, str) and not valor.strip()):
            return None
        if not isinstance(valor, str):
            self._falla("`formato_fecha` es un texto", columna, campo="formato_fecha")
            return None
        try:
            validar_marcas(valor)
        except ValueError as error:
            self._falla(
                f"El formato de fecha {valor!r} {error}",
                columna,
                campo="formato_fecha",
                codigo=CodigoTexto.PARAMETRO_INVALIDO,
                parametro="formato_fecha",
            )
            return None
        return valor

    def _contenido(
        self, crudo: Mapping[str, Any], columna: int, segmento: str | None = None
    ) -> Expresion | None:
        """El contenido: la `expresion`, o la `plantilla` convertida si se admiten."""
        plantilla = crudo.get("plantilla") if self._plantillas else None
        if plantilla is None:
            return self._expresion(crudo.get("expresion"), columna, segmento, requerida=True)
        if crudo.get("expresion") is not None:
            self._falla("Trae `plantilla` y `expresion` a la vez", columna, segmento, "plantilla")
            return None
        if not isinstance(plantilla, str):
            self._falla("`plantilla` es un texto", columna, segmento, "plantilla")
            return None
        try:
            return sintaxis.leer(plantilla, limites_de_plantilla(plantilla))
        except ExpresionInvalida as error:
            self._problemas.extend(
                ProblemaDeDefinicion(problema, columna, segmento, "plantilla")
                for problema in error.problemas
            )
            return None

    def _expresion(
        self, crudo: Any, columna: int, segmento: str | None = None, requerida: bool = False
    ) -> Expresion | None:
        if crudo is None:
            if requerida:
                self._falla("Falta la `expresion`", columna, segmento, "expresion")
            return None
        try:
            return expresion_desde_dict(crudo)
        except ExpresionInvalida as error:
            self._problemas.extend(
                ProblemaDeDefinicion(problema, columna, segmento) for problema in error.problemas
            )
            return None

    def _tipo(self, crudo: Any, columna: int) -> TipoSalida:
        if crudo is None:
            return TipoSalida.TEXTO
        try:
            return TipoSalida(crudo)
        except ValueError:
            admitidos = ", ".join(t.value for t in TipoSalida)
            self._falla(
                f"El `tipo` {crudo!r} no existe: es uno de {admitidos}", columna, campo="tipo"
            )
            return TipoSalida.TEXTO

    def _financiero(self, crudo: Any, columna: int) -> FormatoFinanciero:
        campo = "formato_financiero"
        if crudo is None:
            return FormatoFinanciero()
        if not isinstance(crudo, Mapping):
            self._falla("`formato_financiero` es un objeto", columna, campo=campo)
            return FormatoFinanciero()
        self._claves(
            crudo,
            {"separador_miles", "separador_decimal", "decimales"},
            "`formato_financiero`",
            columna,
            campo=campo,
        )
        base = FormatoFinanciero()
        miles = crudo.get("separador_miles", base.separador_miles)
        decimal = crudo.get("separador_decimal", base.separador_decimal)
        decimales = crudo.get("decimales", base.decimales)
        if not isinstance(miles, str) or len(miles) > 1:
            self._falla(
                "`separador_miles` es un texto de a lo mas un caracter", columna, campo=campo
            )
            miles = base.separador_miles
        if not isinstance(decimal, str) or len(decimal) != 1:
            self._falla("`separador_decimal` es un texto de un caracter", columna, campo=campo)
            decimal = base.separador_decimal
        if isinstance(decimales, bool) or not isinstance(decimales, int) or not 0 <= decimales <= 6:
            self._falla("`decimales` es un entero entre 0 y 6", columna, campo=campo)
            decimales = base.decimales
        return FormatoFinanciero(miles, decimal, decimales)

    def _variantes(self, crudo: Any, columna: int) -> tuple[VarianteCampo, ...]:
        if crudo is None:
            return ()
        if not isinstance(crudo, list):
            self._falla("`variantes` es una lista", columna, campo="variantes")
            return ()
        variantes: list[VarianteCampo] = []
        for posicion, cruda in enumerate(crudo, start=1):
            if not isinstance(cruda, Mapping):
                self._falla(f"La variante {posicion} es un objeto", columna, campo="variantes")
                continue
            segmento = cruda.get("segmento")
            if not isinstance(segmento, str) or not segmento:
                self._falla(
                    f"La variante {posicion} necesita un `segmento` de texto",
                    columna,
                    campo="variantes",
                )
                continue
            self._claves(
                cruda,
                {"segmento", "expresion", *(("plantilla",) if self._plantillas else ())},
                "Una variante",
                columna,
                segmento,
            )
            expresion = self._contenido(cruda, columna, segmento)
            variantes.append(VarianteCampo(segmento, None, expresion))
        return tuple(variantes)

    # --- segmentacion ---

    def _segmentacion(self, crudo: Any) -> Segmentacion | None:
        if crudo is None:
            return None
        if not isinstance(crudo, Mapping):
            self._falla(
                "`segmentacion` es un objeto con `criterio` y `politica`", campo="segmentacion"
            )
            return None
        self._claves(crudo, {"criterio", "politica"}, "La segmentacion", campo="segmentacion")
        criterio = self._criterio(crudo.get("criterio"))
        politica = PoliticaSinSegmento.EXCLUIR
        if crudo.get("politica") is not None:
            try:
                politica = PoliticaSinSegmento(crudo["politica"])
            except ValueError:
                admitidas = ", ".join(p.value for p in PoliticaSinSegmento)
                self._falla(
                    f"La `politica` {crudo['politica']!r} no existe: es {admitidas}",
                    campo="segmentacion",
                )
        if criterio is None:
            return None
        return Segmentacion(criterio, politica)

    def _criterio(self, crudo: Any) -> CriterioCalculado | CriterioCampo | None:
        if crudo is None:
            return CriterioCalculado(self._tabla, self._variable_dias)
        if not isinstance(crudo, Mapping):
            self._falla("`criterio` es un objeto con su `tipo`", campo="segmentacion")
            return None
        tipo = crudo.get("tipo")
        if tipo == "campo":
            self._claves(crudo, {"tipo", "campo"}, "Un criterio por campo", campo="segmentacion")
            campo = crudo.get("campo")
            if not isinstance(campo, str) or not campo.strip():
                self._falla(
                    "El criterio por campo necesita el nombre del `campo`", campo="segmentacion"
                )
                return None
            return CriterioCampo(campo)
        if tipo == "calculado":
            self._claves(
                crudo,
                {"tipo", "variable_dias", "tabla"},
                "Un criterio calculado",
                campo="segmentacion",
            )
            variable = crudo.get("variable_dias")
            if variable is not None and not isinstance(variable, str):
                self._falla("`variable_dias` es un texto", campo="segmentacion")
                return None
            tabla = self._tabla if crudo.get("tabla") is None else self._rangos(crudo["tabla"])
            if tabla is None:
                return None
            return CriterioCalculado(tabla, variable or self._variable_dias)
        self._falla(
            f"El tipo de criterio {tipo!r} no existe: es `calculado` o `campo`",
            campo="segmentacion",
        )
        return None

    def _rangos(self, crudo: Any) -> tuple[RangoDias, ...] | None:
        if not isinstance(crudo, list):
            self._falla("`tabla` es una lista de rangos", campo="segmentacion")
            return None
        rangos: list[RangoDias] = []
        for posicion, cruda in enumerate(crudo, start=1):
            rango = self._rango(cruda, posicion)
            if rango is not None:
                rangos.append(rango)
        return tuple(rangos) if len(rangos) == len(crudo) else None

    def _rango(self, crudo: Any, posicion: int) -> RangoDias | None:
        if not isinstance(crudo, Mapping):
            self._falla(f"El rango {posicion} es un objeto", campo="segmentacion")
            return None
        self._claves(
            crudo, {"clave", "etiqueta", "desde", "hasta"}, "Un rango", campo="segmentacion"
        )
        clave, etiqueta = crudo.get("clave"), crudo.get("etiqueta")
        desde, hasta = crudo.get("desde"), crudo.get("hasta")
        if not isinstance(clave, str) or not isinstance(etiqueta, str):
            self._falla(
                f"El rango {posicion} necesita `clave` y `etiqueta` de texto", campo="segmentacion"
            )
            return None
        for limite in (desde, hasta):
            if limite is not None and (isinstance(limite, bool) or not isinstance(limite, int)):
                self._falla(
                    f"`desde` y `hasta` del rango {clave!r} son enteros o nulos",
                    campo="segmentacion",
                )
                return None
        return RangoDias(clave, etiqueta, desde, hasta)


# --- Forma canonica -------------------------------------------------------------------------------


def definicion_a_dict(leida: DefinicionLeida, con_nombre: bool = True) -> dict[str, Any]:
    """La forma JSON canonica, con la tabla de rangos y la variable de dias resueltas.

    Es la que se guarda: una definicion guardada no cambia si cambia la tabla por defecto. Las
    columnas salen ordenadas por `orden`. `con_nombre=False` la deja sin `nombre`, que en una
    definicion guardada es de la definicion y no de cada version.
    """
    definicion = leida.definicion
    dato: dict[str, Any] = {} if not con_nombre else {"nombre": definicion.nombre}
    dato["proteger_formulas"] = definicion.proteger_formulas
    dato["columnas"] = _columnas_a_dict(forma_plana(leida))
    dato["segmentacion"] = _segmentacion_a_dict(definicion.segmentacion)
    if definicion.guarda_bloques:  # la clave solo viaja si hay bloques
        dato["bloques"] = [
            {
                "segmento": bloque.segmento,
                "speech": bloque.speech,
                "columnas": _columnas_a_dict(vista),
            }
            for bloque, vista in zip(definicion.bloques, leida.bloques, strict=True)
        ]
    return dato


def forma_plana(leida: DefinicionLeida) -> DefinicionLeida:
    """La que tiene las `columnas` que se guardan: el unico bloque global sin speech, o ella."""
    if leida.bloques and not leida.definicion.guarda_bloques:
        return leida.bloques[0]
    return leida


def _columnas_a_dict(leida: DefinicionLeida) -> list[dict[str, Any]]:
    return [
        _columna_a_dict(campo, orden)
        for campo, orden in zip(leida.definicion.campos, leida.ordenes, strict=True)
    ]


def _columna_a_dict(campo: CampoSalida, orden: int) -> dict[str, Any]:
    formato = campo.formato_financiero
    dato = {
        "nombre": campo.nombre,
        "orden": orden,
        "expresion": expresion_a_dict(campo.expresion or Expresion()),
        "tipo": campo.tipo.value,
        "formato_fecha": campo.patron_fecha,
        "formato_financiero": {
            "separador_miles": formato.separador_miles,
            "separador_decimal": formato.separador_decimal,
            "decimales": formato.decimales,
        },
        "valor_por_defecto": campo.valor_por_defecto,
        "variantes": [
            {
                "segmento": variante.segmento,
                "expresion": expresion_a_dict(variante.expresion or Expresion()),
            }
            for variante in campo.variantes
        ],
    }
    if campo.celda_texto:  # solo si es verdadero: el JSON canonico de lo ya guardado no cambia
        dato["celda_texto"] = True
    if campo.etiqueta:  # solo si esta: una version guardada sin etiqueta se lee y se guarda igual
        dato["etiqueta"] = campo.etiqueta
    return dato


def _segmentacion_a_dict(segmentacion: Segmentacion | None) -> dict[str, Any] | None:
    if segmentacion is None:
        return None
    criterio = segmentacion.criterio
    if isinstance(criterio, CriterioCampo):
        dato_criterio: dict[str, Any] = {"tipo": "campo", "campo": criterio.campo}
    else:
        dato_criterio = {
            "tipo": "calculado",
            "variable_dias": criterio.variable_dias,
            "tabla": [
                {"clave": r.clave, "etiqueta": r.etiqueta, "desde": r.desde, "hasta": r.hasta}
                for r in criterio.tabla
            ],
        }
    return {"criterio": dato_criterio, "politica": segmentacion.politica.value}
