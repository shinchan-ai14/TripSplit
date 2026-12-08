import type { Metadata } from 'next';
import AppHeader from '@/components/app-header';

export const metadata: Metadata = { title: 'Create a trip' };

export default function NewTripLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main id="main-content" className="bg-dots">
        {children}
      </main>
    </div>
  );
}
