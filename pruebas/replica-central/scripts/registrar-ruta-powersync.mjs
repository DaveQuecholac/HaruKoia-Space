#!/usr/bin/env node
/**
 * Ruta portless de PowerSync (F3).
 * El servicio sigue en 127.0.0.1:18090. Esta ruta lo publica en HTTPS
 * para que la web no mezcle una página https con una réplica http.
 *
 * No es un proceso de producto. Se queda vivo para que la ruta tenga un pid.
 * Si ya hay otro proceso con la misma ruta, sale sin reemplazarla.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PUERTO = 18090;
const NOMBRE = 'powersync.harukoia.local.iokoia';

const stateDir = process.env.PORTLESS_STATE_DIR?.trim() || path.join(os.homedir(), '.portless');
const routesPath = path.join(stateDir, 'routes.json');
const tldPath = path.join(stateDir, 'proxy.tld');

function tld() {
  try {
    const raw = readFileSync(tldPath, 'utf8').trim().toLowerCase();
    if (raw && /^[a-z0-9]+$/.test(raw)) return raw;
  } catch {
    // el proxy de esta máquina usa dev
  }
  return 'dev';
}

const hostname = `${NOMBRE}.${tld()}`;

function loadRoutes() {
  if (!existsSync(routesPath)) return [];
  try {
    const raw = JSON.parse(readFileSync(routesPath, 'utf8'));
    return Array.isArray(raw) ? raw : [];
  } catch {
    return [];
  }
}

function saveRoutes(routes) {
  if (!existsSync(stateDir)) mkdirSync(stateDir, { recursive: true });
  writeFileSync(routesPath, `${JSON.stringify(routes, null, 2)}\n`, 'utf8');
}

function pidVivo(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

const actuales = loadRoutes();
const previa = actuales.find((ruta) => ruta?.hostname === hostname);
if (previa && pidVivo(previa.pid) && previa.port === PUERTO) {
  console.info(`ruta ya registrada: https://${hostname}/ → ${PUERTO} (pid ${previa.pid})`);
  process.exit(0);
}

const routes = actuales.filter((ruta) => ruta?.hostname !== hostname);
routes.push({ hostname, port: PUERTO, pid: process.pid });
saveRoutes(routes);
console.info(`ruta registrada: https://${hostname}/ → ${PUERTO}`);

function soltar() {
  try {
    const vigentes = loadRoutes().filter((ruta) => ruta?.pid !== process.pid);
    saveRoutes(vigentes);
  } catch {
    // best-effort
  }
  process.exit(0);
}

process.on('SIGINT', soltar);
process.on('SIGTERM', soltar);
setInterval(() => {}, 60_000);
