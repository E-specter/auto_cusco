"""Partes de una asignacion en el caso de uso (T-NUC-F7, V-11 a V-14), sin base de datos.

Reutiliza el repositorio en memoria de tests/test_ingesta_servicio.py. Datos sinteticos.
"""

from datetime import date

import pytest

from app.core.entities.carga import (
    EliminacionNoPermitida,
    PagareEnOtraParte,
    PagaresCompartidos,
    ParteCarga,
)
from tests.test_ingesta_servicio import (
    CABECERAS_10_09,
    FECHA,
    _fila_sintetica,
    _hoja,
    _pagare,
    _servicio,
)

OTRA_FECHA = date(2026, 9, 11)


def _subir(servicio, parte, *numeros, fecha=FECHA, cabeceras=None):
    """Registra y procesa una version de `parte` con los pagares `numeros`; (carga, resultado)."""
    servicio._lector.hoja = _hoja(
        *(_fila_sintetica(Pagare=_pagare(n), PAGARE=_pagare(n)) for n in numeros),
        cabeceras=cabeceras,
    )
    contenido = f"{fecha}-{parte}-{numeros}-{cabeceras}-{servicio._repositorio.ultimo_id}".encode()
    carga = servicio.registrar_carga(fecha, "sabana.xlsb", contenido, parte=parte).carga
    return carga, servicio.procesar_carga(carga.id)


def _vigentes(repo, fecha=FECHA):
    return sorted(
        c["id"] for c in repo.cargas.values() if c["fecha_corte"] == fecha and c["vigente"]
    )


@pytest.fixture
def servicio_y_repo():
    return _servicio(_hoja(_fila_sintetica()))


# ---------- nombre de la parte (V-12) ----------


