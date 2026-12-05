import type { Metadata } from 'next';
import CategoryMenu from './CategoryMenu';
import { flavors } from './data';
import './menu.css';

export const metadata: Metadata = {
  title: 'Flavors | Coffee Shop',
  description: 'Explore our coffee flavor menu.',
  robots: { index: false, follow: false },
};

export default function CoffeeMenuPage() {
  return (
    <main className="coffee-menu">
      <div className="menu-content">
        <header className="menu-header">
          <div className="cup-icon" aria-hidden="true">
            ☕
          </div>
          <h1>Coffee Shop</h1>
          <p>Explore our flavors</p>
        </header>
        <CategoryMenu flavors={flavors} />
        <footer>Customize your favorite drink.</footer>
      </div>
    </main>
  );
}
