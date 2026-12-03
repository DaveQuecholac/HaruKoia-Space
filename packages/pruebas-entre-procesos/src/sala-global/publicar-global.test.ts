/**
 * H7 / P4: la sala global comitea y publica con el publicador de H5.
 * El remoto es un bare local; nadie más tiene el checkout del host.
 */

import { execFile } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { rutasDePublicacionDelCommit } from '@harukoia/domain';
import { afterAll, describe, expect, it } from 'vitest';

import {
  ORIGEN_DE_LA_WEB_DE_PRUEBA,
  invitacionParaLaWeb,
} from '../invitacion-del-host/invitacion-del-host.ts';
import {
  type ProcesoLevantado,
  apagarTodos,
  esperarQue,
  levantar,
  puertoLibre,
} from '../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../sala-en-vivo/invitado-de-la-sala.ts';

const git = promisify(execFile);
const directorios: string[] = [];
const invitados: InvitadoDeLaSala[] = [];

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  for (const directorio of directorios.splice(0)) {
    rmSync(directorio, { recursive: true, force: true });
  }
});

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-publicar-global-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[]): Promise<string> {
  const resultado = await git('git', [...args], { cwd, encoding: 'utf8' });
  return resultado.stdout;
}

async function remotoConRama(): Promise<{ bare: string; url: string }> {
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
  return { bare, url: `file://${bare}` };
}

async function salaGlobal(url: string): Promise<{
  host: ProcesoLevantado;
  base: string;
  invitacion: Awaited<ReturnType<typeof invitacionParaLaWeb>>;
}> {
  const puerto = await puertoLibre();
  const base = `ws://127.0.0.1:${puerto}`;
  await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
  const host = await levantar(
    'apps/host/src/main.ts',
    {
      ORQUESTADOR_URL: base,
      HOST_MODO: 'global',
      GIT_REMOTE_URL: url,
      WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
    },
    { cwd: temporal() },
  );
  const invitacion = await invitacionParaLaWeb(host);
  return { host, base, invitacion };
}

function entrar(...argumentos: Parameters<typeof invitadoDeLaSala>): InvitadoDeLaSala {
  const invitado = invitadoDeLaSala(...argumentos);
  invitados.push(invitado);
  return invitado;
}

function dibujar(invitado: InvitadoDeLaSala): void {
  invitado.documento.getMap('tablero').set(
    'page:inicio',
    JSON.stringify({
      id: 'page:inicio',
      typeName: 'page',
      name: 'Inicio',
      index: 'a0',
      meta: {},
    }),
  );
}

async function commitDelHost(invitado: InvitadoDeLaSala, mensaje: string) {
  invitado.pedirAccion('commitear', mensaje);
  await esperarQue(
    () => invitado.mensajesDeSala.some((m) => m.tipo === 'commit-guardado' && m.mensaje === mensaje),
    15_000,
  );
  const aviso = invitado.mensajesDeSala.find(
    (m) => m.tipo === 'commit-guardado' && m.mensaje === mensaje,
  );
  if (aviso?.tipo !== 'commit-guardado') throw new Error('sin commit-guardado');
  return aviso;
}

async function estadoDe(
  invitado: InvitadoDeLaSala,
  commit: string,
  tipo: 'publicado' | 'fallido',
) {
  await esperarQue(
    () =>
      invitado.mensajesDeSala.some(
        (m) => m.tipo === 'estado-de-push' && m.commit === commit && m.estadoTipo === tipo,
      ),
    25_000,
  );
  const aviso = invitado.mensajesDeSala.find(
    (m) => m.tipo === 'estado-de-push' && m.commit === commit && m.estadoTipo === tipo,
  );
  if (aviso?.tipo !== 'estado-de-push') throw new Error('sin estado-de-push');
  return aviso;
}

