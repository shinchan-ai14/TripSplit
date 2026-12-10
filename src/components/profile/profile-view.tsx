'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { changePassword, updateProfile } from '@/app/profile/actions';
import { displayNameError, normalizeUpi, normalizeUsername, upiError, usernameError, USERNAME_PATTERN } from '@/lib/profile-rules';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PasswordInput } from '@/components/ui/password-input';
import { useToast } from '@/components/ui/toast';
import { AtSign, KeyRound, Lock, UserRound, Wallet } from 'lucide-react';

export default function ProfileView({
  email,
  displayName,
  username,
  upiId,
}: {
  email: string;
  displayName: string;
  username: string | null;
  upiId: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();

  const [name, setName] = useState(displayName);
  const [userId, setUserId] = useState(username ?? '');
  const [upi, setUpi] = useState(upiId ?? '');
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [savingDetails, startDetails] = useTransition();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [savingPassword, startPassword] = useTransition();

  const initial = (displayName.trim()[0] ?? '?').toUpperCase();
  const changed =
    name.trim() !== displayName || normalizeUsername(userId) !== (username ?? '') || normalizeUpi(upi) !== (upiId ?? '');

  function saveDetails() {
    const cleanName = name.trim();
    const cleanUserId = normalizeUsername(userId);
    const cleanUpi = normalizeUpi(upi);
    const problem =
      displayNameError(cleanName) ??
      (cleanUserId || username ? usernameError(cleanUserId) : null) ??
      upiError(cleanUpi);
    if (problem) {
      setDetailsError(problem);
      return;
    }
    setDetailsError(null);
    startDetails(async () => {
      const result = await updateProfile({ displayName: cleanName, username: cleanUserId, upiId: cleanUpi });
      if (result.error) {
        setDetailsError(result.error);
        return;
      }
      toast({ title: 'Profile saved', variant: 'success' });
      router.refresh();
    });
  }

  function savePassword() {
    if (newPassword.length < 8) {
      setPasswordError('Your new password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('The two new passwords do not match.');
      return;
    }
    setPasswordError(null);
    startPassword(async () => {
      const result = await changePassword({ currentPassword, newPassword });
      if (result.error) {
        setPasswordError(result.error);
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({ title: 'Password changed', description: 'Use your new password the next time you log in.', variant: 'success' });
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="bg-brand relative overflow-hidden rounded-2xl px-6 py-7 text-white shadow-lifted">
        <div className="bg-dots-light absolute inset-0" aria-hidden="true" />
        <div className="relative flex items-center gap-4">
          <Avatar className="h-16 w-16 ring-4 ring-white/20">
            <AvatarFallback className="text-2xl" aria-hidden="true">
              {initial}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-bold">{displayName || 'Your profile'}</h1>
            {username ? (
              <p className="text-white/80">@{username}</p>
            ) : (
              <Badge variant="accent" className="mt-1">
                No user ID yet
              </Badge>
            )}
          </div>
        </div>
      </section>

      {!username && (
        <p role="status" className="rounded-lg border border-accent/40 bg-accent/10 p-3 text-sm text-foreground">
          Set a user ID below so friends can find you, send you friend requests and add you to their trips.
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserRound className="h-5 w-5 text-accent" aria-hidden="true" /> Your details
          </CardTitle>
          <CardDescription>Your name, user ID and UPI ID are shown to your friends and trip-mates.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              saveDetails();
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-name">Name</Label>
              <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoComplete="name" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-username">{username ? 'User ID' : 'Set your user ID'}</Label>
              <div className="relative">
                <AtSign className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="profile-username"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  maxLength={30}
                  pattern={USERNAME_PATTERN}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  className="pl-9"
                  placeholder="e.g. harshit_k"
                  aria-describedby="profile-username-hint"
                />
              </div>
              <p id="profile-username-hint" className="text-xs text-muted-foreground">
                Unique. 3 to 30 letters, numbers, underscores (_) or full stops (.).
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-upi">UPI ID (optional)</Label>
              <div className="relative">
                <Wallet className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  id="profile-upi"
                  value={upi}
                  onChange={(e) => setUpi(e.target.value)}
                  maxLength={100}
                  autoCapitalize="none"
                  autoComplete="off"
                  spellCheck={false}
                  className="pl-9"
                  placeholder="yourname@okhdfcbank"
                  aria-describedby="profile-upi-hint"
                />
              </div>
              <p id="profile-upi-hint" className="text-xs text-muted-foreground">
                Shown on the Balances page when a trip-mate owes you money, so they can pay you directly.
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="profile-email" className="flex items-center gap-1.5">
                Email <Lock className="h-3 w-3 text-muted-foreground" aria-hidden="true" />
              </Label>
              <Input id="profile-email" value={email} readOnly className="bg-muted text-muted-foreground" aria-describedby="profile-email-hint" />
              <p id="profile-email-hint" className="text-xs text-muted-foreground">
                Only you can see this.
              </p>
            </div>

            {detailsError && (
              <p role="alert" className="text-sm text-destructive">
                {detailsError}
              </p>
            )}
            <div>
              <Button type="submit" variant="accent" disabled={savingDetails || !changed}>
                {savingDetails ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-accent" aria-hidden="true" /> Change password
          </CardTitle>
          <CardDescription>Takes effect straight away. No confirmation email is sent.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              savePassword();
            }}
          >
            {/* Hidden username field so password managers know which account this is. */}
            <input type="email" value={email} readOnly autoComplete="username" className="hidden" aria-hidden="true" tabIndex={-1} />
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="current-password">Current password</Label>
              <PasswordInput
                id="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                maxLength={72}
                autoComplete="current-password"
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="new-password">New password</Label>
                <PasswordInput
                  id="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="confirm-password">Repeat new password</Label>
                <PasswordInput
                  id="confirm-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">At least 8 characters.</p>
            {passwordError && (
              <p role="alert" className="text-sm text-destructive">
                {passwordError}
              </p>
            )}
            <div>
              <Button
                type="submit"
                variant="outline"
                disabled={savingPassword || !currentPassword || !newPassword || !confirmPassword}
              >
                {savingPassword ? 'Changing…' : 'Change password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
