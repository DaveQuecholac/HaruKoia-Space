/**
 * P2 y P3: el mismo `apps/host/src/main.ts` en modo global clona `GIT_REMOTE_URL`
 * y se registra. Sin clon, no hay sala en el orquestador. El modo usuario no clona.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterAll, describe, expect, it } from 'vitest';

import { registroDeLaSala } from '../invitacion-del-host/invitacion-del-host.ts';
import { apagar, apagarTodos, esperarQue, levantar, puertoLibre } from '../levantar-proceso/levantar-proceso.ts';

const git = promisify(execFile);

const directorios: string[] = [];

afterAll(async () => {
  await apagarTodos();
  for (const directorio of directorios.splice(0)) {
    rmSync(directorio, { recursive: true, force: true });
  }
});

function directorioSinGit(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-sin-checkout-'));
  directorios.push(directorio);
  return directorio;
}

function salaEnLaSalida(salida: string): string {
  const sala = /sala=([^\s]+)/.exec(salida)?.[1];
  if (!sala) throw new Error(`el host no anunció la sala:\n${salida}`);
  return sala;
}

async function remotoBare(): Promise<string> {
  const bare = path.join(directorioSinGit(), 'remoto.git');
  await git('git', ['init', '--bare', bare]);
  return `file://${bare}`;
}

describe('arranque en modo global', () => {
  it(
    'clona el remoto, se registra, y vuelve a registrarse si el orquestador reinicia',
    async () => {
      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      const casa = directorioSinGit();
      const url = await remotoBare();
      const primero = await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      const host = await levantar(
        'apps/host/src/main.ts',
        { ORQUESTADOR_URL: base, HOST_MODO: 'global', GIT_REMOTE_URL: url },
        { cwd: casa },
      );

      const sala = salaEnLaSalida(host.salida());
      await esperarQue(() => registroDeLaSala(primero, sala));
      expect(host.salida()).toContain('modo=global');
      expect(host.salida()).toContain('repositorio de la sala clonado');

      const clon = path.join(casa, 'data', 'repositorio');
      const toplevel = (await git('git', ['-C', clon, 'rev-parse', '--show-toplevel'])).stdout.trim();
      expect(toplevel).toBe(await realpath(clon));
      expect(host.salida()).toContain(`raiz=${toplevel}`);

      const salud = (await fetch(`${host.url}/health`).then((r) => r.json())) as {
        modo: string;
      };
      expect(salud.modo).toBe('global');

      await apagar(primero.proceso);
      const segundo = await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      await esperarQue(() => registroDeLaSala(segundo, sala));
      expect(host.proceso.exitCode).toBeNull();
    },
    60_000,
  );

  it('sin URL no registra la sala', async () => {
    const puerto = await puertoLibre();
    const orquestador = await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
    await expect(
      levantar(
        'apps/host/src/main.ts',
        { ORQUESTADOR_URL: `ws://127.0.0.1:${puerto}`, HOST_MODO: 'global' },
        { cwd: directorioSinGit() },
      ),
    ).rejects.toThrow(/url-ausente/);
    expect(orquestador.salida()).not.toContain('sala registrada');
  });

  it('una URL que no existe no registra la sala', async () => {
    const puerto = await puertoLibre();
    const orquestador = await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
    await expect(
      levantar(
        'apps/host/src/main.ts',
        {
          ORQUESTADOR_URL: `ws://127.0.0.1:${puerto}`,
          HOST_MODO: 'global',
          GIT_REMOTE_URL: 'file:///tmp/harukoia-remoto-que-no-esta.git',
        },
        { cwd: directorioSinGit() },
      ),
    ).rejects.toThrow(/clon-fallido/);
    expect(orquestador.salida()).not.toContain('sala registrada');
  });

  it('en modo usuario no clona el remoto', async () => {
    const puerto = await puertoLibre();
    const casa = directorioSinGit();
    await git('git', ['init', casa]);
    await git('git', [
      '-C',
      casa,
      '-c',
      'user.email=prueba@harukoia',
      '-c',
      'user.name=prueba',
      'commit',
      '--allow-empty',
      '-m',
      'inicio',
    ]);
    const url = await remotoBare();
    const host = await levantar(
      'apps/host/src/main.ts',
      { ORQUESTADOR_URL: `ws://127.0.0.1:${puerto}`, GIT_REMOTE_URL: url },
      { cwd: casa },
    );
    expect(host.salida()).not.toContain('repositorio de la sala clonado');
    expect(host.salida()).toContain(`raiz=${await realpath(casa)}`);
    await expect(
      git('git', ['-C', path.join(casa, 'data', 'repositorio'), 'rev-parse', '--show-toplevel']),
    ).rejects.toThrow();
  });

  it('en modo usuario, sin checkout, no arranca', async () => {
    const puerto = await puertoLibre();
    await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
    await expect(
      levantar(
        'apps/host/src/main.ts',
        { ORQUESTADOR_URL: `ws://127.0.0.1:${puerto}`, HOST_MODO: 'usuario' },
        { cwd: directorioSinGit() },
      ),
    ).rejects.toThrow(/raíz del repositorio git/);
  });

  it('un modo desconocido no arranca', async () => {
    const puerto = await puertoLibre();
    await expect(
      levantar('apps/host/src/main.ts', {
        ORQUESTADOR_URL: `ws://127.0.0.1:${puerto}`,
        HOST_MODO: 'nube',
      }),
    ).rejects.toThrow(/HOST_MODO no es válido/);
  });
});
