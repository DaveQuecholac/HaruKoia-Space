/**
 * Quién se queda el rol de host de la sala global (D-H7-4).
 *
 * La primera pregunta se lo lleva. La siguiente recibe `host-ya-reclamado`
 * hasta que esa pestaña suelta el rol.
 */

import type { TokenDeInvitacion, TokenDeWebDelHost } from '@harukoia/domain';

export type ResultadoDeEntrega =
  | {
      readonly ok: true;
      readonly tokenDeInvitacion: TokenDeInvitacion;
      readonly tokenDeWebDelHost: TokenDeWebDelHost;
    }
  | { readonly ok: false; readonly causa: 'host-ya-reclamado' };

export function crearEntregaDeTokenDeWeb(tokenDeWebDelHost: TokenDeWebDelHost) {
  let entregado = false;

  return {
    reclamar(tokenDeInvitacion: TokenDeInvitacion): ResultadoDeEntrega {
      if (entregado) return { ok: false, causa: 'host-ya-reclamado' };
      entregado = true;
      return { ok: true, tokenDeInvitacion, tokenDeWebDelHost };
    },
    soltar(): void {
      entregado = false;
    },
  };
}
