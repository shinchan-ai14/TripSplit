'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { markMemberLeft, reactivateMember, setMemberRole } from '@/app/trips/actions';
import { addFriendToTrip } from '@/app/friends/actions';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { dateTimeLocalToIso, formatDateTimeIST, toDateTimeLocalValue } from '@/lib/time';
import { Copy, UserMinus, UserCheck, UserPlus, Shield, ShieldOff } from 'lucide-react';

interface Member {
  id: string;
  user_id: string;
  role: string;
  status: string;
  joined_at: string;
  left_at: string | null;
  profile?: { display_name: string; username?: string | null } | null;
}

interface InvitableFriend {
  userId: string;
  displayName: string;
  username: string | null;
}

export default function MembersView({
  tripId,
  members,
  isAdmin,
  canInvite,
  isClosed,
  currentUserId,
  inviteCode,
  invitableFriends = [],
}: {
  tripId: string;
  members: Member[];
  isAdmin: boolean;
  canInvite: boolean;
  isClosed: boolean;
  currentUserId: string;
  inviteCode: string | null;
  invitableFriends?: InvitableFriend[];
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [leaveTarget, setLeaveTarget] = useState<Member | null>(null);
  const [leftAt, setLeftAt] = useState('');
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);
  // The site address is only known in the browser; reading it during render
  // gave different HTML on the server and the client.
  const [origin, setOrigin] = useState('');
  useEffect(() => setOrigin(window.location.origin), []);

  const inviteLink = inviteCode && origin ? `${origin}/join/${encodeURIComponent(inviteCode)}` : '';
  const nameOf = (m: Member) => m.profile?.display_name ?? 'Member';
  const canManage = isAdmin && !isClosed;

  async function copy(text: string, which: 'link' | 'code') {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      toast({ title: 'Could not copy', description: 'Select the text and copy it yourself.', variant: 'destructive' });
    }
  }

  function openLeave(m: Member) {
    setLeaveTarget(m);
    setLeaveError(null);
    // Default to now, but never earlier than when they joined.
    const now = new Date();
    const joined = new Date(m.joined_at);
    setLeftAt(toDateTimeLocalValue(now < joined ? joined : now));
  }

  function handleMarkLeft() {
    const target = leaveTarget;
    if (!target) return;
    const iso = dateTimeLocalToIso(leftAt);
    if (!iso) {
      setLeaveError('Pick a departure date and time.');
      return;
    }
    if (Date.parse(iso) < Date.parse(target.joined_at)) {
      setLeaveError(`The departure cannot be before they joined (${formatDateTimeIST(target.joined_at)}).`);
      return;
    }
    setLeaveError(null);
    startTransition(async () => {
      const result = await markMemberLeft(tripId, target.user_id, iso);
      if (result.error) {
        setLeaveError(result.error);
        return;
      }
      setLeaveTarget(null);
      toast({ title: `${nameOf(target)} marked as left`, description: 'They will not be included in later expenses by default.', variant: 'success' });
      router.refresh();
    });
  }

  function runAction(action: () => Promise<{ error?: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        toast({ title: 'Could not update', description: result.error, variant: 'destructive' });
        return;
      }
      toast({ title: success, variant: 'success' });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-bold text-foreground">Members</h2>

      {canInvite && inviteCode && (
        <Card>
          <CardHeader>
            <CardTitle>Invite people</CardTitle>
            <CardDescription>
              Share this link or join code. People can join at any time, even mid-trip, and are only included in expenses from when they join.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2">
              <Input readOnly value={inviteLink} aria-label="Invite link" />
              <Button variant="outline" onClick={() => copy(inviteLink, 'link')} disabled={!inviteLink}>
                <Copy className="h-4 w-4" /> {copied === 'link' ? 'Copied' : 'Copy link'}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="h-10 px-4 text-base">{inviteCode}</Badge>
              <Button variant="outline" onClick={() => copy(inviteCode, 'code')}>
                <Copy className="h-4 w-4" /> {copied === 'code' ? 'Copied' : 'Copy code'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {canInvite && (
        <Card>
          <CardHeader>
            <CardTitle>Invite friends</CardTitle>
            <CardDescription>
              Add a friend straight to this trip. Like anyone who joins mid-trip, they only share expenses from the moment they are added.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {invitableFriends.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {'No friends to add. Find friends by their user ID on your '}
                <Link href="/dashboard?friends=open" className="font-medium text-primary hover:underline">
                  dashboard
                </Link>
                .
              </p>
            ) : (
              invitableFriends.map((f) => (
                <div key={f.userId} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-2.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="text-xs">{(f.displayName.trim()[0] ?? '?').toUpperCase()}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{f.displayName}</p>
                      {f.username && <p className="truncate text-xs text-muted-foreground">@{f.username}</p>}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => runAction(() => addFriendToTrip(tripId, f.userId), `${f.displayName} was added to the trip`)}
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" /> Add to trip
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
      {isClosed && <p className="text-sm text-muted-foreground">This trip is closed, so nobody new can join and members cannot be changed.</p>}

      <Card>
        <CardHeader><CardTitle>All members</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {members.map((m) => (
            <div key={m.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0">
              <div className="flex items-center gap-3">
                <Avatar><AvatarFallback>{(nameOf(m).trim()[0] ?? '?').toUpperCase()}</AvatarFallback></Avatar>
                <div>
                  <p className="font-medium text-foreground">
                    {nameOf(m)}
                    {m.user_id === currentUserId ? ' (you)' : ''}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {m.profile?.username ? `@${m.profile.username} · ` : ''}
                    {`Joined ${formatDateTimeIST(m.joined_at)}${m.left_at ? ` · Left ${formatDateTimeIST(m.left_at)}` : ''}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={m.role === 'admin' ? 'default' : 'outline'}>{m.role}</Badge>
                <Badge variant={m.status === 'active' ? 'success' : 'muted'}>{m.status === 'active' ? 'on trip' : 'left'}</Badge>
                {canManage && (
                  <>
                    {m.status === 'active' && (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        title={m.role === 'admin' ? 'Remove admin rights' : 'Make admin'}
                        aria-label={m.role === 'admin' ? `Remove admin rights from ${nameOf(m)}` : `Make ${nameOf(m)} an admin`}
                        onClick={() =>
                          runAction(
                            () => setMemberRole(tripId, m.user_id, m.role === 'admin' ? 'member' : 'admin'),
                            m.role === 'admin' ? `${nameOf(m)} is no longer an admin` : `${nameOf(m)} is now an admin`
                          )
                        }
                      >
                        {m.role === 'admin' ? <ShieldOff className="h-4 w-4" /> : <Shield className="h-4 w-4" />}
                      </Button>
                    )}
                    {m.status === 'active' ? (
                      <Button variant="ghost" size="icon" disabled={isPending} title="Mark as left" aria-label={`Mark ${nameOf(m)} as left`} onClick={() => openLeave(m)}>
                        <UserMinus className="h-4 w-4 text-destructive" />
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isPending}
                        title="Undo: back on the trip"
                        aria-label={`Mark ${nameOf(m)} as back on the trip`}
                        onClick={() => runAction(() => reactivateMember(tripId, m.user_id), `${nameOf(m)} is back on the trip`)}
                      >
                        <UserCheck className="h-4 w-4 text-success" />
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!leaveTarget} onOpenChange={(open) => !open && !isPending && setLeaveTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark {leaveTarget ? nameOf(leaveTarget) : ''} as left</DialogTitle>
            <DialogDescription>
              They will not be included by default in expenses after this time. Their history and earlier expenses stay as they are.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="left-at">Departure date and time</Label>
            <Input
              id="left-at"
              type="datetime-local"
              min={leaveTarget ? toDateTimeLocalValue(leaveTarget.joined_at) : undefined}
              value={leftAt}
              onChange={(e) => setLeftAt(e.target.value)}
            />
            {leaveTarget && <p className="text-xs text-muted-foreground">{`Joined ${formatDateTimeIST(leaveTarget.joined_at)}`}</p>}
          </div>
          {leaveError && <p role="alert" className="text-sm text-destructive">{leaveError}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setLeaveTarget(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleMarkLeft} disabled={isPending}>
              {isPending ? 'Saving…' : 'Confirm departure'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
