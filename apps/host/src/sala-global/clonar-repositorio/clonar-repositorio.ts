/**
 * Clon del repositorio de la sala global (H7 / P3, D-H7-1 y D-H7-2).
 *
 * La URL es `GIT_REMOTE_URL`. La credencial, si el remoto la pide, es
 * `GIT_HTTP_USER` y `GIT_HTTP_PASSWORD`. Las dos vacías: git usa la URL tal cual.
 * El clon vive en `data/repositorio` del directorio de trabajo del proceso.
 * Si ese directorio ya es el clon de la misma URL, se reutiliza.
 */

import { access, mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

import { ejecutarGit, raizDelRepositorioGit } from '../../publicacion/git/ejecutar-git.ts';

export const DIRECTORIO_DEL_CLON = path.join('data', 'repositorio');

export type CredencialHttp = {
  readonly usuario: string;
  readonly contrasena: string;
};

export type EntornoDeClon =
  | { readonly ok: true; readonly url: string; readonly credencial: CredencialHttp | null }
  | { readonly ok: false; readonly causa: 'url-ausente' | 'url-vacia' | 'credencial-incompleta' };

export function destinoDelClon(cwd: string): string {
  return path.resolve(cwd, DIRECTORIO_DEL_CLON);
}

export function leerEntornoDeClon(env: {
  readonly GIT_REMOTE_URL?: string;
  readonly GIT_HTTP_USER?: string;
  readonly GIT_HTTP_PASSWORD?: string;
}): EntornoDeClon {
  if (env.GIT_REMOTE_URL === undefined) return { ok: false, causa: 'url-ausente' };
  const url = env.GIT_REMOTE_URL.trim();
  if (url === '') return { ok: false, causa: 'url-vacia' };

  const usuario = env.GIT_HTTP_USER?.trim() ?? '';
  const contrasena = env.GIT_HTTP_PASSWORD?.trim() ?? '';
  if (usuario === '' && contrasena === '') return { ok: true, url, credencial: null };
  if (usuario === '' || contrasena === '') return { ok: false, causa: 'credencial-incompleta' };
  return { ok: true, url, credencial: { usuario, contrasena } };
}

export type ResultadoDeClon =
  | { readonly ok: true; readonly raiz: string }
  | { readonly ok: false; readonly causa: string };

export async function clonarRepositorio(pedido: {
  readonly url: string;
  readonly destino: string;
  readonly credencial: CredencialHttp | null;
}): Promise<ResultadoDeClon> {
  const existente = await clonYaListo(pedido.destino, pedido.url);
  if (existente === 'listo') {
    const raiz = await raizDelRepositorioGit(pedido.destino);
    if (raiz === null) return { ok: false, causa: 'clon-sin-raiz' };
    return { ok: true, raiz };
  }
  if (existente === 'ocupado') return { ok: false, causa: 'destino-ocupado' };

  await mkdir(path.dirname(pedido.destino), { recursive: true });
  const clonado = await ejecutarGit(path.dirname(pedido.destino), argsDeClon(pedido), {
    env: { GIT_TERMINAL_PROMPT: '0', GIT_ASKPASS: '/bin/false' },
  });
  if (clonado.codigo !== 0) {
    await rm(pedido.destino, { recursive: true, force: true });
    return { ok: false, causa: `clon-fallido:${primeraLinea(clonado.stderr || clonado.stdout)}` };
  }

  const raiz = await raizDelRepositorioGit(pedido.destino);
  if (raiz === null) return { ok: false, causa: 'clon-sin-raiz' };
  return { ok: true, raiz };
}

function argsDeClon(pedido: {
  readonly url: string;
  readonly destino: string;
  readonly credencial: CredencialHttp | null;
}): string[] {
  const args = ['-c', 'credential.helper='];
  if (pedido.credencial) {
    const token = Buffer.from(`${pedido.credencial.usuario}:${pedido.credencial.contrasena}`).toString('base64');
    args.push('-c', `http.extraHeader=Authorization: Basic ${token}`);
  }
  args.push('clone', '--', pedido.url, pedido.destino);
  return args;
}

/** `listo` reutiliza el clon. `libre` hay que clonar. `ocupado` no se toca. */
async function clonYaListo(destino: string, url: string): Promise<'listo' | 'libre' | 'ocupado'> {
  try {
    await access(destino);
  } catch {
    return 'libre';
  }
  const dentro = await ejecutarGit(destino, ['rev-parse', '--is-inside-work-tree']);
  if (dentro.codigo !== 0 || dentro.stdout.trim() !== 'true') return 'ocupado';
  const remoto = await ejecutarGit(destino, ['remote', 'get-url', 'origin']);
  if (remoto.codigo !== 0) return 'ocupado';
  return remoto.stdout.trim() === url ? 'listo' : 'ocupado';
}

function primeraLinea(texto: string): string {
  const linea = texto
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l !== '');
  return linea ?? 'desconocido';
}
