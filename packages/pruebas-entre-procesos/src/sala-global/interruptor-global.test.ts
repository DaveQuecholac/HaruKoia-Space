/**
 * H7 / P5: el lado nube entrega el link por el canal del orquestador.
 * El token de la web del host no va en el link. Quien entra con el link es espectador.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import {
  RUTAS,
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
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-interruptor-'));
  directorios.push(directorio);
  return directorio;
}

async function remotoConRama(): Promise<string> {
  const casa = temporal();
  const bare = path.join(casa, 'remoto.git');
  const semilla = path.join(casa, 'semilla');
  await git('git', ['init', '--bare', '-b', 'main', bare]);
  await git('git', ['clone', bare, semilla]);
  writeFileSync(path.join(semilla, 'README.md'), 'semilla\n');
  await git('git', ['add', 'README.md'], { cwd: semilla });
  await git('git', ['-c', 'user.email=semilla@harukoia.test', '-c', 'user.name=semilla', 'commit', '-m', 'semilla'], {
    cwd: semilla,
  });
  await git('git', ['push', 'origin', 'HEAD'], { cwd: semilla });
  return `file://${bare}`;
}

function pedir(base: string): Promise<ReturnType<typeof interpretarControl>> {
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

describe('interruptor de la sala global', () => {
  it(
    'la primera pestaña recibe el link, la segunda no, y el link abre la sala como espectador',
    async () => {
      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      await levantar(
        'apps/host/src/main.ts',
        { ORQUESTADOR_URL: base, HOST_MODO: 'global', GIT_REMOTE_URL: await remotoConRama() },
        { cwd: temporal() },
      );

      const primera = await pedir(base);
      expect(primera.ok).toBe(true);
      if (!primera.ok || primera.mensaje.tipo !== 'host-global-entregado') {
        throw new Error('la primera pestaña no recibió el token');
      }
      const enlace = `https://web.prueba.harukoia/s/${primera.mensaje.sala}#${primera.mensaje.tokenDeInvitacion}`;
      expect(enlace).not.toContain(primera.mensaje.tokenDeWebDelHost);

      const segunda = await pedir(base);
      expect(segunda).toEqual({
        ok: true,
        mensaje: { tipo: 'host-global-rechazado', causa: 'host-ya-reclamado' },
      });

      const anfitrion = invitadoDeLaSala({
        base,
        sala: primera.mensaje.sala,
        token: primera.mensaje.tokenDeInvitacion,
        nombre: 'hector',
        tokenDeWebDelHost: primera.mensaje.tokenDeWebDelHost,
      });
      const espectador = invitadoDeLaSala({
        base,
        sala: primera.mensaje.sala,
        token: primera.mensaje.tokenDeInvitacion,
        nombre: 'beto',
      });
      invitados.push(anfitrion, espectador);

      await esperarQue(() => {
        const rolDe = (invitado: InvitadoDeLaSala) =>
          invitado.mensajesDeSala.find((m) => m.tipo === 'tu-rol');
        const host = rolDe(anfitrion);
        const otro = rolDe(espectador);
        return host?.tipo === 'tu-rol' && host.rol === 'host' && otro?.tipo === 'tu-rol' && otro.rol === 'espectador';
      });
    },
    30_000,
  );
});
