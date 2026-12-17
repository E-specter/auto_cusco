# Arquitectura

## Mapa conceptual

```mermaid
flowchart TD
    A["Sábana diaria
    (.xlsb / estructurado)"] --> B["data/sabanas/"]
    B --> C["Ingesta y cartera
    (RF-01, RF-02, RF-03)"]
    C --> D[("Base SQL
    PostgreSQL")]
    C --> E["Selección, filtrado
    y segmentación
    (RF-04 – RF-08)"]
    E --> F["Métricas en tiempo real
    (RF-25 – RF-28)"]
    E --> G["Generación de cargas
    digitales: SMS, WhatsApp,
    correo... (RF-09 – RF-15)"]
    E --> H["Generación de cargas
    VoIP (RF-16 – RF-19)"]
    G -. usa .-> M["Motor de mapeo
    y expresión de campos
    (RF-12, compartido)"]
    H -. usa .-> M
    G --> I["data/output/gestiones/
    (cargas digitales)"]
    H --> I
    D --> J["Reportería
    (RF-20 – RF-24)"]
    G -.reportes de plataforma.-> J
    H -.reportes VoIP.-> J
    J --> K["data/output/reportes/"]
    D --> L["Frontend (Astro)
    selección, métricas,
    configuración de cargas,
    reportes"]
    F --> L

    classDef pending stroke-dasharray: 4 3
    class G,H,M,J pending
```

*Los bloques con borde punteado representan piezas de backend aún no implementadas. El detalle funcional completo de cada bloque está en `docs/atomics-requirements.md` (RF-01 a RF-36); el desglose de módulos y sus dependencias en `docs/modules.md`.*

## Flujo de datos

1. **Ingesta y cartera**: se cargan sábanas diarias (formato estructurado, p. ej. `.xlsb`) en `data/sabanas/`; el sistema valida/normaliza documentos de identidad y teléfonos, detecta inconsistencias, y actualiza la cartera de productos (RF-01 – RF-03).
2. **Selección, filtrado y segmentación**: sobre la cartera vigente se seleccionan los productos de la asignación del día, se aplican filtros simples/complejos, se segmenta por atributos, se consulta el historial consolidado de gestiones multicanal, y se puede acotar la lista final a los primeros "n" registros (RF-04 – RF-08).
3. **Métricas en tiempo real**: en paralelo a la selección, se recalculan automáticamente los indicadores (capital, cuentas, segmentos, cuotas) y cualquier indicador adicional configurado por el usuario (RF-25 – RF-28).
4. **Generación de cargas**: a partir de la selección final, se generan en paralelo (a) cargas para plataformas digitales (SMS, WhatsApp, correo, etc.) y (b) cargas para plataformas VoIP. Ambas rutas comparten el mismo motor de reglas de mapeo/expresión de campos (RF-12) pero mantienen reglas de transformación y estructura independientes por plataforma (RF-09 – RF-19). Las salidas se vuelcan en `data/output/gestiones/`.
5. **Reportería**: se generan reportes a partir de múltiples fuentes — la base de datos con el histórico completo de sábanas, los reportes descargados de las plataformas digitales tras el envío de cargas, y los reportes de gestiones VoIP — hacia `data/output/reportes/` (RF-20 – RF-24).
6. **Visualización**: el frontend Astro consulta el backend (vía su API REST) para exponer selección/filtrado, métricas, configuración de cargas y reportes.

## Principio arquitectónico: puertos/adaptadores con vertical slicing (RF-30)

Todos los módulos del sistema (ver `docs/modules.md`) se diseñan bajo dos reglas combinadas:

- **Inputs/outputs y adaptadores**: cada módulo expone entradas y salidas bien definidas (puertos); la integración con sistemas externos (plataformas digitales, VoIP, CRM, bases de datos) se delega a adaptadores independientes y sustituibles. Agregar una plataforma nueva (p. ej. una VoIP adicional) implica añadir un adaptador, no modificar el núcleo del módulo.
- **Vertical slicing interno**: dentro de cada módulo, el código se organiza por caso de uso de extremo a extremo (por ejemplo, "generar carga SMS" o "generar reporte especializado") en lugar de organizarse únicamente por capas técnicas (controladores/servicios/repositorios). Esto mantiene cada módulo autocontenible, fácil de mantener y de extender sin impactar a los demás.

Este principio es la razón por la que el motor de reglas de mapeo y expresión de campos (RF-12) se modela como un módulo núcleo compartido (ver `docs/modules.md`, módulo 4) en vez de reimplementarse dentro de cada adaptador de plataforma: evita duplicación entre cargas digitales y cargas VoIP, que consumen la misma capacidad con reglas propias por plataforma.

