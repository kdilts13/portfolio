import type { Metadata } from 'next';
import { AuthProvider } from '@/context/auth-context';
import Management from './Management';
import './manage.css';

export const metadata: Metadata = {
  title: 'Manage flavors | Coffee Shop',
  robots: { index: false, follow: false },
};

export default async function ManagePage({ params }: { params: Promise<{ shopId: string }> }) {
  const { shopId } = await params;
  return (
    <AuthProvider>
      <Management key={shopId} shopId={shopId} />
    </AuthProvider>
  );
}
