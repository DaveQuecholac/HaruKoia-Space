import { describe, expect, it, vi } from 'vitest';

import { pedirDejarDeSerHost } from './pedir-dejar-de-ser-host.ts';

describe('pedir dejar de ser host', () => {
  it('manda el token y solo sigue si el host suelta el rol', async () => {
    const fetchImpl = vi.fn(async (url: string | URL, init?: RequestInit) => {
      expect(String(url)).toBe('https://host.harukoia.makinohara.sys.iokoia.com/dejar-de-ser-host');
      expect(init?.method).toBe('POST');
      expect(new Headers(init?.headers).get('authorization')).toBe('Bearer token-web');
      return new Response(JSON.stringify({ soltado: true }), { status: 200 });
    });

    const ok = await pedirDejarDeSerHost({
      urlDelHost: 'https://host.harukoia.makinohara.sys.iokoia.com',
      tokenDeWebDelHost: 'token-web',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    expect(ok).toBe(true);
  });

  it('si el host rechaza, no da por suelto el rol', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 403 }));
    const ok = await pedirDejarDeSerHost({
      urlDelHost: 'https://host.harukoia.makinohara.sys.iokoia.com',
      tokenDeWebDelHost: 'token-web',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(ok).toBe(false);
  });
});
