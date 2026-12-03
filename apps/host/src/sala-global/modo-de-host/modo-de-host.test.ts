import { describe, expect, it } from 'vitest';

import { leerModoDeHost } from './modo-de-host.ts';

describe('leerModoDeHost', () => {
  it('sin variable es el host de la laptop', () => {
    expect(leerModoDeHost({})).toBe('usuario');
  });

  it('acepta los dos modos', () => {
    expect(leerModoDeHost({ HOST_MODO: 'usuario' })).toBe('usuario');
    expect(leerModoDeHost({ HOST_MODO: 'global' })).toBe('global');
  });

  it('vacío o desconocido no arranca', () => {
    expect(() => leerModoDeHost({ HOST_MODO: '' })).toThrow(/vacío/);
    expect(() => leerModoDeHost({ HOST_MODO: 'nube' })).toThrow(/no es un modo/);
  });
});
