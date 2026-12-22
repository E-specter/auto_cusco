"""Aceptacion de T-WM-B16 (fase 1): una macro en uso no cambia de numero, criterios 1 a 14.

Escrito desde el corte, sin leer la solucion. Las definiciones se crean y se versionan con
`DefinicionesColumnasService`, con `RegistroPlataformas` y el revisor de macros, sobre los dobles en
memoria de `tests/`. El revisor se importa al armar el montaje y no al cargar el archivo: hasta que
el modulo exista, las pruebas se recogen y fallan con el error de ese import.

Los valores del veto (`macro_en_uso_borrar` y `macro_en_uso_mover`) son literales: son el contrato
del corte (D6). El `detalle` es la frase de `whatsmkt-interfaz.md` §17.9 (D5). Datos sinteticos:
no hay telefonos reales.
"""

import json
import string
from collections.abc import Callable
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.api.definiciones_columnas import (
    obtener_registro_plataformas,
    obtener_servicio_definiciones,
)
from app.core.entities.plataformas import ReglasPlataforma
from app.core.services.contextos_texto import contexto_cartera
from app.core.services.definiciones_columnas.plataformas import RegistroPlataformas
from app.core.services.definiciones_columnas.servicio import (
    DefinicionesColumnasService,
    DefinicionInvalida,
)
from app.core.services.plataformas.whatsmkt.contexto import (
    CLAVE_CONTEXTO_MENSAJE,
    contexto_mensaje,
)
from app.core.services.plataformas.whatsmkt.plataforma import REGLAS_WHATSMKT
from app.core.services.seleccion_cartera.campos import CatalogoCartera
from app.core.services.textos_guardados.contextos import RegistroContextosGuardados
from app.core.services.textos_guardados.servicio import TextosGuardadosService
from app.main import app
from tests.definiciones_memoria import RepositorioEnMemoria
from tests.textos_memoria import RepositorioTextosEnMemoria

RAIZ = Path(__file__).resolve().parents[2]
CARTERA = contexto_cartera(CatalogoCartera())
TOPE = 500  # largo de prueba: los textos de estas pruebas no lo rozan
NOMBRE = "Cobranza WhatsMKT"
BORRAR = "macro_en_uso_borrar"
MOVER = "macro_en_uso_mover"
RUTA_VERSIONES = "/definiciones-columnas/{definicion_id}/versiones"
LISTA_PREVENTIVO = "«Preventivo»"
LISTA_AMBOS = "«Cobranza», «Preventivo»"
PREVENTIVO = "Hola [$MACRO1$], tu cuota [$MACRO3$]"
COBRANZA = "Pagar [$MACRO3$]"
MENSAJES_BASE = (("Preventivo", PREVENTIVO, True), ("Cobranza", COBRANZA, False))

# --- Pedidos de la definicion ----------------------------------------------------------------

SIN_ORIGEN = object()  # la creacion no lleva la clave `origen`; un pedido de version, si


def txt(valor: str) -> dict:
    return {"tipo": "texto", "valor": valor}


def var(nombre: str) -> dict:
    return {"tipo": "variable", "nombre": nombre, "funciones": []}


def col(nombre: str, *nodos: dict, origen=SIN_ORIGEN, **extra) -> dict:
    """Una columna del pedido. `origen` es su indice en la version base, o None si es nueva."""
    columna = {
        "nombre": nombre,
        "tipo": "texto",
        "celda_texto": True,
        "expresion": {"nodos": list(nodos)},
        **extra,
    }
    if origen is not SIN_ORIGEN:
        columna["origen"] = origen
    return columna


def numero(origen=SIN_ORIGEN) -> dict:
    return col("número", txt("51"), var("telefono"), origen=origen)


def titular(origen=SIN_ORIGEN) -> dict:
    return col("titular", var("titular"), origen=origen)


def vencimiento(origen=SIN_ORIGEN) -> dict:
    return col("vencimiento", var("fecha_vencimiento_cuota"), origen=origen)


