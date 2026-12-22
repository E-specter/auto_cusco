"""El resumen y el guardado conjunto del mensaje con sus columnas (RF-WM-46 a RF-WM-49).

El editor escribe una expresion con variables de la cartera; el mensaje se guarda como texto plano
con `[$MACROn$]` y cada variable sin columna igual agrega una columna al final de la definicion por
defecto (`resolver_macros`; §6.1 del plan). `resumen` dice que pasaria, sin escribir nada. `guardar`
escribe PRIMERO la definicion (solo si hay columnas nuevas) y DESPUES el mensaje, dentro de un
candado que ordena los guardados conjuntos entre si y sobre la version de la definicion que vio el
usuario: si ya no es la vigente, `DefinicionDesactualizada` y no se escribe nada. Asi un mensaje
nunca apunta a una columna que otro guardado cambio de lugar.

Todo lo que puede fallar se valida antes de la primera escritura. Si aun asi el mensaje falla
despues de escribir la definicion, `MensajeNoGuardado` trae el error del mensaje y la version de la
definicion que quedo (RF-WM-25 permite columnas que nadie usa).

La definicion se escribe con `version_base`, la version sobre la que se armo el plan: si el
constructor de columnas (otro modulo) la cambio entre la comparacion y la escritura,
`VersionVigenteCambio` sale como `DefinicionDesactualizada` (con la definicion por defecto de ese
momento) y no se escribe nada. Esa escritura pasa por el revisor de macros en uso
(`macros_en_uso`, T-WM-B16), que aqui no veta: solo suma columnas al final y las demas van sin
`origen`, asi que ninguna macro cambia de numero ni se leen los textos.

Limites conocidos: un guardado que solo reusa columnas no escribe la definicion, y no se entera de
que el constructor la cambio al mismo tiempo; y un mensaje guardado entre la lectura del revisor y
el fin del guardado de la definicion no se ve.
"""

from collections.abc import Callable, Mapping
from contextlib import AbstractContextManager, nullcontext
from dataclasses import dataclass, field, replace
from typing import Any

from app.core.entities.definiciones_columnas import (
    DefinicionGuardada,
    DefinicionNoEncontrada,
    VersionVigenteCambio,
)
from app.core.entities.mapeo import DefinicionCarga
from app.core.entities.nombres import normalizar_nombre
from app.core.entities.segmentacion import TABLA_RANGOS_POR_DEFECTO, VARIABLE_DIAS_AJUSTADOS
from app.core.entities.texto_enriquecido import (
    ExpresionInvalida,
    NodoVariable,
    Problema,
)
from app.core.entities.textos_guardados import (
    NombreDeTextoRepetido,
    TextoDeshabilitado,
    TextoNoEncontrado,
)
from app.core.ports.repositorio_whatsmkt_port import RepositorioWhatsmktPort
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.mapeo_campos.serializacion import (
    DefinicionLeida,
    ProblemaDeDefinicion,
    definicion_a_dict,
    definicion_desde_dict,
)
from app.core.services.plataformas.whatsmkt.contexto import CLAVE_CONTEXTO_MENSAJE
from app.core.services.plataformas.whatsmkt.contexto_texto import contexto_mensaje_texto
from app.core.services.plataformas.whatsmkt.macros import MacrosResueltas, resolver_macros
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.texto_enriquecido import evaluador
from app.core.services.texto_enriquecido.serializacion import expresion_desde_dict
from app.core.services.textos_guardados.servicio import TextoInvalido, TextosGuardadosService

# Sin definicion por defecto no hay columnas que leer: el contexto del editor solo deja pasar texto
# y `[whatsapp]`, que `resolver_macros` no busca en la definicion.
_SIN_DEFINICION = DefinicionLeida(DefinicionCarga("", ()), (), ())


class DefinicionDesactualizada(Exception):
    """La definicion por defecto de ahora no es la del resumen (RF-WM-48): otra, o con otra version
    vigente. Los tres datos son los de la de ahora; None si ya no hay ninguna."""

    def __init__(self, definicion_id: int | None, nombre: str | None, version: int | None) -> None:
        super().__init__("La definicion por defecto cambio desde el resumen")
        self.definicion_id = definicion_id
        self.nombre = nombre
        self.version = version


@dataclass(frozen=True)
class DefinicionGuardadaConVersion:
    id: int
    nombre: str
    version: int


class MensajeNoGuardado(Exception):
    """La definicion se escribio y el mensaje no: `causa` es el error del mensaje, tal cual."""

    def __init__(self, causa: Exception, definicion_guardada: DefinicionGuardadaConVersion) -> None:
        super().__init__(str(causa))
        self.causa = causa
        self.definicion_guardada = definicion_guardada


