import { fireEvent, render, screen, within } from '@testing-library/react';
import CategoryMenu from '../src/app/coffee/[shopId]/menu/CategoryMenu';
import type { PublicMenu } from '../src/lib/coffee/public-menu';

const menu: PublicMenu = {
  shopId: 'demo', name: 'Coffee Shop',
  categories: [
    { id: 'special', label: 'Special' }, { id: 'empty', label: 'Empty' },
    { id: 'fruit', label: 'Fruit' }, { id: 'fourth', label: 'Fourth' },
    { id: 'fifth', label: 'Fifth' },
  ],
  flavors: [
    { id: 'a', name: 'First available', category: 'special', status: 'available', hasSugarFreeOption: true },
    { id: 'b', name: 'First unavailable', category: 'special', status: 'unavailable', hasSugarFreeOption: false },
    { id: 'c', name: 'Second available', category: 'special', status: 'available', hasSugarFreeOption: false },
    { id: 'd', name: 'Second unavailable', category: 'special', status: 'unavailable', hasSugarFreeOption: false },
    { id: 'e', name: 'Fruit flavor', category: 'fruit', status: 'available', hasSugarFreeOption: false },
  ],
};

it('uses configured order, selects the first category, and groups stock without reordering within groups', () => {
  render(<CategoryMenu categories={menu.categories} flavors={menu.flavors} />);
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(
    ['Special', 'Empty', 'Fruit', 'Fourth', 'Fifth'],
  );
  expect(screen.getByRole('button', { name: 'Special' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('2 of 4 available')).toBeInTheDocument();
  const rows = screen.getAllByRole('listitem');
  expect(rows.map((row) => within(row).getByText(/available/i).textContent)).toEqual([
    'First available', 'Second available', 'First unavailable', 'Second unavailable',
  ]);
  expect(within(rows[0]).getByText('Sugar-free option')).toBeInTheDocument();
  expect(within(rows[2]).getByText('Out of stock')).toBeInTheDocument();
});

it('switches categories and shows a category-specific empty state', () => {
  render(<CategoryMenu categories={menu.categories} flavors={menu.flavors} />);
  fireEvent.click(screen.getByRole('button', { name: 'Fruit' }));
  expect(screen.getByText('Fruit flavor')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Empty' }));
  expect(screen.getByText(/No flavors in this category/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Fruit' })).toBeInTheDocument();
});

it('keeps selection valid when categories change', () => {
  const { rerender } = render(<CategoryMenu categories={menu.categories} flavors={menu.flavors} />);
  fireEvent.click(screen.getByRole('button', { name: 'Fruit' }));
  rerender(<CategoryMenu categories={[{ id: 'new', label: 'New' }]} flavors={[]} />);
  expect(screen.getByRole('button', { name: 'New' })).toHaveAttribute('aria-pressed', 'true');
});

it('handles empty menus and unavailable-only menus', () => {
  const { rerender } = render(<CategoryMenu categories={[]} flavors={[]} />);
  expect(screen.getByText(/No flavors on the menu/)).toBeInTheDocument();
  rerender(<CategoryMenu categories={[{ id: 'one', label: 'One' }]} flavors={[]} />);
  expect(screen.getByText(/No flavors on the menu/)).toBeInTheDocument();
  rerender(<CategoryMenu categories={[{ id: 'one', label: 'One' }]} flavors={[
    { id: 'only', name: 'Only flavor', category: 'one', status: 'unavailable', hasSugarFreeOption: false },
  ]} />);
  expect(screen.getByText('Only flavor')).toBeInTheDocument();
  expect(screen.getByText('Out of stock')).toBeInTheDocument();
  expect(screen.queryByText(/No flavors on the menu/)).not.toBeInTheDocument();
});
