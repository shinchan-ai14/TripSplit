import AppHeader from '@/components/app-header';

export default function NewTripLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-muted">
      <AppHeader />
      {children}
    </div>
  );
}