**Implementación de referencia (Fase 0):** `backend/app/` ya sigue esta convención — `core/{entities,ports,services}` para el núcleo, `adapters/{input,output,persistence}` para la infraestructura, y `api/` para los routers HTTP. El caso de uso `health` (`core/services/health_service.py` + `core/ports/health_port.py` + `adapters/persistence/postgres_health_adapter.py` + `api/health.py`) es la vertical slice de referencia que deben replicar los casos de uso reales a partir de la Fase 1. Detalle de comandos y convenciones en `backend/AGENTS.md`.

**Funciones chicas comunes del núcleo (`backend/app/core/entities/`).** Una función que usan varios módulos o adaptadores vive una sola vez aquí, y no se copia en cada uno (RF-31; T-MM-C10, L-B1):
- `valores.py`: `vacia(valor)`, `None` o un texto en blanco. La usan los lectores de tablas (`adapters/input/celdas.py`), la segmentación y el conector MOWA MES.
- `nombres.py`: `normalizar_nombre(nombre)`, sin espacios en los extremos y en minúsculas (`casefold`). Es la clave de unicidad (`nombre_normalizado`, y con ella el 409) de las selecciones, las definiciones de carga y las versiones de speech: cambiarla cambia qué nombres chocan.

La configuración (reglas de transformación, formatos, criterios de filtrado) se prioriza sobre valores rígidos en código (RF-32), y el sistema debe poder incorporar nuevas plataformas, formatos de archivo y reglas de negocio sin modificaciones significativas en los módulos existentes (RF-31, RF-33).

**El teléfono de RF-02** (9 dígitos que empiezan con 9) se define una sola vez en `backend/app/core/entities/telefono.py` (`numero_valido`, `TELEFONO_VALIDO`, `LARGO_TELEFONO`). La usan la ingesta de la sábana (`normalizar_telefono`), la supervisión, el WhatsApp de contacto de MOWA MES y `enlace_whatsapp` del motor de texto, que no importa de `gestiones_digitales` (lo comprueba `tests/test_texto_enriquecido_arquitectura.py`; T-MM-C10, L-B4).

**La división de una carga en archivos** (por filas y por bytes medidos) es un servicio común, `backend/app/core/services/division_archivos.py` (`dividir`, `previstos_por_filas`, `tramos_por_filas`), con sus entidades en `core/entities/division_archivos.py`. No sabe de ninguna plataforma: recibe el escritor del archivo y los máximos, y cada conector arma sus propias entidades con el resultado. MOWA MES lo usa desde `plataformas/mowa_mes/division.py` con los máximos de su configuración (RF-MM-11); un conector nuevo con tope de registros o de tamaño lo reutiliza sin copiarlo (RF-31; T-MM-C10, L-B9).

## Stack tecnológico

| Capa | Tecnología | Estado |
|---|---|---|
| Frontend | Astro + TypeScript | Pantalla de bienvenida y consola de cargas implementadas (`frontend/`), siguiendo `docs/design_ui/brand_guide.json` |
| Backend | Python gestionado con **uv**, API REST con **FastAPI**, `ruff` + `pytest` | Implementado: `health` e ingesta de sábanas con versionado, bajo puertos/adaptadores, con `ruff` y `pytest` en verde |
| Base de datos | **PostgreSQL** (decidido) | PostgreSQL 18 local con base `auto_cusco` y rol `auto_cusco_app` creados; `GET /health` reporta la base disponible |
| Migraciones de base de datos | **Alembic** (decidido 2026-09-11) | Implementado: `backend/migrations/`, modelos en `backend/app/adapters/persistence/modelos.py`; migración inicial aplicada en la base local |
| Comunicación frontend↔backend | **API REST separada** (decidido) — backend Python expone endpoints, Astro los consume | Implementado: `GET /health` y los endpoints de cargas. CORS desactivado por defecto y configurable con `CORS_ORIGENES` para cuando el frontend se sirva desde otro origen |
| Disparador del procesamiento | **Bajo demanda desde el frontend** (decidido) — sin cron; el usuario sube la sábana y dispara la ingesta desde la UI | No implementado (depende de la Fase 1) |
| Ejecución de la ingesta | **En segundo plano** (decidido 2026-09-11) — el endpoint recibe el archivo y responde de inmediato; el frontend consulta el avance y el resultado | Implementado: endpoints en `api/cargas.py`, procesamiento en segundo plano dentro del mismo proceso y recuperación de versiones interrumpidas al arrancar |
| Lectura de `.xlsb` | **`python-calamine`** (decidido 2026-09-11 tras medición) — ver "Medición de lectores de sábana". **`>=0.9.0` desde 2026-10-28 (T-SAB-1):** la 0.8.2 daba 0 hojas con el `.xlsb` del 26.10 y la API respondía 400. La causa es la ruta de la carpeta desde la que se guardó el libro, que Excel graba en `xl/workbook.bin` (registro 2071, BrtAbsPath15): con 70 caracteres la 0.8.2 lee mal el registro (no es la Tabla de Excel que trae el archivo). La 0.9.0 lo lee y las sábanas de septiembre siguen igual | Implementado: `backend/app/adapters/input/lector_calamine.py` (puerto `core/ports/lector_sabana_port.py`), validado contra los cortes reales |
| Versiones de sábana por fecha de corte | **Versionado con una versión vigente por día**, elección y eliminación de versiones, cargas de fechas pasadas permitidas (evaluado 2026-09-11) — ver `docs/versionado-sabanas.md` | Implementado de extremo a extremo: tablas, caso de uso, endpoints y pantallas del frontend |

