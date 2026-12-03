import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { generarIdentidadDeSala } from '@harukoia/domain';
import { afterEach, describe, expect, it } from 'vitest';

import { crearEntregaDeTokenDeWeb } from './entrega-de-token-de-web.ts';
import { atenderDejarDeSerHost } from './dejar-de-ser-host.ts';

const identidad = generarIdentidadDeSala();
const origen = 'https://web.harukoia.makinohara.sys.iokoia.com';

let servidor: Server | undefined;

afterEach(async () => {
  const abierto = servidor;
  servidor = undefined;
  if (abierto) await new Promise((listo) => abierto.close(listo));
});

async function url(soltar: () => void): Promise<string> {
  servidor = createServer((req, res) => {
    if (atenderDejarDeSerHost(req, res, { origenDeLaWeb: origen, tokenDeWebDelHost: identidad.tokenDeWebDelHost, soltar })) return;
    res.writeHead(404).end();
  });
  await new Promise<void>((listo) => servidor?.listen(0, '127.0.0.1', listo));
  return `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}/dejar-de-ser-host`;
}

describe('dejar de ser host', () => {
  it('con el token suelta el rol y la siguiente petición puede tomarlo', async () => {
    const entrega = crearEntregaDeTokenDeWeb(identidad.tokenDeWebDelHost);
    entrega.reclamar(identidad.tokenDeInvitacion);
    const destino = await url(() => entrega.soltar());

    const respuesta = await fetch(destino, {
      method: 'POST',
      headers: { origin: origen, authorization: `Bearer ${identidad.tokenDeWebDelHost}` },
    });

    expect(respuesta.status).toBe(200);
    expect(entrega.reclamar(identidad.tokenDeInvitacion).ok).toBe(true);
  });

  it('sin el token no suelta el rol', async () => {
    let suelto = false;
    const destino = await url(() => {
      suelto = true;
    });

    const respuesta = await fetch(destino, {
      method: 'POST',
      headers: { origin: origen, authorization: 'Bearer otro-token' },
    });

    expect(respuesta.status).toBe(403);
    expect(suelto).toBe(false);
  });
});
