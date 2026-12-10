'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { removeFriendship, respondToFriendRequest, searchUsers, sendFriendRequest } from '@/app/friends/actions';
import type { Friendship, UserSearchResult } from '@/lib/types';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { Check, Clock, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';

type Result = { error?: string };
type Tab = 'friends' | 'requests' | 'add';

function Person({ name, username }: { name: string; username: string | null }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar className="h-9 w-9">
        <AvatarFallback className="text-xs" aria-hidden="true">
          {(name.trim()[0] ?? '?').toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-foreground">{name}</p>
        {username && <p className="truncate text-xs text-muted-foreground">@{username}</p>}
      </div>
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-dashed border-border p-4 text-center text-sm text-muted-foreground">{children}</p>;
}

/**
 * The Friends button on the dashboard. Opens a popup with three tabs:
 * your friends, friend requests (received and sent), and search by user ID.
 */
export default function FriendsPanel({
  friendships,
  myUsername,
  available,
  defaultOpen = false,
  triggerClassName,
}: {
  friendships: Friendship[];
  myUsername: string | null;
  available: boolean;
  /** Open straight away, e.g. when coming from a trip's "find friends" link. */
  defaultOpen?: boolean;
  triggerClassName?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const friends = friendships.filter((f) => f.status === 'friends');
  const incoming = friendships.filter((f) => f.status === 'incoming');
  const outgoing = friendships.filter((f) => f.status === 'outgoing');

  const [open, setOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<Tab>(incoming.length > 0 ? 'requests' : friends.length > 0 ? 'friends' : 'add');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const latestQuery = useRef('');

  // Search a moment after typing stops. Only the latest answer is shown.
  useEffect(() => {
    const q = query.trim().replace(/^@/, '');
    latestQuery.current = q;
    if (q.length < 2) {
      setResults([]);
      setSearchError(null);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const result = await searchUsers(q);
      if (latestQuery.current !== q) return;
      setSearching(false);
      setSearchError(result.error ?? null);
      setResults(result.results ?? []);
    }, 300);
    return () => clearTimeout(timer);
  }, [query, friendships]);

  function openWith(next: boolean) {
    setOpen(next);
    // Each time the popup opens, start on the tab that needs attention.
    if (next) setTab(incoming.length > 0 ? 'requests' : friends.length > 0 ? 'friends' : 'add');
  }

  function run(action: () => Promise<Result>, success: string) {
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

  function sendRequest(person: UserSearchResult) {
    startTransition(async () => {
      const result = await sendFriendRequest(person.username);
      if (result.error) {
        toast({ title: 'Could not send request', description: result.error, variant: 'destructive' });
        return;
      }
      toast({
        title: result.accepted ? `You and ${person.display_name} are now friends` : `Friend request sent to ${person.display_name}`,
        variant: 'success',
      });
      router.refresh();
    });
  }

  function removeFriend(f: Friendship) {
    if (!window.confirm(`Remove ${f.display_name} from your friends?`)) return;
    run(() => removeFriendship(f.friendship_id), `${f.display_name} removed from your friends`);
  }

  function searchAction(person: UserSearchResult) {
    switch (person.relation) {
      case 'friends':
        return <Badge variant="success">Friends</Badge>;
      case 'outgoing':
        return (
          <Badge variant="muted">
            <Clock className="mr-1 h-3 w-3" aria-hidden="true" /> Requested
          </Badge>
        );
      case 'incoming':
        return (
          <Button
            size="sm"
            variant="accent"
            disabled={isPending || !person.friendship_id}
            onClick={() =>
              person.friendship_id &&
              run(() => respondToFriendRequest(person.friendship_id, true), `You and ${person.display_name} are now friends`)
            }
          >
            <Check className="h-4 w-4" aria-hidden="true" /> Accept
          </Button>
        );
      default:
        return (
          <Button size="sm" variant="outline" disabled={isPending} onClick={() => sendRequest(person)}>
            <UserPlus className="h-4 w-4" aria-hidden="true" /> Add friend
          </Button>
        );
    }
  }

  const cleanQuery = query.trim().replace(/^@/, '');

  return (
    <Dialog open={open} onOpenChange={openWith}>
      <DialogTrigger asChild>
        <Button variant="outline" size="lg" className={triggerClassName}>
          <Users className="h-4 w-4" aria-hidden="true" /> Friends
          {incoming.length > 0 && (
            <span className="bg-sunset ml-1 rounded-full px-2 py-0.5 text-xs font-semibold text-white">
              {incoming.length}
              <span className="sr-only"> new friend requests</span>
            </span>
          )}
        </Button>
      </DialogTrigger>

      <DialogContent className="flex max-h-[85vh] max-w-xl flex-col overflow-hidden p-0">
        <DialogHeader className="mb-0 border-b border-border p-6 pb-4">
          <DialogTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-accent" aria-hidden="true" /> Friends
          </DialogTitle>
          <DialogDescription>Find friends by their user ID, then add them to any trip from its Members tab.</DialogDescription>
          <div className="pt-1">
            {myUsername ? (
              <Badge variant="outline" className="h-7 px-3 text-sm">
                Your user ID: @{myUsername}
              </Badge>
            ) : (
              <Button asChild size="sm" variant="accent">
                <Link href="/profile">Set your user ID</Link>
              </Button>
            )}
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 pt-4">
          {!available ? (
            <Empty>Friends are not set up in the database yet. Run migration 0007 in Supabase to turn them on.</Empty>
          ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="friends">{`Friends (${friends.length})`}</TabsTrigger>
                <TabsTrigger value="requests">
                  Requests
                  {incoming.length > 0 && (
                    <span className="bg-sunset ml-1.5 rounded-full px-1.5 text-xs font-semibold text-white">{incoming.length}</span>
                  )}
                </TabsTrigger>
                <TabsTrigger value="add">
                  <UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Add
                </TabsTrigger>
              </TabsList>

              <TabsContent value="friends" className="flex flex-col gap-2">
                {friends.length === 0 ? (
                  <Empty>
                    {'No friends yet. '}
                    <button type="button" className="font-medium text-primary hover:underline" onClick={() => setTab('add')}>
                      Search for someone&apos;s user ID
                    </button>
                    {' to send them a request.'}
                  </Empty>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {friends.map((f) => (
                      <li key={f.friendship_id} className="flex items-center justify-between gap-2 rounded-md border border-border p-2.5">
                        <Person name={f.display_name} username={f.username} />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8"
                          disabled={isPending}
                          title="Remove friend"
                          aria-label={`Remove ${f.display_name} from your friends`}
                          onClick={() => removeFriend(f)}
                        >
                          <UserMinus className="h-4 w-4 text-destructive" aria-hidden="true" />
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </TabsContent>

              <TabsContent value="requests" className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold text-foreground">{`Received (${incoming.length})`}</h3>
                  {incoming.length === 0 ? (
                    <Empty>No new friend requests.</Empty>
                  ) : (
                    incoming.map((f) => (
                      <div key={f.friendship_id} className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-accent/10 p-2.5">
                        <Person name={f.display_name} username={f.username} />
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            variant="accent"
                            disabled={isPending}
                            onClick={() => run(() => respondToFriendRequest(f.friendship_id, true), `You and ${f.display_name} are now friends`)}
                          >
                            <Check className="h-4 w-4" aria-hidden="true" /> Accept
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            aria-label={`Decline the request from ${f.display_name}`}
                            onClick={() => run(() => respondToFriendRequest(f.friendship_id, false), 'Request declined')}
                          >
                            <X className="h-4 w-4" aria-hidden="true" /> Decline
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex flex-col gap-2">
                  <h3 className="text-sm font-semibold text-foreground">{`Sent (${outgoing.length})`}</h3>
                  {outgoing.length === 0 ? (
                    <Empty>You have no requests waiting for an answer.</Empty>
                  ) : (
                    outgoing.map((f) => (
                      <div key={f.friendship_id} className="flex items-center justify-between gap-2 rounded-md border border-dashed border-border p-2.5">
                        <Person name={f.display_name} username={f.username} />
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          aria-label={`Cancel the request to ${f.display_name}`}
                          onClick={() => run(() => removeFriendship(f.friendship_id), 'Request cancelled')}
                        >
                          Cancel
                        </Button>
                      </div>
                    ))
                  )}
                </div>
              </TabsContent>

              <TabsContent value="add" className="flex flex-col gap-3">
                <Label htmlFor="friend-search">Search by user ID</Label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    id="friend-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="e.g. riya_s"
                    maxLength={31}
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    className="pl-9"
                  />
                </div>
                <div aria-live="polite" className="flex flex-col gap-2">
                  {cleanQuery.length < 2 && <p className="text-xs text-muted-foreground">Type at least 2 characters.</p>}
                  {searching && <p className="text-sm text-muted-foreground">Searching…</p>}
                  {searchError && <p className="text-sm text-destructive">{searchError}</p>}
                  {!searching && !searchError && cleanQuery.length >= 2 && results.length === 0 && (
                    <Empty>Nobody has a user ID starting with that.</Empty>
                  )}
                  {results.map((person) => (
                    <div key={person.user_id} className="flex items-center justify-between gap-3 rounded-md border border-border p-2.5">
                      <Person name={person.display_name} username={person.username} />
                      {searchAction(person)}
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
