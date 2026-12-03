/**
 * Pide al host que suelte el rol. Sin el token no hay a quién pedírselo.
 */

export async function pedirDejarDeSerHost(opciones: {
  readonly urlDelHost: string;
  readonly tokenDeWebDelHost: string;
  readonly fetchImpl?: typeof fetch;
}): Promise<boolean> {
  const fetchImpl = opciones.fetchImpl ?? fetch;
  try {
    const respuesta = await fetchImpl(new URL('/dejar-de-ser-host', opciones.urlDelHost), {
      method: 'POST',
      headers: { authorization: `Bearer ${opciones.tokenDeWebDelHost}` },
    });
    return respuesta.ok;
  } catch {
    return false;
  }
}
