import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { RUTA_DE_INTERPRETACION, atenderInterpretacion } from './ruta-de-interpretacion.ts';

const origen = 'https://web.harukoia.makinohara.sys.iokoia.com';
const token = 'token-de-la-web-del-host';
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');

let servidor: Server | undefined;

afterEach(async () => {
  const abierto = servidor;
  servidor = undefined;
  if (abierto) await new Promise((listo) => abierto.close(listo));
});

async function url(): Promise<string> {
  servidor = createServer((req, res) => {
    const atendido = atenderInterpretacion(req, res, {
      origenDeLaWeb: origen,
      tokenDeWebDelHost: token,
      modelo: async () => '# Junta\n',
      guardar: async () => 'Harukoia/documentacion/Junta.md',
      convertir: async () => ({
        word: 'Harukoia/documentacion/Junta.docx',
        pdf: 'Harukoia/documentacion/Junta.pdf',
      }),
      reintentar: async () => ({
        word: 'Harukoia/documentacion/Junta.docx',
        pdf: 'Harukoia/documentacion/Junta.pdf',
      }),
    });
    if (!atendido) res.writeHead(404).end();
  });
  await new Promise<void>((listo) => servidor?.listen(0, '127.0.0.1', listo));
  return `http://127.0.0.1:${(servidor?.address() as AddressInfo).port}${RUTA_DE_INTERPRETACION}`;
}

describe('interpretación', () => {
  it('acepta a la web configurada con el token de la web del host', async () => {
    const respuesta = await fetch(await url(), {
      method: 'POST',
      headers: {
        origin: origen,
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ imagen: png, nombre: 'Junta' }),
    });
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toMatchObject({
      markdown: '# Junta\n',
      ruta: 'Harukoia/documentacion/Junta.md',
      pdf: 'Harukoia/documentacion/Junta.pdf',
    });
  });

  it('rechaza otro origen y a quien no trae el token', async () => {
    const destino = await url();
    const otro = await fetch(destino, {
      method: 'POST',
      headers: { origin: 'https://otra.example', authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ imagen: png, nombre: 'Junta' }),
    });
    expect(otro.status).toBe(403);
    const sinToken = await fetch(destino, {
      method: 'POST',
      headers: { origin: origen, 'content-type': 'application/json' },
      body: JSON.stringify({ imagen: png, nombre: 'Junta' }),
    });
    expect(sinToken.status).toBe(403);
  });
});