def cuota(origen=SIN_ORIGEN) -> dict:
    return col("cuota", var("monto_cuota"), origen=origen)


def saldo(origen=SIN_ORIGEN) -> dict:
    return col("saldo", var("saldo_capital_pendiente"), origen=origen)


def nota(origen=SIN_ORIGEN) -> dict:
    """Una columna que no usa ningun mensaje: su borrado no debe reportar nada."""
    return col("nota", var("region"), origen=origen)


def base_columnas(*extra: dict) -> list[dict]:
    """La definicion del ejemplo: número, titular (1), vencimiento (2), cuota (3), saldo (4)."""
    return [numero(), titular(), vencimiento(), cuota(), saldo(), *extra]


def pedido(*columnas: dict) -> dict:
    """Las columnas en su orden, con `orden` 0, 1, 2..."""
    return {"columnas": [{**c, "orden": i} for i, c in enumerate(columnas)]}


def defecto(*columnas: dict) -> list[dict]:
    """Encabezados por defecto: `[$MARCROn$]` por posicion, como los pone la app (RF-WM-11, S-WM-5).

    El nombre cambia al reordenar o borrar, asi que no identifica a la columna (D1).
    """
    return [c if i == 0 else {**c, "nombre": f"[$MARCRO{i}$]"} for i, c in enumerate(columnas)]


def reemplazar(columnas: list[dict], i: int, columna: dict) -> list[dict]:
    return [*columnas[:i], columna, *columnas[i + 1 :]]


def detalle(codigo_contexto: str, n: int, lista: str) -> str:
    """Las frases de D5: el número es el de la versión guardada."""
    if codigo_contexto == BORRAR:
        inicio = f"No se puede borrar la columna {n} de la versión guardada"
    else:
        inicio = f"Este cambio movería la columna {n} de la versión guardada"
    return f"{inicio}: cambiaría las macros de {lista}. Edita primero esos mensajes."


def asertar_veto(problema, codigo_contexto: str, n: int, lista: str, columna=None) -> None:
    assert problema.problema.codigo == "regla_de_la_plataforma"
    assert problema.problema.codigo_contexto == codigo_contexto
    assert dict(problema.problema.parametros) == {"n": n, "lista": lista}
    assert problema.columna == columna
    assert problema.problema.detalle == detalle(codigo_contexto, n, lista)


def problemas_de(llamada: Callable) -> list:
    with pytest.raises(DefinicionInvalida) as error:
        llamada()
    return list(error.value.problemas)


def _revisor(textos: Callable):
    """El revisor real de WhatsMKT. Se importa aqui: el modulo lo escribe el dev de este corte."""
    from app.core.services.plataformas.whatsmkt.macros_en_uso import revisor_de_macros

    return revisor_de_macros(textos)


class Mundo:
    """La definicion de WhatsMKT, sus mensajes y el servicio con el revisor real.

    `lecturas` cuenta cada vez que el revisor pide los textos (el acceso `textos()` del D7).
    """

    def __init__(self, columnas=None, mensajes=MENSAJES_BASE, plataformas=()) -> None:
        self.defs = RepositorioEnMemoria()
        self.textos_repo = RepositorioTextosEnMemoria()
        self.textos = TextosGuardadosService(
            self.textos_repo, RegistroContextosGuardados([contexto_mensaje(lambda: TOPE)])
        )
        self.lecturas = 0
        self.registro = RegistroPlataformas()
        self.registro.registrar(REGLAS_WHATSMKT, revisar_cambio=_revisor(self._leer_textos))
        for reglas in plataformas:
            self.registro.registrar(reglas)
        self.servicio = DefinicionesColumnasService(self.defs, CARTERA, self.registro)
        self.base = self.servicio.crear(
            {
                "nombre": NOMBRE,
                "plataforma": "whatsmkt",
                **pedido(*(columnas if columnas is not None else base_columnas())),
            }
        ).definicion.id
        self.ids: dict[str, int] = {}
        for nombre, texto, habilitado in mensajes:
            texto_guardado = self.textos_repo.crear(
                CLAVE_CONTEXTO_MENSAJE, nombre, {"texto": texto}
            )
            self.ids[nombre] = texto_guardado.id
            if not habilitado:
                self.textos_repo.deshabilitar(texto_guardado.id)

    def _leer_textos(self) -> TextosGuardadosService:
        self.lecturas += 1
        return self.textos

    def versionar(
        self,
        *columnas: dict,
        version_base: int = 1,
        definicion_id: int | None = None,
        nombre: str = NOMBRE,
        plataforma: str | None = "whatsmkt",
    ):
        dato = {"nombre": nombre, **pedido(*columnas)}
        if plataforma is not None:
            dato["plataforma"] = plataforma
        return self.servicio.agregar_version(
            definicion_id if definicion_id is not None else self.base,
            dato,
            version_base=version_base,
        )

    def versiones(self) -> int:
        return len(self.defs.obtener(self.base).versiones)

    def columnas_vigentes(self) -> list:
        return self.defs.obtener(self.base).vigente.contenido["columnas"]


