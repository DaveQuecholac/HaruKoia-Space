/**
 * Lectura de `HOST_MODO` (H7 / P2).
 *
 * Sin la variable: `usuario`. Vacío o cualquier otro texto termina el arranque:
 * no hay alias.
 */

import { MODOS_DE_HOST, type ModoDeHost } from '@harukoia/domain';

export { MODOS_DE_HOST, type ModoDeHost };

export function leerModoDeHost(env: { readonly HOST_MODO?: string }): ModoDeHost {
  if (env.HOST_MODO === undefined) return 'usuario';
  if (env.HOST_MODO === '') throw new Error('HOST_MODO está vacío');
  if (env.HOST_MODO === 'usuario' || env.HOST_MODO === 'global') return env.HOST_MODO;
  throw new Error(`HOST_MODO no es un modo: ${env.HOST_MODO}`);
}
