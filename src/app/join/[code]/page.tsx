'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { joinTripByCode } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';

export default function JoinByCodePage({ params }: { params: { code: string } }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function handleJoin() {
    setPending(true);
    setError(null);
    const result = await joinTripByCode({ code: params.code });
    if (result?.error) {
      setError(result.error);
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted px-4">
      <Card className="w-full max-w-sm text-center">
        <CardHeader>
          <CardTitle>Join trip</CardTitle>
          <CardDescription>You were invited with join code <strong>{params.code}</strong>.</CardDescription>
        </CardHeader>
        <CardContent>
          {error && <p className="mb-3 text-sm text-destructive">{error}</p>}
          <p className="text-sm text-muted-foreground">
            Make sure you're logged in, then confirm below to join this trip.
          </p>
        </CardContent>
        <CardFooter className="flex-col gap-2">
          <Button onClick={handleJoin} disabled={pending} variant="accent" className="w-full">
            {pending ? 'Joining…' : 'Join this trip'}
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => router.push('/login')}>
            Not logged in? Log in first
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
