import { createServer } from 'node:http';

import { generarIdentidadDeSala, serializarControl } from '@harukoia/domain';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';

import { crearEnlace } from '../../entrada/enlace-de-invitacion/enlace-de-invitacion.ts';
import { pedirInvitacion } from '../pedir-invitacion/pedir-invitacion.ts';
import { pedirHostGlobal } from './pedir-host-global.ts';

const cierres: Array<() => Promise<void>> = [];

afterEach(async () => {
  await Promise.all(cierres.splice(0).map((cerrar) => cerrar()));
});

describe('pedir host global', () => {
  it('el token llega en la respuesta y el link no lo lleva', async () => {
    const identidad = generarIdentidadDeSala();
    const http = createServer();
    const sockets = new WebSocketServer({ server: http });
    sockets.on('connection', (socket) => {
      socket.once('message', () => {
        socket.send(
          serializarControl({
            tipo: 'host-global-entregado',
            sala: identidad.sala,
            tokenDeInvitacion: identidad.tokenDeInvitacion,
            tokenDeWebDelHost: identidad.tokenDeWebDelHost,
          }),
        );
      });
    });
    await new Promise<void>((listo) => http.listen(0, '127.0.0.1', listo));
    const puerto = (http.address() as { port: number }).port;
    cierres.push(
      () =>
        new Promise((listo) => {
          sockets.close();
          http.close(() => listo());
        }),
    );

    const resultado = await pedirHostGlobal(`ws://127.0.0.1:${puerto}`);

    expect(resultado.ok).toBe(true);
    if (!resultado.ok) return;
    const enlace = crearEnlace('https://web.prueba.harukoia', resultado.invitacion);
    expect(enlace).toBe(`https://web.prueba.harukoia/s/${identidad.sala}#${identidad.tokenDeInvitacion}`);
    expect(enlace).not.toContain(identidad.tokenDeWebDelHost);
    expect(resultado.tokenDeWebDelHost).toBe(identidad.tokenDeWebDelHost);
  });
});

describe('pedir invitación local', () => {
  it('sin host en la máquina, el mismo error de siempre', async () => {
    const resultado = await pedirInvitacion('http://127.0.0.1:1');
    expect(resultado).toEqual({ ok: false, causa: 'host-no-encontrado' });
  });
});
