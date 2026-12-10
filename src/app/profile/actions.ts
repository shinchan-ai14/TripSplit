'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { ActionError, cleanDbError, runSafely } from '@/lib/action-errors';
import { displayNameError, normalizeUpi, normalizeUsername, upiError, usernameError } from '@/lib/profile-rules';

type Result = { error?: string; success?: boolean };

const text = (value: unknown) => (typeof value === 'string' ? value : '');

async function signedIn() {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new ActionError('Your session has expired. Please log in again.');
  return { supabase, user: data.user };
}

/** Save name, user ID and UPI ID. Only the signed-in user's own row can change (RLS). */
export async function updateProfile(input: { displayName: unknown; username: unknown; upiId: unknown }): Promise<Result> {
  return runSafely(async () => {
    const { supabase, user } = await signedIn();

    const displayName = text(input.displayName).trim();
    const username = normalizeUsername(input.username);
    const upiId = normalizeUpi(input.upiId);

    const nameProblem = displayNameError(displayName);
    if (nameProblem) return { error: nameProblem };

    const { data: current } = await supabase.from('profiles').select('username').eq('id', user.id).maybeSingle();
    const hadUsername = Boolean((current as { username?: string | null } | null)?.username);
    if (username || hadUsername) {
      const usernameProblem = usernameError(username);
      if (usernameProblem) {
        return { error: hadUsername && !username ? 'You can change your user ID, but not remove it.' : usernameProblem };
      }
    }
    const upiProblem = upiError(upiId);
    if (upiProblem) return { error: upiProblem };

    const { error } = await supabase
      .from('profiles')
      .update({ display_name: displayName, username: username || null, upi_id: upiId || null })
      .eq('id', user.id);
    if (error) {
      if (error.code === '23505') return { error: 'That user ID is already taken. Try another one.' };
      if (error.code === '42703') {
        return { error: 'The database is missing an update. Run migration 0007 in Supabase, then try again.' };
      }
      return { error: cleanDbError(error.message) };
    }

    revalidatePath('/', 'layout');
    return { success: true };
  });
}

/**
 * Change the password from the profile page. Checks the current password
 * first, then saves the new one straight away: no confirmation email.
 */
export async function changePassword(input: { currentPassword: unknown; newPassword: unknown }): Promise<Result> {
  return runSafely(async () => {
    const { supabase, user } = await signedIn();
    const currentPassword = text(input.currentPassword);
    const newPassword = text(input.newPassword);

    if (!currentPassword) return { error: 'Enter your current password.' };
    if (newPassword.length < 8) return { error: 'Your new password must be at least 8 characters.' };
    if (newPassword.length > 72) return { error: 'Your new password can be at most 72 characters.' };
    if (newPassword === currentPassword) return { error: 'Your new password must be different from the current one.' };
    if (!user.email) return { error: 'This account has no email address, so its password cannot be changed here.' };

    // Re-checking the current password also refreshes the session, which
    // Supabase needs before it lets a password change through.
    const { error: checkError } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword });
    if (checkError) {
      if (checkError.message.toLowerCase().includes('rate limit')) {
        return { error: 'Too many attempts. Wait a few minutes and try again.' };
      }
      return { error: 'Your current password is incorrect.' };
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) return { error: error.message };
    return { success: true };
  });
}
