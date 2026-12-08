'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateTripSettings, closeTrip, reopenTrip } from '@/app/trips/actions';
import { Card, CardHeader, CardTitle, CardContent, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { Lock, LockOpen, ShieldAlert } from 'lucide-react';

export interface SettingsViewProps {
  tripId: string;
  trip: { name: string; status: string; base_currency: string };
  isAdmin: boolean;
  currentBudgetDecimal: string;
  currentEstimateDecimal: string;
}

export default function SettingsView({ tripId, trip, isAdmin, currentBudgetDecimal, currentEstimateDecimal }: SettingsViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [name, setName] = useState(trip.name);
  const [budget, setBudget] = useState(currentBudgetDecimal);
  const [estimate, setEstimate] = useState(currentEstimateDecimal);
  const [error, setError] = useState<string | null>(null);
  const [closeOpen, setCloseOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  if (!isAdmin) {
    return (
      <Card className="py-12 text-center">
        <CardContent>
          <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-muted-foreground" aria-hidden="true" />
          <p className="text-muted-foreground">Only a trip admin can view and change trip settings.</p>
        </CardContent>
      </Card>
    );
  }

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await updateTripSettings(tripId, {
        name,
        budget: budget.trim(),
        estimatedPerPerson: estimate.trim(),
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      toast({ title: 'Settings saved', variant: 'success' });
      router.refresh();
    });
  }

  function handleClose() {
    startTransition(async () => {
      const result = await closeTrip(tripId);
      setCloseOpen(false);
      if (result.error) {
        toast({ title: 'Could not close the trip', description: result.error, variant: 'destructive' });
        return;
      }
      toast({ title: 'Trip closed', description: 'The final settlement is on the Analytics and Balances tabs.', variant: 'success' });
      router.refresh();
    });
  }

  function handleReopen() {
    startTransition(async () => {
      const result = await reopenTrip(tripId);
      if (result.error) {
        toast({ title: 'Could not reopen the trip', description: result.error, variant: 'destructive' });
        return;
      }
      toast({ title: 'Trip reopened', description: 'Members can change the route and expenses again.', variant: 'success' });
      router.refresh();
    });
  }

  const isClosed = trip.status === 'closed';

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <h2 className="text-xl font-bold text-foreground">Trip settings</h2>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">General</CardTitle>
          <CardDescription>Budgets and estimates are only for planning. They never change who owes whom.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="settings-name">Trip name</Label>
            <Input id="settings-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="settings-budget">{`Overall budget (${trip.base_currency}, optional)`}</Label>
              <Input
                id="settings-budget"
                value={budget}
                inputMode="decimal"
                onChange={(e) => setBudget(e.target.value)}
                placeholder="50000"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="settings-estimate">{`Estimate per person (${trip.base_currency}, optional)`}</Label>
              <Input
                id="settings-estimate"
                value={estimate}
                inputMode="decimal"
                onChange={(e) => setEstimate(e.target.value)}
                placeholder="15000"
              />
            </div>
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </CardContent>
        <CardFooter>
          <Button onClick={handleSave} disabled={isPending} variant="accent">
            {isPending ? 'Saving…' : 'Save changes'}
          </Button>
        </CardFooter>
      </Card>

      <Card className={isClosed ? undefined : 'border-destructive/30'}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            {isClosed ? (
              <Lock className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            ) : (
              <LockOpen className="h-4 w-4 text-destructive" aria-hidden="true" />
            )}
            Trip status
          </CardTitle>
          <CardDescription>
            {isClosed
              ? 'This trip is closed. Reopen it to let members change the route and expenses again.'
              : 'Closing the trip freezes the route and expenses and shows everyone the final settlement.'}
          </CardDescription>
        </CardHeader>
        <CardFooter>
          {!isClosed ? (
            <Dialog open={closeOpen} onOpenChange={(open) => !isPending && setCloseOpen(open)}>
              <DialogTrigger asChild>
                <Button variant="destructive">Close trip</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Close this trip?</DialogTitle>
                  <DialogDescription>
                    The final settlement is worked out from the current balances. You can reopen the trip later if needed.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCloseOpen(false)} disabled={isPending}>
                    Cancel
                  </Button>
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
