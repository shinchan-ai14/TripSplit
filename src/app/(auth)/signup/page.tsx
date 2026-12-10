'use client';

import { useState } from 'react';
import Link from 'next/link';
import { signUp } from '../actions';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { USERNAME_PATTERN } from '@/lib/profile-rules';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';

export default function SignupPage({ searchParams }: { searchParams?: { next?: string } }) {
  const next = typeof searchParams?.next === 'string' ? searchParams.next : '';
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(formData: FormData) {
    setPending(true);
    setError(null);
    setNotice(null);
    const result = await signUp(formData);
    if (result?.error) setError(result.error);
    if (result?.success) setNotice(result.success);
    setPending(false);
  }

  const loginHref = next ? `/login?next=${encodeURIComponent(next)}` : '/login';

  return (
    <div className="flex w-full justify-center">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Logo className="mb-3 lg:hidden" />
          <CardTitle>Create your account</CardTitle>
          <CardDescription>Start planning trips and splitting costs fairly.</CardDescription>
        </CardHeader>
        <CardContent>
          {notice ? (
            <p className="rounded-md bg-muted p-3 text-sm text-foreground">{notice}</p>
          ) : (
            <form action={handleSubmit} className="flex flex-col gap-4">
              <input type="hidden" name="next" value={next} />
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="displayName">Your name</Label>
                <Input id="displayName" name="displayName" type="text" required maxLength={60} autoComplete="name" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="username">User ID</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground" aria-hidden="true">
                    @
                  </span>
                  <Input
                    id="username"
                    name="username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    pattern={USERNAME_PATTERN}
                    title="3 to 30 letters, numbers, underscores (_) or full stops (.)"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="pl-7"
                    aria-describedby="username-hint"
                  />
                </div>
                <p id="username-hint" className="text-xs text-muted-foreground">
                  Friends find you with this. Letters, numbers, _ and . only.
                </p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" name="email" type="email" required maxLength={254} autoComplete="email" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="password">Password</Label>
                <PasswordInput
                  id="password"
                  name="password"
                  required
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                />
                <p className="text-xs text-muted-foreground">At least 8 characters.</p>
              </div>
              {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
              <Button type="submit" disabled={pending} className="mt-1">
                {pending ? 'Creating account…' : 'Create account'}
              </Button>
            </form>
          )}
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Already have an account?{' '}
            <Link href={loginHref} className="font-medium text-primary hover:underline">
              Log in
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
