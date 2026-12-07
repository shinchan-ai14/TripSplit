'use client';

import { useState } from 'react';
import Link from 'next/link';
import { createTrip } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, CardFooter } from '@/components/ui/card';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { SUPPORTED_CURRENCIES } from '@/lib/money';

export default function NewTripPage() {
  const [form, setForm] = useState({
    name: '',
    origin: '',
    destination: '',
    startDate: '',
    endDate: '',
    baseCurrency: 'INR' as const,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const result = await createTrip(form);
    if (result?.error) {
      setError(result.error);
      setPending(false);
    }
  }

  return (
    <div className="min-h-screen bg-muted px-4 py-10">
      <div className="mx-auto max-w-lg">
        <Link href="/dashboard" className="mb-4 inline-block text-sm text-muted-foreground hover:text-foreground">
          ← Back to dashboard
        </Link>
        <Card>
          <CardHeader>
            <CardTitle>Create a new trip</CardTitle>
            <CardDescription>You'll become the Trip Admin and get a shareable invite link.</CardDescription>
          </CardHeader>
          <form onSubmit={handleSubmit}>
            <CardContent className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Trip name</Label>
                <Input
                  id="name"
                  required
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
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="endDate">End date</Label>
                  <Input
                    id="endDate"
                    type="date"
                    required
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label>Base currency</Label>
                <Select value={form.baseCurrency} onValueChange={(v) => setForm({ ...form, baseCurrency: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SUPPORTED_CURRENCIES.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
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
