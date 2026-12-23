"""Caso de uso: guardar, versionar y cargar definiciones de columnas (RF-51, RF-46).

Al guardar, la definicion se lee con el mismo lector estricto que usa la previsualizacion y se
valida contra el contexto `cartera` (las definiciones guardadas alimentan `/archivos-carga`): que
las variables y funciones existan, los tipos, los limites de tamano. Todos los problemas se
informan juntos, cada uno con su columna, su variante y su campo (C-2). Lo que se guarda es la
forma canonica, con expresiones (una `plantilla` que llega se convierte) y con la tabla de rangos
resuelta.

Ninguna version se modifica: un cambio es una version nueva (la vigente es la ultima). Renombrar
una definicion (RF-56) cambia solo su nombre: no crea ni toca ninguna version.

La plataforma de destino (RF-72) se fija al crear y ninguna otra operacion la cambia: ni una version
nueva ni renombrar. Al crear, una plataforma que no esta registrada es un problema (400); al guardar
una version, la definicion se valida contra las reglas de SU plataforma. Lo guardado cuya plataforma
ya no esta registrada se sigue leyendo y generando tal cual, con un problema en la vista.

Por bloques (T-HI-B15), `revisar` dice sin guardar lo que fallaria, lo que conviene mirar y que
segmentos comparten archivo, y `cargar` deja en cada bloque las columnas que salen.
"""

from collections.abc import Mapping
from dataclasses import dataclass, replace
from typing import Any

from app.core.entities.contexto_texto import ContextoTexto
from app.core.entities.definiciones_columnas import (
    LARGO_MAXIMO_NOMBRE,
    MAXIMO_COLUMNAS,
    MAXIMO_VARIANTES,
    DefinicionGuardada,
    DefinicionNoEncontrada,
    ResumenDefinicion,
    VersionDefinicion,
    VersionNoEncontrada,
)
from app.core.entities.mapeo import DefinicionCarga
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.plataformas import CambioDeVersion, ReglasPlataforma, RevisarCambio
from app.core.entities.texto_enriquecido import CodigoTexto, Problema
from app.core.ports.repositorio_definiciones_port import RepositorioDefinicionesPort
from app.core.services.definiciones_columnas.plataformas import (
    CAMPO as CAMPO_PLATAFORMA,
)
from app.core.services.definiciones_columnas.plataformas import (
    RegistroPlataformas,
    avisos_de_plataforma,
    problema_de_plataforma_desconocida,
    problemas_contra_plataforma,
    problemas_de_speech_sin_plataforma,
)
from app.core.services.mapeo_campos.bloques import (
    ArchivoDeDefinicion,
    archivos_de,
    columnas_que_salen,
)
from app.core.services.mapeo_campos.diagnostico import diagnosticar_leida
from app.core.services.mapeo_campos.serializacion import (
    DefinicionIlegible,
    DefinicionLeida,
    ProblemaDeDefinicion,
    definicion_a_dict,
    definicion_desde_dict,
    forma_plana,
)
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados


class DefinicionInvalida(Exception):
    """La definicion no se puede guardar. `problemas` dice donde esta cada falla."""

    def __init__(self, problemas: tuple[ProblemaDeDefinicion, ...]) -> None:
        resumen = "; ".join(p.problema.detalle for p in problemas)
        super().__init__(f"La definicion no se puede guardar. {resumen}")
        self.problemas = problemas


@dataclass(frozen=True)
class VistaDefinicion:
    """La definicion y la version que se pidio (la vigente si no se pidio una)."""

    definicion: DefinicionGuardada
    version: VersionDefinicion
    # Los problemas de la version contra las reglas de su plataforma (RF-72); vacio si cumple, si
    # no tiene plataforma o si se acaba de guardar (guardar exige que no haya ninguno).
    problemas: tuple[ProblemaDeDefinicion, ...] = ()


@dataclass(frozen=True)
class DefinicionCargada:
    """Lista para generar una carga: la definicion de columnas y de que version salio."""

    id: int
    numero: int
    nombre: str
    definicion: DefinicionCarga