def mundo_por_defecto() -> Mundo:
    """La base del ejemplo con los encabezados por defecto `[$MARCROn$]`: el caso real."""
    return Mundo(columnas=defecto(*base_columnas()))


@pytest.fixture
def mundo() -> Mundo:
    return Mundo()


@pytest.fixture
def http(mundo: Mundo) -> TestClient:
    app.dependency_overrides[obtener_servicio_definiciones] = lambda: mundo.servicio
    app.dependency_overrides[obtener_registro_plataformas] = lambda: mundo.registro
    return TestClient(app)


# --- El veto: borrar (criterios 1, 2 y 3) -------------------------------------------------------


def test_criterio_01_borrar_la_cuota_en_uso_es_un_veto_y_no_escribe(mundo: Mundo) -> None:
    problemas = problemas_de(
        lambda: mundo.versionar(numero(0), titular(1), vencimiento(2), saldo(4))
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], BORRAR, 4, LISTA_AMBOS, columna=None)
    assert mundo.versiones() == 1, "no se escribe ninguna version"
    assert mundo.textos_repo.obtener(mundo.ids["Preventivo"]).vigente.numero == 1


def test_criterio_02_borrar_el_vencimiento_desplaza_la_cuota_y_veta_con_n_3(mundo: Mundo) -> None:
    problemas = problemas_de(lambda: mundo.versionar(numero(0), titular(1), cuota(3), saldo(4)))

    assert len(problemas) == 1
    asertar_veto(problemas[0], BORRAR, 3, LISTA_AMBOS, columna=None)
    assert mundo.versiones() == 1


def test_criterio_03_borrar_el_saldo_sin_uso_se_guarda(mundo: Mundo) -> None:
    vista = mundo.versionar(numero(0), titular(1), vencimiento(2), cuota(3))

    assert vista.version.numero == 2
    assert len(mundo.columnas_vigentes()) == 4


# --- El veto: mover (criterios 4, 5 y 6) --------------------------------------------------------


def test_criterio_04_intercambiar_la_cuota_y_el_saldo_mueve_la_cuota(mundo: Mundo) -> None:
    problemas = problemas_de(
        lambda: mundo.versionar(numero(0), titular(1), vencimiento(2), saldo(4), cuota(3))
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], MOVER, 4, LISTA_AMBOS, columna=4)
    assert mundo.versiones() == 1


@pytest.mark.parametrize(
    "nueva",
    [
        pytest.param(lambda: col("extra", txt("x"), origen=None), id="insertar"),
        pytest.param(lambda: col("titular (copia)", var("titular"), origen=None), id="duplicar"),
    ],
)
def test_criterio_05_insertar_o_duplicar_antes_de_la_cuota_la_mueve(mundo: Mundo, nueva) -> None:
    problemas = problemas_de(
        lambda: mundo.versionar(numero(0), titular(1), nueva(), vencimiento(2), cuota(3), saldo(4))
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], MOVER, 4, LISTA_AMBOS, columna=4)


