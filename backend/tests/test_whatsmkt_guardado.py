"""El resumen y el guardado conjunto del mensaje con sus columnas, sin base (T-WM-B11).

El servicio real sobre los repositorios en memoria de `tests/ayudas/guardado_whatsmkt.py`. La
carrera usa dos hilos con un `threading.Lock` como candado. Datos sinteticos.
"""

import threading
from contextlib import nullcontext
from dataclasses import replace

import pytest

from app.core.entities.texto_enriquecido import CodigoTexto
from app.core.entities.textos_guardados import (
    NombreDeTextoRepetido,
    TextoDeshabilitado,
    TextoNoEncontrado,
)
from app.core.services.plataformas.whatsmkt.contexto import CLAVE_CONTEXTO_MENSAJE
from app.core.services.plataformas.whatsmkt.guardado import (
    DefinicionDesactualizada,
    MensajeNoGuardado,
    PeticionDeGuardado,
)
from app.core.services.textos_guardados.servicio import TextoInvalido
from tests.ayudas.guardado_whatsmkt import (
    DEFINICION_ID,
    Entorno,
    definicion_inicial,
    expresion,
    texto,
    variable,
)
from tests.definiciones_memoria import RepositorioEnMemoria

AGENCIA = variable("agencia")
TITULAR = variable("titular")
TITULAR_MAYUS = variable("titular", ("mayusculas",))


def pedido(*nodos, texto_id=None, nombre="Nuevo", etiquetas=None, base=None) -> PeticionDeGuardado:
    """Sin `base`, el pedido no lleva version base (solo vale para el resumen)."""
    return PeticionDeGuardado(
        texto_id,
        nombre,
        expresion(*nodos),
        etiquetas or {},
        base.id if base else None,
        base.version if base else None,
    )


def codigos(error: TextoInvalido) -> list[tuple[CodigoTexto, str | None]]:
    return [(p.problema.codigo, p.problema.codigo_contexto) for p in error.problemas]


# --- El resumen (criterios 1 a 8) -------------------------------------------------------------


def test_una_variable_sin_columna_idéntica_da_una_columna_nueva_con_su_etiqueta() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()  # version 1

    r = e.guardado.resumen(
        pedido(texto("Debes en "), AGENCIA, texto("."), texto_id=mensaje, etiquetas={1: "Agencia"})
    )

    assert r.texto == "Debes en [$MACRO3$]."
    assert (r.mensaje.id, r.mensaje.version_actual, r.mensaje.version_nueva) == (mensaje, 1, 2)
    assert r.mensaje.nombre == "Preventivo"
    assert (r.definicion.id, r.definicion.version_actual, r.definicion.version_nueva) == (1, 1, 2)
    assert [(c.macro, c.columna, c.etiqueta) for c in r.nuevas] == [(3, 4, "Agencia")]
    assert r.reusadas == ()


def test_con_una_columna_identica_se_reusa_y_no_hay_version_nueva_de_la_definicion() -> None:
    e = Entorno()

    r = e.guardado.resumen(pedido(TITULAR, texto(" "), variable("fecha_vencimiento_cuota")))

    assert r.texto == "[$MACRO1$] [$MACRO2$]"
    assert r.nuevas == ()
    assert [(c.macro, c.columna, c.etiqueta) for c in r.reusadas] == [
        (1, 2, "Nombres del titular"),
        (2, 3, "Vencimiento"),
    ]
    assert (r.definicion.version_actual, r.definicion.version_nueva) == (1, None)


def test_una_funcion_distinta_no_reusa_la_columna_y_crea_otra() -> None:
    r = Entorno().guardado.resumen(pedido(TITULAR_MAYUS, etiquetas={0: "Titular, con mayúsculas"}))

    assert r.texto == "[$MACRO3$]"
    assert [(c.macro, c.etiqueta) for c in r.nuevas] == [(3, "Titular, con mayúsculas")]


def test_un_mensaje_nuevo_no_tiene_id_ni_version_actual() -> None:
    r = Entorno().guardado.resumen(pedido(TITULAR, nombre="  Tramo 1  "))

    assert (r.mensaje.id, r.mensaje.nombre) == (None, "Tramo 1")
    assert (r.mensaje.version_actual, r.mensaje.version_nueva) == (None, 1)


