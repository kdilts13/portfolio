export type PublicMenuFlavor = {
  id: string;
  name: string;
  category: string;
  status: 'available' | 'unavailable';
  hasSugarFreeOption: boolean;
};

export type PublicMenu = {
  shopId: string;
  name: string;
  categories: { id: string; label: string }[];
  flavors: PublicMenuFlavor[];
};

export const isValidShopId = (shopId: string) =>
  /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/.test(shopId);

export class PublicMenuError extends Error {
  constructor(public readonly kind: 'invalid' | 'missing' | 'unavailable') {
    super(kind);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonemptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function parseMenu(value: unknown, shopId: string): PublicMenu {
  if (!isRecord(value) || value.shopId !== shopId || !isNonemptyString(value.name)
      || !Array.isArray(value.categories) || !Array.isArray(value.flavors)
      || !value.categories.every((category: unknown) => isRecord(category)
        && isNonemptyString(category.id) && isNonemptyString(category.label))
      || !value.flavors.every((flavor: unknown) => isRecord(flavor)
        && isNonemptyString(flavor.id) && isNonemptyString(flavor.name)
        && isNonemptyString(flavor.category)
        && (flavor.status === 'available' || flavor.status === 'unavailable')
        && typeof flavor.hasSugarFreeOption === 'boolean')) {
    throw new PublicMenuError('unavailable');
  }
  return value as PublicMenu;
}

export async function fetchPublicMenu(shopId: string, signal?: AbortSignal): Promise<PublicMenu> {
  if (!isValidShopId(shopId)) throw new PublicMenuError('invalid');
  try {
    const response = await fetch(`/app-api/public/coffee/shops/${shopId}/menu`, {
      method: 'GET', credentials: 'omit', cache: 'no-store', signal,
    });
    if (response.status === 404) throw new PublicMenuError('missing');
    if (!response.ok) throw new PublicMenuError('unavailable');
    return parseMenu(await response.json(), shopId);
  } catch (error) {
    if (error instanceof PublicMenuError || (error instanceof Error && error.name === 'AbortError')) throw error;
    throw new PublicMenuError('unavailable');
  }
}
