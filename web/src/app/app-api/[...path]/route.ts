import { NextRequest, NextResponse } from 'next/server';
import { maybeGetIdentityTokenForApi, requireApiBase } from '@/lib/server/api-identity';

export const runtime = 'nodejs';

function stripHopByHopHeaders(headers: Headers) {
  // https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers#hbh
  const hopByHop = [
    'connection',
    'keep-alive',
    'proxy-authenticate',
    'proxy-authorization',
    'te',
    'trailer',
    'transfer-encoding',
    'upgrade',
  ];
  hopByHop.forEach((h) => headers.delete(h));
}

function getAppApiPath(req: NextRequest): string[] {
  // req.nextUrl.pathname will look like: "/app-api/me" or "/app-api/ai/evaluate"
  const pathname = req.nextUrl.pathname || '';
  const prefix = '/app-api/';

  if (!pathname.startsWith(prefix)) return [];
  const rest = pathname.slice(prefix.length); // "me" or "ai/evaluate"
  return rest.split('/').filter(Boolean);
}

async function proxy(req: NextRequest) {
  const apiBase = requireApiBase();

  // Cloud Run IAM auth token - audience should match the API origin.
  const token = await maybeGetIdentityTokenForApi(apiBase);

  // Firebase ID token should come from the browser.
  const firebaseAuth = req.headers.get('authorization');
  if (!firebaseAuth?.toLowerCase().startsWith('bearer ')) {
    return NextResponse.json({ error: 'Missing Firebase token' }, { status: 401 });
  }

  // Forward all headers EXCEPT we do not forward the browser Authorization header to the API.
  // The API service needs Cloud Run invocation auth in Authorization, and Firebase auth in X-Firebase-Authorization.
  const headers = new Headers(req.headers);
  stripHopByHopHeaders(headers);
  headers.delete('host');
  headers.delete('authorization');
  headers.set('X-Firebase-Authorization', firebaseAuth);
  if (token) headers.set('Authorization', `Bearer ${token}`);

  const url = new URL(req.url);

  const pathParts = getAppApiPath(req);
  const targetUrl = `${apiBase}/api/${pathParts.join('/')}${url.search}`;

  const method = req.method.toUpperCase();
  const body = method === 'GET' || method === 'HEAD' ? undefined : req.body;

  const apiRes = await fetch(targetUrl, {
    method,
    headers,
    body,
    // Needed when streaming request bodies (e.g. multipart upload) in Node runtime.
    // @ts-ignore
    duplex: 'half',
    cache: 'no-store',
    redirect: 'manual',
  });

  const resHeaders = new Headers(apiRes.headers);
  stripHopByHopHeaders(resHeaders);
  resHeaders.set('cache-control', 'no-store');

  // Stream the upstream response body through (important for /ai/evaluate).
  return new NextResponse(apiRes.body, {
    status: apiRes.status,
    headers: resHeaders,
  });
}

export async function GET(req: NextRequest) {
  return proxy(req);
}
export async function POST(req: NextRequest) {
  return proxy(req);
}
export async function PUT(req: NextRequest) {
  return proxy(req);
}
export async function PATCH(req: NextRequest) {
  return proxy(req);
}
export async function DELETE(req: NextRequest) {
  return proxy(req);
}
export async function OPTIONS(req: NextRequest) {
  return proxy(req);
}
