/**
 * Cliente PowerSync de solo lectura en el navegador (F3).
 * La subida no hace nada: quien escribe es el host.
 */

import { PowerSyncDatabase, Schema, Table, column } from '@powersync/web';

import type { CredencialesDeReplica, FilaDeCommitDeReplica } from './leer-commits-de-la-replica.ts';

const esquema = new Schema({
  commits: new Table({
    actualizado_en: column.integer,
    borrado: column.integer,
    sala: column.text,
    padre: column.text,
    mensaje: column.text,
    autor: column.text,
    participantes: column.text,
    creado_en: column.integer,
  }),
});

let cola: Promise<unknown> = Promise.resolve();

export async function conectarConPowerSyncWeb(
  sala: string,
  credenciales: CredencialesDeReplica,
  signal?: AbortSignal,
): Promise<readonly FilaDeCommitDeReplica[]> {
  const turno = cola.then(() => leer(sala, credenciales, signal));
  cola = turno.then(
    () => undefined,
    () => undefined,
  );
  return turno;
}

async function leer(
  sala: string,
  credenciales: CredencialesDeReplica,
  signal?: AbortSignal,
): Promise<readonly FilaDeCommitDeReplica[]> {
  if (signal?.aborted) throw new Error('cancelado');
  const db = new PowerSyncDatabase({
    schema: esquema,
    database: {
      dbFilename: `historial-${sala}.sqlite`,
      // Vite no empaqueta el worker del SDK. El binario oficial vive en public/.
      worker: '/@powersync/worker/WASQLiteDB.umd.js',
    },
    sync: { worker: '/@powersync/worker/SharedSyncImplementation.umd.js' },
  });
  const cerrar = () => db.disconnect().then(() => db.close()).catch(() => undefined);
  const alAbortar = () => {
    void cerrar();
  };
  signal?.addEventListener('abort', alAbortar);
  try {
    await db.connect({
      fetchCredentials: async () => ({
        endpoint: credenciales.endpoint,
        token: credenciales.token,
      }),
      uploadData: async () => {},
    });
    if (signal?.aborted) throw new Error('cancelado');
    await Promise.race([
      db.waitForFirstSync(),
      new Promise<never>((_, rechazo) => {
        setTimeout(() => rechazo(new Error('la réplica no respondió')), 20_000);
      }),
    ]);
    const filas = await db.getAll<{
      id: string;
      mensaje: string | null;
      autor: string | null;
      creado_en: number | null;
      padre: string | null;
    }>('SELECT id, mensaje, autor, creado_en, padre FROM commits ORDER BY creado_en');
    return filas.map((fila) => ({
      id: fila.id,
      mensaje: fila.mensaje ?? '',
      autor: fila.autor ?? '',
      creadoEn: fila.creado_en ?? 0,
      padre: fila.padre,
    }));
  } finally {
    signal?.removeEventListener('abort', alAbortar);
    await cerrar();
  }
}
