"""El registro de plataformas y la validacion de una definicion contra sus reglas (RF-72, T-HI-B2).

`RegistroPlataformas` es del nucleo y no conoce ninguna plataforma: cada modulo agrega sus
`ReglasPlataforma` desde su propio paquete, como los contextos del motor de texto (RF-14, RF-31).

`problemas_de_plataforma` exige solo cuatro cosas, y cada problema lleva su columna, como en RF-46:

1. cada columna fija esta presente (`plataforma_columna_fija_ausente`);
2. en su posicion (`plataforma_columna_fija_movida`);
3. con su tipo (`plataforma_tipo_de_columna_fija`);
4. el resto respeta `tipo_resto` (`plataforma_tipo_del_resto`) y, si `admite_mas_columnas` es
   falso, no hay mas columnas que las fijas (`plataforma_columnas_de_mas`).

`encabezado_por_posicion` no se valida: es solo el valor por defecto del nombre. Una plataforma que
ya no esta registrada es un problema de la definicion (`plataforma_desconocida`), no un error de
lectura: la definicion se sigue leyendo y generando como se guardo.

Por bloques (T-HI-B15), `problemas_contra_plataforma` aplica lo anterior a cada bloque y suma: la
plataforma admite bloques, el speech (que lo lleve, lo que diga su contexto y las columnas que
nombra) y las fijas que no varian entre segmentos. `avisos_de_plataforma` no impide guardar. Los
codigos nuevos van en `codigo_contexto` (`CodigoBloques`).
"""

from collections.abc import Iterable, Mapping
from dataclasses import replace

from app.core.entities.definiciones_columnas import CodigoBloques
from app.core.entities.mapeo import BloqueCarga, CampoSalida
from app.core.entities.plataformas import (
    PlataformaDesconocida,
    ReglasPlataforma,
    RevisarCambio,
)
from app.core.entities.texto_enriquecido import CodigoTexto, NodoTexto, Problema
from app.core.services.mapeo_campos.bloques import columnas_del_speech
from app.core.services.mapeo_campos.serializacion import DefinicionLeida, ProblemaDeDefinicion
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados

CAMPO = "plataforma"
CAMPO_SPEECH = "speech"


class RegistroPlataformas:
    """Las plataformas que la aplicacion conoce, por clave y en el orden en que se registraron."""

    def __init__(self, plataformas: Iterable[ReglasPlataforma] = ()) -> None:
        self._plataformas: dict[str, ReglasPlataforma] = {}
        self._revisores: dict[str, RevisarCambio] = {}
        for reglas in plataformas:
            self.registrar(reglas)

    def registrar(
        self, reglas: ReglasPlataforma, revisar_cambio: RevisarCambio | None = None
    ) -> None:
        """Agrega la plataforma. `revisar_cambio` (B10) corre al guardar una version nueva de una
        definicion de esta plataforma, bajo el bloqueo, y puede vetar el cambio."""
        if reglas.clave in self._plataformas:
            raise ValueError(f"La plataforma {reglas.clave!r} esta registrada dos veces")
        self._plataformas[reglas.clave] = reglas
        if revisar_cambio is not None:
            self._revisores[reglas.clave] = revisar_cambio

    def revisor(self, clave: str) -> RevisarCambio | None:
        """El revisor de cambios de la plataforma, o None si no registro uno (o no existe)."""
        return self._revisores.get(clave)

    def disponibles(self) -> tuple[ReglasPlataforma, ...]:
        return tuple(self._plataformas.values())

    def obtener(self, clave: str) -> ReglasPlataforma:
        try:
            return self._plataformas[clave]
        except KeyError:
            raise PlataformaDesconocida(clave) from None

    def __contains__(self, clave: object) -> bool:
        return clave in self._plataformas


def problema_de_plataforma_desconocida(clave: str) -> ProblemaDeDefinicion:
    return ProblemaDeDefinicion(
        Problema(
            CodigoTexto.PLATAFORMA_DESCONOCIDA,
            f"La plataforma {clave!r} no esta registrada",
            nombre=clave,
        ),
        None,
        None,
        CAMPO,
    )


def _problema(
    codigo: CodigoTexto, detalle: str, columna: int | None, nombre: str
) -> ProblemaDeDefinicion:
    return ProblemaDeDefinicion(Problema(codigo, detalle, nombre=nombre), columna, None, CAMPO)


