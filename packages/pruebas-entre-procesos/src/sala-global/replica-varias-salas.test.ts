/**
 * H7 / F2: más de una sala sube a la réplica con el token de su host.
 * El orquestador no recibe esa cola. Con la réplica caída la sala sigue,
 * y al volver el commit aparece en Postgres.
 */

import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { afterAll, describe, expect, it } from 'vitest';

import { ORIGEN_DE_LA_WEB_DE_PRUEBA, invitacionParaLaWeb } from '../invitacion-del-host/invitacion-del-host.ts';
import {
  type ProcesoLevantado,
  apagar,
  apagarTodos,
  esperarQue,
  levantar,
  puertoLibre,
} from '../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../sala-en-vivo/invitado-de-la-sala.ts';

const exec = promisify(execFile);
const raiz = fileURLToPath(new URL('../../../../', import.meta.url));
const dirBackend = fileURLToPath(new URL('../../../../apps/backend-escritura/', import.meta.url));
const dirHost = fileURLToPath(new URL('../../../../apps/host/', import.meta.url));
const databaseUrl = 'postgresql://harukoia:harukoia@127.0.0.1:54339/harukoia';
const powersyncUrl = 'http://127.0.0.1:18090';

const invitados: InvitadoDeLaSala[] = [];
const cuentas: string[] = [];

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  await borrarCuentas(cuentas.splice(0));
});

