/** Helpers for showing trip members by name. */

export const FORMER_MEMBER = 'Former member';

interface NamedMember {
  user_id: string;
  profile?: { display_name?: string | null } | null;
}

/** A member's display name, or a neutral fallback for someone no longer on the list. */
export function memberName(members: readonly NamedMember[], userId: string, fallback = FORMER_MEMBER): string {
  const name = members.find((m) => m.user_id === userId)?.profile?.display_name?.trim();
  return name ? name : fallback;
}

/** A lookup function bound to one member list, for use inside render code. */
export function memberNamer(members: readonly NamedMember[], fallback = FORMER_MEMBER): (userId: string) => string {
  const byId = new Map(members.map((m) => [m.user_id, m.profile?.display_name?.trim() ?? '']));
  return (userId) => byId.get(userId) || fallback;
}
