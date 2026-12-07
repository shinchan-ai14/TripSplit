'use client';

import { useState, useTransition } from 'react';
import { markMemberLeft, reactivateMember, setMemberRole } from '@/app/trips/actions';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Copy, UserMinus, UserCheck, Shield } from 'lucide-react';

export default function MembersView({ tripId, trip, members, isAdmin, invite }: any) {
  const [isPending, startTransition] = useTransition();
  const [leaveTarget, setLeaveTarget] = useState<any>(null);
  const [leftAt, setLeftAt] = useState(new Date().toISOString().slice(0, 16));
  const [copied, setCopied] = useState<'link' | 'code' | null>(null);

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const inviteLink = invite ? `${appUrl}/join/${invite.code}` : '';

  function copy(text: string, which: 'link' | 'code') {
    navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 1500);
  }

  async function handleMarkLeft() {
    startTransition(async () => {
      await markMemberLeft(tripId, leaveTarget.user_id, new Date(leftAt).toISOString());
      setLeaveTarget(null);
      window.location.reload();
    });
  }

  async function handleReactivate(userId: string) {
    startTransition(async () => {
      await reactivateMember(tripId, userId);
      window.location.reload();
    });
  }

  async function handleRoleToggle(userId: string, currentRole: string) {
    startTransition(async () => {
      await setMemberRole(tripId, userId, currentRole === 'admin' ? 'member' : 'admin');
      window.location.reload();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-foreground">Members</h1>

      {invite && (
        <Card>
          <CardHeader>
            <CardTitle>Invite people</CardTitle>
            <CardDescription>Share this link or join code — they can join anytime, even mid-trip.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex flex-1 items-center gap-2">
              <Input readOnly value={inviteLink} />
              <Button variant="outline" onClick={() => copy(inviteLink, 'link')}>
                <Copy className="h-4 w-4" /> {copied === 'link' ? 'Copied!' : 'Copy link'}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="h-10 px-4 text-base">{invite.code}</Badge>
              <Button variant="outline" onClick={() => copy(invite.code, 'code')}>
                <Copy className="h-4 w-4" /> {copied === 'code' ? 'Copied!' : 'Copy code'}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>All members</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {members.map((m: any) => (
            <div key={m.id} className="flex items-center justify-between border-b border-border pb-3 last:border-0">
              <div className="flex items-center gap-3">
                <Avatar><AvatarFallback>{(m.profile?.display_name ?? '?')[0].toUpperCase()}</AvatarFallback></Avatar>
                <div>
                  <p className="font-medium text-foreground">{m.profile?.display_name}</p>
                  <p className="text-xs text-muted-foreground">
                    Joined {new Date(m.joined_at).toLocaleString()}
                    {m.left_at && ` · Left ${new Date(m.left_at).toLocaleString()}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={m.role === 'admin' ? 'default' : 'outline'}>{m.role}</Badge>
                <Badge variant={m.status === 'active' ? 'success' : 'muted'}>{m.status}</Badge>
                {isAdmin && (
                  <>
                    <Button variant="ghost" size="icon" title="Toggle admin" onClick={() => handleRoleToggle(m.user_id, m.role)}>
                      <Shield className="h-4 w-4" />
                    </Button>
                    {m.status === 'active' ? (
                      <Button variant="ghost" size="icon" title="Mark as left" onClick={() => setLeaveTarget(m)}>
                        <UserMinus className="h-4 w-4 text-destructive" />
                      </Button>
                    ) : (
                      <Button variant="ghost" size="icon" title="Reactivate" onClick={() => handleReactivate(m.user_id)}>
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

      <Dialog open={!!leaveTarget} onOpenChange={(o) => !o && setLeaveTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Mark {leaveTarget?.profile?.display_name} as left</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            They will not be automatically included in expenses dated after this time. This is recorded as history, not deleted.
          </p>
          <div className="mt-3">
            <Label>Departure date & time</Label>
            <Input type="datetime-local" value={leftAt} onChange={(e) => setLeftAt(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="destructive" onClick={handleMarkLeft} disabled={isPending}>
              {isPending ? 'Saving…' : 'Confirm departure'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