**Justificación de las decisiones:** PostgreSQL por su soporte de JSON/JSONB, útil para almacenar la información completa de cada sábana (campos variables e invariables, RF-21) y para el historial evolutivo (RF-22). API REST separada para desacoplar frontend y backend, facilitar pruebas, y dejar abierta la integración futura con otros clientes o sistemas (CRM, VoIP, plataformas digitales — alineado con RF-30). FastAPI porque su tipado con Pydantic encaja con el parseo/tipado de campos de RF-12, es async nativo y genera documentación OpenAPI automática. Disparo bajo demanda porque RF-01 pide carga vía interfaz y evita depender de infraestructura de cron desde el inicio.

**Ejecución en segundo plano:** leer, normalizar y guardar una sábana de ~46 mil filas toma decenas de segundos (ver medición abajo), demasiado para mantener abierta una petición HTTP. El endpoint devuelve un identificador de carga y el frontend consulta su estado (en cola, procesando, terminada, fallida) y el resumen de incidencias.

### Medición de lectores de sábana (2026-09-11)

Ambos lectores se midieron sobre los dos cortes reales (`09.09` y `10.09`), cada uno en un proceso aislado, con 3 repeticiones por archivo. Mediana por archivo:

| Lector | Versión | Lectura de la hoja `VENCIDA` | RAM tras leer | Pico de memoria del proceso | Normalización posterior |
|---|---|---|---|---|---|
| `python-calamine` | 0.8.2 | **0.6 – 0.7 s** | ~145 MB | ~245 MB | ~5.5 s |
| `pyxlsb` | 1.0.10 | 6.2 – 6.3 s | ~51 MB | ~92 MB | ~5.6 s |

- **Resultado idéntico:** la huella SHA-256 de todos los valores normalizados coincide entre ambos lectores en los dos cortes, columna por columna, con el mismo número de incidencias.
- **Diferencias en los tipos crudos** (absorbidas por el normalizador): `python-calamine` entrega `date` en las columnas con formato de fecha (`Vencimiento Cuota`, `Vencimientos Operativo`), `int` en algunos números enteros y `""` en celdas vacías; `pyxlsb` entrega seriales `float` y `None`. Por eso las reglas aceptan ambos tipos.
- **Recomendación:** `python-calamine`, unas 10 veces más rápido en lectura a cambio de ~150 MB más de memoria por archivo, aceptable para un servidor de uso interno. Además lee `.xlsx` y `.ods`, útil si la entidad cambia de formato (RF-33). Tras la lectura, el cuello de botella pasa a ser la normalización (~5.5 s), que es el siguiente punto a optimizar si hiciera falta.

## Primeras integraciones objetivo (decidido)

- **Plataformas digitales (RF-09 – RF-15):** las primeras a integrar son **SMS** y **WhatsApp**; correo electrónico queda para una iteración posterior. Ver `docs/modules.md`, módulo 5.
- **Plataforma VoIP (RF-16 – RF-19):** **Konnexia** es la plataforma objetivo de la primera integración (decisión del dueño del 2026-12-16). Ver `docs/modules.md`, módulo 6. Su estructura de cabeceras/campos concreta debe levantarse con el usuario o su documentación antes de implementar el adaptador (RF-18).

## Decisiones pendientes (TBD)

- Estructura exacta de cabeceras/campos que exige Konnexia y las cargas SMS/WhatsApp elegidas — se levanta al implementar cada adaptador (RF-18, RF-10).
- Proveedores concretos de SMS y WhatsApp (pasarela/API específica de cada canal) — aún no se han elegido, solo el canal.
El esquema exacto de la "sábana" (antes `TBD`) está formalizado en `docs/sabana-schema.md`, a partir de las muestras reales de `data/sabanas/` (formato `.xlsb`, BPO IMPULSE).

Las decisiones restantes deben resolverse con el usuario antes de iniciar la implementación del backend (ver [planning.md](planning.md)).
