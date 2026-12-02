import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import opentype from 'opentype.js';

/**
 * How wide a line of text is in the display font (Bagel Fat One), in em: its width at a
 * font size of 1. Measured from the font file at build time, so CSS can size a title to
 * fill its space exactly: font-size = available width / this number.
 */
let font: opentype.Font | undefined;

export function displayWidthEm(text: string): number {
  if (!font) {
    const file = resolve('node_modules/@fontsource/bagel-fat-one/files/bagel-fat-one-latin-400-normal.woff');
    const buf = readFileSync(file);
    font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  }
  return font.getAdvanceWidth(text, 1, { kerning: true });
}
