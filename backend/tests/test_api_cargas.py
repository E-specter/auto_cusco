"""Pruebas de los endpoints de cargas, con un doble de prueba del caso de uso.

No tocan base de datos ni archivos reales: sustituyen la dependencia del
servicio, igual que tests/test_health_api.py.
"""

from datetime import UTC, date, datetime

import pytest
from fastapi.testclient import TestClient

from app.api.cargas import obtener_servicio
from app.core.entities.carga import (
    ArchivoIdentico,
    CargaDetalle,
    CargaNoEncontrada,
    CargaRegistrada,
    DatosCarga,
    EliminacionNoPermitida,
    EstadoCarga,
    PagareEnOtraParte,
    PagaresCompartidos,
    ParteCarga,
    ResultadoProcesamiento,
    ResumenProcesamiento,
    VersionIdentica,
    VigenciaNoPermitida,
)
from app.core.entities.sabana import Incidencia, Severidad
from app.main import app

FECHA = date(2026, 9, 10)


def _detalle(carga_id: int = 1, **cambios) -> CargaDetalle:
    valores = {
        "id": carga_id,
        "fecha_corte": FECHA,
        "version": 1,
        "estado": EstadoCarga.TERMINADA,
        "vigente": True,
        "nombre_archivo": "sabana.xlsb",
        "huella_archivo": "a" * 64,
        "tamano_bytes": 1024,
        "hoja": "VENCIDA",
        "creado_en": datetime(2026, 9, 10, 8, 0),
        "procesado_en": datetime(2026, 9, 10, 8, 1),
        "filas_total": 3,
        "filas_ingestadas": 2,
        "incidencias_error": 1,
        "incidencias_advertencia": 0,
        "incidencias_info": 2,
        "parte": "Completa",
    }
    return CargaDetalle(**(valores | cambios))


class ServicioFalso:
    def __init__(self, **comportamiento) -> None:
        self.comportamiento = comportamiento
        self.procesadas: list[int] = []
        self.registros: list[tuple] = []
        self.listados: list[tuple] = []
        self.eliminadas: list[tuple[int, bool]] = []
        self.vigentes: list[int] = []
        self.partes_pedidas: list[str | None] = []
        self.partes_de_alta: list[str | None] = []

    def _quizas_fallar(self, operacion: str) -> None:
        error = self.comportamiento.get(operacion)
        if error is not None:
            raise error

    def registrar_carga(
        self,
        fecha_corte,
        nombre_archivo,
        contenido,
        hoja="VENCIDA",
        confirmar_identico=False,
        parte=None,
    ):
        self.partes_de_alta.append(parte)
        identicas = self.comportamiento.get("identicas", [])
        if identicas and not confirmar_identico:
            raise ArchivoIdentico(fecha_corte, identicas)
        self.registros.append((fecha_corte, nombre_archivo, len(contenido), hoja))
        carga = DatosCarga(
            id=7,
            fecha_corte=fecha_corte,
            version=2,
            estado=EstadoCarga.EN_COLA,
            vigente=False,
            nombre_archivo=nombre_archivo,
            huella_archivo="b" * 64,
            hoja=hoja,
        )
        return CargaRegistrada(carga=carga, versiones_identicas=[v.version for v in identicas])

    def procesar_carga(self, carga_id: int):
        self.procesadas.append(carga_id)
        return ResultadoProcesamiento(
            carga_id=carga_id,
            estado=EstadoCarga.TERMINADA,
            vigente=True,
            resumen=ResumenProcesamiento(filas_total=2, filas_ingestadas=2),
        )

    def listar_versiones(self, fecha_corte=None, limite=50, desplazamiento=0, parte=None):
        self.listados.append((fecha_corte, limite, desplazamiento))
        self.partes_pedidas.append(parte)
        return [_detalle(1), _detalle(2, version=2, vigente=False)]

    def listar_partes(self):
        return [ParteCarga("Vencida", 3), ParteCarga("Completa", 14)]

    def obtener(self, carga_id: int):
        self._quizas_fallar("obtener")
        return _detalle(carga_id)

    def incidencias(self, carga_id, severidad=None, limite=100, desplazamiento=0):
        self._quizas_fallar("incidencias")
        incidencia = Incidencia(
            fila=3,
            columna="telefono",
            codigo="telefono_invalido",
            severidad=severidad or Severidad.ADVERTENCIA,
            detalle="Se esperaban 9 digitos iniciando en 9",
            valor_original=98765432.0,
        )
        return 5, [incidencia]

    def asignar_vigente(self, carga_id: int):
        self._quizas_fallar("asignar_vigente")
        self.vigentes.append(carga_id)

    def eliminar_version(self, carga_id: int, dejar_fecha_sin_vigente: bool = False):
        self._quizas_fallar("eliminar_version")
        self.eliminadas.append((carga_id, dejar_fecha_sin_vigente))


