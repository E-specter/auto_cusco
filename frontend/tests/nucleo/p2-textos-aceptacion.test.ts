/**
 * Criterios 14 y 15 de P-2 (Piezas de canal). El 14: `citar` pone las comillas del idioma, «…» en es y “…” en en. El 15:
 * cada clave que crea el corte está en es y en en con el texto de su tabla en `docs/interfaz-comun.md`, y las cuatro que
 * se van no quedan en ningún archivo de `src/`, ni sus reglas de estilo. Datos sintéticos.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

import { citar } from '../../src/lib/format';
import { setLanguageForTests } from './idioma';

afterEach(() => setLanguageForTests('es'));

describe('criterio 14: citar pone las comillas del idioma', () => {
  it('en es, con «…»', () => {
    setLanguageForTests('es');
    expect(citar('X')).toBe('«X»');
  });

  it('en en, con “…”', () => {
    setLanguageForTests('en');
    expect(citar('X')).toBe('“X”');
  });

  it('un nombre con tildes y espacios se cita igual', () => {
    setLanguageForTests('es');
    expect(citar('Días de atraso')).toBe('«Días de atraso»');
    setLanguageForTests('en');
    expect(citar('Días de atraso')).toBe('“Días de atraso”');
  });
});

type Textos = Record<string, string>;

const leer = (archivo: string): Textos =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../src/i18n/${archivo}`, import.meta.url)), 'utf8')) as Textos;

const ES = leer('es.json');
const EN = leer('en.json');

/**
 * Las claves que crea P-2, con su texto en es y en en, copiados de las tablas de `interfaz-comun.md` (§3.5, §3.7, §3.10,
 * §4.2, §4.2.1 y §4.3). Las que ya existían (`selector.editarEnCartera`, `selector.guardada.todaLaCartera`) van para que
 * su texto no cambie al mover el enlace al componente.
 */
const CLAVES_NUEVAS: ReadonlyArray<readonly [clave: string, textoEs: string, textoEn: string]> = [
  // §3.5, «Antes de crear»
  ['canal.antes.titulo', 'Antes de crear', 'Before creating'],
  ['canal.antes.listo', 'Listo', 'Ready'],
  ['canal.antes.falta', 'Falta', 'Missing'],
  ['canal.antes.todoListo', 'Todo listo para crear', 'Ready to create'],
  ['canal.antes.seleccion', 'Selección guardada', 'Saved selection'],
  ['canal.antes.supervisores', 'Supervisores', 'Supervisors'],
  ['canal.antes.mensaje', 'Mensaje de cada segmento', 'Message for each segment'],
  ['canal.antes.seleccionConCantidad', 'Selección guardada con cantidad', 'Saved selection with a quantity'],
  ['canal.antes.definicion', 'Definición de columnas', 'Column definition'],
  ['canal.antes.ir', 'Ir a {destino}', 'Go to {destino}'],
  ['canal.antes.whatsapp', 'WhatsApp de contacto', 'Contact WhatsApp'],
  // §3.7, la línea de resumen y la opción que no se puede elegir
  ['selector.resumen.linea', '{filtros} · {productos}', '{filtros} · {productos}'],
  ['selector.resumen.filtros', '{n} filtros', '{n} filters'],
  ['selector.resumen.filtros.uno', '1 filtro', '1 filter'],
  ['selector.resumen.filtros.ninguno', 'Sin filtros', 'No filters'],
  ['selector.resumen.primeros', 'primeros {cantidad} por {orden}', 'first {cantidad} by {orden}'],
  ['selector.resumen.primeros.uno', 'el primero por {orden}', 'the first one by {orden}'],
  ['selector.resumen.todos', 'todos los productos', 'all products'],
  ['selector.resumen.todosLosQueCumplen', 'todos los que cumplen', 'all that match'],
  ['selector.resumen.orden.desc', '{campo}, de mayor a menor', '{campo}, largest first'],
  ['selector.resumen.orden.asc', '{campo}, de menor a mayor', '{campo}, smallest first'],
  ['selector.resumen.orden.ninguno', 'pagaré', 'promissory note'],
  ['selector.guardada.elegir', 'Elige una selección guardada', 'Choose a saved selection'],
  ['selector.guardada.todaLaCartera', 'Toda la cartera del día (sin filtros)', "The whole day's portfolio (no filters)"],
  ['selector.editarEnCartera', 'Editar en Cartera', 'Edit in Portfolio'],
  // §4.2, los títulos de los pasos
  ['canal.paso.base', 'Base', 'Base'],
  ['canal.paso.archivo', 'Archivo de carga', 'Load file'],
  ['canal.paso.mensaje', 'Mensaje', 'Message'],
  ['canal.paso.programacion', 'Programación', 'Scheduling'],
  ['canal.paso.opciones', 'Opciones de {plataforma}', '{plataforma} options'],
  ['canal.paso.supervision', 'Supervisión', 'Supervision'],
  ['canal.paso.nombre', 'Nombre en {plataforma}', 'Name in {plataforma}'],
  ['canal.paso.previsualizacion', 'Previsualización', 'Preview'],
  ['canal.paso.subir', 'Para subir a {plataforma}', 'To upload to {plataforma}'],
  // §4.2.1, el WhatsApp de la campaña
  [
    'canal.contacto.usa',
    'WhatsApp de contacto: {numero}, el de {enlace}',
    'Contact WhatsApp: {numero}, the one in {enlace}',
  ],
  ['canal.contacto.enlace', 'Datos de contacto', 'Contact details'],
  ['canal.contacto.otro', 'Usar otro en esta campaña', 'Use another one for this campaign'],
  ['canal.contacto.campo', 'WhatsApp para esta campaña', 'WhatsApp for this campaign'],
  [
    'canal.contacto.hint',
    'Número de 9 dígitos que empieza con 9. Solo cambia esta campaña; el de Datos de contacto sigue igual.',
    'A 9-digit number starting with 9. It only changes this campaign; the one in Contact details stays the same.',
  ],
  ['canal.contacto.soloEsta', 'Solo esta campaña', 'This campaign only'],
  ['canal.contacto.volver', 'Usar el de Datos de contacto', 'Use the one in Contact details'],
  [
    'canal.contacto.sinNumero',
    'Todavía no hay un WhatsApp de contacto. Agrégalo en {enlace} o usa otro en esta campaña.',
    'There is no contact WhatsApp yet. Add it in {enlace} or use another one for this campaign.',
  ],
  // §4.3, el seguimiento sin campaña elegida
  [
    'canal.seguimiento.elegir',
    'Elige una campaña de la lista para ver sus archivos y su informe',
    'Choose a campaign from the list to see its files and its report.',
  ],
  // §3.10, los textos de hoy, que pasan a común
  ['common.quitar', 'Quitar', 'Remove'],
  ['canal.seguimiento.vista.etiqueta', 'Mostrar', 'Show'],
  ['canal.seguimiento.reporte.elegir', 'Elegir archivo', 'Choose file'],
  ['canal.seguimiento.reporte.sinArchivo', 'Ningún archivo elegido', 'No file chosen'],
];

