"""Previsualizacion de los archivos de la campana de WhatsMKT, sin guardar nada (RF-WM-35, B4a).

Usa `ArchivoContactosService` (B2) sin rearmar nada y le suma lo que la pantalla necesita para
decidir si deja «Crear»:

- el reparto de las exclusiones por campana (por el segmento del producto);
- `sin_dias_atraso` (RF-WM-20): en un lote por segmento, un producto sin dias de atraso no cae en
  ningun segmento y es una exclusion mas; en modo global no aplica;
- los problemas, que NO son errores 4xx sino una lista: `definicion_no_whatsmkt`,
  `sin_supervisores` y `sin_productos`. La interfaz deja «Crear» inactivo mientras haya alguno.

Con el mensaje (B4b1, parte 1): cada campana puede traer su mensaje elegido, con el ejemplo ya
armado con la primera fila de productos y los problemas del mensaje (`macro_inexistente`,
`mensaje_largo`, `mensaje_con_emoji`, `mensaje_deshabilitado`, `sin_whatsapp`), cada uno con el
segmento al que se refiere. Todavia no valida la fecha de envio ni guarda nada.

El mensaje se resuelve ANTES de armar el archivo (RF-WM-53): el archivo de cada campana lleva solo
las macros que usa su mensaje, y `MensajeDeCampana.texto` es el mensaje renumerado con las del
archivo. Se resuelve perezoso: el de un segmento sin productos no se busca. Las validaciones siguen
sobre el texto guardado, con la numeracion de la definicion.
"""

from collections.abc import Mapping
from dataclasses import dataclass, field, replace
from datetime import date
from typing import Any

from app.core.entities.contacto import WhatsappContactoInvalido
from app.core.entities.telefono import numero_valido
from app.core.entities.textos_guardados import (
    TextoGuardado,
    TextoNoEncontrado,
    VersionDeTextoNoEncontrada,
    VersionTexto,
)
from app.core.entities.whatsmkt import (
    CodigoWhatsmkt,
    ConfiguracionWhatsmkt,
    ErrorWhatsmkt,
    ExclusionContacto,
    ModoCampana,
    SegmentoWhatsmkt,
)
from app.core.ports.repositorio_contacto_port import RepositorioContactoPort
from app.core.ports.repositorio_textos_guardados_port import RepositorioTextosGuardadosPort
from app.core.ports.repositorio_whatsmkt_port import RepositorioWhatsmktPort
from app.core.services.definiciones_columnas.servicio import DefinicionesColumnasService
from app.core.services.gestiones_digitales.servicio import SupervisionService
from app.core.services.plataformas.whatsmkt import mensaje
from app.core.services.plataformas.whatsmkt.archivo_contactos import (
    ArchivoContactos,
    ArchivoContactosService,
    SeleccionCampana,
)
from app.core.services.plataformas.whatsmkt.contexto import CLAVE_CONTEXTO_MENSAJE
from app.core.services.plataformas.whatsmkt.plataforma import CLAVE
from app.core.services.plataformas.whatsmkt.programacion import (
    FechaNoGestionable,
    ProgramacionWhatsmktService,
)
from app.core.services.plataformas.whatsmkt.segmentos import segmentos_con_mensaje


@dataclass(frozen=True)
class MensajePedido:
    """El mensaje elegido: un texto guardado del contexto `whatsmkt.mensaje` y, si se pide una,
    su version (sin ella, la vigente)."""

    texto_id: int
    version: int | None = None


@dataclass(frozen=True)
class PeticionPrevia:
    seleccion: SeleccionCampana
    definicion_id: int
    version: int | None  # sin version, la vigente
    modo: ModoCampana = ModoCampana.GLOBAL
    # En modo global, el mensaje de la unica campana. Sin el, la campana va sin mensaje.
    mensaje: MensajePedido | None = None
    # En modo por segmento, el mensaje de cada segmento por su clave; el que no se nombre usa el
    # de la configuracion del segmento (RF-WM-22), y sin ese tampoco, va sin mensaje.
    mensajes_por_segmento: Mapping[str, MensajePedido] = field(default_factory=dict)
    # El WhatsApp de esta campana (D-2): sin el, o en blanco, vale el de Datos de contacto.
    whatsapp: str | None = None


@dataclass(frozen=True)
class ProblemaCampana:
    """Algo que impide crear la campana; la interfaz lo muestra con el texto de su `codigo`.

    `segmento` es la clave del segmento al que se refiere (los del mensaje en un lote por
    segmento); `parametros`, los valores que el texto del codigo nombra (`{macro}`, `{largo}`...).
    """

    codigo: CodigoWhatsmkt
    detalle: str
    segmento: str | None = None
    parametros: Mapping[str, Any] = field(default_factory=dict)


