'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { safeRedirectPath } from '@/lib/utils';
import { normalizeUsername, usernameError } from '@/lib/profile-rules';

type AuthResult = { error?: string; success?: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The site's own address, for links in confirmation and reset emails. */
function siteOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured && /^https?:\/\//.test(configured)) return configured.replace(/\/+$/, '');
  const h = headers();
  const host = h.get('x-forwarded-host') ?? h.get('host');
  const proto = h.get('x-forwarded-proto') ?? 'https';
  return host ? `${proto}://${host}` : 'http://localhost:3000';
}

function readForm(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === 'string' ? value : '';
}

export async function signUp(formData: FormData): Promise<AuthResult> {
  const email = readForm(formData, 'email').trim().toLowerCase();
  const password = readForm(formData, 'password');
  const displayName = readForm(formData, 'displayName').trim();
  const username = normalizeUsername(readForm(formData, 'username'));
  const next = safeRedirectPath(readForm(formData, 'next'));

  if (!displayName) return { error: 'Enter your name.' };
  if (displayName.length > 60) return { error: 'Your name can be at most 60 characters.' };
  const badUsername = usernameError(username);
  if (badUsername) return { error: badUsername };
  if (!EMAIL_RE.test(email)) return { error: 'Enter a valid email address.' };
  if (password.length < 8) return { error: 'Your password must be at least 8 characters.' };
  if (password.length > 72) return { error: 'Your password can be at most 72 characters.' };

  const supabase = createClient();
  const { data: available, error: availabilityError } = await supabase.rpc('is_username_available', {
    p_username: username,
  });
  if (availabilityError) {
    console.error('[TripSplit sign-up]', availabilityError.message);
    return { error: 'Sign-up is being updated. Please try again in a few minutes.' };
  }
  if (available !== true) return { error: 'That user ID is already taken. Try another one.' };

  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName, username },
      emailRedirectTo: `${siteOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) return { error: error.message };

  // When email confirmation is switched on, there is no session yet.
  if (!data.session) {
    return { success: 'Account created. Check your email for a confirmation link, then log in.' };
  }
  redirect(next);
}

export async function signIn(formData: FormData): Promise<AuthResult> {
  const email = readForm(formData, 'email').trim().toLowerCase();
  const password = readForm(formData, 'password');
  const next = safeRedirectPath(readForm(formData, 'next'));

  if (!email || !password) return { error: 'Enter your email and password.' };

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    const message = error.message.toLowerCase();
    if (message.includes('invalid login credentials')) return { error: 'Incorrect email or password.' };
    if (message.includes('email not confirmed')) {
      return { error: 'Confirm your email first. Open the link we sent you, then log in.' };
    }
    return { error: error.message };
  }
  redirect(next);
}

export async function signOut() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect('/');
}

/** Logs out and goes straight to the login page, so a different account can sign in. */
export async function switchAccount() {
  const supabase = createClient();
  await supabase.auth.signOut();
  redirect('/login');
}

export async function requestPasswordReset(formData: FormData): Promise<AuthResult> {
  const email = readForm(formData, 'email').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { error: 'Enter a valid email address.' };

  const supabase = createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    // The link goes through /auth/callback, which turns the one-time code in
    // the email into a session before showing the new-password form.
    redirectTo: `${siteOrigin()}/auth/callback?next=${encodeURIComponent('/reset-password/confirm')}`,
  });
  if (error && error.message.toLowerCase().includes('rate limit')) {
    return { error: 'Too many emails were sent recently. Wait a few minutes and try again.' };
  }
  // Same answer whether or not the account exists, so emails cannot be probed.
  return { success: 'If an account exists for that email, a reset link is on its way.' };
}

export async function updatePassword(formData: FormData): Promise<AuthResult> {
  const password = readForm(formData, 'password');
  if (password.length < 8) return { error: 'Your password must be at least 8 characters.' };
  if (password.length > 72) return { error: 'Your password can be at most 72 characters.' };

  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return { error: 'This reset link has expired. Request a new one from the login page.' };

  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect('/dashboard');
}
