# Generación de archivos de carga (RF-09, RF-13, RF-15)

Cómo se convierte una selección de cartera en un archivo listo para subir a una plataforma. Une tres piezas que ya existían por separado: la **selección** (`consulta-cartera.md`), las **reglas de mapeo campo por campo** (`mapeo-campos.md`) y la **escritura del archivo** en el formato que pida el destino.

## 1. El recorrido

1. El usuario arma su selección en la pantalla de cartera: fecha de corte, filtros, orden y cuántos productos quiere.
2. Elige o escribe una **definición de carga**: qué columnas tiene el archivo y cómo se llena cada una.
3. **Previsualiza:** ve las primeras filas tal como van a quedar y los errores que haya, sin generar nada.
4. **Genera:** descarga el archivo en XLSX, CSV o JSON.

La generación queda disponible apenas termina la selección, sin pasos intermedios (RF-15).

## 2. Endpoints

| Método | Ruta | Para qué |
|---|---|---|
| `GET` | `/archivos-carga/formatos` | Formatos disponibles y qué opciones admite cada uno, con su tipo, su valor por defecto y sus límites |
| `POST` | `/archivos-carga/previsualizacion` | Primeras filas y errores, en JSON |
| `POST` | `/archivos-carga` | El archivo completo, para descargar |

> `/cargas` es otra cosa: son las **versiones de sábana** que se suben (ver `versionado-sabanas.md`). `/archivos-carga` son los archivos que salen hacia las plataformas.

Los filtros y el orden usan **la misma sintaxis que `/cartera`** (`campo:operador:valor`, orden `campo` o `-campo`), para que lo que el usuario armó en la pantalla de selección se reutilice tal cual.

Cuerpo de las dos operaciones `POST`:

```json
{
  "fecha_corte": "2026-09-10",
  "formato": "csv",
  "cantidad": 5000,
  "filtros": ["segmento_financiero:igual:1. Preventiva", "telefono:no_vacio"],
  "orden": "-saldo_capital_pendiente",
  "definicion": {
    "nombre": "SMS preventiva",
    "campos": [
      {"nombre": "anexo", "plantilla": "1010", "tipo": "numero"},
      {"nombre": "numero", "plantilla": "51[@telefono]"},
      {"nombre": "deuda", "plantilla": "[@saldo_capital_pendiente]", "tipo": "financiero"},
      {"nombre": "vence", "plantilla": "[@fecha_vencimiento_cuota]", "tipo": "fecha",
       "formato_fecha": "%d/%m/%Y"}
    ]
  },
  "opciones": {"delimitador": ";"}
}
```

La definición viaja completa en cada llamada porque **todavía no se guarda en la base**. Cuando se pueda guardar, el cuerpo llevará su identificador en vez del detalle; el resto del contrato no cambia.

### Respuestas

- **Previsualización:** `cabeceras`, una muestra de `filas`, `disponibles` (el total de la selección completa, no el de la muestra), `solicitados` (lo pedido, no la muestra), `generados`, `suficiente`, `completa`, la lista de `errores` con su fila y su campo, y los productos excluidos: `excluidos` (la cantidad) y `exclusiones` (por fila: `fila`, `pagare`, `codigo` de `CodigoTexto` y `detalle`). Siempre presentes: sin segmentación o sin productos fuera de un segmento, `0` y lista vacía. Lo que se evalúa en la previsualización es la muestra, `min(solicitados, 20)`: `generados` y `excluidos` son de esa muestra y cierran con `generados + excluidos = min(disponibles, muestra)`; la descarga recorre todo lo pedido y cierra con `min(disponibles, solicitados)` (ver [motor-texto-enriquecido.md](motor-texto-enriquecido.md), §20).
- **Generación:** el archivo, con `Content-Disposition` para el nombre y el resumen en cabeceras `X-Carga-Generados`, `X-Carga-Disponibles`, `X-Carga-Solicitados`, `X-Carga-Suficiente`, `X-Carga-Errores` y `X-Carga-Excluidos`. La fecha de envío con la que se genera (RF-55) no viaja en cabecera: la dice la previsualización. El detalle de los errores se consulta en la previsualización, porque el cuerpo ya es el archivo.

`suficiente` en `false` significa que había menos productos que los pedidos (RF-08): el archivo se genera igual, con los que hay.

### Errores

| Situación | Respuesta |
|---|---|
| La fecha no tiene versión vigente | `404` |
| Filtro, orden o plantilla mal escritos | `400` |
| Formato inexistente, cantidad fuera de rango, definición sin campos | `422` |