@dataclass(frozen=True)
class RevisionDefinicion:
    """Lo que la pantalla puede saber de una definicion sin guardarla (T-HI-B15)."""

    problemas: tuple[ProblemaDeDefinicion, ...]  # los que daria guardar, salvo los del nombre
    avisos: tuple[ProblemaDeDefinicion, ...] = ()
    archivos: tuple[ArchivoDeDefinicion, ...] = ()


class DefinicionesColumnasService:
    def __init__(
        self,
        repositorio: RepositorioDefinicionesPort,
        contexto: ContextoTexto,
        plataformas: RegistroPlataformas | None = None,
        contextos_guardados: RegistroContextosGuardados | None = None,
    ) -> None:
        self._repositorio = repositorio
        self._contexto = contexto
        self._plataformas = plataformas if plataformas is not None else RegistroPlataformas()
        # Validan el speech de las plataformas que lo llevan
        self._contextos = contextos_guardados or RegistroContextosGuardados()

    # --- consulta ---

    def listar(self) -> list[ResumenDefinicion]:
        return self._repositorio.listar()

    def obtener(self, definicion_id: int, numero: int | None = None) -> VistaDefinicion:
        guardada = self._guardada(definicion_id)
        version = self._version(guardada, numero)
        return VistaDefinicion(guardada, version, self._problemas_de_plataforma(guardada, version))

    def cargar(self, definicion_id: int, numero: int | None = None) -> DefinicionCargada:
        """La definicion lista para `GeneradorCargas`: la version pedida o la vigente, y de cada
        bloque con speech solo las columnas que salen."""
        guardada = self._guardada(definicion_id)
        version = self._version(guardada, numero)
        leida = definicion_desde_dict(
            {**version.contenido, "nombre": guardada.nombre},
            self._contexto.tabla_rangos,
            self._contexto.variable_dias,
        )
        definicion = columnas_que_salen(leida.definicion, self._reglas(guardada.plataforma))
        return DefinicionCargada(guardada.id, version.numero, guardada.nombre, definicion)

    def revisar(self, dato: Any) -> RevisionDefinicion:
        """Lo que daria crear `dato`, sin escribir nada. El nombre no se revisa."""
        try:
            leida = self._leer(dato)
        except DefinicionIlegible as error:
            return RevisionDefinicion(
                tuple(p for p in error.problemas if (p.columna, p.campo) != (None, "nombre"))
            )
        problemas = self._problemas_de_contenido(leida, leida.plataforma)
        reglas = self._reglas(leida.plataforma)
        return RevisionDefinicion(
            tuple(problemas),
            () if reglas is None else tuple(avisos_de_plataforma(leida, reglas)),
            archivos_de(columnas_que_salen(leida.definicion, reglas)),
        )

    # --- escritura ---

    def crear(self, dato: Any) -> VistaDefinicion:
        """Guarda una definicion nueva (version 1)."""
        nombre, leida = self._validar(dato, None, None)
        guardada = self._repositorio.crear(nombre, self._contenido(leida), leida.plataforma)
        return VistaDefinicion(guardada, guardada.vigente)

    def agregar_version(
        self, definicion_id: int, dato: Any, version_base: int | None = None
    ) -> VistaDefinicion:
        """Guarda la definicion como una version nueva, que pasa a ser la vigente.

        Con `version_base`, solo guarda si sigue siendo la vigente; si no, lanza
        `VersionVigenteCambio` sin escribir nada (la comparacion la hace el repositorio, bajo el
        bloqueo de la definicion).

        Cada columna del pedido puede traer `origen` (T-HI-B10): su indice desde 0 en la version
        base, o ninguno si es nueva. No se guarda: se comprueba bajo el bloqueo contra la version
        base (rango y repetidos) y se le pasa al revisor de la plataforma de la definicion, si lo
        hay, que puede vetar el cambio. Orden: el contenido, la version base, los origenes y la
        revision; el primero que falla corta, y ningun fallo escribe.
        """
        existente = self._guardada(definicion_id)
        dato, origenes = _sin_origenes(dato)
        _, leida = self._validar(dato, existente.nombre, existente.plataforma)
        contenido = self._contenido(leida)
        revisor = self._plataformas.revisor(existente.plataforma or "")
        # shortcut: lo que no necesita comprobar bajo el bloqueo se llama como antes (sin esos
        # argumentos), porque los dobles de whatsmkt aun no aceptan el tercero ni el cuarto.
        extra: dict[str, Any] = {}
        if version_base is not None:
            extra["version_base"] = version_base
        if revisor is not None or any(o is not None for o in origenes):

            def bajo_bloqueo(base: VersionDefinicion) -> None:
                problemas = _problemas_de_origen(origenes, len(base.contenido.get("columnas", ())))
                if not problemas and revisor is not None:
                    problemas = _problemas_del_revisor(
                        revisor, definicion_id, base, contenido, forma_plana(leida), origenes
                    )
                if problemas:
                    raise DefinicionInvalida(tuple(problemas))

            extra["bajo_bloqueo"] = bajo_bloqueo
        version = self._repositorio.agregar_version(definicion_id, contenido, **extra)
        if version is None:
            raise DefinicionNoEncontrada(definicion_id)
        return VistaDefinicion(self._guardada(definicion_id), version)

    def validar_version(self, definicion: DefinicionGuardada, dato: Any) -> None:
        """Valida `dato` como version nueva de `definicion`, sin escribir. `DefinicionInvalida`."""
        self._validar(dato, definicion.nombre, definicion.plataforma)

    def renombrar(self, definicion_id: int, nombre: Any) -> DefinicionGuardada:
        """Cambia el nombre de la definicion (RF-56), sin version nueva.

        El nombre sigue las reglas de siempre: entre 1 y `LARGO_MAXIMO_NOMBRE` caracteres, sin los
        espacios de los extremos, unico sin distinguir mayusculas ni espacios. Dejar el mismo
        nombre no es un error ni cambia nada (tampoco `actualizado_en`: no hubo cambio); cambiar
        solo las mayusculas si es un cambio y lo guarda.
        """
        actual = self._guardada(definicion_id)
        limpio = nombre.strip() if isinstance(nombre, str) else ""
        if not 1 <= len(limpio) <= LARGO_MAXIMO_NOMBRE:
            raise DefinicionInvalida(
                (
                    _problema(
                        CodigoTexto.DEFINICION_INVALIDA,
                        f"El nombre debe tener entre 1 y {LARGO_MAXIMO_NOMBRE} caracteres",
                        campo="nombre",
                    ),
                )
            )
        if limpio == actual.nombre:
            return actual
        renombrada = self._repositorio.renombrar(definicion_id, limpio)
        if renombrada is None:
            raise DefinicionNoEncontrada(definicion_id)
        return renombrada

    def marcar_usada(self, definicion_id: int, numero: int) -> None:
        """Marca la version como usada en una carga (la primera vez; despues no cambia)."""
        if not self._repositorio.marcar_version_usada(definicion_id, numero):
            raise VersionNoEncontrada(definicion_id, numero)

    # --- internos ---

    def _guardada(self, definicion_id: int) -> DefinicionGuardada:
        guardada = self._repositorio.obtener(definicion_id)
        if guardada is None:
            raise DefinicionNoEncontrada(definicion_id)
        return guardada

    @staticmethod
    def _version(guardada: DefinicionGuardada, numero: int | None) -> VersionDefinicion:
        version = guardada.version(numero)
        if version is None:
            raise VersionNoEncontrada(guardada.id, numero)  # type: ignore[arg-type]
        return version

    def _problemas_de_plataforma(
        self, guardada: DefinicionGuardada, version: VersionDefinicion
    ) -> tuple[ProblemaDeDefinicion, ...]:
        """La version contra las reglas de la plataforma de la definicion (RF-72)."""
        if guardada.plataforma is None:
            return ()
        if guardada.plataforma not in self._plataformas:
            return (problema_de_plataforma_desconocida(guardada.plataforma),)
        try:
            leida = definicion_desde_dict(
                {**version.contenido, "nombre": guardada.nombre},
                self._contexto.tabla_rangos,
                self._contexto.variable_dias,
            )
        except DefinicionIlegible:
            return ()  # lo ilegible lo informa quien lo lee; aqui solo la plataforma
        reglas = self._plataformas.obtener(guardada.plataforma)
        return tuple(problemas_contra_plataforma(leida, reglas, self._contextos))

    def _reglas(self, clave: str | None) -> ReglasPlataforma | None:
        if clave is None or clave not in self._plataformas:
            return None
        return self._plataformas.obtener(clave)

    def _leer(self, dato: Any) -> DefinicionLeida:
        return definicion_desde_dict(
            dato,
            self._contexto.tabla_rangos,
            self._contexto.variable_dias,
            admitir_plantillas=True,
        )

    @staticmethod
    def _contenido(leida: DefinicionLeida) -> Mapping[str, Any]:
        return definicion_a_dict(leida, con_nombre=False)

    def _validar(
        self, dato: Any, nombre_existente: str | None, plataforma_existente: str | None
    ) -> tuple[str, DefinicionLeida]:
        """El nombre y la definicion leida, o `DefinicionInvalida` con todos los problemas.

        `plataforma_existente` es la de la definicion a la que va una version nueva; para una
        definicion nueva, la plataforma es la que traiga el pedido (RF-72).
        """
        problemas: list[ProblemaDeDefinicion] = list(_problemas_de_nombre(dato, nombre_existente))
        try:
            leida = self._leer(dato)
        except DefinicionIlegible as error:
            raise DefinicionInvalida((*problemas, *error.problemas)) from error
        clave, cambia = leida.plataforma, False
        if nombre_existente is not None:
            clave = plataforma_existente
            cambia = leida.plataforma not in (None, plataforma_existente)
        problemas += self._problemas_de_contenido(leida, clave, cambia)
        if problemas:
            raise DefinicionInvalida(tuple(problemas))
        nombre = nombre_existente if nombre_existente is not None else dato["nombre"].strip()
        return nombre, leida

    def _problemas_de_contenido(
        self, leida: DefinicionLeida, clave: str | None, cambia_plataforma: bool = False
    ) -> list[ProblemaDeDefinicion]:
        """Todo lo de la definicion menos su nombre, contra la plataforma `clave`."""
        problemas = _problemas_de_limites(leida)
        problemas += diagnosticar_leida(leida, self._contexto.tipos)
        if cambia_plataforma:
            problemas.append(
                _problema(
                    CodigoTexto.DEFINICION_INVALIDA,
                    "La plataforma de una definicion no cambia con una version nueva",
                    campo=CAMPO_PLATAFORMA,
                )
            )
        if clave is None:
            problemas += problemas_de_speech_sin_plataforma(leida)
        elif clave not in self._plataformas:
            problemas.append(problema_de_plataforma_desconocida(clave))
        else:
            reglas = self._plataformas.obtener(clave)
            problemas += problemas_contra_plataforma(leida, reglas, self._contextos)
        return problemas


