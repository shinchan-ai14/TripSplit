'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateTripSettings, closeTrip, reopenTrip } from '@/app/trips/actions';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';

export default function SettingsView({ tripId, trip, isAdmin, currentBudgetDecimal, currentEstimateDecimal }: any) {
  const [name, setName] = useState(trip.name);
  const [budget, setBudget] = useState(currentBudgetDecimal);
  const [estimate, setEstimate] = useState(currentEstimateDecimal ?? '');
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const router = useRouter();

  if (!isAdmin) {
    return (
      <Card className="py-12 text-center">
        <CardContent>
          <p className="text-muted-foreground">Only the trip admin can view and change trip settings.</p>
        </CardContent>
      </Card>
    );
  }

  function handleSave() {
    startTransition(async () => {
      const result = await updateTripSettings(tripId, {
        name,
        budget: String(budget ?? '').trim(),
        estimatedPerPerson: String(estimate ?? '').trim(),
      });
      if (result.error) {
        setMessage(result.error);
        return;
      }
      setMessage('Saved.');
      router.refresh();
    });
  }

  function handleClose() {
    startTransition(async () => {
      const result = await closeTrip(tripId);
      if (result.error) {
        setMessage(result.error);
        setCloseOpen(false);
        return;
      }
      setCloseOpen(false);
      setMessage('The trip is closed. The final settlement is on the Analytics and Balances tabs.');
      router.refresh();
    });
  }

  function handleReopen() {
    startTransition(async () => {
      const result = await reopenTrip(tripId);
      setMessage(result.error ?? 'The trip is open again. Members can change the route and expenses.');
      router.refresh();
    });
  }

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-bold text-foreground">Trip settings</h1>

      <Card>
        <CardHeader><CardTitle>General</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div>
            <Label>Trip name</Label>
            <Input value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <Label>Overall trip budget ({trip.base_currency}, optional)</Label>
            <Input value={budget} inputMode="decimal" onChange={(e) => setBudget(e.target.value)} placeholder="e.g. 50000" />
          </div>
          <div>
            <Label>Estimated cost per person ({trip.base_currency}, optional)</Label>
            <Input
              value={estimate}
              onChange={(e) => setEstimate(e.target.value)}
              placeholder="e.g. 15000"
              inputMode="decimal"
            />
          </div>
          {message && <p className="text-sm text-muted-foreground">{message}</p>}
        </CardContent>
        <CardFooter>
          <Button onClick={handleSave} disabled={isPending} variant="accent">
            {isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Trip status</CardTitle>
          <CardDescription>
            Closing the trip generates the final analytics and settlement plan for everyone to see.
          </CardDescription>
        </CardHeader>
        <CardFooter>
          {trip.status !== 'closed' ? (
            <Dialog open={closeOpen} onOpenChange={setCloseOpen}>
              <DialogTrigger asChild>
                <Button variant="destructive">Close trip</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Close this trip?</DialogTitle>
                  <DialogDescription>
                    This generates the final settlement from current balances. You can reopen the trip later if needed.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="destructive" onClick={handleClose} disabled={isPending}>
                    {isPending ? 'Closing…' : 'Yes, close the trip'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          ) : (
            <Button variant="outline" onClick={handleReopen} disabled={isPending}>
              {isPending ? 'Reopening…' : 'Reopen trip'}
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}