def test_el_resumen_no_escribe_nada() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()

    e.guardado.resumen(pedido(AGENCIA, texto_id=mensaje))
    e.guardado.resumen(pedido(AGENCIA, nombre="Otro"))

    assert e.definicion.version == 1 and len(e.columnas()) == 3
    assert [t.nombre for t in e.repo_textos.textos.values()] == ["Preventivo"]
    assert e.repo_textos.textos[mensaje].vigente.numero == 1
    assert all(v.usada_en is None for v in e.repo_definiciones.obtener(1).versiones)


def test_sin_definicion_por_defecto_solo_texto_y_whatsapp() -> None:
    e = Entorno(con_definicion=False)

    r = e.guardado.resumen(pedido(texto("Escribe a "), variable("whatsapp")))

    assert (r.texto, r.definicion, r.nuevas, r.reusadas) == ("Escribe a [whatsapp]", None, (), ())


def test_sin_definicion_una_variable_de_la_cartera_es_variable_desconocida() -> None:
    e = Entorno(con_definicion=False)

    with pytest.raises(TextoInvalido) as error:
        e.guardado.resumen(pedido(TITULAR))

    assert codigos(error.value) == [(CodigoTexto.VARIABLE_DESCONOCIDA, None)]
    assert error.value.problemas[0].problema.nodo == 0


@pytest.mark.parametrize(
    ("nodos", "codigo", "nodo"),
    [
        ([texto("a"), variable("titular", ("no_existe",))], CodigoTexto.FUNCION_DESCONOCIDA, 1),
        ([variable("titular", ("primeros", "x"))], CodigoTexto.PARAMETRO_INVALIDO, 0),
        ([variable("macro1", ("mayusculas",))], CodigoTexto.FUNCION_NO_ADMITIDA, 0),
        ([texto("a"), variable("whatsapp", ("mayusculas",))], CodigoTexto.FUNCION_NO_ADMITIDA, 1),
        ([variable("inventada")], CodigoTexto.VARIABLE_DESCONOCIDA, 0),
    ],
)
def test_una_expresion_que_no_vale_da_su_problema_en_su_nodo(nodos, codigo, nodo) -> None:
    e = Entorno()

    with pytest.raises(TextoInvalido) as error:
        e.guardado.resumen(pedido(*nodos))

    [problema] = [p.problema for p in error.value.problemas]
    assert (problema.codigo, problema.nodo) == (codigo, nodo)


def test_una_expresion_mal_formada_es_un_problema_y_no_un_500() -> None:
    e = Entorno()

    with pytest.raises(TextoInvalido):
        e.guardado.resumen(PeticionDeGuardado(None, "x", {"nodos": "no"}))


def _seis_macros():
    nombres = ("agencia", "region", "moneda", "pagare", "documento_numero", "analista_actual")
    return [variable(n) for n in nombres]


@pytest.mark.parametrize("operacion", ["resumen", "guardar"])
def test_mas_de_cinco_macros_distintas_es_demasiadas_macros_y_no_escribe(operacion) -> None:
    e = Entorno()

    with pytest.raises(TextoInvalido) as error:
        getattr(e.guardado, operacion)(pedido(*_seis_macros(), base=e.definicion))

    [problema] = [p.problema for p in error.value.problemas]
    assert problema.codigo is CodigoTexto.REGLA_DEL_CONTEXTO
    assert problema.codigo_contexto == "demasiadas_macros"
    assert dict(problema.parametros) == {"n": 6, "maximo": 5}
    assert e.definicion.version == 1 and e.repo_textos.textos == {}


def test_una_macro_repetida_cuenta_una_vez_y_whatsapp_no_cuenta() -> None:
    e = Entorno()
    cinco = _seis_macros()[:5]

    r = e.guardado.resumen(pedido(*cinco, *cinco, variable("whatsapp")))

    assert len(r.nuevas) == 5


