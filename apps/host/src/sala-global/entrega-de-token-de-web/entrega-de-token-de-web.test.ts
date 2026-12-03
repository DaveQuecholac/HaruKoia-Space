import { generarIdentidadDeSala } from '@harukoia/domain';
import { describe, expect, it } from 'vitest';

import { crearEntregaDeTokenDeWeb } from './entrega-de-token-de-web.ts';

describe('entrega del token de web', () => {
  it('la primera pregunta se lo lleva y la segunda no', () => {
    const identidad = generarIdentidadDeSala();
    const entrega = crearEntregaDeTokenDeWeb(identidad.tokenDeWebDelHost);

    expect(entrega.reclamar(identidad.tokenDeInvitacion)).toEqual({
      ok: true,
      tokenDeInvitacion: identidad.tokenDeInvitacion,
      tokenDeWebDelHost: identidad.tokenDeWebDelHost,
    });
    expect(entrega.reclamar(identidad.tokenDeInvitacion)).toEqual({
      ok: false,
      causa: 'host-ya-reclamado',
    });
    entrega.soltar();
    expect(entrega.reclamar(identidad.tokenDeInvitacion).ok).toBe(true);
  });
});
