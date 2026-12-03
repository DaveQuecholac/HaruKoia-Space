/**
 * H7 / F4: el push de la sala de usuario y el de la sala global llegan a un
 * remoto git por HTTP, no al bare `file://` de H5. Quien no entró a la sala
 * corre `space update` con el host ya apagado y obtiene Harukoia/Pizarra/….
 */

import { createHash } from 'node:crypto';
import { execFile, spawn } from 'node:child_process';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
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

const git = promisify(execFile);
const USUARIO = 'harukoia';
const CLAVE = 'prueba';
const directorios: string[] = [];
const invitados: InvitadoDeLaSala[] = [];
const cuentas: string[] = [];
const dirHost = fileURLToPath(new URL('../../../../apps/host/', import.meta.url));
const binario = fileURLToPath(new URL('../../../../apps/cli/bin/space.js', import.meta.url));

afterAll(async () => {
  for (const invitado of invitados.splice(0)) invitado.salir();
  await apagarTodos();
  await borrarCuentas(cuentas.splice(0));
  for (const directorio of directorios.splice(0)) rmSync(directorio, { recursive: true, force: true });
});

function temporal(): string {
  const directorio = mkdtempSync(path.join(tmpdir(), 'harukoia-entrega-http-'));
  directorios.push(directorio);
  return directorio;
}

async function gitEn(cwd: string, args: readonly string[], env?: NodeJS.ProcessEnv): Promise<string> {
  const resultado = await git('git', [...args], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ...env },
  });
  return resultado.stdout;
}

function cabecera(): string {
  return `Authorization: Basic ${Buffer.from(`${USUARIO}:${CLAVE}`).toString('base64')}`;
}

function guardarCredencial(checkout: string, url: string): void {
  const archivo = path.join(checkout, '.git', 'credenciales-de-prueba');
  const concreta = new URL(url);
  writeFileSync(archivo, `http://${USUARIO}:${CLAVE}@${concreta.host}\n`);
  // El modo usuario no recibe GIT_HTTP_*: usa el helper de este checkout.
}

describe('entrega por el remoto HTTP', () => {
  it(
    'quien no estuvo trae los dos pushes con space update y el host apagado',
    async () => {
      const remoto = await remotoHttp();
      const ausente = path.join(temporal(), 'quien-no-estuvo');
      await clonar(remoto.url, ausente);
      await configurarHelper(ausente, remoto.url);
      const antes = huellaDePizarra(ausente);

      const laptop = path.join(temporal(), 'laptop');
      await clonar(remoto.url, laptop);
      await configurarHelper(laptop, remoto.url);
      await gitEn(laptop, ['config', 'user.email', 'laptop@harukoia.test']);
      await gitEn(laptop, ['config', 'user.name', 'laptop']);

      const puerto = await puertoLibre();
      const base = `ws://127.0.0.1:${puerto}`;
      await levantar('apps/orchestrator/src/main.ts', { PORT: String(puerto) });

      const puertoUsuario = await puertoLibre();
      const hostUsuario = await levantar(
        'apps/host/src/main.ts',
        {
          PORT: String(puertoUsuario),
          ORQUESTADOR_URL: base,
          WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
        },
        { cwd: laptop, espera: 25_000 },
      );
      await esperarQue(() => hostUsuario.salida().includes(`escuchando en http://127.0.0.1:${puertoUsuario}`));
      cuentas.push(hostUsuario.cuentaIdentidad ?? '');
      expect(hostUsuario.salida()).toContain('modo=usuario');
      await publicar(base, { ...hostUsuario, url: `http://127.0.0.1:${puertoUsuario}` }, 'version de la laptop');

      const puertoGlobal = await puertoLibre();
      const cwdGlobal = temporal();
      const hostGlobal = await levantar(
        'apps/host/src/main.ts',
        {
          PORT: String(puertoGlobal),
          ORQUESTADOR_URL: base,
          WEB_ORIGEN: ORIGEN_DE_LA_WEB_DE_PRUEBA,
          HOST_MODO: 'global',
          GIT_REMOTE_URL: remoto.url,
          GIT_HTTP_USER: USUARIO,
          GIT_HTTP_PASSWORD: CLAVE,
        },
        { cwd: cwdGlobal, espera: 25_000 },
      );
      await esperarQue(() => hostGlobal.salida().includes(`escuchando en http://127.0.0.1:${puertoGlobal}`));
      cuentas.push(hostGlobal.cuentaIdentidad ?? '');
      expect(hostGlobal.salida()).toContain('modo=global');
      expect(hostGlobal.salida()).not.toContain('file://');
      await publicar(base, { ...hostGlobal, url: `http://127.0.0.1:${puertoGlobal}` }, 'version global');

      await apagar(hostUsuario.proceso);
      await apagar(hostGlobal.proceso);
      expect(hostUsuario.proceso.exitCode).not.toBeNull();
      expect(hostGlobal.proceso.exitCode).not.toBeNull();

      const primera = await spaceUpdate(ausente);
      expect(primera.codigo).toBe(0);
      expect(primera.texto).toContain('Actualizado desde origin/main');
      expect(primera.texto).toContain('tablero.json');
      expect(primera.texto).toContain('documento.md');
      const listado = await gitEn(ausente, ['ls-tree', '-r', '--name-only', 'HEAD']);
      expect(listado).toContain('Harukoia/Pizarra/');
      expect(listado.match(/tablero\.json/g)?.length).toBe(2);
      expect(listado.match(/documento\.md/g)?.length).toBe(2);
      const huella = huellaDePizarra(ausente);
      expect(huella).not.toBe(antes);

      const segunda = await spaceUpdate(ausente);
      expect(segunda.codigo).toBe(0);
      expect(segunda.texto).toContain('Ya al día con origin/main');
      expect(huellaDePizarra(ausente)).toBe(huella);
      expect(remoto.url.startsWith('http://')).toBe(true);
      expect(remoto.url).not.toContain('file://');
    },
    90_000,
  );
});