def test_la_misma_variable_dos_veces_usa_la_etiqueta_del_primer_nodo() -> None:
    e = Entorno()

    r = e.guardado.resumen(
        pedido(AGENCIA, texto(" y "), AGENCIA, etiquetas={2: "Segunda", 0: "Primera"})
    )

    assert r.texto == "[$MACRO3$] y [$MACRO3$]"
    assert [(c.macro, c.etiqueta) for c in r.nuevas] == [(3, "Primera")]


def test_una_etiqueta_en_un_nodo_que_no_crea_columna_se_ignora() -> None:
    e = Entorno()

    r = e.guardado.resumen(pedido(texto("a"), TITULAR, AGENCIA, etiquetas={0: "x", 1: "y", 7: "z"}))

    assert [(c.macro, c.etiqueta) for c in r.nuevas] == [(3, None)]
    assert [c.etiqueta for c in r.reusadas] == ["Nombres del titular"]  # la que ya tenia


def test_una_etiqueta_de_120_caracteres_llega_a_la_columna_nueva() -> None:
    e = Entorno()
    etiqueta = "é" * 120

    r = e.guardado.resumen(pedido(AGENCIA, etiquetas={0: etiqueta}))

    assert r.nuevas[0].etiqueta == etiqueta


# --- El guardado (criterios 9 a 13, 15 a 17) --------------------------------------------------


def test_guarda_la_definicion_con_las_columnas_al_final_y_despues_el_mensaje() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()
    guardado = pedido(
        texto("Debes en "),
        AGENCIA,
        texto(" a "),
        TITULAR_MAYUS,
        texto_id=mensaje,
        base=e.definicion,
    )

    previo = e.guardado.resumen(guardado)
    resumen = e.guardado.guardar(guardado)

    assert resumen == previo  # lo que se vio es lo que quedo, con las versiones escritas
    assert e.definicion.version == 2
    assert [c["nombre"] for c in e.columnas()] == [
        "número",
        "[$MARCRO1$]",
        "[$MARCRO2$]",
        "[$MARCRO3$]",
        "[$MARCRO4$]",
    ]
    assert e.repo_definiciones.obtener(1).versiones[0].contenido["columnas"] == e.columnas()[:3]
    assert e.repo_textos.textos[mensaje].vigente.contenido == {
        "texto": "Debes en [$MACRO3$] a [$MACRO4$]"
    }
    assert e.repo_textos.textos[mensaje].vigente.numero == 2


def test_la_definicion_se_escribe_antes_que_el_mensaje() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()
    eventos: list[str] = []
    version_de_la_definicion = e.repo_definiciones.agregar_version
    version_del_mensaje = e.repo_textos.agregar_version

    def definicion(*args, **kwargs):
        eventos.append("definicion")
        return version_de_la_definicion(*args, **kwargs)

    def texto_(*args):
        eventos.append(f"mensaje con la definicion en v{e.definicion.version}")
        return version_del_mensaje(*args)

    e.repo_definiciones.agregar_version = definicion
    e.repo_textos.agregar_version = texto_

    e.guardado.guardar(pedido(AGENCIA, texto_id=mensaje, base=e.definicion))

    assert eventos == ["definicion", "mensaje con la definicion en v2"]


def test_sin_columnas_nuevas_no_se_escribe_la_definicion_y_si_el_mensaje() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()

    resumen = e.guardado.guardar(
        pedido(TITULAR, texto(" hola"), texto_id=mensaje, base=e.definicion)
    )

    assert e.definicion.version == 1
    assert resumen.definicion.version_nueva is None and resumen.nuevas == ()
    assert e.repo_textos.textos[mensaje].vigente.contenido == {"texto": "[$MACRO1$] hola"}
    assert resumen.mensaje.version_nueva == 2


def test_un_mensaje_nuevo_es_un_texto_del_contexto_con_version_1() -> None:
    e = Entorno()

    resumen = e.guardado.guardar(pedido(AGENCIA, nombre="Tramo 1", base=e.definicion))

    [creado] = e.repo_textos.textos.values()
    assert (creado.contexto, creado.nombre, creado.vigente.numero) == (
        CLAVE_CONTEXTO_MENSAJE,
        "Tramo 1",
        1,
    )
    assert (resumen.mensaje.id, resumen.mensaje.version_actual, resumen.mensaje.version_nueva) == (
        creado.id,
        None,
        1,
    )


