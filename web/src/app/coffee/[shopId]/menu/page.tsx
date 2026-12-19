import type { Metadata } from 'next';
import MenuClient from './MenuClient';
import './menu.css';

export const metadata: Metadata = {
  title: 'Flavors | Coffee Shop',
  description: 'Explore our coffee flavor menu.',
  robots: { index: false, follow: false },
};

export default async function CoffeeMenuPage({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  return <MenuClient key={shopId} shopId={shopId} />;
}