def problemas_de_plataforma(
    leida: DefinicionLeida, reglas: ReglasPlataforma
) -> list[ProblemaDeDefinicion]:
    """Los problemas de la definicion contra las reglas de la plataforma; vacio si las cumple."""
    campos = leida.definicion.campos
    posiciones = leida.posiciones
    etiqueta = reglas.etiqueta
    fijas = {fija.nombre: fija for fija in reglas.columnas_fijas}
    problemas: list[ProblemaDeDefinicion] = []

    for fija in reglas.columnas_fijas:
        indice = fija.posicion - 1
        donde = next((i for i, c in enumerate(campos) if c.nombre == fija.nombre), None)
        if donde is None:
            columna = posiciones[indice] if indice < len(campos) else None
            problemas.append(
                _problema(
                    CodigoTexto.PLATAFORMA_COLUMNA_FIJA_AUSENTE,
                    f"Falta la columna fija «{fija.nombre}» de {etiqueta}, que va en la "
                    f"posicion {fija.posicion}",
                    columna,
                    fija.nombre,
                )
            )
        elif donde != indice:
            problemas.append(
                _problema(
                    CodigoTexto.PLATAFORMA_COLUMNA_FIJA_MOVIDA,
                    f"La columna «{fija.nombre}» es fija en {etiqueta} y va en la posicion "
                    f"{fija.posicion}, no en la {donde + 1}",
                    posiciones[donde],
                    fija.nombre,
                )
            )
        elif campos[donde].tipo is not fija.tipo:
            problemas.append(
                _problema(
                    CodigoTexto.PLATAFORMA_TIPO_DE_COLUMNA_FIJA,
                    f"La columna fija «{fija.nombre}» de {etiqueta} es de tipo "
                    f"{fija.tipo.value}, no {campos[donde].tipo.value}",
                    posiciones[donde],
                    fija.nombre,
                )
            )

    # Aparte del if/elif de arriba: otro problema de la columna no tapa este
    for indice, campo in enumerate(campos):
        fija = fijas.get(campo.nombre)
        if fija is not None and not fija.admite_variantes and campo.variantes:
            problemas.append(_fija_que_varia(fija.nombre, etiqueta, None, posiciones[indice]))

    for indice, campo in enumerate(campos):
        if campo.nombre in fijas:
            continue  # la fija ya se reviso arriba; aqui solo el resto
        if not reglas.admite_mas_columnas:
            problemas.append(
                _problema(
                    CodigoTexto.PLATAFORMA_COLUMNAS_DE_MAS,
                    f"{etiqueta} no admite mas columnas que las fijas: sobra «{campo.nombre}»",
                    posiciones[indice],
                    campo.nombre,
                )
            )
        elif reglas.tipo_resto is not None and campo.tipo is not reglas.tipo_resto:
            problemas.append(
                _problema(
                    CodigoTexto.PLATAFORMA_TIPO_DEL_RESTO,
                    f"En {etiqueta} las demas columnas son de tipo {reglas.tipo_resto.value}, "
                    f"no {campo.tipo.value}",
                    posiciones[indice],
                    campo.nombre,
                )
            )
    return problemas


# --- Por bloques (T-HI-B15) -----------------------------------------------------------------------


def problema_de_bloques(
    codigo: CodigoBloques,
    detalle: str,
    segmento: str | None,
    campo: str,
    columna: int | None = None,
    nombre: str | None = None,
    parametros: Mapping[str, int] | None = None,
) -> ProblemaDeDefinicion:
    problema = Problema(
        CodigoTexto.DEFINICION_INVALIDA,
        detalle,
        nombre=nombre,
        codigo_contexto=codigo.value,
        parametros=parametros,
    )
    return ProblemaDeDefinicion(problema, columna, segmento, campo)


def _fija_que_varia(
    nombre: str, etiqueta: str, segmento: str | None, columna: int
) -> ProblemaDeDefinicion:
    return problema_de_bloques(
        CodigoBloques.PLATAFORMA_COLUMNA_FIJA_VARIA,
        f"La columna fija «{nombre}» de {etiqueta} lleva el mismo contenido en todos los segmentos",
        segmento,
        CAMPO,
        columna,
        nombre,
    )


def _pares(leida: DefinicionLeida) -> list[tuple[BloqueCarga, DefinicionLeida]]:
    """Cada bloque con su vista; la forma de siempre es un bloque global."""
    if leida.bloques:
        return list(zip(leida.definicion.bloques, leida.bloques, strict=True))
    return [(BloqueCarga(None, leida.definicion.campos), leida)]


def problemas_de_speech_sin_plataforma(leida: DefinicionLeida) -> list[ProblemaDeDefinicion]:
    return [
        problema_de_bloques(
            CodigoBloques.PLATAFORMA_SIN_SPEECH,
            "Esta definicion no lleva speech",
            bloque.segmento,
            CAMPO_SPEECH,
        )
        for bloque in leida.definicion.bloques
        if bloque.speech is not None
    ]


