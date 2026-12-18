'use client';

import { useState } from 'react';
import type { PublicMenu } from '@/lib/coffee/public-menu';
import FlavorList from './FlavorList';

export default function CategoryMenu({ categories, flavors }: Pick<PublicMenu, 'categories' | 'flavors'>) {
  const [selectedId, setSelectedId] = useState<string | undefined>(categories[0]?.id);
  const category = categories.find((item) => item.id === selectedId) ?? categories[0];
  const selectedFlavors = flavors.filter((flavor) => flavor.category === category?.id);
  const available = selectedFlavors.filter((flavor) => flavor.status === 'available').length;

  if (!category) return <p className="empty">No flavors on the menu right now. Check back soon!</p>;

  return (
    <>
      <nav className="category-grid" aria-label="Flavor categories">
        {categories.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={category.id === item.id}
            className={category.id === item.id ? 'selected' : ''}
            onClick={() => setSelectedId(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <section className="flavors" aria-labelledby="category-heading">
        <div className="section-heading">
          <h2 id="category-heading">{category.label}</h2>
          <p>
            {available} of {selectedFlavors.length} available
          </p>
        </div>
        <FlavorList flavors={selectedFlavors} emptyMessage={flavors.length === 0
          ? 'No flavors on the menu right now. Check back soon!'
          : undefined} />
      </section>
    </>
  );
}
