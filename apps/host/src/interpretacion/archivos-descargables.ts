/**
 * Bytes que la web del host puede guardar en la computadora.
 * El arreglo es el contrato: un formato nuevo es otro `formato`, no otro campo.
 */

import { PREFIJO_DOCUMENTOS } from '@harukoia/domain';

export const FORMATOS_DESCARGABLES = ['markdown', 'word', 'pdf'] as const;

export type FormatoDescargable = (typeof FORMATOS_DESCARGABLES)[number];

export type ArchivoDescargable = {
  readonly nombre: string;
  readonly formato: FormatoDescargable;
  readonly contenido: string;
};

export type LeerArchivo = (ruta: string) => Promise<Uint8Array>;

const EXTENSION: Record<FormatoDescargable, string> = {
  markdown: '.md',
  word: '.docx',
  pdf: '.pdf',
};

export function rutaDescargable(valor: string, formato: FormatoDescargable): boolean {
  const ruta = valor.trim().replaceAll('\\', '/');
  if (!ruta.startsWith(`${PREFIJO_DOCUMENTOS}/`) || !ruta.endsWith(EXTENSION[formato])) return false;
  if (ruta.includes('..') || ruta.includes('//')) return false;
  const nombre = ruta.slice(PREFIJO_DOCUMENTOS.length + 1);
  return !nombre.includes('/') && nombre !== EXTENSION[formato];
}

export async function archivosDescargables(
  leer: LeerArchivo,
  piezas: readonly { readonly formato: FormatoDescargable; readonly ruta: string; readonly texto?: string }[],
): Promise<ArchivoDescargable[]> {
  const salida: ArchivoDescargable[] = [];
  for (const pieza of piezas) {
    if (!rutaDescargable(pieza.ruta, pieza.formato)) continue;
    const bytes =
      pieza.texto !== undefined ? Buffer.from(pieza.texto, 'utf8') : Buffer.from(await leer(pieza.ruta));
    salida.push({
      nombre: pieza.ruta.slice(pieza.ruta.lastIndexOf('/') + 1),
      formato: pieza.formato,
      contenido: bytes.toString('base64'),
    });
  }
  return salida;
}