@dataclass(frozen=True)
class PeticionDeGuardado:
    """`expresion` es la del editor en su forma JSON; `etiquetas` va por indice de nodo. Con
    `definicion_id` y `version_base` (los del resumen) el guardado comprueba que siguen vigentes."""

    texto_id: int | None
    nombre: Any
    expresion: Any
    etiquetas: Mapping[int, str] = field(default_factory=dict)
    definicion_id: int | None = None
    version_base: int | None = None


@dataclass(frozen=True)
class MensajeDeResumen:
    id: int | None
    nombre: str
    version_actual: int | None
    version_nueva: int


@dataclass(frozen=True)
class DefinicionDeResumen:
    id: int
    nombre: str
    version_actual: int
    version_nueva: int | None  # None si no hay columnas nuevas


@dataclass(frozen=True)
class ColumnaDeResumen:
    macro: int  # n de [$MACROn$]
    columna: int  # su posicion en la definicion, contando `numero` como la 1
    etiqueta: str | None


@dataclass(frozen=True)
class ResumenDeGuardado:
    texto: str
    mensaje: MensajeDeResumen
    definicion: DefinicionDeResumen | None
    nuevas: tuple[ColumnaDeResumen, ...]
    reusadas: tuple[ColumnaDeResumen, ...]


@dataclass(frozen=True)
class _Plan:
    resumen: ResumenDeGuardado
    texto: str
    nombre: str | None  # el del mensaje nuevo; None si es una version de uno existente
    definicion: DefinicionGuardada | None
    contenido_definicion: Mapping[str, Any] | None  # solo si hay columnas nuevas


def _desactualizada(definicion: DefinicionGuardada | None) -> DefinicionDesactualizada:
    """La definicion por defecto de ahora (o ninguna) como el error que lleva sus tres datos."""
    return DefinicionDesactualizada(
        definicion.id if definicion else None,
        definicion.nombre if definicion else None,
        definicion.vigente.numero if definicion else None,
    )


def _problemas(problemas: tuple[Problema, ...], campo: str) -> TextoInvalido:
    return TextoInvalido(tuple(ProblemaDeDefinicion(p, None, None, campo) for p in problemas))


