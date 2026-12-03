import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { correrStatus } from '../status/status.ts';
import { correrUpdate } from '../update/update.ts';
import { ejecutarGit } from '../../git/ejecutar-git.ts';
import { ARCHIVO_DE_LA_CUENTA } from './cuenta-del-checkout/cuenta-del-checkout.ts';
import { correrHost } from './host.ts';

const temporales: string[] = [];

afterEach(() => {
  for (const dir of temporales.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('space host (P9)', () => {
  it('fuera de un git repo → error claro', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'space-host-nogit-'));
    temporales.push(dir);

    const r = await correrHost({
      cwd: dir,
      archivoDeConfiguracion: path.join(dir, 'no-hay.env'),
      arrancar: async () => {
        throw new Error('no debería arrancar');
      },
    });

    expect(r.codigo).toBe(1);
    expect(r.texto).toMatch(/No es un repositorio git/);
    expect(r.texto).toMatch(/D-H5-4/);
  });

  it('en un git repo llama al arranque con ese checkout', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'space-host-git-'));
    temporales.push(dir);
    await ejecutarGit(dir, ['init']);
    await ejecutarGit(dir, ['config', 'user.email', 'p9@test']);
    await ejecutarGit(dir, ['config', 'user.name', 'P9']);

    let visto: { cwd: string; entradaDelHost: string; entorno: NodeJS.ProcessEnv } | undefined;
    const r = await correrHost({
      cwd: dir,
      entorno: {},
      archivoDeConfiguracion: path.join(dir, 'no-hay.env'),
      arrancar: async (opts) => {
        visto = opts;
        return { codigo: 0, texto: 'ok-dry\n' };
      },
    });

    expect(r.codigo).toBe(0);
    expect(visto?.cwd).toBe(fs.realpathSync(dir));
    expect(visto?.entradaDelHost).toMatch(/host[/\\]src[/\\]main\.ts$/);
    const cuenta = fs.readFileSync(path.join(dir, ARCHIVO_DE_LA_CUENTA), 'utf8').trim();
    expect(visto?.entorno.SALA_IDENTIDAD).toBe(cuenta);
    expect(cuenta.startsWith('checkout-')).toBe(true);
  });

  it('desde un subdirectorio el host usa el toplevel', async () => {
    const dir = await repoConCommit();
    const sub = path.join(dir, 'notas');
    fs.mkdirSync(sub);

    let cwdVisto = '';
    await correrHost({
      cwd: sub,
      entorno: {},
      archivoDeConfiguracion: path.join(dir, 'no-hay.env'),
      arrancar: async (opts) => {
        cwdVisto = opts.cwd;
        return { codigo: 0, texto: 'ok-dry\n' };
      },
    });

    expect(cwdVisto).toBe(fs.realpathSync(dir));
  });

  it('SALA_IDENTIDAD gana y no reescribe el archivo del checkout', async () => {
    const dir = await repoConCommit();
    const archivo = path.join(dir, ARCHIVO_DE_LA_CUENTA);
    fs.mkdirSync(path.dirname(archivo));
    fs.writeFileSync(archivo, 'cuenta-del-checkout\n');

    let cuenta = '';
    const r = await correrHost({
      cwd: dir,
      entorno: { SALA_IDENTIDAD: 'cuenta-explicita' },
      archivoDeConfiguracion: path.join(dir, 'no-hay.env'),
      arrancar: async (opts) => {
        cuenta = opts.entorno.SALA_IDENTIDAD ?? '';
        return { codigo: 0, texto: 'ok-dry\n' };
      },
    });

    expect(r.codigo).toBe(0);
    expect(cuenta).toBe('cuenta-explicita');
    expect(fs.readFileSync(archivo, 'utf8').trim()).toBe('cuenta-del-checkout');
  });

  it('dos checkouts no comparten cuenta y el archivo queda ignorado', async () => {
    const uno = await repoConCommit();
    const otro = await repoConCommit();

    await correrHost({
      cwd: uno,
      entorno: {},
      archivoDeConfiguracion: path.join(uno, 'no-hay.env'),
      arrancar: async () => ({ codigo: 0, texto: 'ok-dry\n' }),
    });
    await correrHost({
      cwd: otro,
      entorno: {},
      archivoDeConfiguracion: path.join(otro, 'no-hay.env'),
      arrancar: async () => ({ codigo: 0, texto: 'ok-dry\n' }),
    });

    const cuentaUno = fs.readFileSync(path.join(uno, ARCHIVO_DE_LA_CUENTA), 'utf8').trim();
    const cuentaOtro = fs.readFileSync(path.join(otro, ARCHIVO_DE_LA_CUENTA), 'utf8').trim();
    expect(cuentaUno).not.toBe(cuentaOtro);

    const ignorado = await ejecutarGit(uno, ['check-ignore', ARCHIVO_DE_LA_CUENTA]);
    expect(ignorado.codigo).toBe(0);
    const estado = await ejecutarGit(uno, ['status', '--porcelain']);
    expect(estado.stdout).not.toContain('cuenta-de-identidad');
  });

  it('la configuración del host rellena lo que el shell no trae', async () => {
    const dir = await repoConCommit();
    const config = path.join(dir, 'host.env');
    fs.writeFileSync(
      config,
      '# comentario\nORQUESTADOR_URL=wss://orquestador.de.prueba\nWEB_ORIGEN=https://web.de.prueba\n',
    );

    let entorno: NodeJS.ProcessEnv = {};
    await correrHost({
      cwd: dir,
      entorno: { WEB_ORIGEN: 'https://web.del.shell' },
      archivoDeConfiguracion: config,
      arrancar: async (opts) => {
        entorno = opts.entorno;
        return { codigo: 0, texto: 'ok-dry\n' };
      },
    });

    expect(entorno.ORQUESTADOR_URL).toBe('wss://orquestador.de.prueba');
    expect(entorno.WEB_ORIGEN).toBe('https://web.del.shell');
  });

  it('status y update siguen operando sobre ese checkout', async () => {
    const dir = await repoConCommit();
    const sub = path.join(dir, 'notas');
    fs.mkdirSync(sub);

    const status = await correrStatus(sub);
    expect(status.codigo).toBe(0);
    expect(status.texto).toContain(`Raíz del repo: ${fs.realpathSync(dir)}`);

    const update = await correrUpdate(sub);
    expect(update.codigo).toBe(0);
    expect(update.yaAlDia).toBe(true);
    expect(update.texto).not.toContain(path.resolve('apps/cli'));
  });
});

async function repoConCommit(): Promise<string> {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'space-host-f1-'));
  temporales.push(raiz);
  const bare = path.join(raiz, 'remoto.git');
  const casa = path.join(raiz, 'casa');
  await ejecutarGit(raiz, ['init', '--bare', '-b', 'main', bare]);
  await ejecutarGit(raiz, ['clone', bare, casa]);
  fs.writeFileSync(path.join(casa, 'README.md'), 'casa\n');
  await ejecutarGit(casa, ['add', 'README.md']);
  await ejecutarGit(casa, ['-c', 'user.email=f1@test', '-c', 'user.name=F1', 'commit', '-m', 'casa']);
  await ejecutarGit(casa, ['push', 'origin', 'HEAD']);
  return casa;
}
