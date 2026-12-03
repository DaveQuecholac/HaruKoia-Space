/**
 * Credencial de host por sala (H7 / F2).
 *
 * La primera pareja sala+token que llega queda registrada. Otra sala entra
 * con el suyo. Un token distinto para la misma sala, o el token de una sala
 * presentado como si fuera de otra, se rechaza. No hay una sala única en el
 * entorno.
 */

import { validarHost, type ResultadoDeValidacion } from '../validar-host/validar-host.ts';

export type Presentado = {
  readonly sala?: string;
  readonly tokenDeHost?: string;
} | null;

export type RegistroDeCredencial = {
  leerPorSala(sala: string): Promise<{ readonly tokenDeHost: string } | null>;
  leerPorToken(tokenDeHost: string): Promise<{ readonly sala: string } | null>;
  crear(sala: string, tokenDeHost: string): Promise<'creada' | 'sala-ocupada' | 'token-ocupado'>;
};

export async function autorizarHost(
  presentado: Presentado,
  registro: RegistroDeCredencial,
): Promise<ResultadoDeValidacion> {
  const sala = presentado?.sala ?? '';
  const tokenDeHost = presentado?.tokenDeHost ?? '';
  if (sala === '' || tokenDeHost === '') return { ok: false, causa: 'sin-credencial' };

  const porSala = await registro.leerPorSala(sala);
  if (porSala) return validarHost({ sala, tokenDeHost }, { sala, tokenDeHost: porSala.tokenDeHost });

  const porToken = await registro.leerPorToken(tokenDeHost);
  if (porToken) return { ok: false, causa: 'host-no-autorizado' };

  const creada = await registro.crear(sala, tokenDeHost);
  if (creada === 'creada') return { ok: true };
  if (creada === 'sala-ocupada') {
    const ya = await registro.leerPorSala(sala);
    if (!ya) return { ok: false, causa: 'host-no-autorizado' };
    return validarHost({ sala, tokenDeHost }, { sala, tokenDeHost: ya.tokenDeHost });
  }
  return { ok: false, causa: 'host-no-autorizado' };
}

export function crearRegistroEnMemoria(): RegistroDeCredencial {
  const porSala = new Map<string, string>();
  const porToken = new Map<string, string>();
  return {
    async leerPorSala(sala) {
      const tokenDeHost = porSala.get(sala);
      return tokenDeHost === undefined ? null : { tokenDeHost };
    },
    async leerPorToken(tokenDeHost) {
      const sala = porToken.get(tokenDeHost);
      return sala === undefined ? null : { sala };
    },
    async crear(sala, tokenDeHost) {
      if (porSala.has(sala)) return 'sala-ocupada';
      if (porToken.has(tokenDeHost)) return 'token-ocupado';
      porSala.set(sala, tokenDeHost);
      porToken.set(tokenDeHost, sala);
      return 'creada';
    },
  };
}
