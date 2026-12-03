/**
 * Entrega del token de la web del host (H7 / P5, D-H7-4).
 *
 * El orquestador no guarda el token. Pregunta a la única sala global y
 * reenvía la respuesta a la pestaña que acaba de pedirlo. La segunda pestaña
 * recibe el rechazo del host.
 */

import type { CausaDeHostGlobal, IdentificadorDeSala, TokenDeInvitacion, TokenDeWebDelHost } from '@harukoia/domain';

export type RespuestaDeTokenDeWeb =
  | {
      readonly ok: true;
      readonly tokenDeInvitacion: TokenDeInvitacion;
      readonly tokenDeWebDelHost: TokenDeWebDelHost;
    }
  | { readonly ok: false; readonly causa: 'host-ya-reclamado' | 'no-es-sala-global' };

export type PestanaDeHostGlobal = {
  readonly abierta: () => boolean;
  readonly entregar: (
    sala: IdentificadorDeSala,
    tokenDeInvitacion: TokenDeInvitacion,
    tokenDeWebDelHost: TokenDeWebDelHost,
  ) => void;
  readonly rechazar: (causa: CausaDeHostGlobal) => void;
};

export type SalaGlobalPreguntable = {
  readonly sala: IdentificadorDeSala;
  readonly pedirToken: () => void;
};

const ESPERA_DE_RESPUESTA = 5_000;

const CERRADA: PestanaDeHostGlobal = {
  abierta: () => false,
  entregar: () => {},
  rechazar: () => {},
};

export function crearColaDeHostGlobal(opciones: {
  readonly programar?: (ms: number, fn: () => void) => () => void;
  readonly esperaMs?: number;
} = {}) {
  const programar =
    opciones.programar ??
    ((ms, fn) => {
      const temporizador = setTimeout(fn, ms);
      return () => clearTimeout(temporizador);
    });
  const esperaMs = opciones.esperaMs ?? ESPERA_DE_RESPUESTA;

  type Espera = { pestana: PestanaDeHostGlobal; cancelar: () => void; enVuelo: boolean };
  const colas = new Map<IdentificadorDeSala, Espera[]>();

  function preguntar(sala: SalaGlobalPreguntable, cola: Espera[]): void {
    while (cola[0] && !cola[0].pestana.abierta()) cola.shift();
    const cabeza = cola[0];
    if (!cabeza) {
      colas.delete(sala.sala);
      return;
    }
    cabeza.enVuelo = true;
    sala.pedirToken();
    cabeza.cancelar = programar(esperaMs, () => {
      if (cola[0] !== cabeza) return;
      cola.shift();
      if (cabeza.pestana.abierta()) cabeza.pestana.rechazar('sin-respuesta');
      preguntar(sala, cola);
    });
  }

  function rechazarTodas(cola: Espera[], causa: CausaDeHostGlobal): void {
    for (const espera of cola.splice(0)) {
      espera.cancelar();
      if (espera.pestana.abierta()) espera.pestana.rechazar(causa);
    }
  }

  return {
    pedir(pestana: PestanaDeHostGlobal, globales: readonly SalaGlobalPreguntable[]): void {
      if (globales.length === 0) {
        pestana.rechazar('sala-no-encontrada');
        return;
      }
      if (globales.length > 1) {
        pestana.rechazar('varias-salas-globales');
        return;
      }
      const sala = globales[0];
      if (!sala) return;
      const cola = colas.get(sala.sala) ?? [];
      const espera: Espera = { pestana, cancelar: () => {}, enVuelo: false };
      cola.push(espera);
      colas.set(sala.sala, cola);
      if (cola.length === 1) preguntar(sala, cola);
    },

    responder(sala: SalaGlobalPreguntable, respuesta: RespuestaDeTokenDeWeb): void {
      const cola = colas.get(sala.sala);
      const cabeza = cola?.[0];
      if (!cola || !cabeza?.enVuelo) return;
      cabeza.cancelar();
      cola.shift();

      if (!respuesta.ok) {
        const causa: CausaDeHostGlobal =
          respuesta.causa === 'host-ya-reclamado' ? 'host-ya-reclamado' : 'sala-no-encontrada';
        if (cabeza.pestana.abierta()) cabeza.pestana.rechazar(causa);
        rechazarTodas(cola, causa);
        colas.delete(sala.sala);
        return;
      }

      if (cabeza.pestana.abierta()) {
        cabeza.pestana.entregar(sala.sala, respuesta.tokenDeInvitacion, respuesta.tokenDeWebDelHost);
      }
      if (cola.length === 0) colas.delete(sala.sala);
      else preguntar(sala, cola);
    },

    soltar(pestana: PestanaDeHostGlobal): void {
      for (const [, cola] of colas) {
        const espera = cola.find((item) => item.pestana === pestana);
        if (!espera) continue;
        if (espera.enVuelo) espera.pestana = CERRADA;
        else {
          espera.cancelar();
          const indice = cola.indexOf(espera);
          if (indice >= 0) cola.splice(indice, 1);
        }
      }
    },
  };
}
