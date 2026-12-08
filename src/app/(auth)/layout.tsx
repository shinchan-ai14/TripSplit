import Link from 'next/link';
import { LogoMark } from '@/components/logo';
import ThemeToggle from '@/components/theme-toggle';
import { CheckCircle2 } from 'lucide-react';

const POINTS = [
  'Routes with as many stops as your trip needs',
  'Late joiners only pay from the day they join',
  'The fewest payments to settle up at the end',
];

/** Shared frame for login, sign-up and password pages: brand panel on large screens, form on the right. */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="bg-brand relative hidden overflow-hidden p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="bg-dots-light absolute inset-0" aria-hidden="true" />
        <div className="bg-sunset absolute -bottom-32 -right-24 h-80 w-80 rounded-full opacity-40 blur-3xl" aria-hidden="true" />
        <Link href="/" className="relative inline-flex w-fit items-center gap-2 rounded-md" aria-label="TripSplit home">
          <LogoMark className="h-10 w-10" variant="onDark" />
          <span className="text-xl font-bold">TripSplit</span>
        </Link>
        <div className="relative max-w-md">
          <p className="text-3xl font-bold leading-tight">Plan together. Travel together. Split fairly.</p>
          <ul className="mt-8 flex flex-col gap-3 text-white/85">
            {POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-orange-200" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-sm text-white/70">Built for the GDG IIT Patna × Hack2Skill hackathon.</p>
      </aside>
      <main id="main-content" className="relative flex items-center justify-center px-4 py-12">
        <ThemeToggle className="absolute right-4 top-4" />
        {children}
      </main>
    </div>
  );
}
