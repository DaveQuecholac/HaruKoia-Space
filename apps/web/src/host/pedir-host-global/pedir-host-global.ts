/**
 * "Volverme host" del lado nube (H7 / P5, D-H7-4).
 *
 * La pestaña pregunta por el canal de control del orquestador. La respuesta
 * trae el token de la web del host. No va en la URL, y `GET /invitacion` no
 * participa: ese camino sigue siendo el de la máquina local.
 */

import {
  type CausaDeHostGlobal,
  type TokenDeWebDelHost,
  RUTAS,
  comoIdentificadorDeSala,
  comoTokenDeInvitacion,
  comoTokenDeWebDelHost,
  interpretarControl,
  serializarControl,
  urlDelRelay,
} from '@harukoia/domain';

import type { Invitacion } from '../../entrada/enlace-de-invitacion/enlace-de-invitacion.ts';

const ESPERA = 5_000;

export type ResultadoDeHostGlobal =
  | { readonly ok: true; readonly invitacion: Invitacion; readonly tokenDeWebDelHost: TokenDeWebDelHost }
  | { readonly ok: false; readonly causa: CausaDeHostGlobal | 'orquestador-no-disponible' };

export function pedirHostGlobal(urlDelOrquestador: string): Promise<ResultadoDeHostGlobal> {
  return new Promise((resolver) => {
    let cerrado = false;
    const socket = new WebSocket(urlDelRelay(urlDelOrquestador, RUTAS.control));
    const terminar = (resultado: ResultadoDeHostGlobal): void => {
      if (cerrado) return;
      cerrado = true;
      clearTimeout(limite);
      socket.close();
      resolver(resultado);
    };
    const limite = setTimeout(() => terminar({ ok: false, causa: 'orquestador-no-disponible' }), ESPERA);

    socket.addEventListener('open', () => {
      socket.send(serializarControl({ tipo: 'pedir-host-global' }));
    });
    socket.addEventListener('message', (evento) => {
      if (typeof evento.data !== 'string') {
        terminar({ ok: false, causa: 'orquestador-no-disponible' });
        return;
      }
      const leido = interpretarControl(evento.data);
      if (!leido.ok) {
        terminar({ ok: false, causa: 'orquestador-no-disponible' });
        return;
      }
      if (leido.mensaje.tipo === 'host-global-entregado') {
        try {
          terminar({
            ok: true,
            invitacion: {
              sala: comoIdentificadorDeSala(leido.mensaje.sala),
              tokenDeInvitacion: comoTokenDeInvitacion(leido.mensaje.tokenDeInvitacion),
            },
            tokenDeWebDelHost: comoTokenDeWebDelHost(leido.mensaje.tokenDeWebDelHost),
          });
        } catch {
          terminar({ ok: false, causa: 'orquestador-no-disponible' });
        }
        return;
      }
      if (leido.mensaje.tipo === 'host-global-rechazado') {
        terminar({ ok: false, causa: leido.mensaje.causa });
      }
    });
    socket.addEventListener('error', () => terminar({ ok: false, causa: 'orquestador-no-disponible' }));
    socket.addEventListener('close', () => {
      setTimeout(() => terminar({ ok: false, causa: 'orquestador-no-disponible' }), 0);
    });
  });
}
