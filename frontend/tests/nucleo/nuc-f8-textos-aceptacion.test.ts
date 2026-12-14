/**
 * Los textos de la consola de partes (T-NUC-F8, criterio 23): las 18 claves nuevas y las 13 que cambian, con
 * los valores de la tabla §5.8 de `docs/cargas-interfaz.md` en el commit 5d87010. Un texto distinto, una clave
 * que falta o que §5.8 retira, un marcador que no coincide entre idiomas, o un inglés que repite el español
 * falla aquí. Los espejos del backend (`test_i18n_*`) se corren aparte.
 */
import { describe, expect, it } from 'vitest';

import en from '../../src/i18n/en.json';
import es from '../../src/i18n/es.json';

const catalogos: Record<'es' | 'en', Record<string, string>> = { es, en };

/** Clave, texto en español y texto en inglés, tal como los fija la tabla. */
type Entrada = [clave: string, es: string, en: string];

const NUEVAS: Entrada[] = [
  ['console.parte.titulo', 'Parte de la asignación', 'Part of the assignment'],
  [
    'console.parte.hint',
    'Si el día llega en varias sábanas, cada una va en su parte. La parte no se cambia después: si te equivocas, elimina la versión y vuelve a subirla.',
    'If the day arrives in several sheets, each one goes in its part. The part cannot be changed later: if you get it wrong, delete the version and upload it again.',
  ],
  ['console.parte.nueva', 'Otra parte', 'Another part'],
  ['console.parte.nombre', 'Nombre de la parte', 'Part name'],
  ['console.parte.existe', 'Es la parte «{parte}»: la sábana irá en ella.', 'This is the “{parte}” part: the sheet will go in it.'],
  ['console.parte.error.falta', 'Elige la parte de esta sábana.', "Choose this sheet's part."],
  ['console.parte.error.nombre', 'Escribe el nombre de la parte nueva.', 'Type the name of the new part.'],
  ['console.parte.del', 'Parte: {parte}', 'Part: {parte}'],
  ['console.parte.conVigente', 'Vigente: versión {version}', 'Current: version {version}'],
  ['console.parte.sinVigente', 'Sin vigente', 'No current version'],
  ['console.parte.asignacion', 'La asignación del día suma {partes}.', "The day's assignment adds up {partes}."],
  ['console.parte.versionDe', '{parte} (versión {version})', '{parte} (version {version})'],
  [
    'console.parte.compartidos',
    'La versión {version} no quedó vigente: al procesarse compartía {detalle}. Un pagaré solo puede estar en una parte del día: revisa las sábanas. Si esas partes cambiaron desde entonces, prueba «Hacer vigente»: se vuelve a revisar en ese momento.',
    'Version {version} did not become current: when it was processed it shared {detalle}. A promissory note can only be in one part of the day: check the sheets. If those parts have changed since, try “Make current”: it is checked again at that moment.',
  ],
  [
    'console.parte.error409',
    'No se puede hacer vigente la versión {version}: en el {fecha} comparte {detalle}. Un pagaré solo puede estar en una parte del día.',
    'Version {version} cannot become current: on {fecha} it shares {detalle}. A promissory note can only be in one part of the day.',
  ],
  ['console.parte.detalleUna', '1 pagaré con la vigente de la parte {parte}', '1 promissory note with the current version of the {parte} part'],
  ['console.parte.detalleVarios', '{n} pagarés con la vigente de la parte {parte}', '{n} promissory notes with the current version of the {parte} part'],
  ['console.parte.cerrar', 'Cerrar', 'Close'],
  ['cartera.fecha.partes', 'Asignación: {partes}.', 'Assignment: {partes}.'],
];

