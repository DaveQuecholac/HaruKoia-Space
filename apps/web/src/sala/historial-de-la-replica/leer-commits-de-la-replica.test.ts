import { describe, expect, it } from 'vitest';

import { leerCommitsDeLaReplica } from './leer-commits-de-la-replica.ts';

describe('lectura del historial en la réplica', () => {
  it('pide el JWT al backend y no al orquestador', async () => {
    const llamadas: string[] = [];
    const commits = await leerCommitsDeLaReplica({
      backendUrl: 'https://backend-escritura.harukoia.local.iokoia.dev',
      sala: 'abcsala',
      fetchImpl: async (input, init) => {
        llamadas.push(input);
        expect(init).toBeUndefined();
        return new Response(
          JSON.stringify({
            powersyncUrl: 'https://powersync.harukoia.local.iokoia.dev',
            token: 'jwt',
          }),
          { status: 200 },
        );
      },
      conectar: async (credenciales) => {
        expect(credenciales.endpoint.startsWith('https://')).toBe(true);
        expect(credenciales.token).toBe('jwt');
        return [{ id: 'c1', mensaje: 'm', autor: 'a', creadoEn: 1, padre: null }];
      },
    });

    expect(llamadas).toEqual([
      'https://backend-escritura.harukoia.local.iokoia.dev/sync/bootstrap?sala=abcsala',
    ]);
    expect(llamadas[0]).not.toContain('orquestador');
    expect(commits.map((c) => c.id)).toEqual(['c1']);
  });

  it('no conecta una réplica en http', async () => {
    await expect(
      leerCommitsDeLaReplica({
        backendUrl: 'https://backend-escritura.harukoia.local.iokoia.dev',
        sala: 'abcsala',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({ powersyncUrl: 'http://127.0.0.1:18090', token: 'jwt' }),
            { status: 200 },
          ),
        conectar: async () => {
          throw new Error('no debía conectar');
        },
      }),
    ).rejects.toThrow('la réplica no es https');
  });
});
