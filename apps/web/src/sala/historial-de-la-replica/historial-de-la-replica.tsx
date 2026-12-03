/**
 * Historial que se ve con el host apagado (F3).
 * Sale de la réplica. Si la réplica no tiene commits, la lista queda vacía.
 */

import { useEffect, useState } from 'react';

import type { CommitVisible } from '../conexion-a-la-sala/conexion-a-la-sala.ts';
import { HistorialDeVersiones } from '../historial-de-versiones/historial-de-versiones.tsx';
import { conectarConPowerSyncWeb } from './conectar-con-powersync.ts';
import { leerCommitsDeLaReplica } from './leer-commits-de-la-replica.ts';

export function HistorialDeLaReplica(props: {
  readonly backendUrl: string | undefined;
  readonly sala: string;
}) {
  const [commits, setCommits] = useState<readonly CommitVisible[] | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    if (!props.backendUrl) {
      setAviso('Falta VITE_BACKEND_ESCRITURA_URL en apps/web/.env.');
      setCommits(null);
      return;
    }
    const control = new AbortController();
    setAviso(null);
    setCommits(null);
    leerCommitsDeLaReplica({
      backendUrl: props.backendUrl,
      sala: props.sala,
      conectar: (credenciales) => conectarConPowerSyncWeb(props.sala, credenciales, control.signal),
    })
      .then((filas) => {
        if (!control.signal.aborted) setCommits(filas);
      })
      .catch((error: unknown) => {
        if (!control.signal.aborted) setAviso(error instanceof Error ? error.message : String(error));
      });
    return () => {
      control.abort();
    };
  }, [props.backendUrl, props.sala]);

  if (aviso) {
    return (
      <p className="sala-aviso" role="alert">
        {aviso}
      </p>
    );
  }
  if (!commits) return <p className="historial-vacio">Leyendo la réplica…</p>;
  return <HistorialDeVersiones commits={commits} />;
}