def test_criterio_05_agregar_una_columna_al_final_se_guarda(mundo: Mundo) -> None:
    vista = mundo.versionar(*base_columnas(col("extra", txt("x"), origen=None)))

    assert vista.version.numero == 2


def test_criterio_06_borrar_el_vencimiento_y_poner_otra_en_su_lugar_se_guarda(mundo: Mundo) -> None:
    vista = mundo.versionar(
        numero(0), titular(1), col("otra", var("agencia"), origen=None), cuota(3), saldo(4)
    )

    assert vista.version.numero == 2, "ninguna macro en uso cambia de numero"


# --- Varias causas (criterio 7) -----------------------------------------------------------------


def test_criterio_07_varias_causas_un_veto_cada_una_en_orden_sin_la_de_nadie() -> None:
    mundo = Mundo(columnas=base_columnas(nota()))

    problemas = problemas_de(lambda: mundo.versionar(numero(0), vencimiento(2), saldo(4)))

    assert [p.problema.codigo_contexto for p in problemas] == [BORRAR, BORRAR]
    asertar_veto(problemas[0], BORRAR, 2, LISTA_PREVENTIVO, columna=None)
    asertar_veto(problemas[1], BORRAR, 4, LISTA_AMBOS, columna=None)
    assert mundo.versiones() == 1


def test_criterio_07_el_orden_es_borrar_primero_y_luego_mover_de_menor_a_mayor_n() -> None:
    # Se borra el vencimiento (n = 3); la cuota (macro 3) y el titular (macro 1) cambian de sitio.
    mundo = Mundo()
    problemas = problemas_de(
        lambda: mundo.versionar(
            numero(0),
            col("cuota", var("monto_cuota"), origen=3),
            col("titular", var("titular"), origen=1),
            saldo(4),
        )
    )

    orden = [(p.problema.codigo_contexto, dict(p.problema.parametros)["n"]) for p in problemas]
    assert orden == [(BORRAR, 3), (MOVER, 2), (MOVER, 4)]


# --- Lo que no es veto (criterio 8) -------------------------------------------------------------


def test_criterio_08_cambiar_en_su_lugar_una_columna_en_uso_con_origen_se_guarda(
    mundo: Mundo,
) -> None:
    titular_nuevo = col("titular nuevo", var("agencia"), origen=1)
    cuota_etiquetada = {**cuota(3), "etiqueta": "Monto de la cuota"}

    vista = mundo.versionar(numero(0), titular_nuevo, vencimiento(2), cuota_etiquetada, saldo(4))

    assert vista.version.numero == 2


# --- Que cuenta como uso (criterio 9) -----------------------------------------------------------


def test_criterio_09_una_macro_que_solo_usa_una_version_anterior_no_cuenta(mundo: Mundo) -> None:
    mundo.textos_repo.habilitar(mundo.ids["Cobranza"])
    mundo.textos_repo.agregar_version(mundo.ids["Cobranza"], {"texto": "Pagar hoy"})
    mundo.textos_repo.agregar_version(mundo.ids["Preventivo"], {"texto": "Hola [$MACRO1$]"})

    vista = mundo.versionar(numero(0), titular(1), vencimiento(2), saldo(4))

    assert vista.version.numero == 2, "la macro 3 solo estaba en versiones anteriores"


def test_criterio_09_un_mensaje_con_una_macro_que_la_base_no_tiene_no_veta() -> None:
    mundo = Mundo(mensajes=(("Otro", "Hola [$MACRO7$]", True),))

    vista = mundo.versionar(numero(0), titular(1), vencimiento(2), saldo(4))

    assert vista.version.numero == 2


# --- Sin origen (criterio 10) -------------------------------------------------------------------


