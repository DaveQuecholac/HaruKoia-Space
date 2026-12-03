/**
 * Publicar en modo global antes de tener el clon de la sala.
 * La causa es la que ya existe: no hay checkout donde escribir.
 */

import type { ManejadorDeAccion } from '../../acciones-de-sala/acciones-de-sala.ts';

export function publicarSinCheckout(): ManejadorDeAccion {
  return async () => ({ ok: false, causa: 'publicacion-no-disponible' });
}
