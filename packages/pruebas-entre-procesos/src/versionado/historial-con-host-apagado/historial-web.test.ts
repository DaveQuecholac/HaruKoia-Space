/**
 * H7 / F3: con el host apagado el historial sale de PowerSync por HTTPS.
 * Un JWT de otra sala no lo ve. Con el host en marcha, el rol de host
 * distingue réplica al día de pendiente de subir. El orquestador no entrega el historial.
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { Worker } from 'node:worker_threads';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

import { generarIdentidadDeSala } from '@harukoia/domain';
import { PowerSyncDatabase } from '@powersync/node';
import { afterAll, describe, expect, it } from 'vitest';

import { ORIGEN_DE_LA_WEB_DE_PRUEBA, invitacionParaLaWeb } from '../../invitacion-del-host/invitacion-del-host.ts';
import {
  type ProcesoLevantado,
  apagar,
  apagarTodos,
  esperarQue,
  levantar,
  puertoLibre,
} from '../../levantar-proceso/levantar-proceso.ts';
import { type InvitadoDeLaSala, invitadoDeLaSala } from '../../sala-en-vivo/invitado-de-la-sala.ts';
import { esquemaClienteDeReplica } from './esquema-cliente-replica.ts';

const exec = promisify(execFile);
const raiz = fileURLToPath(new URL('../../../../../', import.meta.url));
const dirBackend = fileURLToPath(new URL('../../../../../apps/backend-escritura/', import.meta.url));
const dirHost = fileURLToPath(new URL('../../../../../apps/host/', import.meta.url));
const workerPath = fileURLToPath(new URL('../../../powersync.worker.cjs', import.meta.url));
const databaseUrl = 'postgresql://harukoia:harukoia@127.0.0.1:54339/harukoia';
const powersyncUrl = 'https://powersync.harukoia.local.iokoia.dev';

const invitados: InvitadoDeLaSala[] = [];
const cuentas: string[] = [];

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  await borrarCuentas(cuentas.splice(0));
});

describe('historial de la réplica con el host apagado', () => {
  it(
    'lista por PowerSync https, aísla el JWT y muestra el estado en el host',
    async () => {
      const puertoBackend = await puertoLibre();
      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      const orquestador = await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });
      const backend = await levantarBackend(puertoBackend);
      const puertoHost = await puertoLibre();
      const host = await levantarHost(base, backend.url, puertoHost);
      await esperarQue(() => host.salida().includes(`escuchando en http://127.0.0.1:${puertoHost}`));
      const anfitrionDe = conUrl(host, puertoHost);
      cuentas.push(host.cuentaIdentidad ?? '');

      const identidad = await identidadDe(host.cuentaIdentidad ?? '');
      const anfitrion = await entrar(base, anfitrionDe, true);
      const espectador = await entrar(base, anfitrionDe, false);

      await esperarQue(() =>
        anfitrion.mensajesDeSala.some((m) => m.tipo === 'estado-de-replica' && m.estado === 'al-dia'),
      );
      expect(espectador.mensajesDeSala.some((m) => m.tipo === 'estado-de-replica')).toBe(false);

      const commit = await commitear(anfitrion, 'version replicada');
      await esperarQue(() =>
        anfitrion.mensajesDeSala.some(
          (m) => m.tipo === 'estado-de-replica' && m.estado === 'pendiente-de-subir',
        ),
      );
      await esperarQue(() => {
        const indice = anfitrion.mensajesDeSala.findIndex(
          (m) => m.tipo === 'estado-de-replica' && m.estado === 'pendiente-de-subir',
        );
        return (
          indice >= 0 &&
          anfitrion.mensajesDeSala
            .slice(indice + 1)
            .some((m) => m.tipo === 'estado-de-replica' && m.estado === 'al-dia')
        );
      }, 20_000);
      await esperarId(identidad.sala, commit);
      expect(espectador.mensajesDeSala.some((m) => m.tipo === 'estado-de-replica')).toBe(false);

      await apagar(host.proceso);

      const lectura = await fetch(
        `${backend.url}/sync/bootstrap?sala=${encodeURIComponent(identidad.sala)}`,
      );
      expect(lectura.status).toBe(200);
      const cuerpo = (await lectura.json()) as { powersyncUrl: string; token: string };
      expect(cuerpo.powersyncUrl.startsWith('https://')).toBe(true);

      const salaAjena = generarIdentidadDeSala().sala;
      const ajena = await fetch(`${backend.url}/sync/bootstrap?sala=${encodeURIComponent(salaAjena)}`);
      expect(ajena.status).toBe(200);
      expect(await filasDeCredencial(salaAjena)).toBe(0);
      const tokenAjeno = ((await ajena.json()) as { token: string }).token;

      const propios = await idsEnPowerSync(cuerpo.powersyncUrl, cuerpo.token);
      expect(propios).toContain(commit);
      const ajenos = await idsEnPowerSync(cuerpo.powersyncUrl, tokenAjeno);
      expect(ajenos).not.toContain(commit);
      expect(orquestador.salida()).not.toContain('/sync/bootstrap');
      expect(orquestador.salida()).not.toContain(commit);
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

async function levantarHost(orquestador: string, backendUrl: string, puerto: number): Promise<ProcesoLevantado> {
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

async function entrar(base: string, host: ProcesoLevantado, comoHost: boolean): Promise<InvitadoDeLaSala> {
  const invitacion = await invitacionParaLaWeb(host);
  const invitado = invitadoDeLaSala({
    base,
    sala: invitacion.sala,
    token: invitacion.token,
    nombre: comoHost ? 'hector' : 'lector',
    ...(comoHost ? { tokenDeWebDelHost: invitacion.tokenDeWebDelHost } : {}),
  });
  invitados.push(invitado);
  await esperarQue(() => invitado.mensajesDeSala.some((m) => m.tipo === 'tu-rol'));
  if (comoHost) {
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
  return invitado;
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
    { cwd: dirBackend, env: { ...process.env, DATABASE_URL: databaseUrl, SALA: sala }, encoding: 'utf8' },
  );
  return resultado.stdout.split('\n').filter((id) => id !== '');
}

async function filasDeCredencial(sala: string): Promise<number> {
  const resultado = await exec(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import pg from 'pg';
       const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
       const filas = await pool.query('SELECT COUNT(*)::int AS n FROM credencial_de_host WHERE sala = $1', [process.env.SALA]);
       process.stdout.write(String(filas.rows[0].n));
       await pool.end();`,
    ],
    { cwd: dirBackend, env: { ...process.env, DATABASE_URL: databaseUrl, SALA: sala }, encoding: 'utf8' },
  );
  return Number(resultado.stdout);
}

async function esperarId(sala: string, id: string): Promise<void> {
  const inicio = Date.now();
  let ultimos: string[] = [];
  while (Date.now() - inicio < 25_000) {
    ultimos = await idsDe(sala);
    if (ultimos.includes(id)) return;
    await new Promise((listo) => setTimeout(listo, 200));
  }
  throw new Error(`el commit ${id} no llegó a Postgres: ${ultimos.join(',')}`);
}

async function idsEnPowerSync(endpoint: string, token: string): Promise<string[]> {
  const dir = mkdtempSync(`${tmpdir()}/harukoia-f3-`);
  const db = new PowerSyncDatabase({
    schema: esquemaClienteDeReplica,
    database: {
      dbFilename: 'lector.db',
      dbLocation: dir,
      openWorker: (_factoryPath, options) => new Worker(workerPath, options),
    },
  });
  try {
    await db.connect({
      fetchCredentials: async () => ({ endpoint, token }),
      uploadData: async () => {},
    });
    await Promise.race([
      db.waitForFirstSync(),
      new Promise<never>((_, rechazo) => {
        setTimeout(() => rechazo(new Error('la réplica no sincronizó')), 20_000);
      }),
    ]);
    const filas = await db.getAll<{ id: string }>('SELECT id FROM commits');
    return filas.map((fila) => fila.id);
  } finally {
    await db.disconnect().catch(() => {});
    await db.close().catch(() => {});
    rmSync(dir, { recursive: true, force: true });
  }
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
  return JSON.parse(resultado.stdout) as { sala: string; tokenDeHost: string };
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
    { cwd: dirHost, env: { ...process.env, CUENTAS_A_BORRAR: JSON.stringify(cuentasReales) }, encoding: 'utf8' },
  );
}