const CAMBIAN: Entrada[] = [
  ['console.vigente.title', '¿Qué versión de la parte {parte} se considera para el {fecha}?', 'Which version of the {parte} part counts for {fecha}?'],
  [
    'console.vigente.intro',
    'La versión {nueva} terminó de procesarse y la parte {parte} de esta fecha ya tenía una versión vigente. Elige cuál se considera de aquí en adelante; las otras partes no cambian.',
    'Version {nueva} finished processing and the {parte} part of this date already had a current version. Choose which one counts from here on; the other parts do not change.',
  ],
  [
    'console.vigente.formatChanged',
    'El formato de esta versión es distinto al de la vigente de su parte.',
    "This version's format differs from the current one of its part.",
  ],
  [
    'console.setVigente.body',
    'La versión {version} pasará a ser la vigente de la parte {parte} del {fecha}; las otras partes no cambian. Todo lo que se calcula sobre la cartera —historial, presencia y métricas— pasará a leerse con ella.',
    'Version {version} becomes the current version of the {parte} part of {fecha}; the other parts do not change. Everything calculated over the portfolio — history, presence and metrics — will be read with it.',
  ],
  ['console.delete.vigenteWarning', 'Esta es la versión vigente de la parte {parte} del {fecha}.', 'This is the current version of the {parte} part of {fecha}.'],
  [
    'console.delete.vigenteChoice',
    'Confirmo que la parte {parte} del {fecha} quede sin versión vigente',
    'I confirm that the {parte} part of {fecha} is left with no current version',
  ],
  [
    'console.delete.vigenteChoiceNote',
    'Mientras la parte no tenga vigente, sus productos no se consideran en la cartera ni en las métricas.',
    'While the part has no current version, its products count for neither the portfolio nor the metrics.',
  ],
  [
    'console.delete.vigenteAlternative',
    'También puedes hacer vigente otra versión de esta parte antes de eliminar.',
    'You can also make another version of this part current before deleting.',
  ],
  [
    'console.cabeceras.frenteDia',
    'Frente a la vigente de la parte {parte} de este día (versión {version})',
    "Compared with this day's current version of the {parte} part (version {version})",
  ],
  [
    'console.cabeceras.frenteAnterior',
    'Frente a la vigente de la parte {parte} del {fecha} (versión {version})',
    'Compared with the current version of the {parte} part of {fecha} (version {version})',
  ],
  [
    'console.cabeceras.sinAnterior',
    'La parte {parte} no tiene una vigente en una fecha anterior para comparar.',
    'The {parte} part has no current version on an earlier date to compare with.',
  ],
  [
    'console.movimientos.frente',
    'Corte del {fecha} frente al del {anterior}, los dos con la suma de sus partes vigentes.',
    '{fecha} cut-off compared with {anterior}, both with the sum of their current parts.',
  ],
  [
    'cartera.aviso.sinVigente.cuerpo',
    'Esa fecha no tiene ninguna versión vigente, así que no hay productos que leer. No es una selección vacía: hace falta elegir o subir su sábana.',
    'That date has no current version in any part, so there are no products to read. This is not an empty selection: its sheet needs to be chosen or uploaded.',
  ],
];

const TABLA = [...NUEVAS, ...CAMBIAN];

/**
 * Los marcadores `{nombre}` de un texto, en orden, sin regex: se parte por `{` y por `}`.
 * Ejemplo: «{parte} y {n}» da [«{parte}», «{n}»]; «sin marcas» da [].
 */
function marcadores(texto: string): string[] {
  return texto
    .split('{')
    .slice(1)
    .map((tramo) => `{${tramo.split('}')[0]}}`);
}

const CLAVES_NUEVAS = 18;
const CLAVES_QUE_CAMBIAN = 13;

describe('textos de la consola de partes (T-NUC-F8, §5.8 de cargas-interfaz en 5d87010)', () => {
  it('son 18 claves nuevas y 13 que cambian', () => {
    expect(NUEVAS).toHaveLength(CLAVES_NUEVAS);
    expect(CAMBIAN).toHaveLength(CLAVES_QUE_CAMBIAN);
  });

  it.each(TABLA)('%s tiene el texto de la regla en español y en inglés', (clave, esperadoEs, esperadoEn) => {
    expect(catalogos.es[clave]).toBe(esperadoEs);
    expect(catalogos.en[clave]).toBe(esperadoEn);
  });

  it.each(TABLA)('%s tiene los mismos marcadores en español y en inglés', (clave) => {
    expect(marcadores(catalogos.en[clave])).toEqual(marcadores(catalogos.es[clave]));
  });

  it.each(TABLA)('%s no repite el español en inglés', (clave) => {
    expect(catalogos.en[clave]).not.toBe(catalogos.es[clave]);
  });

  it('las claves que §5.8 retira no existen', () => {
    const retiradas = [
      'console.parte.compartidosUna',
      'console.parte.compartidosVarias',
      'console.parte.error409Una',
      'console.parte.error409Varias',
    ];
    retiradas.forEach((clave) => {
      expect(catalogos.es[clave]).toBeUndefined();
      expect(catalogos.en[clave]).toBeUndefined();
    });
  });
});
