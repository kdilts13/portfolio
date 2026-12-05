import { fireEvent, render, screen, within } from '@testing-library/react';
import CategoryMenu from '../src/app/coffee/demo/menu/CategoryMenu';
import { flavors, type Flavor } from '../src/app/coffee/demo/menu/data';

describe('coffee menu', () => {
  it('starts on Classic with correct count, ordering, stock and sugar-free labels', () => {
    render(<CategoryMenu flavors={flavors} />);
    expect(screen.getByRole('button', { name: 'Classic' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('4 of 5 available')).toBeInTheDocument();
    const rows = screen.getAllByRole('listitem');
    expect(
      rows.map((row) => within(row).getByText(/Vanilla|Caramel|White Chocolate/).textContent),
    ).toEqual(['Vanilla', 'French Vanilla', 'Caramel', 'White Chocolate', 'Salted Caramel']);
    expect(within(rows[4]).getByText('Out of stock')).toBeInTheDocument();
    expect(within(rows[0]).getByText('Sugar-free option')).toBeInTheDocument();
  });

  it('switches categories and excludes hidden flavors from list and count', () => {
    render(<CategoryMenu flavors={flavors} />);
    fireEvent.click(screen.getByRole('button', { name: 'Specialty' }));
    expect(screen.getByRole('button', { name: 'Specialty' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Classic' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText('3 of 3 available')).toBeInTheDocument();
    expect(screen.getByText('Lavender')).toBeInTheDocument();
    expect(screen.queryByText('Vanilla')).not.toBeInTheDocument();
    expect(screen.queryByText('Pumpkin Spice')).not.toBeInTheDocument();
    expect(screen.queryByText('Gingerbread')).not.toBeInTheDocument();
  });

  it('shows an empty state when no flavors are visible', () => {
    const hidden: Flavor[] = [
      {
        id: 'hidden',
        name: 'Secret',
        category: 'classic',
        status: 'hidden',
        hasSugarFreeOption: false,
      },
    ];
    render(<CategoryMenu flavors={hidden} />);
    expect(screen.getByText('0 of 0 available')).toBeInTheDocument();
    expect(screen.getByText(/No flavors to show/)).toBeInTheDocument();
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
  });
});
