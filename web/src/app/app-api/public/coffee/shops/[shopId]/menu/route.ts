import { NextResponse } from 'next/server';
import { maybeGetIdentityTokenForApi, requireApiBase } from '@/lib/server/api-identity';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const shopIdPattern = /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/;
const noStore = { 'cache-control': 'no-store' };

type Context = { params: Promise<{ shopId: string }> };

export async function GET(_request: Request, { params }: Context) {
  const { shopId } = await params;
  if (!shopIdPattern.test(shopId)) {
    return NextResponse.json({ error: 'Invalid shop ID' }, { status: 400, headers: noStore });
  }

  try {
    const apiBase = requireApiBase();
    const token = await maybeGetIdentityTokenForApi(apiBase);
    const url = `${apiBase.replace(/\/$/, '')}/api/coffee/shops/${shopId}/menu`;
    const upstream = await fetch(url, {
      method: 'GET',
      headers: token ? { authorization: `Bearer ${token}` } : {},
      cache: 'no-store',
      redirect: 'manual',
    });
    const headers = new Headers(noStore);
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('content-type', contentType);
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch {
    return NextResponse.json({ error: 'Menu unavailable' }, { status: 502, headers: noStore });
  }
}

const methodNotAllowed = () => NextResponse.json(
  { error: 'Method not allowed' }, { status: 405, headers: { ...noStore, allow: 'GET' } },
);
export const POST = methodNotAllowed;
export const PUT = methodNotAllowed;
export const PATCH = methodNotAllowed;
export const DELETE = methodNotAllowed;
export const OPTIONS = methodNotAllowed;
export const HEAD = methodNotAllowed;
