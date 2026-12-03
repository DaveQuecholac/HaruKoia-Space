/**
 * H7 / P4: en modo global, git no pide contraseña y el commit tiene autor
 * aunque el contenedor no tenga user.name. El modo usuario no recibe esa cabecera.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterEach, describe, expect, it } from 'vitest';

import { entornoDeGitGlobal, ejecutarGit, prefijoDeCredencialGlobal } from './ejecutar-git.ts';

const git = promisify(execFile);
const temporales: string[] = [];

afterEach(() => {
  for (const dir of temporales.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('git en modo global', () => {
  it('el modo usuario no recibe la cabecera ni un autor de contenedor', () => {
    const env = { HOST_MODO: 'usuario', GIT_HTTP_USER: 'a', GIT_HTTP_PASSWORD: 'b' };
    expect(prefijoDeCredencialGlobal(env, ['push'])).toEqual([]);
    expect(entornoDeGitGlobal(env)).toEqual({});
  });

  it('el modo global manda la cabecera Basic y no la duplica', () => {
    const env = { HOST_MODO: 'global', GIT_HTTP_USER: 'ana', GIT_HTTP_PASSWORD: 'secreto' };
    const prefijo = prefijoDeCredencialGlobal(env, ['push', 'origin', 'main']);
    expect(prefijo[0]).toBe('-c');
    expect(prefijo[1]).toBe('credential.helper=');
    expect(prefijo[3]).toBe(
      `http.extraHeader=Authorization: Basic ${Buffer.from('ana:secreto', 'utf8').toString('base64')}`,
    );
    expect(prefijoDeCredencialGlobal(env, ['-c', 'http.extraHeader=Authorization: Basic ya'])).toEqual(
      [],
    );
    expect(prefijoDeCredencialGlobal({ HOST_MODO: 'global' }, ['push'])).toEqual([]);
  });

  it('el modo global comitea sin user.name', async () => {
    const casa = mkdtempSync(path.join(tmpdir(), 'harukoia-git-global-'));
    temporales.push(casa);
    const work = path.join(casa, 'work');
    const guardado = {
      HOST_MODO: process.env.HOST_MODO,
      HOME: process.env.HOME,
      GIT_CONFIG_GLOBAL: process.env.GIT_CONFIG_GLOBAL,
      GIT_CONFIG_SYSTEM: process.env.GIT_CONFIG_SYSTEM,
      GIT_AUTHOR_NAME: process.env.GIT_AUTHOR_NAME,
      GIT_AUTHOR_EMAIL: process.env.GIT_AUTHOR_EMAIL,
      GIT_COMMITTER_NAME: process.env.GIT_COMMITTER_NAME,
      GIT_COMMITTER_EMAIL: process.env.GIT_COMMITTER_EMAIL,
    };
    process.env.HOST_MODO = 'global';
    process.env.HOME = casa;
    process.env.GIT_CONFIG_GLOBAL = '/dev/null';
    process.env.GIT_CONFIG_SYSTEM = '/dev/null';
    delete process.env.GIT_AUTHOR_NAME;
    delete process.env.GIT_AUTHOR_EMAIL;
    delete process.env.GIT_COMMITTER_NAME;
    delete process.env.GIT_COMMITTER_EMAIL;
    try {
      await git('git', ['init', '-b', 'main', work]);
      writeFileSync(path.join(work, 'nota.txt'), 'hola\n');
      const agregado = await ejecutarGit(work, ['add', 'nota.txt']);
      expect(agregado.codigo).toBe(0);
      const commit = await ejecutarGit(work, ['commit', '-m', 'desde el contenedor']);
      expect(commit.codigo, commit.stderr).toBe(0);
      const autor = await ejecutarGit(work, ['log', '-1', '--format=%an %ae']);
      expect(autor.stdout.trim()).toBe('HaruKoia host@harukoia.local');
    } finally {
      for (const [clave, valor] of Object.entries(guardado)) {
        if (valor === undefined) delete process.env[clave];
        else process.env[clave] = valor;
      }
    }
  });
});
