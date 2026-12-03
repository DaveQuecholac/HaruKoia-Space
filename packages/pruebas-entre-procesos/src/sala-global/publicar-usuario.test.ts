/**
 * H7 / P7: el mismo `apps/host/src/main.ts`, en modo usuario, publica en el
 * checkout donde arrancó. No clona `data/repositorio`.
 */

import { execFile } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterAll, describe, expect, it } from 'vitest';

import { ORIGEN_DE_LA_WEB_DE_PRUEBA, invitacionParaLaWeb } from '../invitacion-del-host/invitacion-del-host.ts';
import { apagarTodos, esperarQue, levantar, puertoLibre } from '../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../sala-en-vivo/invitado-de-la-sala.ts';

const git = promisify(execFile);
const directorios: string[] = [];
const invitados: InvitadoDeLaSala[] = [];

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  for (const directorio of directorios.splice(0)) rmSync(directorio, { recursive: true, force: true });
});

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-publicar-usuario-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[]): Promise<string> {
  const resultado = await git('git', [...args], { cwd, encoding: 'utf8' });
  return resultado.stdout;
}

async function checkoutDeLaptop(): Promise<{ casa: string; bare: string }> {
  const raiz = temporal();
  const bare = path.join(raiz, 'remoto.git');
  const casa = path.join(raiz, 'laptop');
  await git('git', ['init', '--bare', '-b', 'main', bare]);
  await git('git', ['clone', bare, casa]);
  writeFileSync(path.join(casa, 'README.md'), 'laptop\n');
  await gitEn(casa, ['add', 'README.md']);
  await gitEn(casa, [
    '-c',
    'user.email=laptop@harukoia.test',
    '-c',
    'user.name=laptop',
    'commit',
    '-m',
    'laptop',
  ]);
  await gitEn(casa, ['push', 'origin', 'HEAD']);
  return { casa, bare };
}

describe('publicar en modo usuario', () => {
  it(
    'el commit queda en el checkout de la laptop y en su remoto',
    async () => {
      const { casa, bare } = await checkoutDeLaptop();
      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      const host = await levantar(
        'apps/host/src/main.ts',
        {
          ORQUESTADOR_URL: base,
          WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
          GIT_REMOTE_URL: 'file:///esto-no-se-clona',
        },
        { cwd: casa },
      );
      expect(host.salida()).toContain('modo=usuario');
      expect(host.salida()).toContain(`raiz=${await realpath(casa)}`);
      expect(host.salida()).not.toContain('repositorio de la sala clonado');

      const invitacion = await invitacionParaLaWeb(host);
      const anfitrion = invitadoDeLaSala({
        base,
        sala: invitacion.sala,
        token: invitacion.token,
        nombre: 'hector',
        tokenDeWebDelHost: invitacion.tokenDeWebDelHost,
      });
      invitados.push(anfitrion);
      await esperarQue(() => anfitrion.mensajesDeSala.some((m) => m.tipo === 'tu-rol'));

      anfitrion.documento.getMap('tablero').set(
        'page:inicio',
        JSON.stringify({
          id: 'page:inicio',
          typeName: 'page',
          name: 'Inicio',
          index: 'a0',
          meta: {},
        }),
      );
      anfitrion.pedirAccion('commitear', 'version de la laptop');
      await esperarQue(
        () => anfitrion.mensajesDeSala.some((m) => m.tipo === 'commit-guardado'),
        15_000,
      );
      const commit = anfitrion.mensajesDeSala.find((m) => m.tipo === 'commit-guardado');
      if (commit?.tipo !== 'commit-guardado') throw new Error('sin commit-guardado');

      anfitrion.pedirAccion('publicar', commit.id);
      await esperarQue(
        () =>
          anfitrion.mensajesDeSala.some(
            (m) => m.tipo === 'estado-de-push' && m.commit === commit.id && m.estadoTipo === 'publicado',
          ),
        25_000,
      );

      const enLaLaptop = await gitEn(casa, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(enLaLaptop).toContain('tablero.json');
      expect(enLaLaptop).toContain('documento.md');
      expect(existsSync(path.join(casa, 'data', 'repositorio'))).toBe(false);

      const copia = path.join(temporal(), 'quien-no-estuvo');
      await git('git', ['clone', bare, copia]);
      const enElRemoto = await gitEn(copia, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(enElRemoto).toContain('tablero.json');
      expect(enElRemoto).toContain('documento.md');
    },
    60_000,
  );
});
