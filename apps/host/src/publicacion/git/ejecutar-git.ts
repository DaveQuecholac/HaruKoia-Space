/**
 * Invocación del CLI `git` en un working tree (H5 / P7).
 * Sin red externa: los tests usan remoto bare local.
 *
 * Los proxies hacia loopback (p. ej. el túnel del agente de Cursor) se
 * omiten: el host de PM2 no puede usarlos y rompen push/fetch a GitHub.
 */

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const CLAVES_DE_PROXY = [
  'HTTP_PROXY',
  'HTTPS_PROXY',
  'ALL_PROXY',
  'http_proxy',
  'https_proxy',
  'all_proxy',
] as const;

export type ResultadoDeGit = {
  readonly codigo: number;
  readonly stdout: string;
  readonly stderr: string;
};

/** Quita proxies que apuntan a 127.0.0.1 / localhost / ::1. */
export function envSinProxyDeLoopback(
  base: NodeJS.ProcessEnv,
  extra?: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...base, ...extra };
  for (const clave of CLAVES_DE_PROXY) {
    const valor = env[clave];
    if (typeof valor === 'string' && /127\.0\.0\.1|localhost|\[::1\]/i.test(valor)) {
      delete env[clave];
    }
  }
  return env;
}

/**
 * Modo global (H7 / P4): el contenedor no tiene `user.name` ni un prompt.
 * El modo usuario no entra aquí: su helper de credenciales sigue igual.
 */
export function entornoDeGitGlobal(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  if (env.HOST_MODO !== 'global') return {};
  const nombre = env.GIT_AUTHOR_NAME?.trim() || 'HaruKoia';
  const correo = env.GIT_AUTHOR_EMAIL?.trim() || 'host@harukoia.local';
  return {
    GIT_TERMINAL_PROMPT: '0',
    GIT_ASKPASS: '/bin/false',
    GIT_AUTHOR_NAME: nombre,
    GIT_AUTHOR_EMAIL: correo,
    GIT_COMMITTER_NAME: env.GIT_COMMITTER_NAME?.trim() || nombre,
    GIT_COMMITTER_EMAIL: env.GIT_COMMITTER_EMAIL?.trim() || correo,
  };
}

/**
 * La misma cabecera Basic del clon (D-H7-2), solo en modo global y solo si
 * esta invocación todavía no la trae. Sin usuario y contraseña, no toca el helper.
 */
export function prefijoDeCredencialGlobal(
  env: NodeJS.ProcessEnv,
  args: readonly string[],
): readonly string[] {
  if (env.HOST_MODO !== 'global') return [];
  if (args.some((arg) => arg.includes('http.extraHeader='))) return [];
  const usuario = env.GIT_HTTP_USER?.trim() ?? '';
  const contrasena = env.GIT_HTTP_PASSWORD?.trim() ?? '';
  if (usuario === '' || contrasena === '') return [];
  const token = Buffer.from(`${usuario}:${contrasena}`, 'utf8').toString('base64');
  return ['-c', 'credential.helper=', '-c', `http.extraHeader=Authorization: Basic ${token}`];
}

export async function ejecutarGit(
  cwd: string,
  args: readonly string[],
  opciones?: { readonly env?: NodeJS.ProcessEnv },
): Promise<ResultadoDeGit> {
  try {
    const { stdout, stderr } = await execFileAsync(
      'git',
      [...prefijoDeCredencialGlobal(process.env, args), ...args],
      {
      cwd,
      env: envSinProxyDeLoopback(process.env, {
        ...entornoDeGitGlobal(process.env),
        ...opciones?.env,
      }),
      encoding: 'utf8',
      maxBuffer: 4 * 1024 * 1024,
    });
    return { codigo: 0, stdout: stdout ?? '', stderr: stderr ?? '' };
  } catch (error) {
    const err = error as {
      code?: number;
      stdout?: string;
      stderr?: string;
      message?: string;
    };
    return {
      codigo: typeof err.code === 'number' ? err.code : 1,
      stdout: err.stdout ?? '',
      stderr: err.stderr ?? err.message ?? 'git-fallo',
    };
  }
}

export function esRechazoPorRemotoAdelantado(resultado: ResultadoDeGit): boolean {
  const texto = `${resultado.stdout}\n${resultado.stderr}`.toLowerCase();
  return (
    texto.includes('non-fast-forward') ||
    texto.includes('[rejected]') ||
    texto.includes('fetch first') ||
    texto.includes('tip of your current branch is behind')
  );
}

/**
 * Raíz del working tree git (D-H5-4): donde van `Harukoia/Pizarra/…`.
 * Desde un subdirectorio (p. ej. apps/host) sube al toplevel del repo.
 */
export async function raizDelRepositorioGit(cwd: string): Promise<string | null> {
  const r = await ejecutarGit(cwd, ['rev-parse', '--show-toplevel']);
  if (r.codigo !== 0) return null;
  const raiz = r.stdout.trim();
  return raiz === '' ? null : raiz;
}
