import { AuthProvider } from '@/context/auth-context';
import SiteNav from '@/app/components/navigation/siteNav';

export default function PortfolioLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <AuthProvider>
      <SiteNav />
      {children}
    </AuthProvider>
  );
}
