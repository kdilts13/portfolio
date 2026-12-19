import type { User } from 'firebase/auth';
import { apiFetch } from '@/lib/api';
import type { PublicMenu, PublicMenuFlavor } from './public-menu';

export type ManagedFlavor = Omit<PublicMenuFlavor, 'status'> & {
  status: PublicMenuFlavor['status'] | 'hidden';
  sortOrder: number;
};
export type ManagedMenu = Omit<PublicMenu, 'flavors'> & { flavors: ManagedFlavor[] };
export type Details = Omit<ManagedFlavor, 'id' | 'sortOrder'>;

export class MenuError extends Error {
  readonly status: number;

  constructor(status: number) {
    super('Menu request failed');
    this.status = status;
  }
}

async function request(user: User, path: string, init: RequestInit) {
  try {
    const response = await apiFetch(path, user, { ...init, cache: 'no-store', redirect: 'error' });
    if (!response.ok) throw new MenuError(response.status);
    return await response.json();
  } catch (error) {
    if (
      error instanceof Error &&
      'code' in error &&
      ['auth/user-token-expired', 'auth/invalid-user-token', 'auth/user-disabled'].includes(
        String(error.code),
      )
    ) {
      throw new MenuError(401);
    }
    throw error;
  }
}

function validFlavor(value: ManagedFlavor) {
  return (
    value &&
    typeof value.id === 'string' &&
    /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value.id) &&
    typeof value.name === 'string' &&
    value.name.trim() &&
    typeof value.category === 'string' &&
    value.category &&
    typeof value.hasSugarFreeOption === 'boolean' &&
    Number.isInteger(value.sortOrder) &&
    ['available', 'unavailable', 'hidden'].includes(value.status)
  );
}

function endpoint(shopId: string) {
  return `/app-api/coffee/shops/${encodeURIComponent(shopId)}/manage`;
}

// Match Java String.strip() for names accepted by FlavorEdit. Unlike JS trim(),
// it preserves non-breaking spaces and the byte order mark.
function normalizedName(name: string) {
  return name.replace(
    /^[ \u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]+|[ \u1680\u2000-\u2006\u2008-\u200a\u2028\u2029\u205f\u3000]+$/g,
    '',
  );
}

export async function loadMenu(
  user: User,
  shopId: string,
  signal: AbortSignal,
): Promise<ManagedMenu> {
  const menu: ManagedMenu = await request(user, endpoint(shopId), { signal });
  if (
    menu?.shopId !== shopId ||
    typeof menu.name !== 'string' ||
    !menu.name.trim() ||
    !Array.isArray(menu.categories) ||
    !menu.categories.every(
      (c) => typeof c?.id === 'string' && c.id && typeof c.label === 'string' && c.label,
    ) ||
    !Array.isArray(menu.flavors) ||
    !menu.flavors.every(validFlavor)
  )
    throw new MenuError(500);
  return menu;
}

export async function saveFlavor(
  user: User,
  shopId: string,
  id: string,
  create: boolean,
  changes: Partial<Details>,
): Promise<ManagedFlavor> {
  const saved = await request(user, `${endpoint(shopId)}/flavors/${encodeURIComponent(id)}`, {
    method: create ? 'PUT' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(changes),
  });
  if (!validFlavor(saved) || saved.id !== id) throw new MenuError(500);
  if (
    (changes.name !== undefined && saved.name !== normalizedName(changes.name)) ||
    (changes.category !== undefined && saved.category !== changes.category) ||
    (changes.status !== undefined && saved.status !== changes.status) ||
    (changes.hasSugarFreeOption !== undefined &&
      saved.hasSugarFreeOption !== changes.hasSugarFreeOption)
  )
    throw new MenuError(500);
  return saved;
}