def test_criterio_10a_sin_origen_mismas_columnas_en_el_mismo_orden_se_guarda() -> None:
    mundo = mundo_por_defecto()

    vista = mundo.versionar(
        *defecto(numero(None), titular(None), vencimiento(None), cuota(None), saldo(None))
    )

    assert vista.version.numero == 2


def test_criterio_10a_sin_origen_una_mas_al_final_se_guarda() -> None:
    mundo = mundo_por_defecto()

    vista = mundo.versionar(
        *defecto(
            numero(None),
            titular(None),
            vencimiento(None),
            cuota(None),
            saldo(None),
            col("extra", txt("x"), origen=None),
        )
    )

    assert vista.version.numero == 2


def test_criterio_10b_sin_origen_borrar_una_intermedia_con_macro_posterior_en_uso_veta() -> None:
    # Se borra el vencimiento (n = 3): la cuota, en uso, baja de la 3 a la 2 y los encabezados se
    # renumeran. El veto nombra la columna borrada, no la que cambio de numero.
    mundo = mundo_por_defecto()

    problemas = problemas_de(
        lambda: mundo.versionar(*defecto(numero(None), titular(None), cuota(None), saldo(None)))
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], BORRAR, 3, LISTA_AMBOS, columna=None)
    assert mundo.versiones() == 1


def test_criterio_10c_sin_origen_mover_una_en_uso_veta() -> None:
    mundo = mundo_por_defecto()
    intercambiadas = defecto(
        numero(None), titular(None), vencimiento(None), saldo(None), cuota(None)
    )

    problemas = problemas_de(lambda: mundo.versionar(*intercambiadas))

    assert len(problemas) == 1
    asertar_veto(problemas[0], MOVER, 4, LISTA_AMBOS, columna=4)
    assert mundo.versiones() == 1


def test_criterio_10d_sin_origen_contenido_editado_en_su_lugar_se_guarda() -> None:
    # Ningun paso encuentra otra columna para el contenido nuevo: el paso 3 la toma en su lugar.
    mundo = mundo_por_defecto()
    editada = col("[$MARCRO3$]", var("monto_cuota"), txt(" (ajustada)"), origen=None)

    vista = mundo.versionar(
        *reemplazar(
            defecto(numero(None), titular(None), vencimiento(None), cuota(None), saldo(None)),
            3,
            editada,
        )
    )

    assert vista.version.numero == 2


def test_criterio_10d_sin_origen_solo_cambia_el_nombre_y_se_guarda() -> None:
    mundo = mundo_por_defecto()
    renombrada = col("monto de la cuota", var("monto_cuota"), origen=None)

    vista = mundo.versionar(
        *reemplazar(
            defecto(numero(None), titular(None), vencimiento(None), cuota(None), saldo(None)),
            3,
            renombrada,
        )
    )

    assert vista.version.numero == 2


def test_criterio_10e_sin_origen_otro_nombre_y_otro_contenido_veta() -> None:
    mundo = mundo_por_defecto()
    otra = col("pago", var("agencia"), origen=None)

    problemas = problemas_de(
        lambda: mundo.versionar(
            *reemplazar(
                defecto(numero(None), titular(None), vencimiento(None), cuota(None), saldo(None)),
                3,
                otra,
            )
        )
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], BORRAR, 4, LISTA_AMBOS, columna=None)
    assert mundo.versiones() == 1


def test_criterio_10f_dos_columnas_de_igual_contenido_sin_mover_nada_se_guarda() -> None:
    # La base ya tiene dos columnas con el mismo contenido (cuota y su copia, en 3 y 5).
    copia = col("copia de la cuota", var("monto_cuota"))
    mundo = Mundo(columnas=defecto(*base_columnas(copia)))

    vista = mundo.versionar(
        *defecto(
            numero(None),
            titular(None),
            vencimiento(None),
            cuota(None),
            saldo(None),
            col("copia de la cuota", var("monto_cuota"), origen=None),
        )
    )

    assert vista.version.numero == 2


