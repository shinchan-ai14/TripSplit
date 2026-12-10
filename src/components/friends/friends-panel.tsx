'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { removeFriendship, respondToFriendRequest, searchUsers, sendFriendRequest } from '@/app/friends/actions';
import type { Friendship, UserSearchResult } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { Check, Clock, Search, UserMinus, UserPlus, Users, X } from 'lucide-react';

type Result = { error?: string };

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

export default function FriendsPanel({
  friendships,
  myUsername,
  available,
}: {
  friendships: Friendship[];
  myUsername: string | null;
  available: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const latestQuery = useRef('');

  const friends = friendships.filter((f) => f.status === 'friends');
  const incoming = friendships.filter((f) => f.status === 'incoming');
  const outgoing = friendships.filter((f) => f.status === 'outgoing');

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

  return (
    <section id="friends" aria-labelledby="friends-title" className="scroll-mt-20">
      <Card>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 space-y-0">
          <div className="flex flex-col gap-1.5">
            <CardTitle id="friends-title" className="flex items-center gap-2">
              <Users className="h-5 w-5 text-accent" aria-hidden="true" /> Friends
            </CardTitle>
            <CardDescription>Find friends by their user ID, then add them to any trip from its Members tab.</CardDescription>
          </div>
          {myUsername ? (
            <Badge variant="outline" className="h-8 px-3 text-sm">
              Your user ID: @{myUsername}
            </Badge>
          ) : (
            <Button asChild size="sm" variant="accent">
              <Link href="/profile">Set your user ID</Link>
            </Button>
          )}
        </CardHeader>

        <CardContent>
          {!available ? (
            <p className="text-sm text-muted-foreground">
              Friends are not set up in the database yet. Run migration 0007 in Supabase to turn them on.
            </p>
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="flex flex-col gap-3">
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
                  {searching && <p className="text-sm text-muted-foreground">Searching…</p>}
                  {searchError && <p className="text-sm text-destructive">{searchError}</p>}
                  {!searching && !searchError && query.trim().replace(/^@/, '').length >= 2 && results.length === 0 && (
                    <p className="text-sm text-muted-foreground">Nobody has a user ID starting with that.</p>
                  )}
                  {results.map((person) => (
                    <div key={person.user_id} className="flex items-center justify-between gap-3 rounded-md border border-border p-2.5">
                      <Person name={person.display_name} username={person.username} />
                      {searchAction(person)}
                    </div>
                  ))}
                </div>

                {incoming.length > 0 && (
                  <div className="mt-2 flex flex-col gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{`Friend requests (${incoming.length})`}</h3>
                    {incoming.map((f) => (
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
                    ))}
                  </div>
                )}

                {outgoing.length > 0 && (
                  <div className="mt-2 flex flex-col gap-2">
                    <h3 className="text-sm font-semibold text-foreground">{`Sent requests (${outgoing.length})`}</h3>
                    {outgoing.map((f) => (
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
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-3">
                <h3 className="text-sm font-semibold text-foreground">{`Your friends (${friends.length})`}</h3>
                {friends.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
                    No friends yet. Search for someone&apos;s user ID to send them a request.
                  </p>
                ) : (
                  <ul className="flex max-h-80 flex-col gap-2 overflow-y-auto pr-1">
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
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