Una plantilla inválida se rechaza **antes de consultar la base**: no se paga una consulta para descubrir un error de escritura.

## 3. Formatos

| Formato | Opciones | Notas |
|---|---|---|
| `xlsx` | `con_cabeceras`, `hoja` | El texto se queda como texto: el pagaré y el documento no pierden sus ceros a la izquierda. Las fechas van como fecha nativa de Excel |
| `csv` | `delimitador`, `codificacion`, `con_cabeceras` | Fin de línea `\r\n` (RFC 4180). `utf-8-sig` hace que Excel abra el archivo con las tildes correctas |
| `json` | `codificacion`, `sangria` | Lista de objetos, con las claves en el orden de las cabeceras. Un campo vacío sale como `null` |

Agregar un formato es agregar su adaptador en `backend/app/adapters/output/exportadores/` y una entrada en el registro; ni el núcleo ni los demás formatos cambian (RF-14).

### Tres detalles que evitan datos alterados

- **Una celda vacía queda vacía** en los tres formatos: nunca un cero ni una fecha inventada.
- **Un salto de línea dentro de un texto sale siempre como LF en el XLSX**, en Windows y en Linux (T-MTE-B17): la hoja es la misma en los dos sistemas. En Windows, openpyxl (modo `write_only`) escribe la hoja en un temporal de texto y cada LF sale CR LF; el exportador lo deshace al terminar, solo en las hojas y con la API pública del zip (un CR LF que ya traía el dato sale igual en los dos). Un lector XML lee el salto como LF en cualquier caso: lo que se fija es el contenido del archivo, que ya no depende del sistema.
- **Los números decimales pierden los ceros a la derecha** tanto en JSON como en XLSX, porque ambos los guardan como número. Un importe que deba verse siempre con dos decimales corresponde declararlo `financiero`, que produce texto con el formato exacto.
- **Si un carácter no cabe en la codificación pedida** (por ejemplo latin-1) o Excel no lo admite en una celda, la generación falla con un aviso claro en vez de entregar un archivo con el dato cambiado.

El nombre del archivo sale del nombre de la definición, pasado a ASCII y sin separadores de ruta: lo escribe el usuario y termina en una cabecera HTTP y en el disco.

### Protección contra fórmulas (RF-53)

Un texto que una hoja de cálculo podría tomar por fórmula no debe ejecutarse al abrir el archivo. La protección es distinta por formato y el contenido del XLSX no cambia nunca:

| Formato | Qué hace |
|---|---|
| `xlsx` | Un texto que empieza con `=` se escribe con el tipo de texto explícito (`inlineStr`, igual que los demás textos), no como fórmula. Sin apóstrofo y sin `quotePrefix`: la celda dice exactamente lo que dice el texto. Los que empiezan con `+`, `-` o `@` ya salían como texto. No es una opción |
| `csv` | Un valor que es **texto** en la tabla y empieza con `=`, `+`, `-`, `@`, tabulación o retorno de carro lleva un apóstrofo delante. **Excepción:** un texto que es solo un número con signo (`-1,234.56`, `+51900000001`, `-5`) no se toca, porque no es una fórmula y el apóstrofo rompería la carga. `-2+3` sí se protege. Solo cuenta lo que es `str`: un importe, un entero, una fecha o un booleano no se tocan, aunque su texto empiece con `-`. **Las cabeceras se protegen igual**: un nombre de columna de una definición compartida (RF-51) es un valor exportado como cualquier otro |
| `json` | Sin cambios |

- **La opción `proteger_formulas`** (`OpcionesArchivo`, activa por defecto) solo afecta al CSV; con `false` el CSV (cabeceras incluidas) sale exactamente como antes. Todavía **no se expone en `/archivos-carga`**: la guardará la definición y llegará con las definiciones guardadas (B4b). El contrato de la API no cambia.
- **Qué es "solo un número".** Un signo opcional, un dígito y luego solo dígitos, puntos y comas, todo ASCII. Es más estricto que la expresión regular del diseño en dos casos, y siempre del lado de proteger: los dígitos de otros alfabetos no cuentan como número y un salto de línea al final tampoco. Se comprueba carácter a carácter, sin expresiones regulares por celda.
- **Las dos excepciones a RF-54:** un texto que antes salía como fórmula viva en un XLSX (por ejemplo `=1+1`, también en los archivos de MOWA MES) ahora sale como texto, y en el CSV un texto peligroso ahora lleva apóstrofo (con `proteger_formulas` en `false`, no). En el XLSX el resto del archivo es idéntico: las pruebas comparan todas las partes del zip contra lo que producía HEAD (ver `docs/motor-texto-enriquecido.md`, sección 18).

