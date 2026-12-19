'use client';
import { getIdToken, User } from 'firebase/auth';
import type { MeResponse } from '@/lib/auth/types';
import { normalizePermissions } from '@/lib/auth/permissions';
import { auth } from '@/lib/firebase';

function requireCurrentUser(user: User) {
  if (auth.currentUser !== user) {
    throw Object.assign(new Error('Authentication session changed'), {
      code: 'auth/user-token-expired',
    });
  }
}

export async function apiFetch(path: string, user: User | null = null, init: RequestInit = {}) {
  const headers = new Headers(init.headers);

  if (user) {
    requireCurrentUser(user);
    const token = await getIdToken(user, false);
    requireCurrentUser(user);
    headers.set('Authorization', `Bearer ${token}`);
  }

  return fetch(path, { ...init, headers });
}

export async function fetchMe(user: User): Promise<MeResponse | null> {
  try {
    const res = await apiFetch('/app-api/me', user, { cache: 'no-store' });
    if (!res.ok) {
      return null;
    }
    const data: unknown = await res.json();
    if (typeof data !== 'object' || data === null) return null;
    const account = data as Record<string, unknown>;
    if (
      typeof account.uid !== 'string' ||
      account.uid !== user.uid ||
      typeof account.email !== 'string' ||
      typeof account.approved !== 'boolean'
    )
      return null;
    return {
      uid: account.uid,
      email: account.email,
      approved: account.approved,
      permissions: normalizePermissions(account.permissions),
    };
  } catch {
    return null;
  }
}