describe('réplica de varias salas', () => {
  it(
    'cada host sube la suya, el ajeno no entra, y la cola espera a que la réplica vuelva',
    async () => {
      const puertoBackend = await puertoLibre();
      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      const orquestador = await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });

      let backend = await levantarBackend(puertoBackend);
      const puertoA = await puertoLibre();
      const puertoB = await puertoLibre();
      const hostA = await levantarHost(base, backend.url, puertoA);
      const hostB = await levantarHost(base, backend.url, puertoB);
      await esperarQue(() => hostA.salida().includes(`escuchando en http://127.0.0.1:${puertoA}`));
      await esperarQue(() => hostB.salida().includes(`escuchando en http://127.0.0.1:${puertoB}`));
      const anfitrionDeA = conUrl(hostA, puertoA);
      const anfitrionDeB = conUrl(hostB, puertoB);
      cuentas.push(hostA.cuentaIdentidad ?? '', hostB.cuentaIdentidad ?? '');

      expect(hostA.salida()).toContain(`backend=${backend.url}`);
      expect(hostA.salida()).toContain('cola de subida a la réplica activa');

      const a = await identidadDe(hostA.cuentaIdentidad ?? '');
      const b = await identidadDe(hostB.cuentaIdentidad ?? '');
      expect(a.sala).not.toBe(b.sala);

      const anfitrionA = await entrar(base, anfitrionDeA);
      const anfitrionB = await entrar(base, anfitrionDeB);
      const commitA = await commitear(anfitrionA, 'version de la sala a');
      const commitB = await commitear(anfitrionB, 'version de la sala b');

      await esperarId(a.sala, commitA);
      await esperarId(b.sala, commitB);

      const ajenasAntes = await idsDe(a.sala);
      const rechazo = await fetch(`${backend.url}/api/data`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${b.tokenDeHost}`,
        },
        body: JSON.stringify({
          sala: a.sala,
          batch: [
            {
              op: 'PUT',
              table: 'commits',
              id: 'cmtajenoajenoaj',
              data: {
                sala: a.sala,
                padre: null,
                mensaje: 'ajeno',
                autor: 'ajeno',
                participantes: '[]',
                creado_en: 1,
                actualizado_en: 1,
                borrado: false,
              },
            },
          ],
        }),
      });
      const cuerpo = (await rechazo.json()) as { ok?: boolean; causa?: string };
      expect(cuerpo).toEqual({ ok: false, causa: 'host-no-autorizado' });
      expect(await idsDe(a.sala)).toEqual(ajenasAntes);

      const lecturaAjena = await fetch(
        `${backend.url}/sync/bootstrap?sala=${encodeURIComponent(a.sala)}`,
        { headers: { authorization: `Bearer ${b.tokenDeHost}` } },
      );
      expect(lecturaAjena.status).toBe(403);
      const lecturaPropia = await fetch(
        `${backend.url}/sync/bootstrap?sala=${encodeURIComponent(b.sala)}`,
        { headers: { authorization: `Bearer ${b.tokenDeHost}` } },
      );
      expect(lecturaPropia.status).toBe(200);
      const jwt = ((await lecturaPropia.json()) as { token: string }).token;
      const payload = JSON.parse(Buffer.from(jwt.split('.')[1] ?? '', 'base64url').toString('utf8')) as {
        sala?: string;
      };
      expect(payload.sala).toBe(b.sala);

      await apagar(backend.proceso);
      const commitPendiente = await commitear(anfitrionA, 'version con la replica caida');
      expect(await idsDe(a.sala)).not.toContain(commitPendiente);

      backend = await levantarBackend(puertoBackend);
      await esperarId(a.sala, commitPendiente);
      expect(orquestador.salida()).not.toContain('/api/data');
    },
    90_000,
  );
});

async function levantarBackend(puerto: number): Promise<ProcesoLevantado> {
  return levantar(
    'apps/backend-escritura/src/main.ts',
    {
      PORT: String(puerto),
      DATABASE_URL: databaseUrl,
      POWERSYNC_PUBLIC_URL: powersyncUrl,
      HOST: '127.0.0.1',
    },
    { cwd: dirBackend, espera: 20_000 },
  );
}

async function levantarHost(
  orquestador: string,
  backendUrl: string,
  puerto: number,
): Promise<ProcesoLevantado> {
  return levantar(
    'apps/host/src/main.ts',
    {
      PORT: String(puerto),
      ORQUESTADOR_URL: orquestador,
      WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
      BACKEND_ESCRITURA_URL: backendUrl,
      POWERSYNC_PUBLIC_URL: powersyncUrl,
    },
    { cwd: raiz, espera: 25_000 },
  );
}

function conUrl(host: ProcesoLevantado, puerto: number): ProcesoLevantado {
  return { ...host, url: `http://127.0.0.1:${puerto}` };
}

async function entrar(base: string, host: ProcesoLevantado): Promise<InvitadoDeLaSala> {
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
  return anfitrion;
}

async function commitear(anfitrion: InvitadoDeLaSala, mensaje: string): Promise<string> {
  const antes = anfitrion.mensajesDeSala.filter((m) => m.tipo === 'commit-guardado').length;
  anfitrion.pedirAccion('commitear', mensaje);
  await esperarQue(
    () => anfitrion.mensajesDeSala.filter((m) => m.tipo === 'commit-guardado').length > antes,
    15_000,
  );
  const commit = anfitrion.mensajesDeSala.filter((m) => m.tipo === 'commit-guardado').at(-1);
  if (commit?.tipo !== 'commit-guardado') throw new Error('sin commit-guardado');
  return commit.id;
}

async function idsDe(sala: string): Promise<string[]> {
  const resultado = await exec(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import pg from 'pg';
       const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
       const filas = await pool.query('SELECT id FROM commits WHERE sala = $1 ORDER BY id', [process.env.SALA]);
       process.stdout.write(filas.rows.map((fila) => fila.id).join('\\n'));
       await pool.end();`,
    ],
    {
      cwd: dirBackend,
      env: { ...process.env, DATABASE_URL: databaseUrl, SALA: sala },
      encoding: 'utf8',
    },
  );
  return resultado.stdout.split('\n').filter((id) => id !== '');
}

async function esperarId(sala: string, id: string): Promise<void> {
  const inicio = Date.now();
  let últimos: string[] = [];
  while (Date.now() - inicio < 25_000) {
    últimos = await idsDe(sala);
    if (últimos.includes(id)) return;
    await new Promise((listo) => setTimeout(listo, 200));
  }
  throw new Error(`el commit ${id} no llegó a Postgres: ${últimos.join(',')}`);
}

async function identidadDe(cuenta: string): Promise<{ sala: string; tokenDeHost: string }> {
  const resultado = await exec(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { Entry } from '@napi-rs/keyring';
       const crudo = new Entry('iokoia.harukoia', process.env.CUENTA, { linux: { store: 'secret-service' } }).getPassword();
       process.stdout.write(crudo ?? '');`,
    ],
    { cwd: dirHost, env: { ...process.env, CUENTA: cuenta }, encoding: 'utf8' },
  );
  const identidad = JSON.parse(resultado.stdout) as { sala: string; tokenDeHost: string };
  return { sala: identidad.sala, tokenDeHost: identidad.tokenDeHost };
}

async function borrarCuentas(lista: readonly string[]): Promise<void> {
  const cuentasReales = lista.filter((cuenta) => cuenta !== '');
  if (cuentasReales.length === 0) return;
  await exec(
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
    {
      cwd: dirHost,
      env: { ...process.env, CUENTAS_A_BORRAR: JSON.stringify(cuentasReales) },
      encoding: 'utf8',
    },
  );
}
