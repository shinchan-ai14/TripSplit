'use client';

import { useState } from 'react';
import Link from 'next/link';
import { joinTripByCode } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';

function readCode(raw: string | undefined): string {
  try {
    return decodeURIComponent(raw ?? '').trim().slice(0, 20);
  } catch {
    return '';
  }
}

/** Invite link landing page. Only reachable when logged in (see middleware). */
export default function JoinByCodePage({ params }: { params: { code: string } }) {
  const code = readCode(params.code);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleJoin() {
    setPending(true);
    setError(null);
    const result = await joinTripByCode({ code });
    // On success the server sends you straight to the trip.
    if (result?.error) {
      setError(result.error);
      setPending(false);
    }
  }

  return (
    <main id="main-content" className="flex min-h-screen items-center justify-center bg-muted px-4">
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle>Join trip</CardTitle>
          <CardDescription>
            You were invited with join code <strong>{code}</strong>.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {error ? (
            <p role="alert" className="text-sm text-destructive">{error}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              You will be added from now on, so you are not charged for expenses from before you joined.
            </p>
          )}
        </CardContent>
        <CardFooter className="flex-col gap-2">
          <Button onClick={handleJoin} disabled={pending || !code} variant="accent" className="w-full">
            {pending ? 'Joining…' : 'Join this trip'}
          </Button>
          <Button asChild variant="ghost" className="w-full">
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        </CardFooter>
      </Card>
    </main>
  );
}
