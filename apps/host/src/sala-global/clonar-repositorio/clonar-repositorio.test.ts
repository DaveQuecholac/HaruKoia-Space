import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { ejecutarGit } from '../../publicacion/git/ejecutar-git.ts';
import { clonarRepositorio, destinoDelClon, leerEntornoDeClon } from './clonar-repositorio.ts';

const temporales: string[] = [];
const servidores: Server[] = [];

afterEach(async () => {
  await Promise.all(
    servidores.splice(0).map(
      (servidor) =>
        new Promise<void>((listo) => {
          servidor.close(() => listo());
        }),
    ),
  );
  for (const directorio of temporales.splice(0)) {
    rmSync(directorio, { recursive: true, force: true });
  }
});

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-clon-'));
  temporales.push(directorio);
  return directorio;
}

async function remotoBare(): Promise<string> {
  const bare = path.join(temporal(), 'remoto.git');
  const creado = await ejecutarGit(tmpdir(), ['init', '--bare', bare]);
  expect(creado.codigo).toBe(0);
  return `file://${bare}`;
}

describe('leerEntornoDeClon', () => {
  it('sin URL no hay clon', () => {
    expect(leerEntornoDeClon({}).ok).toBe(false);
    expect(leerEntornoDeClon({ GIT_REMOTE_URL: '  ' }).ok).toBe(false);
  });

  it('sin usuario ni contraseña deja la URL sola', () => {
    const leido = leerEntornoDeClon({ GIT_REMOTE_URL: 'file:///tmp/remoto.git' });
    expect(leido).toEqual({ ok: true, url: 'file:///tmp/remoto.git', credencial: null });
  });

  it('pide las dos mitades de la credencial', () => {
    expect(leerEntornoDeClon({ GIT_REMOTE_URL: 'https://ejemplo/r.git', GIT_HTTP_USER: 'a' }).ok).toBe(
      false,
    );
  });
});

describe('clonarRepositorio', () => {
  it('clona un file:// y la raíz es ese clon; la segunda vez lo reutiliza', async () => {
    const url = await remotoBare();
    const destino = destinoDelClon(temporal());
    const primero = await clonarRepositorio({ url, destino, credencial: null });
    expect(primero.ok).toBe(true);
    if (!primero.ok) return;
    const toplevel = await ejecutarGit(destino, ['rev-parse', '--show-toplevel']);
    expect(toplevel.stdout.trim()).toBe(primero.raiz);

    const segundo = await clonarRepositorio({ url, destino, credencial: null });
    expect(segundo).toEqual(primero);
  });

  it('una URL que no existe no deja clon', async () => {
    const destino = destinoDelClon(temporal());
    const resultado = await clonarRepositorio({
      url: 'file:///tmp/harukoia-remoto-inexistente.git',
      destino,
      credencial: null,
    });
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.causa.startsWith('clon-fallido:')).toBe(true);
    const dentro = await ejecutarGit(destino, ['rev-parse', '--is-inside-work-tree']);
    expect(dentro.codigo).not.toBe(0);
  });

  it('una credencial rechazada no deja clon', async () => {
    const servidor = createServer((_req, res) => {
      res.writeHead(401);
      res.end('no');
    });
    servidores.push(servidor);
    await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));
    const puerto = (servidor.address() as AddressInfo).port;
    const destino = destinoDelClon(temporal());
    const resultado = await clonarRepositorio({
      url: `http://127.0.0.1:${puerto}/repo.git`,
      destino,
      credencial: { usuario: 'nadie', contrasena: 'mala' },
    });
    expect(resultado.ok).toBe(false);
    if (resultado.ok) return;
    expect(resultado.causa.startsWith('clon-fallido:')).toBe(true);
  }, 15_000);
});
