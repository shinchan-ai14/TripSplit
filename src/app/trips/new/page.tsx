'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createTrip } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { SUPPORTED_CURRENCIES, type Currency } from '@/lib/money';
import { TRAVEL_MODES } from '@/lib/types';
import { ArrowLeft } from 'lucide-react';

const CURRENCY_SYMBOL: Record<Currency, string> = { INR: '₹', USD: '$', EUR: '€', GBP: '£' };

export default function NewTripPage() {
  const [form, setForm] = useState<{
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    baseCurrency: Currency;
    estimatedPerPerson: string;
    firstLegMode: string;
  }>({
    name: '',
    origin: '',
    destination: '',
    startDate: '',
    endDate: '',
    baseCurrency: 'INR',
    estimatedPerPerson: '',
    firstLegMode: 'train',
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.startDate && form.endDate && form.endDate < form.startDate) {
      setError('End date must be on or after the start date.');
      return;
    }
    setPending(true);
    const result = await createTrip(form);
    if (result?.error) {
      setError(result.error);
      setPending(false);
    }
  }

  return (
    <div className="px-4 py-8">
      <div className="mx-auto max-w-lg">
        <Link
          href="/dashboard"
          className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Back to dashboard
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>Create a new trip</CardTitle>
            <CardDescription>You will become the Trip Admin and get a shareable invite link.</CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Trip name</Label>
                <Input
                  id="name"
                  required
                  maxLength={100}
                  placeholder="Rajasthan Trip"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="origin">Origin</Label>
                  <Input
                    id="origin"
                    required
                    placeholder="Delhi"
                    value={form.origin}
                    onChange={(e) => setForm({ ...form, origin: e.target.value })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="destination">Destination</Label>
                  <Input
                    id="destination"
                    required
                    placeholder="Udaipur"
                    value={form.destination}
                    onChange={(e) => setForm({ ...form, destination: e.target.value })}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="startDate">Start date</Label>
                  <Input
                    id="startDate"
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => {
                      const startDate = e.target.value;
                      // Keep the end date valid when the start date moves past it.
                      setForm({ ...form, startDate, endDate: form.endDate && form.endDate < startDate ? startDate : form.endDate });
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="endDate">End date</Label>
                  <Input
                    id="endDate"
                    type="date"
                    required
                    min={form.startDate || undefined}
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>How you will travel from origin to destination</Label>
                <Select value={form.firstLegMode} onValueChange={(v) => setForm({ ...form, firstLegMode: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TRAVEL_MODES.map((m) => (
                      <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">You can add stops in between, and change modes, on the Itinerary tab.</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Base currency</Label>
                <Select
                  value={form.baseCurrency}
                  onValueChange={(v) => setForm({ ...form, baseCurrency: v as Currency })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="estimatedPerPerson">Estimated cost per person (optional)</Label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                    {CURRENCY_SYMBOL[form.baseCurrency]}
                  </span>
                  <Input
                    id="estimatedPerPerson"
                    inputMode="decimal"
                    className="pl-7"
                    placeholder="15000"
                    value={form.estimatedPerPerson}
                    onChange={(e) => setForm({ ...form, estimatedPerPerson: e.target.value })}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Roughly how much one person will spend over the whole trip. Used to track spending
                  against your plan. It never changes who owes whom.
                </p>
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </CardContent>
            <CardFooter>
              <Button type="submit" variant="accent" disabled={pending} className="w-full">
                {pending ? 'Creating…' : 'Create trip'}
              </Button>
            </CardFooter>
          </form>
        </Card>
      </div>
    </div>
  );
}