def _problema(
    codigo: CodigoTexto, detalle: str, columna: int | None = None, campo: str | None = None
) -> ProblemaDeDefinicion:
    return ProblemaDeDefinicion(Problema(codigo, detalle), columna, None, campo)


def _sin_origenes(dato: Any) -> tuple[Any, list[Any]]:
    """El pedido sin el `origen` de cada columna, y esos origenes por posicion (`None` si no hay).

    Lo que no tiene la forma esperada se deja como esta: el lector estricto lo informa.
    """
    columnas = dato.get("columnas") if isinstance(dato, Mapping) else None
    if not isinstance(columnas, list):
        return dato, []
    origenes = [c.get("origen") if isinstance(c, Mapping) else None for c in columnas]
    limpias = [
        {k: v for k, v in c.items() if k != "origen"} if isinstance(c, Mapping) else c
        for c in columnas
    ]
    return {**dato, "columnas": limpias}, origenes


def _problemas_de_origen(origenes: list[Any], total: int) -> list[ProblemaDeDefinicion]:
    """Un `origen` debe ser un indice de la base (de 0 a `total` - 1) y no repetirse."""
    problemas: list[ProblemaDeDefinicion] = []
    vistos: set[int] = set()
    for columna, origen in enumerate(origenes):
        if origen is None:
            continue
        valido = isinstance(origen, int) and not isinstance(origen, bool) and 0 <= origen < total
        if not valido:
            detalle = f"El origen debe ser una columna de la version base, de 0 a {total - 1}"
        elif origen in vistos:
            detalle = f"Dos columnas no pueden tener el mismo origen ({origen})"
        else:
            vistos.add(origen)
            continue
        problemas.append(_problema(CodigoTexto.DEFINICION_INVALIDA, detalle, columna, "origen"))
    return problemas