def test_sin_parte_la_version_es_de_completa(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo

    carga = servicio.registrar_carga(FECHA, "a.xlsb", b"a").carga

    assert (carga.parte, carga.parte_clave) == ("Completa", "completa")


def test_el_nombre_guardado_es_el_de_la_primera_version_de_la_clave(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo

    nombres = [
        servicio.registrar_carga(FECHA, "a.xlsb", bytes([i]), parte=escrita).carga.parte
        for i, escrita in enumerate(["  Vencida ", "VENCIDA", "véncida", "vencida   "])
    ]

    assert nombres == ["Vencida"] * 4


def test_si_se_eliminan_todas_las_versiones_de_la_clave_la_proxima_fija_el_nombre(
    servicio_y_repo,
) -> None:
    servicio, repo = servicio_y_repo
    primera = servicio.registrar_carga(FECHA, "a.xlsb", b"a", parte="Vencida").carga
    servicio.procesar_carga(primera.id)
    servicio.eliminar_version(primera.id, dejar_fecha_sin_vigente=True)

    nueva = servicio.registrar_carga(FECHA, "b.xlsb", b"b", parte="VENCIDA").carga

    assert nueva.parte == "VENCIDA"


def test_el_numero_de_version_es_correlativo_por_fecha_sin_importar_la_parte(
    servicio_y_repo,
) -> None:
    servicio, _ = servicio_y_repo

    versiones = [
        servicio.registrar_carga(FECHA, "a.xlsb", bytes([i]), parte=p).carga.version
        for i, p in enumerate(["Preventiva", "Vencida", "Preventiva"])
    ]

    assert versiones == [1, 2, 3]


def test_listar_partes_de_la_usada_mas_recientemente_a_la_mas_antigua(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo
    assert servicio.listar_partes() == []
    for i, p in enumerate(["Preventiva", "Vencida", "Preventiva", "Completa"]):
        servicio.registrar_carga(FECHA, "a.xlsb", bytes([i]), parte=p)

    assert servicio.listar_partes() == [
        ParteCarga("Completa", 1),
        ParteCarga("Preventiva", 2),
        ParteCarga("Vencida", 1),
    ]
    servicio.registrar_carga(FECHA, "a.xlsb", b"z", parte=" vencida")
    assert [p.parte for p in servicio.listar_partes()] == ["Vencida", "Completa", "Preventiva"]


def test_listar_versiones_filtra_por_la_clave_de_la_parte(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo
    for i, p in enumerate(["Preventiva", "Vencida", "VÉNCIDA"]):
        servicio.registrar_carga(FECHA, "a.xlsb", bytes([i]), parte=p)

    versiones = servicio.listar_versiones(FECHA, parte="  vencida ")

    assert [v.version for v in versiones] == [3, 2]
    assert {v.parte for v in versiones} == {"Vencida"}


# ---------- vigencia por parte (V-3, V-4, V-7, V-8) ----------


def test_la_primera_version_de_cada_parte_queda_vigente_sola(servicio_y_repo) -> None:
    servicio, repo = servicio_y_repo

    a, resultado_a = _subir(servicio, "Preventiva", 1, 2)
    b, resultado_b = _subir(servicio, "Vencida", 3, 4)

    assert resultado_a.vigente and resultado_b.vigente
    assert _vigentes(repo) == [a.id, b.id]


def test_otra_version_de_una_parte_con_vigente_pregunta_aunque_otra_parte_no_tenga(
    servicio_y_repo,
) -> None:
    servicio, _ = servicio_y_repo
    a1, _ = _subir(servicio, "Preventiva", 1)

    a2, resultado = _subir(servicio, "Preventiva", 1, 2)

    assert not resultado.vigente and resultado.requiere_confirmacion
    assert resultado.id_vigente_actual == a1.id
    assert servicio.obtener(a2.id).bloqueo is None  # V-4 no es un bloqueo de V-13


def test_asignar_vigente_retira_solo_la_de_su_parte(servicio_y_repo) -> None:
    servicio, repo = servicio_y_repo
    a1, _ = _subir(servicio, "Preventiva", 1)
    b1, _ = _subir(servicio, "Vencida", 2)
    a2, _ = _subir(servicio, "Preventiva", 1, 3)

    servicio.asignar_vigente(a2.id)

    assert _vigentes(repo) == [b1.id, a2.id]
    assert not repo.cargas[a1.id]["vigente"]


def test_eliminar_la_vigente_de_una_parte_exige_confirmar_y_no_toca_las_otras(
    servicio_y_repo,
) -> None:
    servicio, repo = servicio_y_repo
    a1, _ = _subir(servicio, "Preventiva", 1)
    b1, _ = _subir(servicio, "Vencida", 2)

    with pytest.raises(EliminacionNoPermitida):
        servicio.eliminar_version(a1.id)
    servicio.eliminar_version(a1.id, dejar_fecha_sin_vigente=True)

    assert _vigentes(repo) == [b1.id]
    assert servicio.listar_versiones(FECHA, parte="preventiva") == []


def test_tras_eliminar_la_vigente_de_una_parte_la_proxima_terminada_queda_vigente(
    servicio_y_repo,
) -> None:
    servicio, repo = servicio_y_repo
    a1, _ = _subir(servicio, "Preventiva", 1)
    b1, _ = _subir(servicio, "Vencida", 2)
    servicio.eliminar_version(a1.id, dejar_fecha_sin_vigente=True)

    a2, resultado = _subir(servicio, "Preventiva", 1)

    assert resultado.vigente
    assert _vigentes(repo) == [b1.id, a2.id]


# ---------- pagare en dos partes (V-13) ----------


def test_una_version_que_comparte_pagares_con_la_vigente_de_otra_parte_queda_bloqueada(
    servicio_y_repo,
) -> None:
    servicio, repo = servicio_y_repo
    a, _ = _subir(servicio, "Preventiva", 1, 2, 3)

    b, resultado = _subir(servicio, "Vencida", 3, 4, 2)

    assert not resultado.vigente and not resultado.requiere_confirmacion
    assert servicio.obtener(b.id).bloqueo == (PagaresCompartidos("Preventiva", 2),)
    assert _vigentes(repo) == [a.id]


def test_el_bloqueo_trae_una_entrada_por_parte_de_la_que_mas_comparte_a_la_que_menos(
    servicio_y_repo,
) -> None:
    servicio, _ = servicio_y_repo
    _subir(servicio, "Zeta", 1)
    _subir(servicio, "Beta", 2, 3)
    _subir(servicio, "Alfa", 4, 5)

    c, _ = _subir(servicio, "Gama", 1, 2, 3, 4, 5)

    assert servicio.obtener(c.id).bloqueo == (
        PagaresCompartidos("Alfa", 2),  # empate con Beta: por nombre
        PagaresCompartidos("Beta", 2),
        PagaresCompartidos("Zeta", 1),
    )


def test_asignar_una_version_con_pagares_en_otra_parte_es_pagare_en_otra_parte_y_no_cambia_nada(
    servicio_y_repo,
) -> None:
    servicio, repo = servicio_y_repo
    a, _ = _subir(servicio, "Preventiva", 1, 2)
    b1, _ = _subir(servicio, "Vencida", 3)
    b2, _ = _subir(servicio, "Vencida", 2, 3)
    antes = _vigentes(repo)

    with pytest.raises(PagareEnOtraParte) as error:
        servicio.asignar_vigente(b2.id)

    assert error.value.fecha_corte == FECHA
    assert error.value.partes == [PagaresCompartidos("Preventiva", 1)]
    assert _vigentes(repo) == antes == [a.id, b1.id]


def test_la_vigente_de_la_propia_parte_no_cuenta_aunque_comparta_todo(servicio_y_repo) -> None:
    servicio, repo = servicio_y_repo
    a1, _ = _subir(servicio, "Preventiva", 1, 2)

    a2, resultado = _subir(servicio, "Preventiva", 1, 2)  # misma parte: V-4 pregunta, sin bloqueo
    servicio.asignar_vigente(a2.id)

    assert resultado.requiere_confirmacion and servicio.obtener(a2.id).bloqueo is None
    assert _vigentes(repo) == [a2.id]
    assert not repo.cargas[a1.id]["vigente"]


def test_una_version_no_vigente_de_otra_parte_no_bloquea(servicio_y_repo) -> None:
    servicio, repo = servicio_y_repo
    _subir(servicio, "Preventiva", 1)
    a2, _ = _subir(servicio, "Preventiva", 2)  # no vigente: tiene el pagare 2

    b, resultado = _subir(servicio, "Vencida", 2)

    assert resultado.vigente and servicio.obtener(b.id).bloqueo is None
    assert not repo.cargas[a2.id]["vigente"]


def test_una_version_bloqueada_que_pasa_a_vigente_pierde_el_bloqueo(servicio_y_repo) -> None:
    servicio, repo = servicio_y_repo
    a, _ = _subir(servicio, "Preventiva", 1, 2)
    b, _ = _subir(servicio, "Vencida", 2, 3)
    assert servicio.obtener(b.id).bloqueo is not None
    servicio.eliminar_version(a.id, dejar_fecha_sin_vigente=True)  # la foto envejece

    assert servicio.obtener(b.id).bloqueo is not None
    servicio.asignar_vigente(b.id)

    assert servicio.obtener(b.id).bloqueo is None
    assert _vigentes(repo) == [b.id]


def test_sin_foto_pero_con_pagares_compartidos_asignar_es_409_en_vivo(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo
    b1, _ = _subir(servicio, "Vencida", 3)
    b2, _ = _subir(servicio, "Vencida", 3, 4)  # V-4: sin foto
    assert servicio.obtener(b2.id).bloqueo is None
    _subir(servicio, "Preventiva", 4)  # ahora la otra parte tiene el pagare 4

    with pytest.raises(PagareEnOtraParte):
        servicio.asignar_vigente(b2.id)
    assert servicio.obtener(b1.id).vigente


def test_los_pagares_compartidos_con_otra_fecha_no_cuentan(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo
    _subir(servicio, "Preventiva", 1, 2, fecha=OTRA_FECHA)

    b, resultado = _subir(servicio, "Vencida", 1, 2)

    assert resultado.vigente and servicio.obtener(b.id).bloqueo is None


# ---------- cabeceras por parte (V-14) ----------


def _sin(cabeceras, nombre):
    return [c for c in cabeceras if c != nombre]


def test_frente_dia_compara_con_la_vigente_de_la_misma_parte_y_no_con_la_de_otra(
    servicio_y_repo,
) -> None:
    servicio, _ = servicio_y_repo
    a1, _ = _subir(servicio, "Preventiva", 1)
    b1, _ = _subir(servicio, "Vencida", 2)
    a2, _ = _subir(servicio, "Preventiva", 1, 3, cabeceras=_sin(CABECERAS_10_09, "Moneda"))

    cabeceras = servicio.comparar_cabeceras(a2.id)

    assert cabeceras.frente_dia.carga_id == a1.id
    assert servicio.comparar_cabeceras(b1.id).frente_dia is None  # es la vigente de su parte


def test_frente_dia_es_nulo_si_la_parte_no_tiene_vigente_ese_dia(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo
    _subir(servicio, "Preventiva", 1)
    b1, _ = _subir(servicio, "Vencida", 2)
    b2, _ = _subir(servicio, "Vencida", 5)  # no vigente: V-4 pregunta
    servicio.eliminar_version(b1.id, dejar_fecha_sin_vigente=True)  # Vencida sin vigente

    assert servicio.comparar_cabeceras(b2.id).frente_dia is None


def test_frente_anterior_salta_las_fechas_que_solo_tienen_otras_partes(servicio_y_repo) -> None:
    servicio, _ = servicio_y_repo
    dia1 = date(2026, 9, 8)
    dia2 = date(2026, 9, 9)
    a_dia1, _ = _subir(servicio, "Preventiva", 1, fecha=dia1)
    _subir(servicio, "Vencida", 2, fecha=dia2)  # ese dia solo hay otra parte
    a, _ = _subir(servicio, "Preventiva", 1, fecha=FECHA, cabeceras=_sin(CABECERAS_10_09, "Moneda"))

    cabeceras = servicio.comparar_cabeceras(a.id)

    assert cabeceras.frente_anterior.carga_id == a_dia1.id
    assert cabeceras.frente_anterior.fecha_corte == dia1


def test_frente_anterior_es_nulo_si_ninguna_fecha_anterior_tiene_vigente_de_la_parte(
    servicio_y_repo,
) -> None:
    servicio, _ = servicio_y_repo
    _subir(servicio, "Vencida", 2, fecha=date(2026, 9, 9))
    a, _ = _subir(servicio, "Preventiva", 1)

    assert servicio.comparar_cabeceras(a.id).frente_anterior is None