@pytest.mark.parametrize("nombre", [None, "", "   ", "x" * 121])
def test_un_mensaje_nuevo_sin_nombre_valido_no_escribe_nada(nombre) -> None:
    e = Entorno()

    with pytest.raises(TextoInvalido):
        e.guardado.guardar(pedido(AGENCIA, nombre=nombre, base=e.definicion))

    assert e.definicion.version == 1 and e.repo_textos.textos == {}


def test_un_nombre_repetido_no_escribe_nada_ni_la_definicion() -> None:
    e = Entorno()
    e.crear_mensaje("Preventivo")

    with pytest.raises(NombreDeTextoRepetido):
        e.guardado.guardar(pedido(AGENCIA, nombre="  PREVENTIVO ", base=e.definicion))

    assert e.definicion.version == 1 and len(e.repo_textos.textos) == 1


def test_un_texto_que_no_existe_o_es_de_otro_contexto_es_404_sin_escribir_la_definicion() -> None:
    e = Entorno()
    ajeno = e.repo_textos.crear("otro.contexto", "Ajeno", {"texto": "x"}).id

    for texto_id in (999, ajeno):
        with pytest.raises(TextoNoEncontrado):
            e.guardado.guardar(pedido(AGENCIA, texto_id=texto_id, base=e.definicion))

    assert e.definicion.version == 1


def test_un_texto_deshabilitado_es_409_sin_escribir_la_definicion() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()
    e.textos.deshabilitar(mensaje)

    with pytest.raises(TextoDeshabilitado):
        e.guardado.guardar(pedido(AGENCIA, texto_id=mensaje, base=e.definicion))

    assert e.definicion.version == 1 and e.repo_textos.textos[mensaje].vigente.numero == 1


def test_las_reglas_del_mensaje_se_validan_antes_de_escribir_la_definicion() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()

    with pytest.raises(TextoInvalido) as error:
        e.guardado.guardar(pedido(AGENCIA, texto(" 😀"), texto_id=mensaje, base=e.definicion))

    assert codigos(error.value) == [(CodigoTexto.REGLA_DEL_CONTEXTO, "mensaje_con_emoji")]
    assert e.definicion.version == 1


def test_el_tope_de_largo_es_el_de_la_configuracion_de_ahora() -> None:
    e = Entorno()
    e.whatsmkt.configuracion = replace(e.whatsmkt.configuracion, tope_mensaje=20)

    with pytest.raises(TextoInvalido) as error:
        e.guardado.guardar(pedido(AGENCIA, texto("x" * 20), base=e.definicion))

    assert codigos(error.value) == [(CodigoTexto.REGLA_DEL_CONTEXTO, "mensaje_largo")]
    assert e.definicion.version == 1


# --- El 409 de la version base (criterio 12) --------------------------------------------------


def test_si_la_version_vigente_no_es_la_base_es_definicion_desactualizada_y_no_escribe() -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()
    base = e.definicion
    e.guardado.guardar(pedido(AGENCIA, nombre="Otro", base=base))  # otro guardado: la definicion v2

    with pytest.raises(DefinicionDesactualizada) as error:
        e.guardado.guardar(pedido(variable("region"), texto_id=mensaje, base=base))

    assert (error.value.definicion_id, error.value.nombre, error.value.version) == (
        1,
        "Contactos WhatsMKT",
        2,
    )
    assert e.definicion.version == 2 and len(e.columnas()) == 4
    assert e.repo_textos.textos[mensaje].vigente.numero == 1


@pytest.mark.parametrize(
    ("definicion_id", "version_base"), [(None, None), (7, 1), (None, 1), (1, None)]
)
def test_otra_definicion_o_sin_base_tambien_es_desactualizada(definicion_id, version_base) -> None:
    e = Entorno()
    peticion = PeticionDeGuardado(
        None, "Nuevo", expresion(AGENCIA), {}, definicion_id, version_base
    )

    with pytest.raises(DefinicionDesactualizada):
        e.guardado.guardar(peticion)

    assert e.definicion.version == 1 and e.repo_textos.textos == {}