@dataclass(frozen=True)
class CabeceraPrevia:
    """El encabezado del archivo y, debajo, la etiqueta de la columna (RF-WM-12)."""

    nombre: str
    etiqueta: str | None


@dataclass(frozen=True)
class MensajeDeCampana:
    """El mensaje resuelto de una campana: el texto guardado y la version que se usaran, su texto
    y el ejemplo con la primera fila de productos y el WhatsApp de contacto (RF-WM-27)."""

    texto_id: int
    nombre: str
    version: int
    texto: str  # renumerado con las macros del archivo de la campana (RF-WM-53)
    ejemplo: str
    deshabilitado: bool


@dataclass(frozen=True)
class CampanaPrevista:
    """Una campana que resultara: sus segmentos (ninguno si es global), su archivo y sus
    exclusiones. Los segmentos con el mismo texto van en una sola campana (RF-WM-54)."""

    segmentos: tuple[SegmentoWhatsmkt, ...]
    archivo: ArchivoContactos
    cabeceras: tuple[CabeceraPrevia, ...]
    exclusiones: tuple[ExclusionContacto, ...]
    mensaje: MensajeDeCampana | None = None

    @property
    def segmento(self) -> SegmentoWhatsmkt | None:
        """El primer segmento: el de la clave de la campana."""
        return self.segmentos[0] if self.segmentos else None


@dataclass(frozen=True)
class PreviaCampanas:
    campanas: tuple[CampanaPrevista, ...]
    # Exclusiones que no pertenecen a ninguna campana: las de un producto sin dias de atraso y las
    # de un segmento que se quedo sin productos.
    exclusiones_sin_campana: tuple[ExclusionContacto, ...]
    problemas: tuple[ProblemaCampana, ...]
    disponibles: int
    solicitados: int
    fecha_envio: date | None
    # Lo que la creacion congela de la definicion y de la configuracion (B4b1, parte 2).
    definicion_id: int = 0
    definicion_nombre: str = ""
    definicion_version: int = 0
    whatsapp_contacto: str | None = None
    # La fecha de envio no es un dia gestionable (RF-70): tambien viaja en `problemas`, y la
    # creacion la usa para responder 409 en vez de 422.
    fecha_no_gestionable: FechaNoGestionable | None = None

    @property
    def total_exclusiones(self) -> int:
        return sum(len(c.exclusiones) for c in self.campanas) + len(self.exclusiones_sin_campana)


def _contenido(version: VersionTexto) -> str:
    texto = version.contenido.get("texto")
    return texto if isinstance(texto, str) else ""


def _deshabilitado(texto: TextoGuardado, segmento: str | None) -> ProblemaCampana:
    return ProblemaCampana(
        CodigoWhatsmkt.MENSAJE_DESHABILITADO,
        f"El mensaje {texto.nombre!r} esta deshabilitado",
        segmento,
    )


def _problema_de_fecha(error: FechaNoGestionable) -> ProblemaCampana:
    return ProblemaCampana(
        CodigoWhatsmkt.FECHA_NO_GESTIONABLE,
        str(error),
        None,
        {"fecha": error.fecha.isoformat(), "sugerida": error.sugerida.isoformat()},
    )


