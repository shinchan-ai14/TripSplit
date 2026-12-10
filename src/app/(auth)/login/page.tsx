'use client';

import { useState } from 'react';
import Link from 'next/link';
import { signIn } from '../actions';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';

export default function LoginPage({ searchParams }: { searchParams?: { next?: string; error?: string } }) {
  const next = typeof searchParams?.next === 'string' ? searchParams.next : '';
  const [error, setError] = useState<string | null>(
    searchParams?.error === 'link' ? 'That link has expired or was already used. Log in, or request a new link.' : null
  );
  const [pending, setPending] = useState(false);

  async function handleSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    const result = await signIn(formData);
    if (result?.error) {
      setError(result.error);
      setPending(false);
    }
  }

  const signupHref = next ? `/signup?next=${encodeURIComponent(next)}` : '/signup';

  return (
    <div className="flex w-full justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Logo className="mb-3 lg:hidden" />
          <CardTitle>Welcome back</CardTitle>
          <CardDescription>
            {next.startsWith('/join/') ? 'Log in to join the trip you were invited to.' : 'Log in to see your trips and balances.'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={handleSubmit} className="flex flex-col gap-4">
            <input type="hidden" name="next" value={next} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email">Email</Label>
              <Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" />
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link href="/reset-password" className="text-xs text-primary hover:underline">
                  Forgot password?
                </Link>
              </div>
              <PasswordInput id="password" name="password" required maxLength={72} autoComplete="current-password" />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" disabled={pending} className="mt-1">
              {pending ? 'Logging in…' : 'Log in'}
            </Button>
          </form>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            New to TripSplit?{' '}
            <Link href={signupHref} className="font-medium text-primary hover:underline">
              Create an account
            </Link>
          </p>
          <p className="mt-2 text-center text-sm text-muted-foreground">
            <Link href="/demo" className="font-medium text-primary hover:underline">
              Try the demo without an account
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
