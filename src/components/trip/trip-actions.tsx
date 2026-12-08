'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { leaveTrip, endTripEarly } from '@/app/trips/actions';
import { todayIST } from '@/lib/time';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DoorOpen, Flag } from 'lucide-react';

type Mode = 'leave' | 'end';

const LEAVE_TEXT =
  'From now on you will not be included in new expenses. Expenses you were already part of stay on your balance, so settle up with the group as usual. You can still view the trip, and you can rejoin later with the join code.';
const END_EARLY_TEXT =
  'This closes the trip today, before its planned end date, and moves the end date to today. Everyone will see the final analytics and settlement plan. You can reopen the trip later from Settings.';
const END_TEXT = 'This closes the trip. Everyone will see the final analytics and settlement plan. You can reopen the trip later from Settings.';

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

  const today = todayIST();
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
          <DoorOpen className="h-4 w-4" aria-hidden="true" /> Leave trip
        </Button>
        {isAdmin && (
          <Button variant="destructive" size="sm" onClick={() => openDialog('end')}>
            <Flag className="h-4 w-4" aria-hidden="true" /> {endsInFuture ? 'End trip early' : 'End trip'}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={mode !== null}
        onOpenChange={(open) => !open && setMode(null)}
        title={mode === 'leave' ? 'Leave this trip?' : endsInFuture ? 'End the trip early?' : 'End the trip?'}
        description={mode === 'leave' ? LEAVE_TEXT : endsInFuture ? END_EARLY_TEXT : END_TEXT}
        confirmLabel={mode === 'leave' ? 'Leave trip' : 'End trip now'}
        pendingLabel="Working…"
        pending={isPending}
        onConfirm={handleConfirm}
        error={error}
      />
    </>
  );
}
