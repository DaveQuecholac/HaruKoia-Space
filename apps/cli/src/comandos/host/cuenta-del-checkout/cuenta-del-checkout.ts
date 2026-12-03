/**
 * Cuenta de identidad por checkout (H7 / F1 / D-H7-5).
 *
 * El keyring sigue guardando los tokens. Este archivo solo guarda el nombre
 * de la cuenta, dentro del toplevel, y `.git/info/exclude` lo deja fuera
 * de git. `SALA_IDENTIDAD` en el entorno gana y no reescribe el archivo.
 */

import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const ARCHIVO_DE_LA_CUENTA = '.harukoia/cuenta-de-identidad';

const LINEA_DE_EXCLUDE = '.harukoia/';

export type CuentaDelCheckout = {
  readonly cuenta: string;
  readonly origen: 'entorno' | 'archivo' | 'nueva';
};

export function cuentaDelCheckout(
  raiz: string,
  entorno: { SALA_IDENTIDAD?: string },
): CuentaDelCheckout {
  if (entorno.SALA_IDENTIDAD !== undefined) {
    if (entorno.SALA_IDENTIDAD === '') throw new Error('SALA_IDENTIDAD está vacía');
    return { cuenta: entorno.SALA_IDENTIDAD, origen: 'entorno' };
  }

  const archivo = path.join(raiz, ARCHIVO_DE_LA_CUENTA);
  if (fs.existsSync(archivo)) {
    const cuenta = fs.readFileSync(archivo, 'utf8').trim();
    if (cuenta === '' || /[\r\n]/.test(cuenta)) {
      throw new Error('La cuenta de identidad de este checkout no se puede leer');
    }
    return { cuenta, origen: 'archivo' };
  }

  const cuenta = `checkout-${randomBytes(12).toString('hex')}`;
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, `${cuenta}\n`, { mode: 0o600 });
  ignorarEnElCheckout(raiz);
  return { cuenta, origen: 'nueva' };
}

/** Claves de un `.env`. Una clave ya presente en el entorno no se pisa. */
export function leerArchivoDeEntorno(texto: string): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const linea of texto.split('\n')) {
    const limpia = linea.trim();
    if (limpia === '' || limpia.startsWith('#')) continue;
    const sinExport = limpia.startsWith('export ') ? limpia.slice('export '.length).trim() : limpia;
    const igual = sinExport.indexOf('=');
    if (igual <= 0) continue;
    const clave = sinExport.slice(0, igual).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(clave)) continue;
    let valor = sinExport.slice(igual + 1).trim();
    if (
      (valor.startsWith('"') && valor.endsWith('"')) ||
      (valor.startsWith("'") && valor.endsWith("'"))
    ) {
      valor = valor.slice(1, -1);
    }
    salida[clave] = valor;
  }
  return salida;
}

/**
 * Entorno del proceso host: el del shell, luego lo que falte del `.env` del
 * paquete host, y al final la cuenta de este checkout. La variable explícita
 * del shell gana sobre el archivo de configuración y sobre el checkout.
 */
export function entornoDelHost(
  entorno: NodeJS.ProcessEnv,
  archivoDeConfiguracion: string,
  cuenta: string,
): NodeJS.ProcessEnv {
  const desdeArchivo = fs.existsSync(archivoDeConfiguracion)
    ? leerArchivoDeEntorno(fs.readFileSync(archivoDeConfiguracion, 'utf8'))
    : {};
  const env: NodeJS.ProcessEnv = { ...entorno };
  for (const [clave, valor] of Object.entries(desdeArchivo)) {
    if (env[clave] === undefined) env[clave] = valor;
  }
  if (entorno.SALA_IDENTIDAD !== undefined && entorno.SALA_IDENTIDAD !== '') {
    env.SALA_IDENTIDAD = entorno.SALA_IDENTIDAD;
  } else {
    env.SALA_IDENTIDAD = cuenta;
  }
  return env;
}

function ignorarEnElCheckout(raiz: string): void {
  const info = path.join(raiz, '.git', 'info');
  fs.mkdirSync(info, { recursive: true });
  const exclude = path.join(info, 'exclude');
  const actual = fs.existsSync(exclude) ? fs.readFileSync(exclude, 'utf8') : '';
  if (actual.split('\n').some((linea) => linea.trim() === LINEA_DE_EXCLUDE)) return;
  const separador = actual.length === 0 || actual.endsWith('\n') ? '' : '\n';
  fs.appendFileSync(exclude, `${separador}${LINEA_DE_EXCLUDE}\n`);
}
