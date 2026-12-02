import { normalizePermissions, Permission } from '../src/lib/auth/permissions';

describe('permission normalization', () => {
  it('keeps known and future backend identifiers exactly as supplied', () => {
    expect(Permission.CoffeeShopPreview).toBe('coffee-shop.preview');
    expect(
      normalizePermissions(['coffee-shop.preview', 'future.feature', 'Coffee-Shop.Preview']),
    ).toEqual(['coffee-shop.preview', 'future.feature', 'Coffee-Shop.Preview']);
  });

  it('treats missing, null, empty, and invalid fields as empty', () => {
    for (const value of [undefined, null, [], 'coffee-shop.preview', {}]) {
      expect(normalizePermissions(value)).toEqual([]);
    }
  });

  it('ignores non-strings and deduplicates without changing case', () => {
    expect(
      normalizePermissions([
        'coffee-shop.preview',
        1,
        null,
        'coffee-shop.preview',
        'Coffee-Shop.Preview',
      ]),
    ).toEqual(['coffee-shop.preview', 'Coffee-Shop.Preview']);
  });
});