async function publicar(base: string, host: ProcesoLevantado, mensaje: string): Promise<void> {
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
  anfitrion.pedirAccion('commitear', mensaje);
  await esperarQue(
    () => anfitrion.mensajesDeSala.some((m) => m.tipo === 'commit-guardado' && m.mensaje === mensaje),
    15_000,
  );
  const commit = anfitrion.mensajesDeSala.find((m) => m.tipo === 'commit-guardado' && m.mensaje === mensaje);
  if (commit?.tipo !== 'commit-guardado') throw new Error('sin commit-guardado');
  anfitrion.pedirAccion('publicar', commit.id);
  await esperarQue(
    () =>
      anfitrion.mensajesDeSala.some(
        (m) => m.tipo === 'estado-de-push' && m.commit === commit.id && m.estadoTipo === 'publicado',
      ),
    25_000,
  );
}

async function spaceUpdate(cwd: string): Promise<{ codigo: number; texto: string }> {
  const resultado = await git(process.execPath, [binario, 'update'], {
    cwd,
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
  return { codigo: 0, texto: resultado.stdout };
}

function huellaDePizarra(cwd: string): string {
  const raiz = path.join(cwd, 'Harukoia', 'Pizarra');
  const hash = createHash('sha256');
  const pila = [raiz];
  const archivos: string[] = [];
  while (pila.length > 0) {
    const actual = pila.pop();
    if (actual === undefined || !existsDir(actual)) continue;
    for (const entrada of readdirSync(actual, { withFileTypes: true })) {
      const completa = path.join(actual, entrada.name);
      if (entrada.isDirectory()) pila.push(completa);
      else if (entrada.isFile()) archivos.push(completa);
    }
  }
  for (const archivo of archivos.sort((a, b) => a.localeCompare(b, 'en'))) {
    hash.update(path.relative(raiz, archivo));
    hash.update('\0');
    hash.update(readFileSync(archivo));
    hash.update('\0');
  }
  return hash.digest('hex');
}

function existsDir(ruta: string): boolean {
  try {
    return readdirSync(ruta).length >= 0;
  } catch {
    return false;
  }
}

async function configurarHelper(checkout: string, url: string): Promise<void> {
  guardarCredencial(checkout, url);
  const archivo = path.join(checkout, '.git', 'credenciales-de-prueba');
  await gitEn(checkout, ['config', 'credential.helper', `store --file=${archivo}`]);
}

async function clonar(url: string, destino: string): Promise<void> {
  await git('git', ['-c', `http.extraHeader=${cabecera()}`, 'clone', url, destino], {
    encoding: 'utf8',
    env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
  });
}

async function remotoHttp(): Promise<{ url: string; cerrar: () => Promise<void> }> {
  const casa = temporal();
  const repos = path.join(casa, 'repos');
  const bare = path.join(repos, 'proyecto.git');
  mkdirSync(repos);
  await git('git', ['init', '--bare', '-b', 'main', bare]);
  await git('git', ['--git-dir', bare, 'config', 'http.receivepack', 'true']);
  const semilla = path.join(casa, 'semilla');
  await git('git', ['clone', bare, semilla]);
  writeFileSync(path.join(semilla, 'README.md'), 'proyecto\n');
  await gitEn(semilla, ['add', 'README.md']);
  await gitEn(semilla, ['-c', 'user.email=semilla@harukoia.test', '-c', 'user.name=semilla', 'commit', '-m', 'semilla']);
  await gitEn(semilla, ['push', 'origin', 'HEAD']);

  const puerto = await puertoLibre();
  const servidor = createServer((req, res) => atenderGit(repos, req, res));
  await new Promise<void>((listo) => servidor.listen(puerto, '127.0.0.1', listo));
  return {
    url: `http://127.0.0.1:${puerto}/proyecto.git`,
    cerrar: () => new Promise((listo) => servidor.close(() => listo())),
  };
}

function atenderGit(raiz: string, req: IncomingMessage, res: ServerResponse): void {
  const esperado = `Basic ${Buffer.from(`${USUARIO}:${CLAVE}`).toString('base64')}`;
  if (req.headers.authorization !== esperado) {
    res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="harukoia"' });
    res.end();
    return;
  }
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const child = spawn('git', ['http-backend'], {
    env: {
      ...process.env,
      GIT_PROJECT_ROOT: raiz,
      GIT_HTTP_EXPORT_ALL: '1',
      REQUEST_METHOD: req.method ?? 'GET',
      PATH_INFO: decodeURIComponent(url.pathname),
      QUERY_STRING: url.search.slice(1),
      CONTENT_TYPE: String(req.headers['content-type'] ?? ''),
      REMOTE_USER: USUARIO,
      REMOTE_ADDR: '127.0.0.1',
    },
  });
  req.pipe(child.stdin);
  const trozos: Buffer[] = [];
  child.stdout.on('data', (trozo: Buffer) => trozos.push(trozo));
  child.on('error', () => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
  child.stdout.on('end', () => {
    const todo = Buffer.concat(trozos);
    const separador = todo.indexOf('\r\n\r\n');
    if (separador < 0) {
      res.writeHead(502);
      res.end(todo);
      return;
    }
    const cabeza = todo.subarray(0, separador).toString('utf8');
    const cuerpo = todo.subarray(separador + 4);
    const headers: Record<string, string | number> = {};
    let status = 200;
    for (const linea of cabeza.split('\r\n')) {
      if (linea.toLowerCase().startsWith('status:')) {
        status = Number(linea.slice('status:'.length).trim().split(' ')[0]) || 200;
        continue;
      }
      const corte = linea.indexOf(':');
      if (corte > 0) headers[linea.slice(0, corte).trim()] = linea.slice(corte + 1).trim();
    }
    delete headers['Content-Length'];
    delete headers['content-length'];
    if (!res.headersSent) res.writeHead(status, headers);
    res.end(cuerpo);
  });
}

async function borrarCuentas(lista: readonly string[]): Promise<void> {
  const cuentasReales = lista.filter((cuenta) => cuenta !== '');
  if (cuentasReales.length === 0) return;
  await git(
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