def _problemas_del_revisor(
    revisor: RevisarCambio,
    definicion_id: int,
    base: VersionDefinicion,
    contenido: Mapping[str, Any],
    leida: DefinicionLeida,
    origenes: list[Any],
) -> list[ProblemaDeDefinicion]:
    """Lo que la plataforma veta, como `regla_de_la_plataforma`, con la columna del pedido."""
    posiciones = leida.posiciones  # la columna `i` de `contenido` es la `posiciones[i]` del pedido
    cambio = CambioDeVersion(
        definicion_id,
        base.numero,
        base.contenido,
        contenido,
        # un bloque global sin speech llega sin `origen`: todas sus columnas son nuevas
        tuple(origenes[p] if origenes else None for p in posiciones),
    )
    return [
        ProblemaDeDefinicion(
            Problema(
                CodigoTexto.REGLA_DE_LA_PLATAFORMA,
                p.detalle,
                codigo_contexto=p.codigo_contexto,
                parametros=p.parametros,
            ),
            # un indice fuera de `nuevo["columnas"]` (negativo o mayor) es de toda la definicion
            posiciones[p.columna]
            if p.columna is not None and 0 <= p.columna < len(posiciones)
            else None,
        )
        for p in revisor(cambio)
    ]


def _problemas_de_nombre(dato: Any, existente: str | None) -> list[ProblemaDeDefinicion]:
    """El nombre de una definicion nueva es obligatorio; el de una version nueva no cambia."""
    nombre = dato.get("nombre") if isinstance(dato, Mapping) else None
    if existente is not None:
        if isinstance(nombre, str) and nombre.strip():
            if normalizar_nombre(nombre) != normalizar_nombre(existente):
                return [
                    _problema(
                        CodigoTexto.DEFINICION_INVALIDA,
                        "El nombre de una definicion no cambia con una version nueva",
                        campo="nombre",
                    )
                ]
        return []
    # Un nombre que no es texto lo informa el lector; aqui, el que falta o no cabe.
    if nombre is None or (
        isinstance(nombre, str) and not 1 <= len(nombre.strip()) <= LARGO_MAXIMO_NOMBRE
    ):
        return [
            _problema(
                CodigoTexto.DEFINICION_INVALIDA,
                f"El nombre debe tener entre 1 y {LARGO_MAXIMO_NOMBRE} caracteres",
                campo="nombre",
            )
        ]
    return []


