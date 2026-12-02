export const Permission = {
  CoffeeShopPreview: 'coffee-shop.preview',
} as const;

export function normalizePermissions(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((entry): entry is string => typeof entry === 'string'))];
}
