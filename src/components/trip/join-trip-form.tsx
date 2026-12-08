'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { joinTripByCode } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

export default function JoinTripForm({ className, size }: { className?: string; size?: 'default' | 'lg' }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function handleJoin() {
    setPending(true);
    setError(null);
    const result = await joinTripByCode({ code });
    if (result?.error) {
      setError(result.error);
      setPending(false);
    } else {
      router.refresh();
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size={size} className={className}>
          Join a trip
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Join a trip</DialogTitle>
          <DialogDescription>Enter the join code someone shared with you.</DialogDescription>
        </DialogHeader>
        <Input
          placeholder="e.g. RAJ-7KQ2"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          autoFocus
        />
        {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button onClick={handleJoin} disabled={pending || !code.trim()} variant="accent">
            {pending ? 'Joining…' : 'Join trip'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
