'use client';

import { useState } from 'react';
import { categories, type Flavor, type FlavorCategory } from './data';
import FlavorList from './FlavorList';

export default function CategoryMenu({ flavors }: { flavors: Flavor[] }) {
  const [selected, setSelected] = useState<FlavorCategory>('classic');
  const category = categories.find((item) => item.id === selected)!;
  const selectedFlavors = flavors.filter((flavor) => flavor.category === selected);
  const visible = selectedFlavors.filter((flavor) => flavor.status !== 'hidden');
  const available = visible.filter((flavor) => flavor.status === 'available').length;

  return (
    <>
      <nav className="category-grid" aria-label="Flavor categories">
        {categories.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={selected === item.id}
            className={selected === item.id ? 'selected' : ''}
            onClick={() => setSelected(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <section className="flavors" aria-labelledby="category-heading">
        <div className="section-heading">
          <h2 id="category-heading">{category.label}</h2>
          <p>
            {available} of {visible.length} available
          </p>
        </div>
        <FlavorList flavors={selectedFlavors} />
      </section>
    </>
  );
}
