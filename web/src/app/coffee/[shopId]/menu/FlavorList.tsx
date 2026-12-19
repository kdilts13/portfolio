import type { PublicMenuFlavor } from '@/lib/coffee/public-menu';

export default function FlavorList({ flavors, emptyMessage = 'No flavors in this category right now. Check back soon!' }: {
  flavors: PublicMenuFlavor[];
  emptyMessage?: string;
}) {
  const ordered = [
    ...flavors.filter((flavor) => flavor.status === 'available'),
    ...flavors.filter((flavor) => flavor.status === 'unavailable'),
  ];

  if (ordered.length === 0)
    return <p className="empty">{emptyMessage}</p>;

  return (
    <ul className="flavor-list">
      {ordered.map((flavor) => (
        <li
          className={`flavor-row ${flavor.status === 'unavailable' ? 'unavailable' : ''}`}
          key={flavor.id}
        >
          <span className="flavor-name">{flavor.name}</span>
          <span className="labels">
            {flavor.hasSugarFreeOption && (
              <span className="badge sugar-free">Sugar-free option</span>
            )}
            {flavor.status === 'unavailable' && (
              <span className="badge out-of-stock">Out of stock</span>
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}