def test_criterio_10g_con_origen_duplicar_al_final_se_guarda_y_no_confunde_la_original() -> None:
    # El titular se duplica con origen en la original: la copia es nueva, y la 1 sigue en uso.
    mundo = Mundo()

    vista = mundo.versionar(
        numero(0),
        titular(1),
        vencimiento(2),
        cuota(3),
        saldo(4),
        col("titular (copia)", var("titular"), origen=None),
    )

    assert vista.version.numero == 2


def test_criterio_10g_con_origen_duplicar_antes_de_una_en_uso_es_veto_mover_de_esa() -> None:
    mundo = Mundo()

    problemas = problemas_de(
        lambda: mundo.versionar(
            numero(0),
            titular(1),
            col("titular (copia)", var("titular"), origen=None),
            vencimiento(2),
            cuota(3),
            saldo(4),
        )
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], MOVER, 4, LISTA_AMBOS, columna=4)


@pytest.mark.parametrize(
    "orden",
    [
        pytest.param(("cuota A", "cuota B"), id="A_antes"),
        pytest.param(("cuota B", "cuota A"), id="B_antes"),
    ],
)
def test_criterio_10h_dos_columnas_nuevas_que_reclaman_la_misma_no_se_adivinan(
    orden: tuple[str, str],
) -> None:
    # Dos columnas nuevas con el contenido de la cuota: el paso 2 no adivina, y ni el orden en
    # que aparecen cambia el resultado. La cuota, en uso, queda sin descendiente: borrada (n = 4).
    primera, segunda = orden
    mundo = Mundo()
    lista = [
        numero(None),
        titular(None),
        col(primera, var("monto_cuota"), origen=None),
        saldo(None),
        col(segunda, var("monto_cuota"), origen=None),
    ]

    problemas = problemas_de(lambda: mundo.versionar(*lista))

    assert len(problemas) == 1
    asertar_veto(problemas[0], BORRAR, 4, LISTA_AMBOS, columna=None)


def test_criterio_10_mixto_columna_sin_origen_con_nombre_ajeno_es_nueva(mundo: Mundo) -> None:
    # La «cuota» sin origen queda en la posicion 3, pero esa posicion ya la reclama «cuota (copia)»
    # con origen 3: la sin origen es nueva, y la macro 3 se mueve a la posicion 5.
    problemas = problemas_de(
        lambda: mundo.versionar(
            numero(0),
            titular(1),
            vencimiento(2),
            col("cuota", var("monto_cuota"), origen=None),
            saldo(4),
            col("cuota (copia)", var("monto_cuota"), origen=3),
        )
    )

    assert len(problemas) == 1
    asertar_veto(problemas[0], MOVER, 4, LISTA_AMBOS, columna=5)


# --- Toda definicion whatsmkt (criterio 11) -----------------------------------------------------


def test_criterio_11_la_regla_vale_para_toda_definicion_whatsmkt_y_no_para_otra_plataforma() -> (
    None
):
    otra = ReglasPlataforma(clave="otra_plataforma", etiqueta="Otra plataforma")
    mundo = Mundo(plataformas=(otra,))
    copia = mundo.servicio.crear(
        {"nombre": "Copia WhatsMKT", "plataforma": "whatsmkt", **pedido(*base_columnas())}
    ).definicion.id
    sin_plataforma = mundo.servicio.crear(
        {"nombre": "Sin plataforma", **pedido(*base_columnas())}
    ).definicion.id
    de_otra = mundo.servicio.crear(
        {"nombre": "De otra", "plataforma": "otra_plataforma", **pedido(*base_columnas())}
    ).definicion.id
    sin_la_cuota = (numero(0), titular(1), vencimiento(2), saldo(4))

    problemas = problemas_de(
        lambda: mundo.versionar(*sin_la_cuota, definicion_id=copia, nombre="Copia WhatsMKT")
    )
    assert len(problemas) == 1
    asertar_veto(problemas[0], BORRAR, 4, LISTA_AMBOS, columna=None)

    vista_sin = mundo.versionar(
        *sin_la_cuota, definicion_id=sin_plataforma, nombre="Sin plataforma", plataforma=None
    )
    vista_otra = mundo.versionar(
        *sin_la_cuota,
        definicion_id=de_otra,
        nombre="De otra",
        plataforma="otra_plataforma",
    )
    assert vista_sin.version.numero == 2
    assert vista_otra.version.numero == 2


