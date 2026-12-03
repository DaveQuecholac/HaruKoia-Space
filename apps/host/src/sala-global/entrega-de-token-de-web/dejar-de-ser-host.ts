/**
 * La pestaña que es host suelta el rol. No toca la pizarra.
 * Autorizan el origen de la web y el token de la web del host.
 */

import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

import type { TokenDeWebDelHost } from '@harukoia/domain';

export const RUTA_DEJAR_DE_SER_HOST = '/dejar-de-ser-host';

export type OpcionesDeDejarDeSerHost = {
  readonly origenDeLaWeb: string;
  readonly tokenDeWebDelHost: TokenDeWebDelHost;
  readonly soltar: () => void;
};

export function atenderDejarDeSerHost(
  req: IncomingMessage,
  res: ServerResponse,
  opciones: OpcionesDeDejarDeSerHost,
): boolean {
  const ruta = req.url?.split('?')[0];
  if (ruta !== RUTA_DEJAR_DE_SER_HOST) return false;

  if (req.method === 'OPTIONS') {
    if (req.headers.origin !== opciones.origenDeLaWeb) {
      escribir(res, 403, { error: 'dejar de ser host solo para la web del host' }, null);
      return true;
    }
    res.writeHead(204, cabeceras(opciones.origenDeLaWeb));
    res.end();
    return true;
  }

  if (req.method !== 'POST' || req.headers.origin !== opciones.origenDeLaWeb || !tokenCoincide(req, opciones.tokenDeWebDelHost)) {
    escribir(res, 403, { error: 'dejar de ser host solo para la web del host' }, req.headers.origin === opciones.origenDeLaWeb ? opciones.origenDeLaWeb : null);
    return true;
  }

  opciones.soltar();
  escribir(res, 200, { soltado: true }, opciones.origenDeLaWeb);
  return true;
}

function tokenCoincide(req: IncomingMessage, esperado: string): boolean {
  const authorization = req.headers.authorization;
  if (typeof authorization !== 'string') return false;
  const [esquema, token, sobra] = authorization.split(' ');
  if (esquema?.toLowerCase() !== 'bearer' || !token || sobra !== undefined) return false;
  const recibido = Buffer.from(token);
  const oficial = Buffer.from(esperado);
  return recibido.length === oficial.length && timingSafeEqual(recibido, oficial);
}

function cabeceras(origen: string): Record<string, string> {
  return {
    'access-control-allow-origin': origen,
    'access-control-allow-methods': 'POST',
    'access-control-allow-headers': 'authorization, content-type',
    vary: 'Origin',
    'cache-control': 'no-store',
  };
}

function escribir(res: ServerResponse, status: number, cuerpo: unknown, origen: string | null): void {
  res.writeHead(status, {
    'content-type': 'application/json',
    ...(origen ? cabeceras(origen) : { 'cache-control': 'no-store' }),
  });
  res.end(JSON.stringify(cuerpo));
}
