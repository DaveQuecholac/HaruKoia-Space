import type { TokenDeWebDelHost } from '@harukoia/domain';
import { type FormEvent, useState } from 'react';

import { VolvermeHost } from '../../host/volverme-host/volverme-host.tsx';
import { type Invitacion, leerEnlace } from '../enlace-de-invitacion/enlace-de-invitacion.ts';
import './inicio.css';

export function Inicio(props: {
  readonly nombre: string;
  readonly urlDelHost: string;
  readonly urlDelOrquestador: string;
  readonly alCambiarNombre: () => void;
  readonly alSerHost: (invitacion: Invitacion, tokenDeWebDelHost: TokenDeWebDelHost) => void;
  readonly alUnirse: (enlace: string) => void;
}) {
  const [enlace, setEnlace] = useState('');
  const [error, setError] = useState<string>();

  function unirse(evento: FormEvent) {
    evento.preventDefault();
    if (!leerEnlace(enlace.trim())) {
      setError('Ese link no es de una sala de HaruKoia. Pídele al host que te lo copie de nuevo.');
      return;
    }
    props.alUnirse(enlace.trim());
  }

  return (
    <div className="inicio">
      <p className="inicio-saludo">
        <span>
          Hola, <strong>{props.nombre}</strong>.
        </span>
        <button type="button" onClick={props.alCambiarNombre}>
          Cambiar nombre
        </button>
      </p>

      <section className="inicio-bloque">
        <h2>Abrir una sala</h2>
        <p>El contenedor de la nube ya está encendido. El botón solo te vuelve host de esa sala, o de la de esta máquina.</p>
        <VolvermeHost
          urlDelHost={props.urlDelHost}
          urlDelOrquestador={props.urlDelOrquestador}
          alObtener={props.alSerHost}
        />
      </section>

      <div className="inicio-separador">o</div>

      <section className="inicio-bloque">
        <h2>Unirme a una sala</h2>
        <form className="inicio-unirse" onSubmit={unirse}>
          <input
            aria-label="Pega aquí el link de invitación"
            placeholder="Pega aquí el link de invitación"
            value={enlace}
            onChange={(e) => {
              setEnlace(e.target.value);
              setError(undefined);
            }}
          />
          <button type="submit" disabled={!enlace.trim()}>
            Unirme
          </button>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>
  );
}
