import { describe, expect, it } from 'vitest';

import { blobDelArchivo } from './descargar-documento.ts';
import { archivosDe } from './pedir-interpretacion.ts';

describe('archivos para descargar', () => {
  it('se queda con los tres formatos y descarta lo que no es un archivo', () => {
    const archivos = archivosDe([
      { nombre: 'Junta.md', formato: 'markdown', contenido: btoa('# Junta') },
      { nombre: 'Junta.docx', formato: 'word', contenido: btoa('PK') },
      { nombre: 'otro', formato: 'txt', contenido: 'a' },
      { formato: 'pdf' },
    ]);
    expect(archivos.map((archivo) => archivo.formato)).toEqual(['markdown', 'word']);
  });

  it('el blob del Markdown es el texto', async () => {
    const blob = blobDelArchivo({ nombre: 'Junta.md', formato: 'markdown', contenido: btoa('# Junta') });
    expect(blob.type).toBe('text/markdown');
    expect(await blob.text()).toBe('# Junta');
  });
});