# --- Por HTTP (criterios 12 y 13) ---------------------------------------------------------------


def test_criterio_12_por_http_el_400_trae_el_veto_con_sus_campos(
    http: TestClient, mundo: Mundo
) -> None:
    cuerpo = {
        "nombre": NOMBRE,
        "plataforma": "whatsmkt",
        **pedido(numero(0), titular(1), vencimiento(2), saldo(4)),
        "version_base": 1,
    }

    respuesta = http.post(RUTA_VERSIONES.format(definicion_id=mundo.base), json=cuerpo)

    assert respuesta.status_code == 400, respuesta.text
    cuerpo_error = respuesta.json()
    assert cuerpo_error["codigo"] == "definicion_invalida"
    (problema,) = cuerpo_error["problemas"]
    assert problema["codigo"] == "regla_de_la_plataforma"
    assert problema["codigo_contexto"] == BORRAR
    assert problema["parametros"] == {"n": 4, "lista": LISTA_AMBOS}
    assert problema["columna"] is None
    assert problema["detalle"] == detalle(BORRAR, 4, LISTA_AMBOS)
    assert mundo.versiones() == 1


@pytest.mark.parametrize("idioma", ["es", "en"])
def test_criterio_12_los_textos_del_veto_en_es_y_en_se_completan_sin_llaves(idioma: str) -> None:
    textos = json.loads(
        (RAIZ / "frontend" / "src" / "i18n" / f"{idioma}.json").read_text(encoding="utf-8")
    )
    mundo_borrar = Mundo()
    mundo_mover = Mundo()
    veto_borrar = problemas_de(
        lambda: mundo_borrar.versionar(numero(0), titular(1), vencimiento(2), saldo(4))
    )[0]
    veto_mover = problemas_de(
        lambda: mundo_mover.versionar(numero(0), titular(1), vencimiento(2), saldo(4), cuota(3))
    )[0]

    for veto in (veto_borrar, veto_mover):
        clave = f"whatsmkt.codigo.{veto.problema.codigo_contexto}"
        plantilla = textos[clave]
        campos = {c for _, c, _, _ in string.Formatter().parse(plantilla) if c is not None}
        assert campos == {"n", "lista"}, clave
        texto = plantilla.format(**dict(veto.problema.parametros))
        assert "{" not in texto and "}" not in texto, clave


def test_criterio_13_el_registro_real_tiene_revisor_para_whatsmkt() -> None:
    registro = obtener_registro_plataformas()

    assert "whatsmkt" in registro
    assert registro.revisor("whatsmkt") is not None


# --- Los textos solo se leen cuando hace falta (criterio 14) -----------------------------------


def test_criterio_14_guardar_sin_borrar_ni_mover_una_macro_no_lee_los_textos() -> None:
    mundo = Mundo()

    mundo.versionar(*base_columnas(col("extra", txt("x"), origen=None)))
    mundo.versionar(
        numero(0),
        col("titular cambiado", var("agencia"), origen=1),
        vencimiento(2),
        {**cuota(3), "etiqueta": "Cuota"},
        saldo(4),
        col("extra", txt("x"), origen=5),
        version_base=2,
    )

    assert mundo.versiones() == 3
    assert mundo.lecturas == 0


def test_criterio_14_control_borrar_una_macro_en_uso_si_lee_los_textos() -> None:
    mundo = Mundo()

    problemas_de(lambda: mundo.versionar(numero(0), titular(1), vencimiento(2), saldo(4)))

    assert mundo.lecturas >= 1, "la prueba de arriba solo vale si el revisor puede leer"