## 4. Volumen

La selección se lee por páginas y las filas de salida se arman sobre la marcha, así una carga grande no obliga a tener la cartera entera en memoria.

El tope por archivo es de **120 000 productos**, más del doble de la sábana más grande que se ha recibido (más de 55 000 filas). **Es un número medido, no estimado:** con una sábana sintética de 120 000 filas ingestada en PostgreSQL, en el equipo de desarrollo,

| Definición | Filas | Generar | Escribir CSV | Escribir XLSX | Memoria pico de Python |
|---|---|---|---|---|---|
| 6 columnas | 60 000 | 7,7 s | 0,2 s | 3,3 s | — |
| 6 columnas | 120 000 | 14,6 s | 0,4 s | 6,3 s | 129 MB |
| Todos los campos (45) | 60 000 | 8,0 s | 1,0 s | 21,1 s | — |
| Todos los campos (45) | 120 000 | 16,4 s | 1,9 s | 41,8 s | 468 MB |

Qué dicen los números:

- **El tiempo de generación crece en línea recta** con las filas, así que la lectura por páginas no se degrada con el volumen.
- **Lo que pesa es el ancho, no el largo.** La memoria y el tiempo del XLSX dependen de columnas por filas: una carga real de plataforma tiene pocas columnas y queda en la primera fila de la tabla. El peor caso, con todos los campos, sigue siendo viable pero lento en XLSX.
- **Si algún día hace falta más,** el paso siguiente es escribir el archivo mientras se lee la selección, sin juntar la tabla completa en memoria.

Para repetir la medición, desde `backend/` y con la base migrada:

```powershell
uv run python scripts/generar_sabana_sintetica.py sabana_120k.xlsx --filas 120000
uv run python scripts/medir_generacion.py sabana_120k.xlsx 60000,120000
```

Una de las 120 000 filas no se genera a propósito: el generador sintético repite un pagaré, y la ingesta lo descarta (regla V-10).

## 5. Implementación

- **Entidades:** `backend/app/core/entities/exportacion.py` (formatos, opciones, tabla, archivo).
- **Puerto:** `backend/app/core/ports/exportador_tabla_port.py`.
- **Adaptadores:** `backend/app/adapters/output/exportadores/` — uno por formato, más el registro.
- **Caso de uso:** `backend/app/core/services/generacion_cargas/servicio.py`.
- **API:** `backend/app/api/archivos_carga.py`; la lectura de filtros y orden, compartida con `/cartera`, está en `backend/app/api/consultas.py`.
- **Pruebas:** `test_exportadores.py` (los archivos se generan y se vuelven a leer), `test_generacion_cargas.py` (el caso de uso con un repositorio en memoria), `test_api_archivos_carga.py` (la pila de FastAPI con la consulta simulada) y `test_generacion_cargas_postgres.py` (la cadena completa contra PostgreSQL real, entrando por HTTP; marcada `postgres`).

Lo que solo cubre la prueba contra PostgreSQL: la paginación real con `LIMIT`/`OFFSET`, el orden que resuelve la base y los tipos que devuelve. Falta todavía la prueba de extremo a extremo con Playwright, que queda a cargo de la sesión `designer` y llegará con la pantalla. La medición de volumen está en la sección 4.

Los exportadores no saben nada de cobranza: reciben cabeceras y filas. Los reportes configurables (RF-24) van a reutilizarlos tal como están.

## 6. Lo que falta

- **Guardar definiciones** de carga y editarlas desde la interfaz (RF-11, RF-32).
- **Adaptadores por plataforma:** SMS y WhatsApp primero, luego Konnexia para VoIP. Lo que falta de ellos no es el motor ni el formato, sino **la estructura exacta de campos y cabeceras que exige cada proveedor**, que hay que levantar con el usuario o con su documentación antes de implementarlos (RF-10, RF-18).
- ~~**Pantalla de generación** en el frontend, sobre estos endpoints.~~ Hecha: `/generar-carga` (T-MTE-F5). Une la selección compacta, una definición guardada con su versión y un formato; pide la vista previa y la descarga con el mismo cuerpo. Cancelar solo libera la pantalla: el servidor termina igual y puede marcar la versión como usada (`plan-f5.md` §14).