@pytest.fixture
def cliente():
    servicio = ServicioFalso()
    app.dependency_overrides[obtener_servicio] = lambda: servicio
    try:
        yield TestClient(app), servicio
    finally:
        app.dependency_overrides.clear()


def _con_servicio(servicio: ServicioFalso) -> TestClient:
    app.dependency_overrides[obtener_servicio] = lambda: servicio
    return TestClient(app)


def test_subir_sabana_registra_y_procesa_en_segundo_plano(cliente) -> None:
    client, servicio = cliente

    respuesta = client.post(
        "/cargas",
        data={"fecha_corte": "2026-09-10"},
        files={"archivo": ("sabana.xlsb", b"contenido binario", "application/octet-stream")},
    )

    assert respuesta.status_code == 202
    cuerpo = respuesta.json()
    assert (cuerpo["id"], cuerpo["version"], cuerpo["estado"]) == (7, 2, "en_cola")
    assert cuerpo["aviso"] is None
    assert servicio.registros == [(FECHA, "sabana.xlsb", 17, "VENCIDA")]
    assert servicio.procesadas == [7]  # la tarea de fondo corre al cerrar la respuesta


def _identica(version: int, **cambios) -> VersionIdentica:
    valores = {
        "id": version + 10,
        "version": version,
        "nombre_archivo": "sabana_sintetica.xlsb",
        "creado_en": datetime(2026, 9, 10, 13, 0, tzinfo=UTC),
        "vigente": False,
        "estado": EstadoCarga.TERMINADA,
        "parte": "Completa",
    }
    return VersionIdentica(**(valores | cambios))


def _subir_identico(servicio: ServicioFalso, **formulario):
    client = _con_servicio(servicio)
    try:
        return client.post(
            "/cargas",
            data={"fecha_corte": "2026-09-10", **formulario},
            files={"archivo": ("sabana.xlsb", b"contenido", "application/octet-stream")},
        )
    finally:
        app.dependency_overrides.clear()


def test_subir_un_archivo_ya_cargado_para_esa_fecha_es_409_con_las_versiones() -> None:
    servicio = ServicioFalso(
        identicas=[
            _identica(1, vigente=True),
            _identica(2, estado=EstadoCarga.FALLIDA, nombre_archivo="otra.xlsb"),
        ]
    )

    respuesta = _subir_identico(servicio)

    assert respuesta.status_code == 409
    assert respuesta.json() == {
        "detail": "El archivo es identico a otra version de la misma fecha",
        "codigo": "archivo_identico",
        "fecha_corte": "2026-09-10",
        "versiones_identicas": [
            {
                "id": 11,
                "version": 1,
                "nombre_archivo": "sabana_sintetica.xlsb",
                "creado_en": "2026-09-10T13:00:00Z",
                "vigente": True,
                "estado": "terminada",
                "parte": "Completa",
            },
            {
                "id": 12,
                "version": 2,
                "nombre_archivo": "otra.xlsb",
                "creado_en": "2026-09-10T13:00:00Z",
                "vigente": False,
                "estado": "fallida",
                "parte": "Completa",
            },
        ],
    }
    assert servicio.registros == [] and servicio.procesadas == []


@pytest.mark.parametrize("confirmar", ["true", "1"])
def test_subir_confirmando_el_identico_es_202_con_las_versiones_y_el_aviso(confirmar) -> None:
    servicio = ServicioFalso(identicas=[_identica(1)])

    respuesta = _subir_identico(servicio, confirmar_identico=confirmar)

    assert respuesta.status_code == 202
    assert respuesta.json()["versiones_identicas"] == [1]
    assert "identico" in respuesta.json()["aviso"]
    assert servicio.procesadas == [7]


