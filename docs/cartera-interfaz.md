# Reglas de interfaz de Cartera (`/cartera`)

Reglas vinculantes de la pantalla de selección de cartera. Complementan [interfaz-comun.md](interfaz-comun.md) y no repiten sus criterios a 360 px. Lo que ya está construido y no se nombra aquí sigue como está.

Responsable: leader_designer.

---

## 1. El segmento por días de atraso en la segmentación (T-NUC-F1, RF-26)

### 1.1 Qué cambia

- **Hoy** el panel «Segmentación» abre agrupando por el campo `segmento_financiero` de la sábana, que llega mal cargado (decisión del usuario del 2026-09-29).
- **Desde F1** abre agrupando por el **segmento calculado**: la tabla de rangos del núcleo (RF-50, `TABLA_RANGOS_POR_DEFECTO`), aplicada a los días de atraso de la sábana tal como vienen, a la fecha de corte. **No se ajustan a hoy ni a una fecha de envío:** en Cartera no hay fecha de envío.
- El campo `segmento_financiero` sigue en la lista como un campo más, con su etiqueta de siempre. No se oculta: quien quiera ver lo que trae la sábana lo elige.

### 1.2 En el selector «Segmentar por»

- **Una opción nueva, «Segmento por días de atraso»** (`cartera.segmentos.calculado`), que no es un campo del catálogo: su valor es una clave reservada que fija el coordinator en la interfaz pública del corte, y que no puede chocar con el nombre de un campo.
- **Va primera, justo después de «Sin segmentar»,** fuera de cualquier `optgroup`. Los campos siguen después, en su orden de siempre.
- **Es la opción elegida al abrir la pantalla.** Si el usuario elige otro campo, la pantalla respeta su elección mientras siga en ella, como hoy.

### 1.3 Cómo se lee la tabla

- **Las filas van en el orden de los rangos,** no por cantidad ni por nombre: Preventiva, 1 a 8, 9 a 30, 31 a 60, 61 a 90 y 91 a 120.
- **Los seis rangos se muestran siempre,** también los que tienen 0 cuentas en el universo. Así la tabla tiene la misma forma en cualquier corte y se lee como una distribución. Un rango con 0 muestra «0» y el capital en cero, con el formato de siempre.
- **Las etiquetas de los rangos salen del frontend,** por la clave del rango, no del texto que manda el backend (que está en español):
  - `preventiva` → `cartera.segmentos.rango.preventiva`, «Preventiva»;
  - los demás → `cartera.segmentos.rango.dias`, «{desde} a {hasta} días», con los números del rango.
- **Lo que no cae en ningún rango** va en dos filas propias, al final y en este orden, **solo si en el universo tienen al menos una cuenta**:
  - más de 120 días: `cartera.segmentos.fuera.masDe120`, «Más de 120 días»;
  - sin el dato de días de atraso (vacío o no numérico): `cartera.segmentos.fuera.sinDato`, «Sin dato de días de atraso».
  Se separan porque significan cosas distintas: una es cartera muy vencida y la otra es un problema del archivo. No se usa «(sin valor)» de los campos, que no dice por qué.
- **Las columnas** de la tabla (Universo y Selección, con cuentas y capital) no cambian. La cabecera de la primera columna sigue siendo «Valor».

### 1.4 De dónde salen los rangos

- **Con esta opción elegida,** bajo la cabecera del panel y antes de la tabla, un `.field__hint` unido al `select` por `aria-describedby`: `cartera.segmentos.calculado.hint`.
- **Con otro campo elegido,** el hint no se muestra y sale del `aria-describedby`.
- No se repite la tabla de rangos en el hint: las filas ya la muestran. El hint dice lo que la tabla no puede decir: sobre qué días se calcula.

### 1.5 Textos (es / en)

| Clave | es | en |
|---|---|---|
| `cartera.segmentos.calculado` | Segmento por días de atraso | Segment by days overdue |
| `cartera.segmentos.calculado.hint` | Según los días de atraso de la sábana a la fecha de corte. Las cargas usan los mismos rangos, con los días ajustados a su fecha de envío. | By the days overdue in the source file on the cut-off date. Loads use the same ranges, with the days adjusted to their send date. |
| `cartera.segmentos.rango.preventiva` | Preventiva | Preventive |
| `cartera.segmentos.rango.dias` | {desde} a {hasta} días | {desde} to {hasta} days |
| `cartera.segmentos.fuera.masDe120` | Más de 120 días | More than 120 days |
| `cartera.segmentos.fuera.sinDato` | Sin dato de días de atraso | Days overdue missing |

- `cartera.segmentos.vacio` cambia de texto, porque ya no se elige solo un campo: «Elige un segmento o un campo para ver cuentas y capital por cada valor.» / "Choose a segment or a field to see accounts and capital for each value."

### 1.6 Accesibilidad y 360 px

- **A menos de 48rem,** el control de «Segmentar por» va bajo el título del panel, a todo el ancho, con el label arriba, como cualquier `.field`. Al lado del título recorta la opción y parte el label en dos renglones. A 48rem o más queda a la derecha del título, como hoy (revisión de T-NUC-F1, 2026-12-11).
- **El hint va dentro del margen del cuerpo del panel,** alineado con el título y la tabla, no pegado al borde.
- La tabla es la misma de hoy, con su `table-scroll`; no cambia a 360. Un encabezado de fila largo, como «Sin dato de días de atraso», puede ocupar dos renglones.
- El hint queda en `aria-describedby` del `select` solo mientras se ve.
- Las filas «fuera de rango» son filas normales de la tabla, con su `th scope="row"`: no van en otro color ni con icono. El texto basta.

### 1.7 Pruebas mínimas

- Al abrir `/cartera`, el `select` está en «Segmento por días de atraso» y es la segunda opción, tras «Sin segmentar».
- La tabla muestra los seis rangos en orden, también con 0 cuentas.
- Con productos de más de 120 días y sin dato en el universo de la API falsa, aparecen las dos filas al final, en ese orden; sin ellos, no aparecen.
- Los límites: 0 días cae en Preventiva, 8 en «1 a 8», 9 en «9 a 30», 120 en «91 a 120» y 121 en «Más de 120 días». Un valor negativo cae en Preventiva.
- El hint se ve y está en `aria-describedby` con esta opción; con otro campo, no.
- Elegir `segmento_financiero` agrupa por ese campo como hoy, y volver a la opción calculada vuelve a los rangos.
- es y en por clave; axe en claro, oscuro y 360.

### 1.8 Capturas para leader_designer

El panel «Segmentación» con el segmento calculado y las dos filas fuera de rango a la vista: claro × 1280 × es y en, y claro × 360 × es. Una más con el `select` abierto o enfocado que muestre el orden de las opciones, claro × 1280 × es. Datos sintéticos.
