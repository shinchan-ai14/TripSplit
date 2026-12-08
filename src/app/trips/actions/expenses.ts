'use server';

/** Adding, editing and deleting expenses. All shares are worked out on the server. */

import { isUuid, expenseInputSchema } from '@/lib/validations';
import { formatMoney } from '@/lib/money';
import { cleanDbError, firstIssue } from '@/lib/action-errors';
import { resolveExpense, type ResolvedExpense, type TripMemberWindow } from '@/lib/trip-rules';
import { type ActionResult, guard, loadTrip, logActivity, refreshTrip, type TripContext } from './context';

/** Load the trip's members and run the shared expense rules (src/lib/trip-rules.ts). */
async function buildExpense(ctx: TripContext, input: unknown): Promise<ResolvedExpense | { error: string }> {
  const parsed = expenseInputSchema.safeParse(input);
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const { data: memberRows } = await ctx.supabase
    .from('trip_members')
    .select('user_id, joined_at, left_at, profile:profiles(display_name)')
    .eq('trip_id', ctx.trip.id);

  type Row = {
    user_id: string;
    joined_at: string;
    left_at: string | null;
    profile: { display_name: string } | { display_name: string }[] | null;
  };
  const members: TripMemberWindow[] = ((memberRows ?? []) as Row[]).map((m) => {
    const profile = Array.isArray(m.profile) ? m.profile[0] : m.profile;
    return { user_id: m.user_id, joined_at: m.joined_at, left_at: m.left_at, name: profile?.display_name ?? '' };
  });

  return resolveExpense(parsed.data, {
    trip: ctx.trip,
    currency: ctx.trip.base_currency,
    members,
    callerIsAdmin: ctx.isAdmin,
  });
}

export async function createExpense(tripId: string, input: unknown): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    const built = await buildExpense(ctx, input);
    if ('error' in built) return { error: built.error };

    const { data: expense, error } = await ctx.supabase
      .from('expenses')
      .insert({ ...built.row, trip_id: ctx.trip.id, currency: ctx.trip.base_currency, created_by: ctx.userId })
      .select('id')
      .single();
    if (error || !expense) return { error: cleanDbError(error?.message) };

    const { error: splitError } = await ctx.supabase
      .from('expense_splits')
      .insert(built.splits.map((s) => ({ ...s, expense_id: expense.id })));
    if (splitError) {
      await ctx.supabase.from('expenses').delete().eq('id', expense.id);
      return { error: cleanDbError(splitError.message) };
    }

    await logActivity(
      ctx,
      'expense_added',
      `${built.row.title} (${formatMoney(built.row.amount_minor_units, ctx.trip.base_currency)}) was added`
    );
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

/**
 * Edit an expense. expectedVersion is the version the editor started from;
 * if someone else saved a change in the meantime, the edit is refused
 * instead of silently overwriting theirs.
 */
export async function updateExpense(
  tripId: string,
  expenseId: string,
  expectedVersion: number,
  input: unknown
): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (!isUuid(expenseId)) return { error: 'Expense not found.' };
    if (!Number.isInteger(expectedVersion)) return { error: 'Refresh the page and try again.' };

    const { data: existing } = await ctx.supabase
      .from('expenses')
      .select('id, created_by, version')
      .eq('id', expenseId)
      .eq('trip_id', ctx.trip.id)
      .maybeSingle();
    if (!existing) return { error: 'That expense no longer exists. Refresh the page.' };
    if (existing.created_by !== ctx.userId && !ctx.isAdmin) {
      return { error: 'Only the person who added this expense, or an admin, can edit it.' };
    }
    if (existing.version !== expectedVersion) {
      return { error: 'Someone else changed this expense while you were editing it. Close the form to see the latest version.' };
    }

    const built = await buildExpense(ctx, input);
    if ('error' in built) return { error: built.error };

    const { error } = await ctx.supabase.rpc('update_expense_atomic', {
      p_expense_id: expenseId,
      p_expected_version: expectedVersion,
      p_title: built.row.title,
      p_amount: built.row.amount_minor_units,
      p_category: built.row.category,
      p_expense_at: built.row.expense_at,
      p_paid_by: built.row.paid_by,
      p_split_type: built.row.split_type,
      p_description: built.row.description,
      p_is_fixed_cost: built.row.is_fixed_cost,
      p_splits: built.splits,
    });
    if (error) return { error: cleanDbError(error.message) };

    await logActivity(ctx, 'expense_updated', `${built.row.title} was edited`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}

export async function deleteExpense(tripId: string, expenseId: string): Promise<ActionResult> {
  return guard(async () => {
    const ctx = await loadTrip(tripId, { open: true });
    if (!isUuid(expenseId)) return { error: 'Expense not found.' };
    const { data: expense } = await ctx.supabase
      .from('expenses')
      .select('created_by, title')
      .eq('id', expenseId)
      .eq('trip_id', ctx.trip.id)
      .maybeSingle();
    if (!expense) return { error: 'That expense no longer exists. Refresh the page.' };
    if (!ctx.isAdmin && expense.created_by !== ctx.userId) {
      return { error: 'Only the person who added this expense, or an admin, can delete it.' };
    }
    const { error } = await ctx.supabase.from('expenses').delete().eq('id', expenseId).eq('trip_id', ctx.trip.id);
    if (error) return { error: cleanDbError(error.message) };
    await logActivity(ctx, 'expense_deleted', `${expense.title} was deleted`);
    refreshTrip(ctx.trip.id);
    return { success: true };
  });
}
