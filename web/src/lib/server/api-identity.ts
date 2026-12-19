import 'server-only';

export function requireApiBase() {
  const apiBase = process.env.API_BASE;
  if (!apiBase) throw new Error('Missing required env var: API_BASE');
  return apiBase;
}

function isLocalApiBase(apiBase: string) {
  try {
    const url = new URL(apiBase);
    return (url.protocol === 'http:' || url.protocol === 'https:') &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  } catch {
    return false;
  }
}

export async function maybeGetIdentityTokenForApi(apiBase: string) {
  if (isLocalApiBase(apiBase)) return null;

  const url =
    'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/identity' +
    `?audience=${encodeURIComponent(apiBase)}&format=full`;
  const res = await fetch(url, { headers: { 'Metadata-Flavor': 'Google' }, cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to fetch identity token (${res.status})`);
  return res.text();
}
