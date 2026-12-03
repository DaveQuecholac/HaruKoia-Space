import type { ArchivoDescargable } from './pedir-interpretacion.ts';

const MIME: Record<ArchivoDescargable['formato'], string> = {
  markdown: 'text/markdown',
  word: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pdf: 'application/pdf',
};

export function blobDelArchivo(archivo: ArchivoDescargable): Blob {
  const binario = atob(archivo.contenido);
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: MIME[archivo.formato] });
}

export function descargarArchivo(archivo: ArchivoDescargable): void {
  const url = URL.createObjectURL(blobDelArchivo(archivo));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = archivo.nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
