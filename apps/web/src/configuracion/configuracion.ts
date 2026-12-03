/**
 * Configuración de la web, del `.env` de `apps/web`. Sin valores por defecto:
 * si falta una URL, la web lo dice en lugar de conectarse a otra cosa.
 */

export type Configuracion = {
  readonly orquestador: string;
  readonly host: string;
  /** Réplica de lectura. Sin esta URL la sala en vivo sigue; el historial con el host apagado no. */
  readonly backendEscritura: string | undefined;
};

export function leerConfiguracion(): Configuracion | { readonly falta: string } {
  const orquestador = import.meta.env.VITE_ORQUESTADOR_URL as string | undefined;
  const host = import.meta.env.VITE_HOST_URL as string | undefined;
  if (!orquestador) return { falta: 'VITE_ORQUESTADOR_URL' };
  if (!host) return { falta: 'VITE_HOST_URL' };
  const backendEscritura =
    (import.meta.env.VITE_BACKEND_ESCRITURA_URL as string | undefined)?.trim() || undefined;
  return { orquestador, host, backendEscritura };
}
