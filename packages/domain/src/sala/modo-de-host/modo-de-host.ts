/**
 * Modo del mismo contenedor host (H7).
 *
 * `usuario`: checkout de la máquina.
 * `global`: la sala del servidor. El botón no crea el contenedor.
 */

export const MODOS_DE_HOST = ['usuario', 'global'] as const;

export type ModoDeHost = (typeof MODOS_DE_HOST)[number];

export function esModoDeHost(valor: unknown): valor is ModoDeHost {
  return valor === 'usuario' || valor === 'global';
}