def _problemas_de_limites(leida: DefinicionLeida) -> list[ProblemaDeDefinicion]:
    """Los topes, por bloque si los hay. Un bloque vacio lo informa el diagnostico."""
    if leida.bloques:
        return [
            replace(p, segmento=bloque.segmento)
            for bloque, vista in zip(leida.definicion.bloques, leida.bloques, strict=True)
            if vista.definicion.campos
            for p in _problemas_de_limites(vista)
        ]
    campos = leida.definicion.campos
    problemas: list[ProblemaDeDefinicion] = []
    if not campos:
        problemas.append(
            _problema(
                CodigoTexto.DEFINICION_INVALIDA,
                "La definicion necesita al menos una columna",
                campo="columnas",
            )
        )
    if len(campos) > MAXIMO_COLUMNAS:
        problemas.append(
            _problema(
                CodigoTexto.LIMITE_EXCEDIDO,
                f"Una definicion admite hasta {MAXIMO_COLUMNAS} columnas",
                campo="columnas",
            )
        )
    for indice, campo in enumerate(campos):
        if len(campo.variantes) > MAXIMO_VARIANTES:
            problemas.append(
                _problema(
                    CodigoTexto.LIMITE_EXCEDIDO,
                    f"Una columna admite hasta {MAXIMO_VARIANTES} variantes",
                    columna=leida.posiciones[indice],
                    campo="variantes",
                )
            )
    return problemas
