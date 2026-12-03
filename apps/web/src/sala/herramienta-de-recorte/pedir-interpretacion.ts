/**
 * Pide al host el Markdown de la zona. Manda la imagen y nada más.
 * La clave de Bedrock no sale de este módulo: no la tiene.
 */

export type ArchivoDescargable = {
  readonly nombre: string;
  readonly formato: 'markdown' | 'word' | 'pdf';
  readonly contenido: string;
};

export type ResultadoDeInterpretacion =
  | {
      readonly ok: true;
      readonly markdown: string;
      readonly ruta: string;
      readonly word: string | null;
      readonly pdf: string | null;
      readonly archivos: readonly ArchivoDescargable[];
    }
  | { readonly ok: false };

export async function pedirInterpretacion(opciones: {
  readonly urlDelHost: string;
  readonly tokenDeWebDelHost: string | undefined;
  readonly nombre: string;
  readonly imagen: Blob;
  readonly fetchImpl?: typeof fetch;
}): Promise<ResultadoDeInterpretacion> {
  if (!opciones.tokenDeWebDelHost) return { ok: false };
  const fetchImpl = opciones.fetchImpl ?? fetch;
  const bytes = new Uint8Array(await opciones.imagen.arrayBuffer());
  let respuesta: Response;
  try {
    respuesta = await fetchImpl(new URL('/interpretacion', opciones.urlDelHost), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${opciones.tokenDeWebDelHost}`,
      },
      body: JSON.stringify({ imagen: aBase64(bytes), nombre: opciones.nombre }),
    });
  } catch {
    return { ok: false };
  }
  if (!respuesta.ok) return { ok: false };
  try {
    const cuerpo = (await respuesta.json()) as {
      markdown?: unknown;
      ruta?: unknown;
      word?: unknown;
      pdf?: unknown;
      archivos?: unknown;
    };
    if (typeof cuerpo.markdown !== 'string' || cuerpo.markdown.trim() === '') return { ok: false };
    if (typeof cuerpo.ruta !== 'string' || cuerpo.ruta.trim() === '') return { ok: false };
    return {
      ok: true,
      markdown: cuerpo.markdown,
      ruta: cuerpo.ruta,
      word: typeof cuerpo.word === 'string' && cuerpo.word.trim() !== '' ? cuerpo.word : null,
      pdf: typeof cuerpo.pdf === 'string' && cuerpo.pdf.trim() !== '' ? cuerpo.pdf : null,
      archivos: archivosDe(cuerpo.archivos),
    };
  } catch {
    return { ok: false };
  }
}

function aBase64(bytes: Uint8Array): string {
  let binario = '';
  const bloque = 0x8000;
  for (let i = 0; i < bytes.length; i += bloque) {
    binario += String.fromCharCode(...bytes.subarray(i, i + bloque));
  }
  return btoa(binario);
}

const FORMATOS = new Set(['markdown', 'word', 'pdf']);

export function archivosDe(valor: unknown): ArchivoDescargable[] {
  if (!Array.isArray(valor)) return [];
  const salida: ArchivoDescargable[] = [];
  for (const item of valor) {
    if (!item || typeof item !== 'object') continue;
    const archivo = item as { nombre?: unknown; formato?: unknown; contenido?: unknown };
    if (typeof archivo.formato !== 'string' || !FORMATOS.has(archivo.formato)) continue;
    if (typeof archivo.nombre !== 'string' || archivo.nombre.trim() === '') continue;
    if (typeof archivo.contenido !== 'string' || archivo.contenido === '') continue;
    salida.push({
      nombre: archivo.nombre,
      formato: archivo.formato as ArchivoDescargable['formato'],
      contenido: archivo.contenido,
    });
  }
  return salida;
}
