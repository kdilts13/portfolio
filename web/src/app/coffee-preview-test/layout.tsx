import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { RequirePermission } from '@/components/auth/RequirePermission';
import { Permission } from '@/lib/auth/permissions';

// Temporary local integration route. Remove after permission pipeline verification.
export default function CoffeePreviewTestLayout({ children }: { children: ReactNode }) {
  if (process.env.NODE_ENV === 'production') notFound();

  return (
    <RequirePermission permission={Permission.CoffeeShopPreview}>{children}</RequirePermission>
  );
}
