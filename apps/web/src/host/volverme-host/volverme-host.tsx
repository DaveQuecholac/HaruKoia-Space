import type { TokenDeWebDelHost } from '@harukoia/domain';
import { useState } from 'react';

import type { Invitacion } from '../../entrada/enlace-de-invitacion/enlace-de-invitacion.ts';
import { pedirHostGlobal } from '../pedir-host-global/pedir-host-global.ts';
import { pedirInvitacion } from '../pedir-invitacion/pedir-invitacion.ts';

const MENSAJES_LOCALES = {
  'host-no-encontrado': 'No hay un host corriendo en esta máquina. Arráncalo con pnpm dev en apps/host y vuelve a intentar.',
  'host-rechazo': 'El host de esta máquina no le dio la invitación a esta web. Revisa WEB_ORIGEN en apps/host/.env.',
} as const;

const MENSAJES_DE_NUBE = {
  'sala-no-encontrada': 'No hay una sala global registrada en el orquestador. El contenedor tiene que estar encendido antes de pulsar.',
  'host-ya-reclamado': 'Alguien ya es host de esa sala. Entra con el link.',
  'varias-salas-globales': 'Hay más de una sala global registrada. Este interruptor no elige entre ellas.',
  'sin-respuesta': 'La sala global no contestó. Vuelve a intentar.',
  'orquestador-no-disponible': 'El orquestador no respondió. Vuelve a intentar.',
} as const;

export type LadoDelInterruptor = 'local' | 'nube';

export function VolvermeHost(props: {
  readonly urlDelHost: string;
  readonly urlDelOrquestador: string;
  readonly alObtener: (invitacion: Invitacion, tokenDeWebDelHost: TokenDeWebDelHost) => void;
}) {
  const [lado, setLado] = useState<LadoDelInterruptor>('local');
  const [pidiendo, setPidiendo] = useState(false);
  const [error, setError] = useState<string>();

  async function pedir() {
    setPidiendo(true);
    setError(undefined);
    if (lado === 'local') {
      const resultado = await pedirInvitacion(props.urlDelHost);
      setPidiendo(false);
      if (resultado.ok) props.alObtener(resultado.invitacion, resultado.tokenDeWebDelHost);
      else setError(MENSAJES_LOCALES[resultado.causa]);
      return;
    }
    const resultado = await pedirHostGlobal(props.urlDelOrquestador);
    setPidiendo(false);
    if (resultado.ok) props.alObtener(resultado.invitacion, resultado.tokenDeWebDelHost);
    else setError(MENSAJES_DE_NUBE[resultado.causa]);
  }

  return (
    <section className="volverme-host">
      <fieldset className="volverme-host-lado">
        <legend>Dónde está el host</legend>
        <label>
          <input
            type="radio"
            name="lado-del-host"
            checked={lado === 'local'}
            onChange={() => {
              setLado('local');
              setError(undefined);
            }}
          />
          En esta máquina
        </label>
        <label>
          <input
            type="radio"
            name="lado-del-host"
            checked={lado === 'nube'}
            onChange={() => {
              setLado('nube');
              setError(undefined);
            }}
          />
          En la nube
        </label>
      </fieldset>
      <button type="button" onClick={pedir} disabled={pidiendo}>
        {pidiendo ? 'Buscando el host…' : 'Volverme host'}
      </button>
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
