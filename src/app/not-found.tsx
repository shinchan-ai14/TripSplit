import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { Compass } from 'lucide-react';

/** Shown for unknown pages, and for trips that do not exist or that you are not a member of. */
export default function NotFound() {
  return (
    <main id="main-content" className="flex min-h-screen flex-col items-center justify-center gap-6 px-4 text-center">
      <Logo />
      <span className="bg-sunset flex h-14 w-14 items-center justify-center rounded-full text-white">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-2xl font-bold text-foreground">We could not find that page</h1>
        <p className="mt-2 max-w-md text-muted-foreground">
          The link may be wrong, or the trip belongs to a group you are not part of. Ask the trip admin for an invite link.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild variant="accent">
          <Link href="/dashboard">Go to dashboard</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/">Home</Link>
        </Button>
      </div>
    </main>
  );
}
