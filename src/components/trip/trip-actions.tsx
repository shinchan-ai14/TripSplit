'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { leaveTrip, endTripEarly } from '@/app/trips/actions';
import { todayInIndia } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { DoorOpen, Flag } from 'lucide-react';

type Mode = 'leave' | 'end';

/**
 * Trip-level actions shown under the trip header:
 *  - Leave trip: any active member, mid-trip.
 *  - End trip early: admin only, closes the trip before its end date.
 */
export default function TripActions({
  tripId,
  isAdmin,
  isActiveMember,
  tripStatus,
  endDate,
}: {
  tripId: string;
  isAdmin: boolean;
  isActiveMember: boolean;
  tripStatus: string;
  endDate: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (!isActiveMember) {
    return (
      <p className="text-xs text-muted-foreground">
        You have left this trip. You can still view it, but you are not part of new expenses.
      </p>
    );
  }
  if (tripStatus === 'closed') return null;

  const today = todayInIndia();
  const endsInFuture = today < endDate;

  function openDialog(next: Mode) {
    setError(null);
    setMode(next);
  }

  function handleConfirm() {
    const current = mode;
    if (!current) return;
    setError(null);
    startTransition(async () => {
      const result = current === 'leave' ? await leaveTrip(tripId) : await endTripEarly(tripId);
      if (result.error) {
        setError(result.error);
        return;
      }
      setMode(null);
      if (current === 'leave') router.push('/dashboard');
      router.refresh();
    });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => openDialog('leave')}>
          <DoorOpen className="h-4 w-4" /> Leave trip
        </Button>
        {isAdmin && (
          <Button variant="destructive" size="sm" onClick={() => openDialog('end')}>
            <Flag className="h-4 w-4" /> {endsInFuture ? 'End trip early' : 'End trip'}
          </Button>
        )}
      </div>

      <Dialog open={mode !== null} onOpenChange={(open) => !open && !isPending && setMode(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{mode === 'leave' ? 'Leave this trip?' : endsInFuture ? 'End the trip early?' : 'End the trip?'}</DialogTitle>
            <DialogDescription>
              {mode === 'leave'
                ? 'From now on you will not be included in new expenses. Expenses you were already part of stay on your balance, so settle up with the group as usual. You can still view the trip, and you can rejoin later with the join code.'
                : endsInFuture
                  ? 'This closes the trip today, before its planned end date, and moves the end date to today. Everyone will see the final analytics and settlement plan. You can reopen the trip later from Settings.'
                  : 'This closes the trip. Everyone will see the final analytics and settlement plan. You can reopen the trip later from Settings.'}
            </DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setMode(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleConfirm} disabled={isPending}>
              {isPending ? 'Working…' : mode === 'leave' ? 'Leave trip' : 'End trip now'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
