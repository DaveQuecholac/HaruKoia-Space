/**
 * La pareja sala+token vive en Postgres, junto a la réplica. No la ve
 * PowerSync: no hay GRANT de lectura sobre esta tabla.
 */

import type { Pool } from 'pg';

import {
  autorizarHost,
  type Presentado,
  type RegistroDeCredencial,
} from './autorizar-host.ts';
import type { ResultadoDeValidacion } from '../validar-host/validar-host.ts';

export async function asegurarTablaDeCredencial(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS credencial_de_host (
      sala TEXT PRIMARY KEY,
      token_de_host TEXT NOT NULL UNIQUE
    )
  `);
}

export function registroEnPostgres(pool: Pool): RegistroDeCredencial {
  return {
    async leerPorSala(sala) {
      const resultado = await pool.query<{ token_de_host: string }>(
        'SELECT token_de_host FROM credencial_de_host WHERE sala = $1',
        [sala],
      );
      const fila = resultado.rows[0];
      return fila ? { tokenDeHost: fila.token_de_host } : null;
    },
    async leerPorToken(tokenDeHost) {
      const resultado = await pool.query<{ sala: string }>(
        'SELECT sala FROM credencial_de_host WHERE token_de_host = $1',
        [tokenDeHost],
      );
      const fila = resultado.rows[0];
      return fila ? { sala: fila.sala } : null;
    },
    async crear(sala, tokenDeHost) {
      try {
        await pool.query(
          'INSERT INTO credencial_de_host (sala, token_de_host) VALUES ($1, $2)',
          [sala, tokenDeHost],
        );
        return 'creada';
      } catch (error) {
        const codigo = (error as { code?: string }).code;
        if (codigo !== '23505') throw error;
        const ya = await pool.query('SELECT 1 FROM credencial_de_host WHERE sala = $1', [sala]);
        return ya.rowCount ? 'sala-ocupada' : 'token-ocupado';
      }
    },
  };
}

export function autorizarEnPostgres(
  pool: Pool,
  presentado: Presentado,
): Promise<ResultadoDeValidacion> {
  return autorizarHost(presentado, registroEnPostgres(pool));
}
