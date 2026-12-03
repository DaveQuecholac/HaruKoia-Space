import { describe, expect, it } from 'vitest';

import { autorizarHost, crearRegistroEnMemoria } from './autorizar-host.ts';

describe('autorizar host por sala', () => {
  it('la primera pareja queda y la segunda sala entra con la suya', async () => {
    const registro = crearRegistroEnMemoria();

    expect(await autorizarHost({ sala: 'sala-a', tokenDeHost: 'token-a' }, registro)).toEqual({
      ok: true,
    });
    expect(await autorizarHost({ sala: 'sala-a', tokenDeHost: 'token-a' }, registro)).toEqual({
      ok: true,
    });
    expect(await autorizarHost({ sala: 'sala-b', tokenDeHost: 'token-b' }, registro)).toEqual({
      ok: true,
    });
  });

  it('un token distinto para la misma sala no la reemplaza', async () => {
    const registro = crearRegistroEnMemoria();
    await autorizarHost({ sala: 'sala-a', tokenDeHost: 'token-a' }, registro);

    expect(await autorizarHost({ sala: 'sala-a', tokenDeHost: 'token-ajeno' }, registro)).toEqual({
      ok: false,
      causa: 'host-no-autorizado',
    });
    expect(await registro.leerPorSala('sala-a')).toEqual({ tokenDeHost: 'token-a' });
  });

  it('el token de una sala no escribe ni se registra como otra', async () => {
    const registro = crearRegistroEnMemoria();
    await autorizarHost({ sala: 'sala-a', tokenDeHost: 'token-a' }, registro);

    expect(await autorizarHost({ sala: 'sala-b', tokenDeHost: 'token-a' }, registro)).toEqual({
      ok: false,
      causa: 'host-no-autorizado',
    });
    expect(await registro.leerPorSala('sala-b')).toBeNull();
  });

  it('sin sala o sin token no registra nada', async () => {
    const registro = crearRegistroEnMemoria();

    expect(await autorizarHost({ sala: 'sala-a' }, registro)).toEqual({
      ok: false,
      causa: 'sin-credencial',
    });
    expect(await autorizarHost({ tokenDeHost: 'token-a' }, registro)).toEqual({
      ok: false,
      causa: 'sin-credencial',
    });
    expect(await registro.leerPorToken('token-a')).toBeNull();
  });
});
