/**
 * H7 / F5: el límite sin autenticación.
 *
 * La sala global de prueba usa un repositorio creado para exponerse con el
 * link. No hay contraseña ni link privado. Quien tiene el link entra; quien
 * no tiene el rol de host no comitea. Un repositorio del equipo no se abre
 * en esta rama: no hay plan de despliegue ni filtro nuevo.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import {
  RUTAS,
  comoTokenDeInvitacion,
  interpretarControl,
  serializarControl,
  urlDelRelay,
} from '@harukoia/domain';
import { afterAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

import {
  apagarTodos,
  esperarQue,
  levantar,
  puertoLibre,
} from '../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../sala-en-vivo/invitado-de-la-sala.ts';

const git = promisify(execFile);
const directorios: string[] = [];
const invitados: InvitadoDeLaSala[] = [];
const cuentas: string[] = [];
const dirHost = fileURLToPath(new URL('../../../../apps/host/', import.meta.url));
const TOKEN_AJENO = comoTokenDeInvitacion('abcdefghjkmnpqrstvwxyz0123');
const MARCA = 'repositorio de prueba aceptado para exponerse con el link';

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  await borrarCuentas(cuentas.splice(0));
  for (const directorio of directorios.splice(0)) rmSync(directorio, { recursive: true, force: true });
});

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-limite-auth-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[]): Promise<string> {
  const resultado = await git('git', [...args], { cwd, encoding: 'utf8' });
  return resultado.stdout;
}

async function repoExpuestoConLink(): Promise<string> {
  const casa = temporal();
  const bare = path.join(casa, 'repo-expuesto-con-link.git');
  const semilla = path.join(casa, 'semilla');
  await git('git', ['init', '--bare', '-b', 'main', bare]);
  await git('git', ['clone', bare, semilla]);
  writeFileSync(path.join(semilla, 'README.md'), `${MARCA}\n`);
  await gitEn(semilla, ['add', 'README.md']);
  await gitEn(semilla, [
    '-c',
    'user.email=semilla@harukoia.test',
    '-c',
    'user.name=semilla',
    'commit',
    '-m',
    'repo expuesto con el link',
  ]);
  await gitEn(semilla, ['push', 'origin', 'HEAD']);
  return `file://${bare}`;
}

function pedirHostGlobal(base: string): Promise<ReturnType<typeof interpretarControl>> {
  return new Promise((resolver, rechazar) => {
    const socket = new WebSocket(urlDelRelay(base, RUTAS.control));
    const limite = setTimeout(() => {
      socket.close();
      rechazar(new Error('el orquestador no contestó'));
    }, 5_000);
    socket.on('open', () => socket.send(serializarControl({ tipo: 'pedir-host-global' })));
    socket.on('message', (bytes) => {
      clearTimeout(limite);
      socket.close();
      resolver(interpretarControl(bytes.toString()));
    });
    socket.on('error', (error) => {
      clearTimeout(limite);
      rechazar(error);
    });
  });
}

function entrar(...argumentos: Parameters<typeof invitadoDeLaSala>): InvitadoDeLaSala {
  const invitado = invitadoDeLaSala(...argumentos);
  invitados.push(invitado);
  return invitado;
}

function rolDe(invitado: InvitadoDeLaSala): string | undefined {
  const mensaje = invitado.mensajesDeSala.find((m) => m.tipo === 'tu-rol');
  return mensaje?.tipo === 'tu-rol' ? mensaje.rol : undefined;
}

describe('límite sin autenticación', () => {
  it(
    'el link abre la sala de prueba y quien no es host no comitea',
    async () => {
      const url = await repoExpuestoConLink();
      expect(url).toContain('repo-expuesto-con-link.git');
      expect(url).not.toContain('github.com');

      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      const casa = temporal();
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      const host = await levantar(
        'apps/host/src/main.ts',
        { PORT: '0', ORQUESTADOR_URL: base, HOST_MODO: 'global', GIT_REMOTE_URL: url },
        { cwd: casa, espera: 25_000 },
      );
      cuentas.push(host.cuentaIdentidad ?? '');
      expect(host.salida()).toContain('modo=global');

      const clon = path.join(casa, 'data', 'repositorio');
      expect(readFileSync(path.join(clon, 'README.md'), 'utf8')).toContain(MARCA);
      expect((await gitEn(clon, ['remote', 'get-url', 'origin'])).trim()).toBe(url);

      const entrega = await pedirHostGlobal(base);
      if (!entrega.ok || entrega.mensaje.tipo !== 'host-global-entregado') {
        throw new Error('la pestaña no recibió el rol de host');
      }
      const { sala, tokenDeInvitacion, tokenDeWebDelHost } = entrega.mensaje;
      expect(tokenDeInvitacion).not.toBe(TOKEN_AJENO);

      const anfitrion = entrar({
        base,
        sala,
        token: tokenDeInvitacion,
        nombre: 'hector',
        tokenDeWebDelHost,
      });
      const conLink = entrar({ base, sala, token: tokenDeInvitacion, nombre: 'beto' });
      await esperarQue(() => rolDe(anfitrion) === 'host' && rolDe(conLink) === 'espectador');

      const sinLink = entrar({ base, sala, token: TOKEN_AJENO, nombre: 'ajeno' });
      await new Promise((listo) => setTimeout(listo, 1_500));
      expect(sinLink.conexiones()).toBe(0);
      expect(rolDe(sinLink)).toBeUndefined();

      conLink.pedirAccion('commitear', 'no debería');
      await esperarQue(
        () =>
          conLink.mensajesDeSala.some(
            (m) => m.tipo === 'accion-rechazada' && m.accion === 'commitear' && m.causa === 'rol-insuficiente',
          ),
      );
      expect(conLink.mensajesDeSala.some((m) => m.tipo === 'commit-guardado')).toBe(false);
      const arbol = await gitEn(clon, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(arbol).not.toContain('tablero.json');
      expect(arbol).not.toContain('documento.md');
    },
    40_000,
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
