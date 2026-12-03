/**
 * Lectura del historial en la réplica (F3).
 * El navegador pide el JWT al backend de escritura y sincroniza por la URL
 * https que ese backend devuelve. No llama al orquestador.
 */

export type CredencialesDeReplica = {
  readonly endpoint: string;
  readonly token: string;
};

export type FilaDeCommitDeReplica = {
  readonly id: string;
  readonly mensaje: string;
  readonly autor: string;
  readonly creadoEn: number;
  readonly padre: string | null;
};

export function urlDeBootstrap(backendUrl: string, sala: string): string {
  const url = new URL('/sync/bootstrap', backendUrl);
  url.searchParams.set('sala', sala);
  return url.toString();
}

export async function leerCommitsDeLaReplica(opciones: {
  readonly backendUrl: string;
  readonly sala: string;
  readonly fetchImpl?: (input: string, init?: RequestInit) => Promise<Response>;
  readonly conectar: (credenciales: CredencialesDeReplica) => Promise<readonly FilaDeCommitDeReplica[]>;
}): Promise<readonly FilaDeCommitDeReplica[]> {
  const fetchImpl = opciones.fetchImpl ?? fetch;
  const res = await fetchImpl(urlDeBootstrap(opciones.backendUrl, opciones.sala));
  if (!res.ok) throw new Error(`bootstrap ${res.status}`);
  const cuerpo = (await res.json()) as { powersyncUrl?: string; token?: string };
  if (!cuerpo.powersyncUrl || !cuerpo.token) throw new Error('bootstrap incompleto');
  if (!cuerpo.powersyncUrl.startsWith('https://')) {
    throw new Error('la réplica no es https');
  }
  return opciones.conectar({ endpoint: cuerpo.powersyncUrl, token: cuerpo.token });
}
