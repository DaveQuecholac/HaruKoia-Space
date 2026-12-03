/**
 * H7 / F1: `space host` desde un checkout que no es este monorepo.
 * El binario se invoca fuera de `apps/cli`. Publicar escribe en ese toplevel.
 * Dos checkouts no comparten sala (D-H7-5).
 */

import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  comoIdentificadorDeSala,
  comoTokenDeInvitacion,
  comoTokenDeWebDelHost,
} from '@harukoia/domain';
import { afterAll, describe, expect, it } from 'vitest';

import { ORIGEN_DE_LA_WEB_DE_PRUEBA } from '../invitacion-del-host/invitacion-del-host.ts';
import { apagarTodos, esperarQue, levantar, puertoLibre } from '../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../sala-en-vivo/invitado-de-la-sala.ts';

const git = promisify(execFile);
const binDeSpace = fileURLToPath(new URL('../../../../apps/cli/bin/space.js', import.meta.url));
const directorios: string[] = [];
const procesos: ChildProcess[] = [];
const invitados: InvitadoDeLaSala[] = [];
const cuentas: string[] = [];

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  const vivos = procesos.splice(0);
  for (const proceso of vivos) {
    if (proceso.exitCode === null && proceso.signalCode === null) proceso.kill('SIGTERM');
  }
  await new Promise((listo) => setTimeout(listo, 500));
  for (const proceso of vivos) {
    if (proceso.exitCode === null && proceso.signalCode === null) proceso.kill('SIGKILL');
  }
  await apagarTodos();
  await borrarCuentas(cuentas.splice(0));
  for (const directorio of directorios.splice(0)) rmSync(directorio, { recursive: true, force: true });
});

async function borrarCuentas(lista: readonly string[]): Promise<void> {
  if (lista.length === 0) return;
  const host = fileURLToPath(new URL('../../../../apps/host/', import.meta.url));
  await new Promise<void>((listo) => {
    const hijo = spawn(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        `import { Entry } from '@napi-rs/keyring';
         const cuentas = JSON.parse(process.env.CUENTAS_A_BORRAR ?? '[]');
         for (const cuenta of cuentas) {
           try { new Entry('iokoia.harukoia', cuenta, { linux: { store: 'secret-service' } }).deletePassword(); }
           catch { /* puede no haberse guardado */ }
         }`,
      ],
      { cwd: host, stdio: 'ignore', env: { ...process.env, CUENTAS_A_BORRAR: JSON.stringify(lista) } },
    );
    hijo.on('exit', () => listo());
  });
}

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-space-host-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[]): Promise<string> {
  const resultado = await git('git', [...args], { cwd, encoding: 'utf8' });
  return resultado.stdout;
}

async function checkoutDeLaptop(nombre: string): Promise<string> {
  const raiz = temporal();
  const bare = path.join(raiz, 'remoto.git');
  const casa = path.join(raiz, nombre);
  await git('git', ['init', '--bare', '-b', 'main', bare]);
  await git('git', ['clone', bare, casa]);
  writeFileSync(path.join(casa, 'README.md'), `${nombre}\n`);
  await gitEn(casa, ['add', 'README.md']);
  await gitEn(casa, ['-c', 'user.email=f1@harukoia.test', '-c', 'user.name=F1', 'commit', '-m', nombre]);
  await gitEn(casa, ['push', 'origin', 'HEAD']);
  await gitEn(casa, ['config', 'user.email', 'f1@harukoia.test']);
  await gitEn(casa, ['config', 'user.name', 'F1']);
  return casa;
}

function entornoDePrueba(orquestador: string, puerto: number): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PORT: String(puerto),
    HOST: '127.0.0.1',
    ORQUESTADOR_URL: orquestador,
    WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
    BACKEND_ESCRITURA_URL: '',
    TOKEN_DE_HOST: '',
  };
  delete env.SALA_IDENTIDAD;
  delete env.HOST_MODO;
  return env;
}