describe('criterio 15: cada clave nueva está en es y en en, con su texto', () => {
  it.each(CLAVES_NUEVAS)('%s en es', (clave, textoEs) => {
    expect(ES[clave], `falta ${clave} en es.json`).toBe(textoEs);
  });

  it.each(CLAVES_NUEVAS)('%s en en', (clave, _textoEs, textoEn) => {
    expect(EN[clave], `falta ${clave} en en.json`).toBe(textoEn);
  });

  it('no se crea canal.herramientas: la crea M-3 con el aviso de la configuración', () => {
    expect(ES['canal.herramientas']).toBeUndefined();
    expect(EN['canal.herramientas']).toBeUndefined();
  });
});

const CLAVES_QUE_SE_VAN = [
  'mowaMes.accion.editarEnCartera',
  'mowaMes.campana.editarEnCartera.inactivo',
  'whatsmkt.base.editarEnCartera',
  'whatsmkt.base.editarInactivo',
];

/** Las reglas de estilo del botón de cada pantalla, que sale con el botón. */
const REGLAS_QUE_SE_VAN = ['.gc-editar-cartera', '.mm-editar-cartera', '.wm-editar-cartera'];

const RAIZ_SRC = fileURLToPath(new URL('../../src', import.meta.url));

/** Cada archivo de `src/`, a cualquier profundidad: páginas, scripts, componentes, estilos y diccionarios. */
function archivosDe(carpeta: string): string[] {
  return readdirSync(carpeta, { withFileTypes: true }).flatMap((entrada) =>
    entrada.isDirectory() ? archivosDe(join(carpeta, entrada.name)) : [join(carpeta, entrada.name)],
  );
}

const CONTENIDO_DE_SRC = archivosDe(RAIZ_SRC).map((ruta) => ({ ruta, texto: readFileSync(ruta, 'utf8') }));

/** Los archivos de `src/` que contienen el texto, para que el fallo diga dónde está. */
const archivosQueLoContienen = (texto: string): string[] =>
  CONTENIDO_DE_SRC.filter((archivo) => archivo.texto.includes(texto)).map((archivo) => archivo.ruta);

describe('criterio 15: las claves que se van no quedan en src/', () => {
  it.each(CLAVES_QUE_SE_VAN)('%s no aparece en ningún archivo de src/', (clave) => {
    expect(archivosQueLoContienen(clave)).toEqual([]);
  });

  it.each(REGLAS_QUE_SE_VAN)('la regla %s no queda en src/', (regla) => {
    expect(archivosQueLoContienen(regla)).toEqual([]);
  });
});