describe('publicar desde la sala global', () => {
  it(
    'tras publicar, el remoto tiene tablero.json y documento.md',
    async () => {
      const { bare, url } = await remotoConRama();
      const { host, base, invitacion } = await salaGlobal(url);
      const anfitrion = entrar({
        base,
        sala: invitacion.sala,
        token: invitacion.token,
        nombre: 'hector',
        tokenDeWebDelHost: invitacion.tokenDeWebDelHost,
      });
      await esperarQue(() => anfitrion.mensajesDeSala.some((m) => m.tipo === 'tu-rol'));
      dibujar(anfitrion);
      const commit = await commitDelHost(anfitrion, 'version global');

      anfitrion.pedirAccion('publicar', commit.id);
      const estado = await estadoDe(anfitrion, commit.id, 'publicado');
      expect(estado.causa).toBeNull();

      const copia = path.join(temporal(), 'copia');
      await git('git', ['clone', bare, copia]);
      const listado = await gitEn(copia, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(listado).toContain('tablero.json');
      expect(listado).toContain('documento.md');
      expect(host.salida()).toContain('acción ejecutada');
    },
    60_000,
  );

  it(
    'un remoto adelantado en el archivo generado no deja el push a medias',
    async () => {
      const { bare, url } = await remotoConRama();
      const { base, invitacion } = await salaGlobal(url);
      const anfitrion = entrar({
        base,
        sala: invitacion.sala,
        token: invitacion.token,
        nombre: 'hector',
        tokenDeWebDelHost: invitacion.tokenDeWebDelHost,
      });
      await esperarQue(() => anfitrion.mensajesDeSala.some((m) => m.tipo === 'tu-rol'));
      dibujar(anfitrion);
      const commit = await commitDelHost(anfitrion, 'version que choca');
      const rutas = rutasDePublicacionDelCommit({
        commit: commit.id,
        creadoEn: commit.creadoEn,
        autor: commit.autor,
        mensaje: commit.mensaje,
      });

      const otro = path.join(temporal(), 'adelantado');
      await git('git', ['clone', bare, otro]);
      mkdirSync(path.join(otro, rutas.directorio), { recursive: true });
      writeFileSync(path.join(otro, rutas.documentoMarkdown), '# remoto-gana\n');
      writeFileSync(path.join(otro, rutas.tableroJson), '{}\n');
      await gitEn(otro, ['add', '--', rutas.documentoMarkdown, rutas.tableroJson]);
      await gitEn(otro, [
        '-c',
        'user.email=otro@harukoia.test',
        '-c',
        'user.name=otro',
        'commit',
        '-m',
        'remoto adelanta el generado',
      ]);
      await gitEn(otro, ['push', 'origin', 'HEAD']);

      anfitrion.pedirAccion('publicar', commit.id);
      await estadoDe(anfitrion, commit.id, 'publicado');

      const copia = path.join(temporal(), 'ver');
      await git('git', ['clone', bare, copia]);
      const documento = readFileSync(path.join(copia, rutas.documentoMarkdown), 'utf8');
      expect(documento).not.toBe('# remoto-gana\n');
      expect(readFileSync(path.join(copia, rutas.tableroJson), 'utf8')).not.toBe('{}\n');
    },
    60_000,
  );

  it(
    'si el remoto no está, queda fallido y el reintento publica el mismo commit',
    async () => {
      const { bare, url } = await remotoConRama();
      const { base, invitacion } = await salaGlobal(url);
      const anfitrion = entrar({
        base,
        sala: invitacion.sala,
        token: invitacion.token,
        nombre: 'hector',
        tokenDeWebDelHost: invitacion.tokenDeWebDelHost,
      });
      await esperarQue(() => anfitrion.mensajesDeSala.some((m) => m.tipo === 'tu-rol'));
      dibujar(anfitrion);
      const commit = await commitDelHost(anfitrion, 'version a reintentar');
      const fuera = `${bare}.fuera`;
      renameSync(bare, fuera);

      anfitrion.pedirAccion('publicar', commit.id);
      const fallido = await estadoDe(anfitrion, commit.id, 'fallido');
      expect(fallido.causa).toBeTruthy();

      renameSync(fuera, bare);
      anfitrion.pedirAccion('reintentar-publicacion', commit.id);
      await estadoDe(anfitrion, commit.id, 'publicado');

      const commits = anfitrion.mensajesDeSala.filter((m) => m.tipo === 'commit-guardado');
      expect(commits).toHaveLength(1);

      const copia = path.join(temporal(), 'tras-reintento');
      await git('git', ['clone', bare, copia]);
      const listado = await gitEn(copia, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(listado).toContain('tablero.json');
      expect(listado).toContain('documento.md');
    },
    60_000,
  );
});