function arrancarSpace(cwd: string, env: NodeJS.ProcessEnv): { proceso: ChildProcess; salida: () => string } {
  let texto = '';
  const proceso = spawn(process.execPath, [binDeSpace, 'host'], {
    cwd,
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  proceso.stdout?.on('data', (chunk: Buffer) => {
    texto += chunk.toString('utf8');
  });
  proceso.stderr?.on('data', (chunk: Buffer) => {
    texto += chunk.toString('utf8');
  });
  procesos.push(proceso);
  return { proceso, salida: () => texto };
}

async function invitacionEn(puerto: number, salida: () => string): Promise<{
  sala: ReturnType<typeof comoIdentificadorDeSala>;
  token: ReturnType<typeof comoTokenDeInvitacion>;
  tokenDeWebDelHost: ReturnType<typeof comoTokenDeWebDelHost>;
}> {
  const inicio = Date.now();
  let ultimo = 'sin respuesta';
  while (Date.now() - inicio < 15_000) {
    if (salida().includes('Host salió') || salida().includes('no se pudo')) break;
    try {
      const respuesta = await fetch(`http://127.0.0.1:${puerto}/invitacion`, {
        headers: { origin: ORIGEN_DE_LA_WEB_DE_PRUEBA },
      });
      if (respuesta.ok) {
        const cuerpo = (await respuesta.json()) as Record<string, unknown>;
        return {
          sala: comoIdentificadorDeSala(cuerpo['sala']),
          token: comoTokenDeInvitacion(cuerpo['tokenDeInvitacion']),
          tokenDeWebDelHost: comoTokenDeWebDelHost(cuerpo['tokenDeWebDelHost']),
        };
      }
      ultimo = `HTTP ${respuesta.status}`;
    } catch (error) {
      ultimo = error instanceof Error ? error.message : 'error de red';
    }
    await new Promise((listo) => setTimeout(listo, 50));
  }
  throw new Error(`el host no entregó la invitación (${ultimo})\n${salida()}`);
}

describe('space host en un checkout ajeno', () => {
  it(
    'publica en ese toplevel y otro checkout es otra sala',
    async () => {
      const casa = await checkoutDeLaptop('laptop');
      const otra = await checkoutDeLaptop('otra');
      const sub = path.join(casa, 'notas');
      mkdirSync(sub);

      const puertoOrquestador = await puertoLibre();
      const base = `ws://127.0.0.1:${puertoOrquestador}`;
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puertoOrquestador) });

      const puertoCasa = await puertoLibre();
      const puertoOtra = await puertoLibre();
      const hostCasa = arrancarSpace(sub, entornoDePrueba(base, puertoCasa));
      const hostOtra = arrancarSpace(otra, entornoDePrueba(base, puertoOtra));

      const invitacion = await invitacionEn(puertoCasa, hostCasa.salida);
      const invitacionOtra = await invitacionEn(puertoOtra, hostOtra.salida);

      expect(hostCasa.salida()).toContain(`Arrancando host con checkout ${await realpath(casa)}`);
      expect(hostCasa.salida()).toContain('modo=usuario');
      expect(invitacion.sala).not.toBe(invitacionOtra.sala);
      expect(binDeSpace).not.toContain(`${path.sep}apps${path.sep}cli${path.sep}src`);
      expect(sub).not.toContain(`${path.sep}apps${path.sep}cli`);

      const cuentaCasa = readFileSync(path.join(casa, '.harukoia', 'cuenta-de-identidad'), 'utf8').trim();
      const cuentaOtra = readFileSync(path.join(otra, '.harukoia', 'cuenta-de-identidad'), 'utf8').trim();
      cuentas.push(cuentaCasa, cuentaOtra);
      expect(cuentaCasa).not.toBe(cuentaOtra);
      expect(await gitEn(casa, ['check-ignore', '.harukoia/cuenta-de-identidad'])).toContain(
        'cuenta-de-identidad',
      );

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
      anfitrion.pedirAccion('commitear', 'version del checkout');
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
      expect(enLaLaptop).not.toContain('cuenta-de-identidad');
      const enLaOtra = await gitEn(otra, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(enLaOtra).not.toContain('tablero.json');
    },
    60_000,
  );
});
