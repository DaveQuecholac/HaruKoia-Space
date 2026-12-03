/**
 * H7 / F6: D-H7-6. El documento de IA queda en el disco del host.
 * Publicar la pizarra no lo comitea. `space update` no lo trae antes de que
 * alguien lo comitee por fuera. Esta prueba no agrega ese commit.
 */

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { afterAll, describe, expect, it } from 'vitest';

import { ORIGEN_DE_LA_WEB_DE_PRUEBA, invitacionParaLaWeb } from '../invitacion-del-host/invitacion-del-host.ts';
import {
  apagar,
  apagarTodos,
  esperarQue,
  levantar,
  puertoLibre,
} from '../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../sala-en-vivo/invitado-de-la-sala.ts';

const git = promisify(execFile);
const MARCA = '# Nota de la junta\n';
const RELATIVA = 'Harukoia/documentacion/Nota de la junta.md';
const directorios: string[] = [];
const invitados: InvitadoDeLaSala[] = [];
const cuentas: string[] = [];
const dirHost = fileURLToPath(new URL('../../../../apps/host/', import.meta.url));
const binario = fileURLToPath(new URL('../../../../apps/cli/bin/space.js', import.meta.url));

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  await borrarCuentas(cuentas.splice(0));
  for (const directorio of directorios.splice(0)) rmSync(directorio, { recursive: true, force: true });
});

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-doc-ia-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[]): Promise<string> {
  const resultado = await git('git', [...args], { cwd, encoding: 'utf8' });
  return resultado.stdout;
}

describe('documento de IA fuera del push', () => {
  it(
    'sigue en el disco del host y space update no lo trae',
    async () => {
      const raiz = temporal();
      const bare = path.join(raiz, 'remoto.git');
      const laptop = path.join(raiz, 'laptop');
      const ausente = path.join(raiz, 'quien-no-estuvo');
      await git('git', ['init', '--bare', '-b', 'main', bare]);
      await git('git', ['clone', bare, laptop]);
      writeFileSync(path.join(laptop, 'README.md'), 'laptop\n');
      await gitEn(laptop, ['add', 'README.md']);
      await gitEn(laptop, [
        '-c',
        'user.email=laptop@harukoia.test',
        '-c',
        'user.name=laptop',
        'commit',
        '-m',
        'laptop',
      ]);
      await gitEn(laptop, ['push', 'origin', 'HEAD']);
      await git('git', ['clone', bare, ausente]);

      const archivo = path.join(laptop, ...RELATIVA.split('/'));
      mkdirSync(path.dirname(archivo), { recursive: true });
      writeFileSync(archivo, MARCA);

      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      const puertoHost = await puertoLibre();
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      const host = await levantar(
        'apps/host/src/main.ts',
        {
          PORT: String(puertoHost),
          ORQUESTADOR_URL: base,
          WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
        },
        { cwd: laptop, espera: 25_000 },
      );
      await esperarQue(() => host.salida().includes(`escuchando en http://127.0.0.1:${puertoHost}`));
      cuentas.push(host.cuentaIdentidad ?? '');
      expect(host.salida()).toContain('modo=usuario');

      const invitacion = await invitacionParaLaWeb({ ...host, url: `http://127.0.0.1:${puertoHost}` });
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
      anfitrion.pedirAccion('commitear', 'version de la pizarra');
      await esperarQue(
        () => anfitrion.mensajesDeSala.some((m) => m.tipo === 'commit-guardado' && m.mensaje === 'version de la pizarra'),
        15_000,
      );
      const commit = anfitrion.mensajesDeSala.find(
        (m) => m.tipo === 'commit-guardado' && m.mensaje === 'version de la pizarra',
      );
      if (commit?.tipo !== 'commit-guardado') throw new Error('sin commit-guardado');
      anfitrion.pedirAccion('publicar', commit.id);
      await esperarQue(
        () =>
          anfitrion.mensajesDeSala.some(
            (m) => m.tipo === 'estado-de-push' && m.commit === commit.id && m.estadoTipo === 'publicado',
          ),
        25_000,
      );

      expect(readFileSync(archivo, 'utf8')).toBe(MARCA);
      const estado = await gitEn(laptop, ['status', '--porcelain']);
      expect(estado).toContain('Harukoia/documentacion/');
      const enElHost = await gitEn(laptop, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(enElHost).toContain('tablero.json');
      expect(enElHost).toContain('documento.md');
      expect(enElHost).not.toContain('Harukoia/documentacion/');

      await apagar(host.proceso);
      expect(host.proceso.exitCode).not.toBeNull();

      const actualizado = await git(process.execPath, [binario, 'update'], {
        cwd: ausente,
        encoding: 'utf8',
        env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
      });
      expect(actualizado.stdout).toContain('Actualizado desde origin/main');
      const enElOtro = await gitEn(ausente, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(enElOtro).toContain('tablero.json');
      expect(enElOtro).toContain('documento.md');
      expect(enElOtro).not.toContain('Harukoia/documentacion/');
      expect(existsSync(path.join(ausente, ...RELATIVA.split('/')))).toBe(false);
      expect(readFileSync(archivo, 'utf8')).toBe(MARCA);
    },
    60_000,
  );
});

async function borrarCuentas(lista: readonly string[]): Promise<void> {
  const cuentasReales = lista.filter((cuenta) => cuenta !== '');
  if (cuentasReales.length === 0) return;
  await git(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { Entry } from '@napi-rs/keyring';
       for (const cuenta of JSON.parse(process.env.CUENTAS_A_BORRAR ?? '[]')) {
         try { new Entry('iokoia.harukoia', cuenta, { linux: { store: 'secret-service' } }).deletePassword(); }
         catch { /* puede no haberse guardado */ }
       }`,
    ],
    { cwd: dirHost, env: { ...process.env, CUENTAS_A_BORRAR: JSON.stringify(cuentasReales) }, encoding: 'utf8' },
  );
}