class GuardadoDeMensajeService:
    def __init__(
        self,
        whatsmkt: RepositorioWhatsmktPort,
        definiciones: DefinicionesColumnasService,
        textos: TextosGuardadosService,
        candado: Callable[[], AbstractContextManager[object]] = nullcontext,
        catalogo: CatalogoCartera | None = None,
    ) -> None:
        self._whatsmkt = whatsmkt
        self._definiciones = definiciones
        self._textos = textos
        self._candado = candado
        self._catalogo = catalogo if catalogo is not None else CatalogoCartera()  # solo la base

    def resumen(self, peticion: PeticionDeGuardado) -> ResumenDeGuardado:
        """Lo que pasaria al guardar, sin candado, sin version base y sin escribir nada."""
        return self._plan(peticion).resumen

    def guardar(self, peticion: PeticionDeGuardado) -> ResumenDeGuardado:
        """La definicion y despues el mensaje, sobre la version de la definicion del resumen."""
        with self._candado():
            ahora = self._definicion_por_defecto()
            if (ahora.id if ahora else None, ahora.vigente.numero if ahora else None) != (
                peticion.definicion_id,
                peticion.version_base,
            ):
                raise _desactualizada(ahora)
            plan = self._plan(peticion, ahora)
            resumen = plan.resumen
            definicion_guardada = None
            if plan.contenido_definicion is not None and plan.definicion is not None:
                try:
                    escrita = self._definiciones.agregar_version(
                        plan.definicion.id,
                        plan.contenido_definicion,
                        plan.definicion.vigente.numero,
                    )
                except VersionVigenteCambio:  # otro guardado de la definicion llego antes
                    raise _desactualizada(self._definicion_por_defecto()) from None
                definicion_guardada = DefinicionGuardadaConVersion(
                    plan.definicion.id, plan.definicion.nombre, escrita.version.numero
                )
                resumen = replace(
                    resumen,
                    definicion=replace(resumen.definicion, version_nueva=escrita.version.numero),
                )
            contenido = {"texto": plan.texto}
            try:
                if plan.nombre is None:
                    escrito = self._textos.agregar_version(peticion.texto_id, contenido)
                else:
                    escrito = self._textos.crear(CLAVE_CONTEXTO_MENSAJE, plan.nombre, contenido)
            except Exception as error:  # el mensaje fallo: se informa con lo que ya quedo escrito
                if definicion_guardada is None:
                    raise
                raise MensajeNoGuardado(error, definicion_guardada) from error
            return replace(
                resumen,
                mensaje=replace(
                    resumen.mensaje, id=escrito.texto.id, version_nueva=escrito.version.numero
                ),
            )

    # --- internos ---

    def _definicion_por_defecto(self) -> DefinicionGuardada | None:
        definicion_id = self._whatsmkt.obtener_configuracion().definicion_defecto_id
        if definicion_id is None:
            return None
        try:
            return self._definiciones.obtener(definicion_id).definicion
        except DefinicionNoEncontrada:
            return None

    def _plan(
        self, peticion: PeticionDeGuardado, definicion: DefinicionGuardada | None = None
    ) -> _Plan:
        """Valida todo lo que puede fallar y arma el resumen; no escribe nada."""
        if definicion is None:
            definicion = self._definicion_por_defecto()
        try:
            expresion = expresion_desde_dict(peticion.expresion)
            leida = (
                _SIN_DEFINICION
                if definicion is None
                else definicion_desde_dict(
                    {**definicion.vigente.contenido, "nombre": definicion.nombre},
                    TABLA_RANGOS_POR_DEFECTO,
                    VARIABLE_DIAS_AJUSTADOS,
                )
            )
            # El contexto del editor de AHORA, de la misma definicion contra la que se resuelve:
            # con definicion ofrece sus macros y la cartera; sin ella, solo el enlace de WhatsApp.
            contexto = contexto_mensaje_texto(
                tuple(c.etiqueta for c in leida.definicion.campos[1:]),
                catalogo=None if definicion is None else self._catalogo,
            )
            evaluador.compilar(expresion, contexto.tipos, medida=contexto.medida)
            # La misma variable dos veces: vale la etiqueta del primer nodo.
            etiquetas: dict[NodoVariable, str] = {}
            for indice, nodo in enumerate(expresion.nodos):
                if isinstance(nodo, NodoVariable) and indice in peticion.etiquetas:
                    etiquetas.setdefault(nodo, peticion.etiquetas[indice])
            resuelto = resolver_macros(leida, expresion, etiquetas.get)
        except ExpresionInvalida as error:
            raise _problemas(tuple(error.problemas), "contenido") from error

        contenido = {"texto": resuelto.texto}
        reglas = next(c for c in self._textos.contextos() if c.clave == CLAVE_CONTEXTO_MENSAJE)
        if problemas := reglas.validar(contenido):
            raise _problemas(tuple(problemas), "contenido")

        mensaje, nombre = self._mensaje(peticion, resuelto)
        contenido_definicion = None
        if resuelto.nuevas and definicion is not None:
            contenido_definicion = definicion_a_dict(resuelto.definicion)
            self._definiciones.validar_version(definicion, contenido_definicion)  # sin escribir
        return _Plan(
            _resumen(resuelto, mensaje, definicion),
            resuelto.texto,
            nombre,
            definicion,
            contenido_definicion,
        )

    def _mensaje(
        self, peticion: PeticionDeGuardado, resuelto: MacrosResueltas
    ) -> tuple[MensajeDeResumen, str | None]:
        """El mensaje destino (existe, es del contexto y esta habilitado; o el nombre nuevo vale y
        no esta repetido) y, si es nuevo, su nombre limpio."""
        if peticion.texto_id is not None:
            texto = self._textos.obtener(peticion.texto_id).texto
            if texto.contexto != CLAVE_CONTEXTO_MENSAJE:
                raise TextoNoEncontrado(peticion.texto_id)
            if texto.deshabilitado:
                raise TextoDeshabilitado(texto.id)
            actual = texto.vigente.numero
            return MensajeDeResumen(texto.id, texto.nombre, actual, actual + 1), None
        nombre = self._textos._nombre(peticion.nombre)  # las reglas del nombre
        if any(
            normalizar_nombre(r.nombre) == normalizar_nombre(nombre)
            for r in self._textos.listar(CLAVE_CONTEXTO_MENSAJE, incluir_deshabilitados=True)
        ):
            raise NombreDeTextoRepetido(CLAVE_CONTEXTO_MENSAJE, nombre)
        return MensajeDeResumen(None, nombre, None, 1), nombre


def _resumen(
    resuelto: MacrosResueltas, mensaje: MensajeDeResumen, definicion: DefinicionGuardada | None
) -> ResumenDeGuardado:
    campos = resuelto.definicion.definicion.campos

    def columnas(macros: tuple[Any, ...]) -> tuple[ColumnaDeResumen, ...]:
        return tuple(
            ColumnaDeResumen(m.numero, m.numero + 1, campos[m.numero].etiqueta) for m in macros
        )

    actual = definicion.vigente.numero if definicion else 0
    return ResumenDeGuardado(
        texto=resuelto.texto,
        mensaje=mensaje,
        definicion=None
        if definicion is None
        else DefinicionDeResumen(
            definicion.id,
            definicion.nombre,
            actual,
            actual + 1 if resuelto.nuevas else None,
        ),
        nuevas=columnas(resuelto.nuevas),
        reusadas=columnas(resuelto.reusadas),
    )
