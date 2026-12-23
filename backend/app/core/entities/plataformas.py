"""Reglas de una plataforma de destino para una definicion de columnas (RF-72, T-HI-B2).

Una plataforma (WhatsMKT, MOWA MES) declara aqui, de forma DECLARATIVA, lo que fija de un archivo
de carga. El constructor de columnas no conoce ninguna plataforma: cada modulo registra sus reglas
desde su propio paquete en un `RegistroPlataformas` (RF-14, RF-31), y tanto la validacion del
backend como la pantalla leen estas mismas reglas (`GET /definiciones-columnas/plataformas`).

La validacion exige cuatro cosas en cada columna (`services/definiciones_columnas/plataformas.py`):

1. cada columna fija esta presente;
2. en su posicion;
3. con su tipo;
4. el resto de las columnas respeta `tipo_resto` y, si `admite_mas_columnas` es falso, no hay mas
   columnas que las fijas.

`encabezado_por_posicion` NO se valida: es solo el valor por defecto del nombre de una columna
nueva. `contenido_por_defecto`, `contenido_editable` y `celda_texto` los usa el constructor para
armar la columna fija (su contenido de partida, si se puede editar y si va en celda de texto,
RF-73); no se exigen al guardar.

Con bloques (T-HI-B15) se suman: `admite_bloques`, `admite_variantes` de una columna fija (su
contenido es el mismo en todos los segmentos) y, si la plataforma declara `speech`, las columnas que
el speech nombra y lo que diga su contexto de textos.

Las posiciones cuentan desde 1 (la 1.ª columna), como las dice la pantalla; los problemas, en
cambio, ubican la columna por su posicion en el pedido desde 0, como todos los de una definicion
(RF-46).
"""

from collections.abc import Callable, Mapping, Sequence
from dataclasses import dataclass
from typing import Any

from app.core.entities.mapeo import TipoSalida


@dataclass(frozen=True)
class ColumnaFija:
    """Una columna que la plataforma fija: su nombre, su posicion (desde 1) y su tipo."""

    posicion: int
    nombre: str
    contenido_por_defecto: str | None
    tipo: TipoSalida
    celda_texto: bool = False
    contenido_editable: bool = True
    admite_variantes: bool = True  # falso: el mismo contenido en todos los segmentos


@dataclass(frozen=True)
class ReglasSpeech:
    """El speech que una plataforma lleva fuera del archivo (T-HI-B15).

    `marcador`, con `{n}`, es como el speech nombra una columna; `n = 1` es la primera tras las
    fijas. `contexto` es la clave del contexto de textos guardados, de texto plano, que valida
    `{"texto": speech}`. `maximo_columnas` es solo informativo: el limite lo exige el contexto.
    """

    marcador: str
    contexto: str
    maximo_columnas: int | None = None

    def __post_init__(self) -> None:
        if self.marcador.count("{n}") != 1:
            raise ValueError("El `marcador` de un speech lleva `{n}` una vez")


@dataclass(frozen=True)
class ReglasPlataforma:
    """Lo que una plataforma fija de una definicion de columnas.

    - `clave`: el identificador estable que se guarda con la definicion (`whatsmkt`).
    - `etiqueta`: el nombre que ve el usuario («WhatsMKT»).
    - `columnas_fijas`: las columnas fijas, con posiciones distintas y consecutivas desde 1.
    - `encabezado_por_posicion`: un patron con `{n}` (por ejemplo `[$MARCRO{n}$]`) que da el nombre
      por defecto de las columnas que siguen a las fijas, desde `n = 1`. Solo un valor por defecto.
    - `tipo_resto`: el tipo que deben tener las demas columnas; `None` las deja libres.
    - `admite_mas_columnas`: falso si la definicion no puede tener mas columnas que las fijas.
    - `speech`: el speech que la plataforma lleva aparte del archivo, o None si no lleva.
    - `admite_bloques`: si la definicion puede llevar un bloque de columnas por segmento. Falso por
      defecto: una plataforma los rechaza hasta que los declare.
    """

    clave: str
    etiqueta: str
    columnas_fijas: tuple[ColumnaFija, ...] = ()
    encabezado_por_posicion: str | None = None
    tipo_resto: TipoSalida | None = None
    admite_mas_columnas: bool = True
    speech: ReglasSpeech | None = None
    admite_bloques: bool = False

    def __post_init__(self) -> None:
        if self.speech is not None and not self.admite_bloques:
            raise ValueError(f"{self.clave!r} lleva speech: necesita `admite_bloques`")
        posiciones = [fija.posicion for fija in self.columnas_fijas]
        if posiciones != list(range(1, len(posiciones) + 1)):
            raise ValueError(
                f"Las columnas fijas de {self.clave!r} deben ir en las posiciones 1, 2, 3...: "
                f"{posiciones}"
            )
        nombres = [fija.nombre for fija in self.columnas_fijas]
        if len(set(nombres)) != len(nombres):
            raise ValueError(f"Las columnas fijas de {self.clave!r} repiten un nombre")
        if not self.clave.strip() or not self.etiqueta.strip():
            raise ValueError("Una plataforma necesita clave y etiqueta")
        if self.encabezado_por_posicion is not None and "{n}" not in self.encabezado_por_posicion:
            raise ValueError("`encabezado_por_posicion` lleva `{n}` donde va la posicion")


class PlataformaDesconocida(Exception):
    def __init__(self, clave: str) -> None:
        super().__init__(f"La plataforma {clave!r} no esta registrada")
        self.clave = clave


@dataclass(frozen=True)
class CambioDeVersion:
    """El paso de la version base de una definicion a la version nueva que se va a guardar (B10).

    Lo recibe el `RevisarCambio` de la plataforma de la definicion, DENTRO del guardado y bajo el
    bloqueo de la definicion: `base` es exactamente la version contra la que se comparo
    `version_base`, no una lectura anterior.

    - `base` y `nuevo`: el contenido guardado de cada version (`{"columnas": [...], ...}`), con las
      columnas ordenadas por `orden`.
    - `origenes`: uno por columna de `nuevo`, en su orden. El indice (desde 0) de esa columna en
      `base["columnas"]`, o `None` si la columna es nueva.
    """

    definicion_id: int
    version_base: int
    base: Mapping[str, Any]
    nuevo: Mapping[str, Any]
    origenes: tuple[int | None, ...]


@dataclass(frozen=True)
class ProblemaDeCambio:
    """Un veto de la plataforma al cambio. Sale como `regla_de_la_plataforma` (400).

    `codigo_contexto` nombra la regla (`macro_en_uso_borrar`) y `parametros` trae los valores de su
    mensaje; la interfaz de la plataforma los traduce con `<plataforma>.codigo.<codigo_contexto>`.
    `columna` es el indice de la columna en `nuevo["columnas"]` (desde 0), o `None` si el veto es
    de toda la definicion, o un indice que no existe (negativo o fuera de rango): se informa como
    de la definicion, sin error. El servicio lo traduce a la posicion de la columna en el pedido,
    como el de cualquier otro problema de una definicion.
    """

    codigo_contexto: str
    detalle: str
    columna: int | None = None
    parametros: Mapping[str, str | int] | None = None


RevisarCambio = Callable[[CambioDeVersion], Sequence[ProblemaDeCambio]]
