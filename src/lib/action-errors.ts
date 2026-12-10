/**
 * Turning low-level errors into messages a person can act on. Kept separate
 * from the server actions so the wording can be unit-tested.
 */

const GENERIC = 'Something went wrong. Please try again.';

/** An error whose message is safe to show to the user as-is. */
export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActionError';
  }
}

/**
 * Database errors -> readable messages. Our own database checks raise
 * "CODE: readable message" (see the SQL migrations); those keep their text.
 * Anything else is mapped to a short, non-technical message so internal
 * details (table names, constraint names) are never shown.
 */
export function cleanDbError(message: string | undefined | null): string {
  if (!message) return GENERIC;
  const own = message.match(/^[A-Z_]+: ([\s\S]+)$/);
  if (own?.[1]) {
    const text = own[1].trim();
    const sentence = text.charAt(0).toUpperCase() + text.slice(1);
    return /[.!?]$/.test(sentence) ? sentence : `${sentence}.`;
  }
  if (message.includes('duplicate key')) return 'Someone else changed this at the same time. Refresh the page and try again.';
  if (message.includes('row-level security')) return 'You do not have permission to do that.';
  if (message.includes('violates check constraint')) return 'Some of the values are not allowed. Check the form and try again.';
  if (message.includes('violates foreign key')) return 'That item no longer exists. Refresh the page and try again.';
  if (message.includes('schema cache') || /function .* does not exist/.test(message)) {
    console.error('[TripSplit database setup]', message);
    return 'The database is missing an update. Run the latest SQL migration in Supabase, then try again.';
  }
  // Unknown database error: keep the details in the server logs (Vercel > Logs).
  console.error('[TripSplit database error]', message);
  return GENERIC;
}

/** The first validation message from a Zod error. */
export function firstIssue(error: { issues: { message: string }[] }): string {
  return error.issues[0]?.message ?? 'Check the form and try again.';
}

/** Run an action body and always return { error } instead of throwing to the browser. */
export async function runSafely<T extends { error?: string }>(fn: () => Promise<T>): Promise<T | { error: string }> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ActionError) return { error: e.message };
    console.error('[TripSplit action failed]', e);
    return { error: GENERIC };
  }
}
