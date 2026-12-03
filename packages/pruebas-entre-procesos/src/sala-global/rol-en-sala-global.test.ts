/**
 * H7 / P6: en la sala global el rol lo valida el proceso del servidor.
 * El espectador dibuja y ve la sala. No comitea ni publica.
 * Quien recibió el token sí publica. Cambiar la invitación invalida el link anterior.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import {
  RUTAS,
  generarIdentificadorDeCommit,
  interpretarControl,
  serializarControl,
  urlDelRelay,
} from '@harukoia/domain';
import { afterAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';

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
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-rol-global-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[]): Promise<string> {
  const resultado = await git('git', [...args], { cwd, encoding: 'utf8' });
  return resultado.stdout;
}

async function remotoConRama(): Promise<string> {
  const casa = temporal();
  const bare = path.join(casa, 'remoto.git');
  const semilla = path.join(casa, 'semilla');
  await git('git', ['init', '--bare', '-b', 'main', bare]);
  await git('git', ['clone', bare, semilla]);
  writeFileSync(path.join(semilla, 'README.md'), 'semilla\n');
  await gitEn(semilla, ['add', 'README.md']);
  await gitEn(semilla, [
    '-c',
    'user.email=semilla@harukoia.test',
    '-c',
    'user.name=semilla',
    'commit',
    '-m',
    'semilla',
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

describe('rol en la sala global', () => {
  it(
    'el espectador no oficializa, el host publica y el link anterior deja de entrar',
    async () => {
      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      const casa = temporal();
      const url = await remotoConRama();
      const bare = url.slice('file://'.length);
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      await levantar(
        'apps/host/src/main.ts',
        { ORQUESTADOR_URL: base, HOST_MODO: 'global', GIT_REMOTE_URL: url },
        { cwd: casa },
      );

      const entrega = await pedirHostGlobal(base);
      if (!entrega.ok || entrega.mensaje.tipo !== 'host-global-entregado') {
        throw new Error('la pestaña no recibió el rol de host');
      }
      const { sala, tokenDeInvitacion, tokenDeWebDelHost } = entrega.mensaje;

      const anfitrion = entrar({
        base,
        sala,
        token: tokenDeInvitacion,
        nombre: 'hector',
        tokenDeWebDelHost,
      });
      const espectador = entrar({ base, sala, token: tokenDeInvitacion, nombre: 'beto' });
      await esperarQue(
        () => rolDe(anfitrion) === 'host' && rolDe(espectador) === 'espectador',
      );
      await esperarQue(() => espectador.mensajesDeSala.some((m) => m.tipo === 'historial'));
      await esperarQue(() => anfitrion.nombresPresentes().includes('beto'));

      const pagina = JSON.stringify({
        id: 'page:inicio',
        typeName: 'page',
        name: 'Inicio',
        index: 'a0',
        meta: {},
      });
      espectador.documento.getMap('tablero').set('page:inicio', pagina);
      await esperarQue(() => anfitrion.documento.getMap('tablero').get('page:inicio') === pagina);

      espectador.pedirAccion('commitear', 'no debería');
      espectador.pedirAccion('publicar', generarIdentificadorDeCommit());
      await esperarQue(
        () =>
          espectador.mensajesDeSala.filter(
            (m) => m.tipo === 'accion-rechazada' && m.causa === 'rol-insuficiente',
          ).length >= 2,
      );
      expect(espectador.mensajesDeSala).toContainEqual({
        tipo: 'accion-rechazada',
        accion: 'commitear',
        causa: 'rol-insuficiente',
      });
      expect(espectador.mensajesDeSala).toContainEqual({
        tipo: 'accion-rechazada',
        accion: 'publicar',
        causa: 'rol-insuficiente',
      });
      expect(espectador.mensajesDeSala.some((m) => m.tipo === 'commit-guardado')).toBe(false);

      const clon = path.join(casa, 'data', 'repositorio');
      const antes = await gitEn(clon, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(antes).not.toContain('tablero.json');
      expect(antes).not.toContain('documento.md');

      anfitrion.pedirAccion('commitear', 'version del host');
      await esperarQue(
        () => anfitrion.mensajesDeSala.some((m) => m.tipo === 'commit-guardado'),
        15_000,
      );
      const commit = anfitrion.mensajesDeSala.find((m) => m.tipo === 'commit-guardado');
      if (commit?.tipo !== 'commit-guardado') throw new Error('sin commit-guardado');
      await esperarQue(
        () => espectador.mensajesDeSala.some((m) => m.tipo === 'commit-guardado'),
        10_000,
      );

      anfitrion.pedirAccion('publicar', commit.id);
      await esperarQue(
        () =>
          anfitrion.mensajesDeSala.some(
            (m) => m.tipo === 'estado-de-push' && m.commit === commit.id && m.estadoTipo === 'publicado',
          ),
        25_000,
      );

      const copia = path.join(temporal(), 'copia');
      await git('git', ['clone', bare, copia]);
      const listado = await gitEn(copia, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(listado).toContain('tablero.json');
      expect(listado).toContain('documento.md');

      anfitrion.pedirAccion('cambiar-invitacion');
      await esperarQue(
        () => anfitrion.mensajesDeSala.some((m) => m.tipo === 'invitacion-cambiada'),
        10_000,
      );
      const aviso = anfitrion.mensajesDeSala.find((m) => m.tipo === 'invitacion-cambiada');
      if (aviso?.tipo !== 'invitacion-cambiada') throw new Error('sin invitación cambiada');
      expect(aviso.tokenDeInvitacion).not.toBe(tokenDeInvitacion);
      expect(espectador.mensajesDeSala.some((m) => m.tipo === 'invitacion-cambiada')).toBe(false);

      const conViejo = entrar({ base, sala, token: tokenDeInvitacion, nombre: 'tarde' });
      await new Promise((listo) => setTimeout(listo, 1_500));
      expect(conViejo.conexiones()).toBe(0);

      const conNuevo = entrar({
        base,
        sala,
        token: aviso.tokenDeInvitacion,
        nombre: 'nueva',
      });
      await esperarQue(() => conNuevo.conectado() && rolDe(conNuevo) === 'espectador');
    },
    60_000,
  );
});
