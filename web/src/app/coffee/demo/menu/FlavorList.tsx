import type { Flavor } from './data';

export default function FlavorList({ flavors }: { flavors: Flavor[] }) {
  const visible = flavors.filter((flavor) => flavor.status !== 'hidden');
  const ordered = [
    ...visible.filter((flavor) => flavor.status === 'available'),
    ...visible.filter((flavor) => flavor.status === 'unavailable'),
  ];

  if (ordered.length === 0)
    return <p className="empty">No flavors to show right now. Check back soon!</p>;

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
