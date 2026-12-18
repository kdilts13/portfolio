'use client';

import { useEffect, useRef, useState } from 'react';
import CategoryMenu from './CategoryMenu';
import { fetchPublicMenu, isValidShopId, PublicMenuError, type PublicMenu } from '@/lib/coffee/public-menu';

type MenuState =
  | { shopId: string; attempt: number; status: 'loading' }
  | { shopId: string; attempt: number; status: 'ready'; menu: PublicMenu }
  | { shopId: string; attempt: number; status: 'missing' }
  | { shopId: string; attempt: number; status: 'unavailable' };

export default function MenuClient({ shopId }: { shopId: string }) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<MenuState>({ shopId, attempt: 0, status: 'loading' });
  const requestVersion = useRef(0);

  useEffect(() => {
    if (!isValidShopId(shopId)) return;
    const controller = new AbortController();
    const version = ++requestVersion.current;
    setState({ shopId, attempt, status: 'loading' });
    fetchPublicMenu(shopId, controller.signal).then(
      (menu) => {
        if (!controller.signal.aborted && version === requestVersion.current) {
          setState({ shopId, attempt, status: 'ready', menu });
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted && version === requestVersion.current) {
          setState({ shopId, attempt, status: error instanceof PublicMenuError && error.kind === 'missing'
            ? 'missing' : 'unavailable' });
        }
      },
    );
    return () => {
      controller.abort();
      requestVersion.current++;
    };
  }, [shopId, attempt]);

  const current = state.shopId === shopId && state.attempt === attempt ? state : { status: 'loading' as const };
  const invalid = !isValidShopId(shopId);

  return (
    <main className="coffee-menu">
      <div className="menu-content">
        <header className="menu-header">
          <div className="cup-icon" aria-hidden="true">☕</div>
          {!invalid && current.status === 'loading' ? (
            <h1 className="menu-heading-loading" aria-label="Loading menu">
              <span className="skeleton menu-heading-skeleton" aria-hidden="true" />
            </h1>
          ) : (
            <h1>{!invalid && current.status === 'ready' ? current.menu.name : 'Coffee Menu'}</h1>
          )}
          <p>Explore our flavors</p>
        </header>

        {invalid ? (
          <section className="menu-message" role="alert">
            <h2>Invalid menu link</h2>
            <p>Please check the menu link and try again.</p>
          </section>
        ) : current.status === 'loading' ? (
          <section className="menu-loading" role="status" aria-live="polite">
            <span className="visually-hidden">Loading menu…</span>
            <div className="skeleton skeleton-heading" />
            <div className="skeleton skeleton-category" />
            <div className="skeleton skeleton-category" />
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
          </section>
        ) : current.status === 'missing' ? (
          <section className="menu-message" role="alert">
            <h2>Menu not found</h2>
            <p>Please check the menu link and try again.</p>
          </section>
        ) : current.status === 'unavailable' ? (
          <section className="menu-message" role="alert">
            <h2>Menu temporarily unavailable</h2>
            <p>Please try again in a moment.</p>
            <button type="button" onClick={() => setAttempt((value) => value + 1)}>Try Again</button>
          </section>
        ) : (
          <CategoryMenu key={current.menu.shopId} categories={current.menu.categories} flavors={current.menu.flavors} />
        )}

        <footer>Customize your favorite drink.</footer>
      </div>
    </main>
  );
}