class PrevisualizacionWhatsmktService:
    def __init__(
        self,
        archivos: ArchivoContactosService,
        repositorio: RepositorioWhatsmktPort,
        contacto: RepositorioContactoPort,
        definiciones: DefinicionesColumnasService,
        supervision: SupervisionService,
        textos: RepositorioTextosGuardadosPort,
        programacion: ProgramacionWhatsmktService,
    ) -> None:
        self._archivos = archivos
        self._repositorio = repositorio
        self._contacto = contacto  # el WhatsApp compartido de Datos de contacto (T-WM-B17)
        self._definiciones = definiciones
        self._supervision = supervision
        self._textos = textos
        self._programacion = programacion

    def previsualizar(self, peticion: PeticionPrevia) -> PreviaCampanas:
        """Lanza `DefinicionNoEncontrada` o `VersionNoEncontrada` si la definicion no existe, y
        `TextoNoEncontrado` o `VersionDeTextoNoEncontrada` si un mensaje elegido no existe (o no es
        un mensaje de WhatsMKT), y `WhatsappContactoInvalido` si el WhatsApp propio no es un
        telefono de RF-02 (se valida primero, lo use el mensaje o no)."""
        propio = (peticion.whatsapp or "").strip()
        if propio and not numero_valido(propio):
            raise WhatsappContactoInvalido
        vista = self._definiciones.obtener(peticion.definicion_id, peticion.version)
        if vista.definicion.plataforma != CLAVE:
            return PreviaCampanas(
                campanas=(),
                exclusiones_sin_campana=(),
                problemas=(
                    ProblemaCampana(
                        CodigoWhatsmkt.DEFINICION_NO_WHATSMKT,
                        f"La definicion {vista.definicion.nombre!r} no es de la plataforma "
                        "WhatsMKT",
                    ),
                ),
                disponibles=0,
                solicitados=peticion.seleccion.cantidad,
                fecha_envio=peticion.seleccion.fecha_envio,
            )
        cargada = self._definiciones.cargar(peticion.definicion_id, vista.version.numero)
        supervision = self._supervision.obtener()
        segmentos = segmentos_con_mensaje(self._repositorio.listar_segmentos())
        por_segmento = peticion.modo is ModoCampana.POR_SEGMENTO
        seleccion = peticion.seleccion
        if seleccion.fecha_envio is None:
            # Sin fecha se sugiere la siguiente gestionable: hoy nunca es un dia de envio.
            seleccion = replace(seleccion, fecha_envio=self._programacion.sugerida())
        por_clave = {s.clave: s for s in segmentos}
        resueltos: dict[str | None, tuple[TextoGuardado, VersionTexto] | None] = {}

        def resolver(clave: str | None) -> tuple[TextoGuardado, VersionTexto] | None:
            if clave not in resueltos:
                pedido = self._pedido(peticion, por_clave.get(clave))
                resueltos[clave] = None if pedido is None else self._texto(pedido)
            return resueltos[clave]

        def macros_de(clave: str | None) -> tuple[int, ...] | None:
            resuelto = resolver(clave)
            return (
                None
                if resuelto is None
                else mensaje.marcadores_del_texto(_contenido(resuelto[1])).macros
            )

        def texto_de(clave: str) -> str | None:
            resuelto = resolver(clave)
            return None if resuelto is None else _contenido(resuelto[1])

        armado = self._archivos.armar(
            seleccion,
            cargada.definicion,
            segmentos,
            supervision.supervisores,
            supervision.procedencias,
            por_segmento,
            macros_de,
            texto_de,
        )
        # RF-WM-20: solo en un lote por segmento un producto sin dias de atraso se excluye.
        exclusiones = sorted(
            [
                *armado.exclusiones,
                *(
                    ExclusionContacto(
                        s.fila,
                        s.pagare,
                        CodigoWhatsmkt.SIN_DIAS_ATRASO,
                        "No tiene dias de atraso, asi que no cae en ningun segmento",
                    )
                    for s in armado.sin_segmento
                ),
            ],
            key=lambda e: e.fila,
        )
        configuracion = self._repositorio.obtener_configuracion()
        whatsapp = propio or self._contacto.obtener_whatsapp()
        campanas = []
        problemas_del_mensaje: list[ProblemaCampana] = []
        for a in armado.archivos:
            resuelto, problemas = self._mensaje(
                resolver(a.segmento), a, len(cargada.definicion.campos) - 1, configuracion, whatsapp
            )
            problemas_del_mensaje += problemas
            # D4: el contenido se valida una vez; el texto guardado de cada segmento, no.
            for otro in a.segmentos[1:]:
                otro_resuelto = resolver(otro)
                if otro_resuelto and otro_resuelto[0].deshabilitado:
                    problemas_del_mensaje.append(_deshabilitado(otro_resuelto[0], otro))
            campanas.append(
                CampanaPrevista(
                    segmentos=tuple(por_clave[c] for c in a.segmentos),
                    archivo=a,
                    cabeceras=tuple(
                        CabeceraPrevia(nombre, cargada.definicion.campos[n].etiqueta)
                        for nombre, n in zip(a.tabla.cabeceras, (0, *a.macros), strict=True)
                    ),
                    exclusiones=tuple(
                        e for e in exclusiones if e.segmento in (a.segmentos or (None,))
                    ),
                    mensaje=resuelto,
                )
            )
        con_campana = {c for a in armado.archivos for c in a.segmentos or (None,)}
        fecha_no_gestionable = self._fecha_no_gestionable(armado.fecha_envio)
        return PreviaCampanas(
            campanas=tuple(campanas),
            exclusiones_sin_campana=tuple(e for e in exclusiones if e.segmento not in con_campana),
            problemas=(
                *self._problemas(bool(supervision.supervisores), bool(campanas)),
                *(
                    ()
                    if fecha_no_gestionable is None
                    else (_problema_de_fecha(fecha_no_gestionable),)
                ),
                *problemas_del_mensaje,
            ),
            disponibles=armado.disponibles,
            solicitados=armado.solicitados,
            fecha_envio=armado.fecha_envio,
            definicion_id=cargada.id,
            definicion_nombre=cargada.nombre,
            definicion_version=cargada.numero,
            whatsapp_contacto=whatsapp,
            fecha_no_gestionable=fecha_no_gestionable,
        )

    def _fecha_no_gestionable(self, fecha_envio: date | None) -> FechaNoGestionable | None:
        if fecha_envio is None:
            return None
        try:
            self._programacion.validar(fecha_envio)
        except FechaNoGestionable as error:
            return error
        return None

    @staticmethod
    def _pedido(
        peticion: PeticionPrevia, segmento: SegmentoWhatsmkt | None
    ) -> MensajePedido | None:
        """El mensaje de la campana: el global, o el pedido para el segmento y, si no, el de su
        configuracion (RF-WM-22)."""
        if segmento is None:
            return peticion.mensaje
        pedido = peticion.mensajes_por_segmento.get(segmento.clave)
        if pedido is None and segmento.texto_guardado_id is not None:
            return MensajePedido(segmento.texto_guardado_id)
        return pedido

    def _mensaje(
        self,
        resuelto: tuple[TextoGuardado, VersionTexto] | None,
        archivo: ArchivoContactos,
        macros_de_la_definicion: int,
        configuracion: ConfiguracionWhatsmkt,
        whatsapp: str | None,
    ) -> tuple[MensajeDeCampana | None, list[ProblemaCampana]]:
        if resuelto is None:
            # WhatsMKT exige el texto: una campana sin mensaje no se crea, y ningun otro
            # problema del mensaje se emite para ella.
            return None, [
                ProblemaCampana(
                    CodigoWhatsmkt.SIN_MENSAJE,
                    "La campana no tiene mensaje: elige uno o configura el del segmento",
                    archivo.segmento,
                )
            ]
        texto, version = resuelto
        contenido = _contenido(version)
        # Las macros del ejemplo son las de la primera fila de PRODUCTOS (despues de los
        # supervisores): la que WhatsMKT mostraria primero.
        primera = archivo.tabla.filas[archivo.supervisores]
        macros = [None if v is None else str(v) for v in list(primera.values())[1:]]
        renumerado = mensaje.renumerar(contenido, archivo.macros)
        de_la_campana = MensajeDeCampana(
            texto_id=texto.id,
            nombre=texto.nombre,
            version=version.numero,
            texto=renumerado,
            ejemplo=mensaje.vista(renumerado, macros, whatsapp),
            deshabilitado=texto.deshabilitado,
        )
        segmento = archivo.segmento
        problemas = []
        if texto.deshabilitado:
            problemas.append(_deshabilitado(texto, segmento))
        for regla in (
            lambda: mensaje.validar_macros(contenido, macros_de_la_definicion),
            lambda: mensaje.validar_sin_emojis(contenido),
            lambda: mensaje.validar_largo(contenido, configuracion.tope_mensaje),
            lambda: mensaje.validar_tope_macros(contenido),
        ):
            try:
                regla()
            except ErrorWhatsmkt as error:
                problemas.append(
                    ProblemaCampana(error.codigo, str(error), segmento, dict(error.parametros))
                )
        usa_whatsapp = mensaje.marcadores_del_texto(contenido).usa_whatsapp
        if usa_whatsapp and not whatsapp:
            problemas.append(
                ProblemaCampana(
                    CodigoWhatsmkt.SIN_WHATSAPP,
                    "El mensaje usa [whatsapp] y no hay WhatsApp de contacto configurado",
                    segmento,
                )
            )
        return de_la_campana, problemas

    def _texto(self, pedido: MensajePedido) -> tuple[TextoGuardado, VersionTexto]:
        """El texto y la version pedida (la vigente si no se pidio una). Un texto de otro contexto
        es, para WhatsMKT, un texto que no existe."""
        texto = self._textos.obtener(pedido.texto_id)
        if texto is None or texto.contexto != CLAVE_CONTEXTO_MENSAJE:
            raise TextoNoEncontrado(pedido.texto_id)
        if pedido.version is None:
            return texto, max(texto.versiones, key=lambda v: v.numero)
        version = next((v for v in texto.versiones if v.numero == pedido.version), None)
        if version is None:
            raise VersionDeTextoNoEncontrada(texto.id, pedido.version)
        return texto, version

    @staticmethod
    def _problemas(hay_supervisores: bool, hay_campanas: bool) -> tuple[ProblemaCampana, ...]:
        problemas = []
        if not hay_supervisores:
            problemas.append(
                ProblemaCampana(
                    CodigoWhatsmkt.SIN_SUPERVISORES,
                    "No hay supervisores configurados: sin ellos no se crea la campana",
                )
            )
        if not hay_campanas:
            problemas.append(
                ProblemaCampana(
                    CodigoWhatsmkt.SIN_PRODUCTOS,
                    "Ningun segmento tiene productos despues de las exclusiones: "
                    "no se crea ninguna campana",
                )
            )
        return tuple(problemas)