def test_sin_definicion_por_defecto_la_base_es_nula_y_si_aparece_una_es_desactualizada() -> None:
    e = Entorno(con_definicion=False)

    resumen = e.guardado.guardar(pedido(texto("Hola"), nombre="Sin columnas"))
    assert resumen.definicion is None

    e.definiciones.crear(definicion_inicial())
    e.whatsmkt.configuracion = replace(
        e.whatsmkt.configuracion, definicion_defecto_id=DEFINICION_ID
    )
    with pytest.raises(DefinicionDesactualizada) as error:
        e.guardado.guardar(pedido(texto("Hola"), nombre="Otro"))
    assert (error.value.definicion_id, error.value.version) == (1, 1)


def test_el_servidor_no_toma_numeros_de_columna_del_cliente() -> None:
    # El cliente vio la definicion con 2 macros; otro guardado agrego `agencia` como macro 3. Con
    # la base nueva, `agencia` se reusa: el texto sale con la columna vigente, no con una vieja.
    e = Entorno()
    e.guardado.guardar(pedido(AGENCIA, nombre="Primero", base=e.definicion))

    r = e.guardado.guardar(pedido(texto("En "), AGENCIA, nombre="Segundo", base=e.definicion))

    assert r.texto == "En [$MACRO3$]" and r.nuevas == () and r.reusadas[0].macro == 3
    assert e.definicion.version == 2


# --- soloDefinicion (criterio 13) -------------------------------------------------------------


def test_si_el_mensaje_falla_despues_de_la_definicion_se_informa_lo_que_quedo(monkeypatch) -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()
    peticion = pedido(AGENCIA, texto_id=mensaje, etiquetas={0: "Agencia"}, base=e.definicion)
    monkeypatch.setattr(
        e.textos,
        "agregar_version",
        lambda *_: (_ for _ in ()).throw(TextoDeshabilitado(mensaje)),
    )

    with pytest.raises(MensajeNoGuardado) as error:
        e.guardado.guardar(peticion)

    assert isinstance(error.value.causa, TextoDeshabilitado)
    guardada = error.value.definicion_guardada
    assert (guardada.id, guardada.nombre, guardada.version) == (1, "Contactos WhatsMKT", 2)
    assert e.repo_textos.textos[mensaje].vigente.numero == 1  # el mensaje no cambio
    # Un resumen nuevo sobre esa version muestra las columnas como existentes.
    de_nuevo = e.guardado.resumen(pedido(AGENCIA, texto_id=mensaje))
    assert de_nuevo.nuevas == () and [(c.macro, c.etiqueta) for c in de_nuevo.reusadas] == [
        (3, "Agencia")
    ]


def test_un_fallo_del_mensaje_sin_columnas_nuevas_no_se_envuelve(monkeypatch) -> None:
    e = Entorno()
    mensaje = e.crear_mensaje()
    monkeypatch.setattr(
        e.textos, "agregar_version", lambda *_: (_ for _ in ()).throw(TextoDeshabilitado(mensaje))
    )

    with pytest.raises(TextoDeshabilitado):
        e.guardado.guardar(pedido(TITULAR, texto_id=mensaje, base=e.definicion))


# --- La carrera (criterio 14) -----------------------------------------------------------------


class _DefinicionesQueEspera(RepositorioEnMemoria):
    """Detiene la escritura de la definicion hasta soltarla: fuerza el cruce de dos guardados."""

    def __init__(self) -> None:
        super().__init__()
        self.escribiendo = threading.Event()
        self.seguir = threading.Event()
        self.seguir.set()
        self._escritura = threading.Lock()  # el repositorio en memoria no es de varios hilos

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        self.escribiendo.set()
        assert self.seguir.wait(10)
        with self._escritura:
            return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)


