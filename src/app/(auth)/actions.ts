'use server';

import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export async function signUp(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const displayName = String(formData.get('displayName') ?? '').trim();

  if (!email || !password || password.length < 8) {
    return { error: 'Please provide a valid email and a password of at least 8 characters.' };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: displayName || email.split('@')[0] } },
  });

  if (error) return { error: error.message };
  redirect('/dashboard');
}

export async function signIn(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');

  if (!email || !password) {
    return { error: 'Please enter your email and password.' };
  }

  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message };
  redirect('/dashboard');
}

/**
 * Signs in as the seeded demo account (see scripts/seed-demo.ts) so "Explore
 * Demo" on the landing page leads to a real, working trip instead of
 * bouncing back to an empty login form.
 */
export async function signInDemo() {
  const supabase = createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: 'aman@tripsplit.demo',
    password: 'TripSplit2026!',
  });
  if (error) {
    redirect('/login?demoUnavailable=1');
  }
  redirect('/dashboard');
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

export async function requestPasswordReset(formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  if (!email) return { error: 'Please enter your email.' };

  const supabase = createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/reset-password/confirm`,
  });
  if (error) return { error: error.message };
  return { success: 'If an account exists for that email, a reset link has been sent.' };
}

export async function updatePassword(formData: FormData) {
  const password = String(formData.get('password') ?? '');
  if (password.length < 8) return { error: 'Password must be at least 8 characters.' };

  const supabase = createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message };
  redirect('/dashboard');
}