def problemas_contra_plataforma(
    leida: DefinicionLeida, reglas: ReglasPlataforma, contextos: RegistroContextosGuardados
) -> list[ProblemaDeDefinicion]:
    """Todo lo que la definicion incumple de su plataforma, en la forma de siempre o por bloques."""
    if not leida.bloques:
        return problemas_de_plataforma(leida, reglas)
    problemas: list[ProblemaDeDefinicion] = []
    if not reglas.admite_bloques and leida.definicion.guarda_bloques:
        problemas.append(
            problema_de_bloques(
                CodigoBloques.PLATAFORMA_SIN_BLOQUES,
                f"{reglas.etiqueta} no admite columnas por segmento",
                None,
                "bloques",
            )
        )
    if reglas.speech is None:
        problemas += problemas_de_speech_sin_plataforma(leida)
    for bloque, vista in _pares(leida):
        problemas += (
            replace(p, segmento=bloque.segmento) for p in problemas_de_plataforma(vista, reglas)
        )
        if reglas.speech is not None and bloque.speech is not None:
            problemas += _problemas_del_speech(bloque, reglas, contextos)
    problemas += _fijas_que_varian(leida, reglas)
    return problemas


def _problemas_del_speech(
    bloque: BloqueCarga, reglas: ReglasPlataforma, contextos: RegistroContextosGuardados
) -> list[ProblemaDeDefinicion]:
    speech = reglas.speech
    assert speech is not None and bloque.speech is not None
    contexto = contextos.obtener(speech.contexto)
    problemas = [
        ProblemaDeDefinicion(p, None, bloque.segmento, CAMPO_SPEECH)
        for p in contexto.validar({"texto": bloque.speech})
    ]
    nombradas = columnas_del_speech(speech.marcador, bloque.speech)
    disponibles = len(bloque.campos) - len(reglas.columnas_fijas)
    inexistentes = [n for n in nombradas if not 1 <= n <= disponibles]
    problemas += (
        problema_de_bloques(
            CodigoBloques.SPEECH_COLUMNA_INEXISTENTE,
            f"El speech nombra la columna {n}, que su bloque no tiene",
            bloque.segmento,
            CAMPO_SPEECH,
            parametros={"n": n},
        )
        for n in inexistentes
    )
    if not inexistentes and nombradas != tuple(range(1, len(nombradas) + 1)):
        problemas.append(
            problema_de_bloques(
                CodigoBloques.SPEECH_COLUMNAS_DESORDENADAS,
                "El speech debe nombrar las columnas 1, 2, 3... por orden de aparicion",
                bloque.segmento,
                CAMPO_SPEECH,
            )
        )
    return problemas


def _fijas_que_varian(
    leida: DefinicionLeida, reglas: ReglasPlataforma
) -> list[ProblemaDeDefinicion]:
    """Una fija con `admite_variantes` falso es igual en todos los bloques, salvo la etiqueta."""
    problemas: list[ProblemaDeDefinicion] = []
    for fija in reglas.columnas_fijas:
        if fija.admite_variantes:
            continue
        primera: CampoSalida | None = None
        for bloque, vista in _pares(leida):
            for indice, campo in enumerate(vista.definicion.campos):
                if campo.nombre != fija.nombre:
                    continue
                contenido = replace(campo, etiqueta=None)
                if primera is None:
                    primera = contenido
                elif contenido != primera:
                    columna = vista.posiciones[indice]
                    problemas.append(
                        _fija_que_varia(fija.nombre, reglas.etiqueta, bloque.segmento, columna)
                    )
    return problemas


def avisos_de_plataforma(
    leida: DefinicionLeida, reglas: ReglasPlataforma
) -> list[ProblemaDeDefinicion]:
    """Lo que conviene mirar en una plataforma con speech: bloques sin el y columnas que nombra y
    estan vacias. No impiden guardar."""
    if reglas.speech is None:
        return []
    fijas = len(reglas.columnas_fijas)
    avisos: list[ProblemaDeDefinicion] = []
    for bloque, vista in _pares(leida):
        if bloque.speech is None:
            avisos.append(
                problema_de_bloques(
                    CodigoBloques.BLOQUE_SIN_SPEECH,
                    "El bloque no tiene speech",
                    bloque.segmento,
                    CAMPO_SPEECH,
                )
            )
            continue
        for n in columnas_del_speech(reglas.speech.marcador, bloque.speech):
            indice = fijas + n - 1
            if n >= 1 and indice < len(bloque.campos) and _vacia(bloque.campos[indice]):
                nombre = bloque.campos[indice].nombre
                avisos.append(
                    problema_de_bloques(
                        CodigoBloques.SPEECH_COLUMNA_VACIA,
                        f"La columna «{nombre}», que el speech usa, no tiene contenido",
                        bloque.segmento,
                        "expresion",
                        vista.posiciones[indice],
                        nombre,
                        {"n": n},
                    )
                )
    return avisos


def _vacia(campo: CampoSalida) -> bool:
    """Sin valor por defecto y sin mas contenido que texto en blanco."""
    nodos = () if campo.expresion is None else campo.expresion.nodos
    return not campo.valor_por_defecto and all(
        isinstance(nodo, NodoTexto) and not nodo.valor.strip() for nodo in nodos
    )
