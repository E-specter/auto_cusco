"""`IngestaSabanaService.comparar_cabeceras` (V-9, T-NUC-F4) con el repositorio en memoria."""

from datetime import date

import pytest

from app.core.entities.carga import (
    CabeceraRenombrada,
    CargaNoEncontrada,
    EstadoCarga,
    FormatoCarga,
)
from tests.test_ingesta_servicio import _servicio

DIA = date(2026, 1, 5)


def _formato(cabeceras: list[str], columnas: dict[str, int] | None = None) -> FormatoCarga:
    return FormatoCarga(1, cabeceras, "h", {"columnas": columnas or {}})


BASE = _formato(["Pagare", "Días Atraso", "Observación"], {"pagare": 1, "dias_atraso": 2})
CAMBIADA = _formato(
    ["Pagare", "DIAS DE ATRASO", "Teléfono Alterno"], {"pagare": 1, "dias_atraso": 2}
)


class _Escena:
    """Versiones sinteticas sobre el repositorio en memoria, sin pasar por el lector."""

    def __init__(self) -> None:
        self.servicio, self.repo = _servicio()

    def version(
        self,
        fecha: date,
        formato: FormatoCarga | None = BASE,
        *,
        vigente: bool = False,
        estado: EstadoCarga = EstadoCarga.TERMINADA,
    ) -> int:
        carga = self.servicio.registrar_carga(
            fecha, "s.xlsb", f"{fecha}{len(self.repo.cargas)}".encode()
        ).carga
        self.repo.cargas[carga.id] |= {"estado": estado, "vigente": vigente, "formato": formato}
        return carga.id


def test_un_id_inexistente_lanza_carga_no_encontrada() -> None:
    with pytest.raises(CargaNoEncontrada):
        _Escena().servicio.comparar_cabeceras(99)


def test_frente_al_dia_devuelve_la_vigente_y_las_tres_diferencias() -> None:
    e = _Escena()
    vigente = e.version(DIA, BASE, vigente=True)
    nueva = e.version(DIA, CAMBIADA)

    resultado = e.servicio.comparar_cabeceras(nueva)

    dia = resultado.frente_dia
    assert (dia.carga_id, dia.fecha_corte, dia.version) == (vigente, DIA, 1)
    assert dia.diferencia.agregadas == ("Teléfono Alterno",)
    assert dia.diferencia.quitadas == ("Observación",)
    assert dia.diferencia.renombradas == (CabeceraRenombrada("Días Atraso", "DIAS DE ATRASO"),)
    assert resultado.frente_anterior is None


def test_la_version_vigente_no_se_compara_con_ella_misma() -> None:
    e = _Escena()
    vigente = e.version(DIA, BASE, vigente=True)

    assert e.servicio.comparar_cabeceras(vigente).frente_dia is None


def test_una_fecha_sin_vigente_no_tiene_frente_al_dia() -> None:
    e = _Escena()
    e.version(DIA, BASE)
    segunda = e.version(DIA, CAMBIADA)

    assert e.servicio.comparar_cabeceras(segunda).frente_dia is None


def test_frente_anterior_salta_fechas_sin_vigente_y_no_mira_las_posteriores() -> None:
    e = _Escena()
    e.version(date(2026, 1, 1), _formato(["Viejo"]), vigente=True)
    anterior = e.version(date(2026, 1, 3), BASE, vigente=True)
    e.version(date(2026, 1, 4), _formato(["Sin vigente"]))  # tiene version, pero no vigente
    e.version(date(2026, 1, 9), _formato(["Posterior"]), vigente=True)
    consultada = e.version(DIA, CAMBIADA, vigente=True)

    frente = e.servicio.comparar_cabeceras(consultada).frente_anterior

    assert (frente.carga_id, frente.fecha_corte) == (anterior, date(2026, 1, 3))
    assert frente.diferencia.agregadas == ("Teléfono Alterno",)


def test_sin_fecha_anterior_con_vigente_el_frente_anterior_es_null() -> None:
    e = _Escena()
    e.version(date(2026, 1, 1), BASE)  # sin vigente
    consultada = e.version(DIA, CAMBIADA, vigente=True)

    assert e.servicio.comparar_cabeceras(consultada).frente_anterior is None


def test_la_primera_version_de_una_fecha_solo_tiene_frente_anterior() -> None:
    e = _Escena()
    anterior = e.version(date(2026, 1, 4), BASE, vigente=True)
    primera = e.version(DIA, CAMBIADA, vigente=True)  # V-3: queda vigente sola

    resultado = e.servicio.comparar_cabeceras(primera)

    assert resultado.frente_dia is None
    assert resultado.frente_anterior.carga_id == anterior
    assert resultado.frente_anterior.diferencia.quitadas == ("Observación",)


def test_una_version_con_las_mismas_cabeceras_da_diferencias_vacias() -> None:
    e = _Escena()
    e.version(DIA, BASE, vigente=True)
    igual = e.version(DIA, _formato(["PAGARE", "dias atraso", "observacion"], {"pagare": 1}))

    diferencia = e.servicio.comparar_cabeceras(igual).frente_dia.diferencia

    assert diferencia.agregadas == diferencia.quitadas == diferencia.renombradas == ()


@pytest.mark.parametrize(
    "estado", [EstadoCarga.EN_COLA, EstadoCarga.PROCESANDO, EstadoCarga.FALLIDA]
)
def test_una_version_sin_cabeceras_leidas_devuelve_los_dos_frentes_null(estado) -> None:
    e = _Escena()
    e.version(date(2026, 1, 4), BASE, vigente=True)
    e.version(DIA, BASE, vigente=True)
    sin_leer = e.version(DIA, None, estado=estado)

    resultado = e.servicio.comparar_cabeceras(sin_leer)

    assert (resultado.frente_dia, resultado.frente_anterior) == (None, None)


def test_una_fallida_por_mapeo_guardado_invalido_compara_sin_renombradas() -> None:
    e = _Escena()
    e.version(DIA, BASE, vigente=True)
    fallida = e.version(
        DIA, FormatoCarga(1, ["Pagare", "DIAS DE ATRASO"], "h", {}), estado=EstadoCarga.FALLIDA
    )

    diferencia = e.servicio.comparar_cabeceras(fallida).frente_dia.diferencia

    assert diferencia.renombradas == ()
    assert diferencia.agregadas == ("DIAS DE ATRASO",)
    assert diferencia.quitadas == ("Días Atraso", "Observación")