def _carrera(candado):
    repo = _DefinicionesQueEspera()
    e = Entorno(candado=candado, repo_definiciones=repo)
    base = e.definicion
    repo.seguir.clear()
    resultados: dict[str, object] = {}

    def guardar(clave, variable_, nombre):
        try:
            resultados[clave] = e.guardado.guardar(pedido(variable_, nombre=nombre, base=base))
        except Exception as error:  # el resultado de cada hilo se compara abajo
            resultados[clave] = error

    a = threading.Thread(target=guardar, args=("a", variable("agencia"), "A"))
    b = threading.Thread(target=guardar, args=("b", variable("region"), "B"))
    a.start()
    assert repo.escribiendo.wait(10)  # A tiene el candado y esta a mitad de la definicion
    b.start()
    b.join(0.3)  # B espera al candado (o, sin candado, se cruza)
    repo.seguir.set()
    a.join(10)
    b.join(10)
    return e, resultados


def test_dos_guardados_a_la_vez_terminan_en_200_y_409_y_no_se_pisan() -> None:
    lock = threading.Lock()
    e, resultados = _carrera(lambda: lock)

    assert not isinstance(resultados["a"], Exception)
    assert isinstance(resultados["b"], DefinicionDesactualizada)
    assert resultados["b"].version == 2
    assert [c["expresion"]["nodos"][0]["nombre"] for c in e.columnas()[3:]] == ["agencia"]
    textos = {t.nombre: t.vigente.contenido["texto"] for t in e.repo_textos.textos.values()}
    assert textos == {"A": "[$MACRO3$]"}  # B no escribio nada


def test_sin_candado_la_version_base_frena_igual_al_segundo_guardado() -> None:
    # La prueba de la prueba: sin el candado, el cruce llega a la escritura y es la version base de
    # la definicion (D9) la que frena a uno, sin dejarle columna, version ni mensaje. Cual gana es
    # de los hilos.
    e, resultados = _carrera(nullcontext)

    ganadores = [clave for clave, r in resultados.items() if not isinstance(r, Exception)]
    perdedores = [r for r in resultados.values() if isinstance(r, DefinicionDesactualizada)]
    assert len(ganadores) == 1 and len(perdedores) == 1
    assert (perdedores[0].definicion_id, perdedores[0].nombre, perdedores[0].version) == (
        1,
        "Contactos WhatsMKT",
        2,
    )
    assert len(e.columnas()) == 4 and e.definicion.version == 2
    assert [t.nombre for t in e.repo_textos.textos.values()] == [ganadores[0].upper()]


# --- La version base y el 409 de la escritura (T-WM-B16, criterios 15 y 16) ---------------------


def test_la_definicion_se_escribe_con_la_version_base_del_plan() -> None:
    e = Entorno()
    llamadas = []
    escribir = e.repo_definiciones.agregar_version
    e.repo_definiciones.agregar_version = lambda *args, **kwargs: (
        llamadas.append(kwargs.get("version_base")) or escribir(*args, **kwargs)
    )

    e.guardado.guardar(pedido(AGENCIA, nombre="A", base=e.definicion))

    assert llamadas == [1]


class _DefinicionesQueCambian(RepositorioEnMemoria):
    """Otro guardado de la definicion (el constructor) llega entre la comparacion y la escritura."""

    def agregar_version(self, definicion_id, contenido, version_base=None, bajo_bloqueo=None):
        if version_base is not None and self.definiciones[definicion_id].vigente.numero == 1:
            super().agregar_version(
                definicion_id, self.definiciones[definicion_id].vigente.contenido
            )
        return super().agregar_version(definicion_id, contenido, version_base, bajo_bloqueo)


def test_si_la_definicion_cambia_antes_de_la_escritura_es_409_y_no_se_escribe_nada() -> None:
    e = Entorno(repo_definiciones=_DefinicionesQueCambian())
    base = e.definicion

    with pytest.raises(DefinicionDesactualizada) as error:
        e.guardado.guardar(pedido(AGENCIA, nombre="Nuevo", base=base))

    assert (error.value.definicion_id, error.value.nombre, error.value.version) == (
        1,
        "Contactos WhatsMKT",
        2,
    )
    assert len(e.columnas()) == 3 and e.definicion.version == 2  # solo la del otro guardado
    assert e.repo_textos.textos == {}