def test_subir_un_archivo_vacio_es_400_aunque_sea_identico() -> None:
    servicio = ServicioFalso(identicas=[_identica(1)])
    client = _con_servicio(servicio)
    try:
        respuesta = client.post(
            "/cargas",
            data={"fecha_corte": "2026-09-10"},
            files={"archivo": ("sabana.xlsb", b"", "application/octet-stream")},
        )
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 400


def test_subir_archivo_vacio_o_sin_fecha(cliente) -> None:
    client, _ = cliente

    vacio = client.post(
        "/cargas",
        data={"fecha_corte": "2026-09-10"},
        files={"archivo": ("sabana.xlsb", b"", "application/octet-stream")},
    )
    sin_fecha = client.post(
        "/cargas", files={"archivo": ("sabana.xlsb", b"x", "application/octet-stream")}
    )

    assert vacio.status_code == 400
    assert sin_fecha.status_code == 422


def test_listar_versiones_por_fecha(cliente) -> None:
    client, servicio = cliente

    respuesta = client.get("/cargas", params={"fecha_corte": "2026-09-10", "limite": 10})

    assert respuesta.status_code == 200
    assert [v["id"] for v in respuesta.json()] == [1, 2]
    assert servicio.listados == [(FECHA, 10, 0)]


def test_consultar_estado_de_una_version(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/cargas/1")

    cuerpo = respuesta.json()
    assert respuesta.status_code == 200
    assert cuerpo["estado"] == "terminada" and cuerpo["vigente"] is True
    assert (cuerpo["filas_total"], cuerpo["filas_ingestadas"]) == (3, 2)
    assert cuerpo["incidencias_error"] == 1


def test_consultar_una_version_inexistente() -> None:
    client = _con_servicio(ServicioFalso(obtener=CargaNoEncontrada(9)))
    try:
        respuesta = client.get("/cargas/9")
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 404


def test_incidencias_con_total_y_filtro(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/cargas/1/incidencias", params={"severidad": "error", "limite": 1})

    cuerpo = respuesta.json()
    assert cuerpo["total"] == 5
    assert cuerpo["incidencias"][0]["severidad"] == "error"
    assert cuerpo["incidencias"][0]["valor_original"] == "98765432.0"
    assert cuerpo["incidencias"][0]["parametros"] is None


def test_incidencia_dias_atraso_no_cuadra_lleva_los_dias_calculados_en_parametros() -> None:
    from app.api.cargas import _a_incidencia
    from app.core.entities.incidencias import detalle_dias_atraso_no_cuadra

    detalle = detalle_dias_atraso_no_cuadra(5, -2)
    ok = Incidencia(4, "dias_atraso", "dias_atraso_no_cuadra", Severidad.ADVERTENCIA, detalle, "5")
    ilegible = Incidencia(
        4, "dias_atraso", "dias_atraso_no_cuadra", Severidad.ADVERTENCIA, "x", "5"
    )

    assert _a_incidencia(ok).parametros == {"calculados": -2}
    assert _a_incidencia(ilegible).parametros is None


def test_detalle_de_dias_atraso_no_cuadra_se_lee_de_vuelta() -> None:
    from app.core.entities.incidencias import (
        calculados_de_detalle,
        detalle_dias_atraso_no_cuadra,
    )

    assert calculados_de_detalle(detalle_dias_atraso_no_cuadra(5, 6)) == 6
    assert calculados_de_detalle(detalle_dias_atraso_no_cuadra(-3, -2)) == -2
    assert calculados_de_detalle("otro texto") is None


def test_asignar_vigente(cliente) -> None:
    client, servicio = cliente

    respuesta = client.post("/cargas/3/vigente")

    assert respuesta.status_code == 200
    assert servicio.vigentes == [3]


def test_asignar_vigente_a_una_version_no_terminada() -> None:
    client = _con_servicio(ServicioFalso(asignar_vigente=VigenciaNoPermitida("esta fallida")))
    try:
        respuesta = client.post("/cargas/3/vigente")
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 409


def test_eliminar_version(cliente) -> None:
    client, servicio = cliente

    respuesta = client.delete("/cargas/4", params={"dejar_fecha_sin_vigente": "true"})

    assert respuesta.status_code == 204
    assert servicio.eliminadas == [(4, True)]


def test_eliminar_la_vigente_sin_confirmar_devuelve_conflicto() -> None:
    client = _con_servicio(ServicioFalso(eliminar_version=EliminacionNoPermitida("es la vigente")))
    try:
        respuesta = client.delete("/cargas/4")
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 409
    assert "vigente" in respuesta.json()["detail"]


# ---------- partes de una asignacion (T-NUC-F7, V-11 a V-13) ----------


def _subir(servicio: ServicioFalso, **formulario):
    return _subir_identico(servicio, **formulario)


def test_subir_sin_parte_la_deja_al_servicio_con_el_valor_por_defecto() -> None:
    servicio = ServicioFalso()

    respuesta = _subir(servicio)

    assert respuesta.status_code == 202
    assert servicio.partes_de_alta == [None]


def test_subir_con_parte_la_entrega_sin_blancos_en_los_extremos() -> None:
    servicio = ServicioFalso()

    respuesta = _subir(servicio, parte="  Vencida ")

    assert respuesta.status_code == 202
    assert servicio.partes_de_alta == ["Vencida"]


@pytest.mark.parametrize("parte", ["", "   ", "\t", "x" * 41, " " + "x" * 41 + " ", "\u0301"])
def test_una_parte_vacia_o_de_mas_de_40_caracteres_es_422_y_no_crea_nada(parte: str) -> None:
    servicio = ServicioFalso()

    respuesta = _subir(servicio, parte=parte)

    assert respuesta.status_code == 422
    assert servicio.registros == [] and servicio.procesadas == []


def test_una_parte_de_exactamente_40_caracteres_es_valida() -> None:
    servicio = ServicioFalso()

    respuesta = _subir(servicio, parte=" " + "x" * 40 + " ")

    assert respuesta.status_code == 202
    assert servicio.partes_de_alta == ["x" * 40]


def test_la_version_trae_su_parte_y_su_bloqueo(cliente) -> None:
    client, _ = cliente

    cuerpo = client.get("/cargas/1").json()

    assert (cuerpo["parte"], cuerpo["bloqueo"]) == ("Completa", None)


def test_el_bloqueo_sale_con_la_parte_y_los_pagares_compartidos() -> None:
    bloqueo = (PagaresCompartidos("Vencida", 12), PagaresCompartidos("Preventiva", 3))
    client = _con_servicio(_ServicioConBloqueo(bloqueo))
    try:
        cuerpo = client.get("/cargas/1").json()
    finally:
        app.dependency_overrides.clear()

    assert cuerpo["bloqueo"] == [
        {"parte": "Vencida", "pagares": 12},
        {"parte": "Preventiva", "pagares": 3},
    ]


class _ServicioConBloqueo(ServicioFalso):
    def __init__(self, bloqueo) -> None:
        super().__init__()
        self.bloqueo = bloqueo

    def obtener(self, carga_id: int):
        return _detalle(carga_id, vigente=False, bloqueo=self.bloqueo)


def test_listar_filtra_por_parte(cliente) -> None:
    client, servicio = cliente

    respuesta = client.get("/cargas", params={"parte": "véncida"})

    assert respuesta.status_code == 200
    assert servicio.partes_pedidas == ["véncida"]


def test_listar_partes_va_antes_que_el_id_y_trae_nombre_y_versiones(cliente) -> None:
    client, _ = cliente

    respuesta = client.get("/cargas/partes")

    assert respuesta.status_code == 200
    assert respuesta.json() == [
        {"parte": "Vencida", "versiones": 3},
        {"parte": "Completa", "versiones": 14},
    ]


def test_asignar_vigente_con_pagares_en_otra_parte_es_409_con_codigo_y_partes() -> None:
    error = PagareEnOtraParte(FECHA, [PagaresCompartidos("Vencida", 12)])
    client = _con_servicio(ServicioFalso(asignar_vigente=error))
    try:
        respuesta = client.post("/cargas/3/vigente")
    finally:
        app.dependency_overrides.clear()

    assert respuesta.status_code == 409
    assert respuesta.json() == {
        "detail": "La version comparte pagares con la vigente de otra parte de la fecha",
        "codigo": "pagare_en_otra_parte",
        "fecha_corte": "2026-09-10",
        "partes": [{"parte": "Vencida", "pagares": 12}],
    }
