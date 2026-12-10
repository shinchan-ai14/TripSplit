'use client';

import { useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { recordSettlementPayment } from '@/app/trips/actions';
import { formatMoney, minorUnitsToDecimal } from '@/lib/money';
import { formatDateIST, todayIST } from '@/lib/time';
import { upiPayLink } from '@/lib/profile-rules';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { ArrowRight, CheckCircle2, Copy, Smartphone, Wallet } from 'lucide-react';

interface Member { user_id: string; profile?: { display_name: string; upi_id?: string | null } | null }
// Values are strings at runtime (see toPlainJSON); bigint is listed so the
// server-side types are accepted as-is.
interface Balance { userId: string; paid: string | number | bigint; consumed: string | number | bigint; netBalance: string | number | bigint }
interface Transfer { from: string; to: string; amount: string | number | bigint }
interface Payment { id: string; from_user_id: string; to_user_id: string; amount_minor_units: number | string; note: string | null; paid_at: string }

export default function BalancesView({
  tripId,
  tripName = 'TripSplit',
  currency,
  tripStartDate,
  members,
  balances,
  settlement,
  payments,
  currentUserId,
  isAdmin,
}: {
  tripId: string;
  tripName?: string;
  currency: string;
  tripStartDate: string;
  members: Member[];
  balances: Record<string, Balance>;
  settlement: Transfer[];
  payments: Payment[];
  currentUserId: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.profile?.display_name ?? 'Former member';
  const [isPending, startTransition] = useTransition();
  const [target, setTarget] = useState<Transfer | null>(null);
  const [amount, setAmount] = useState('');
  const [paidOn, setPaidOn] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const canRecord = (t: Transfer) => isAdmin || t.from === currentUserId || t.to === currentUserId;
  const upiOf = (id: string) => members.find((m) => m.user_id === id)?.profile?.upi_id ?? null;

  async function copyUpi(upi: string) {
    try {
      await navigator.clipboard.writeText(upi);
      toast({ title: 'UPI ID copied', description: upi, variant: 'success' });
    } catch {
      toast({ title: 'Could not copy', description: 'Select the UPI ID and copy it yourself.', variant: 'destructive' });
    }
  }

  function openRecord(t: Transfer) {
    setTarget(t);
    // Amounts arrive in minor units (paise); the form works in rupees.
    // Fixed: this used to be sent as-is, which recorded 100 times the amount.
    setAmount(minorUnitsToDecimal(t.amount));
    setPaidOn(todayIST());
    setNote('');
    setError(null);
  }

  function handleRecord() {
    const t = target;
    if (!t) return;
    setError(null);
    startTransition(async () => {
      const result = await recordSettlementPayment(tripId, {
        fromUserId: t.from,
        toUserId: t.to,
        amount: amount.trim(),
        paidOn,
        note: note.trim(),
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setTarget(null);
      toast({ title: 'Payment recorded', description: 'The remaining settlement has been updated.', variant: 'success' });
      router.refresh();
    });
  }

  const sortedPayments = [...payments].sort((a, b) => Date.parse(b.paid_at) - Date.parse(a.paid_at));

  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-bold text-foreground">Balances</h2>

      <Card>
        <CardHeader>
          <CardTitle>Running balance per person</CardTitle>
          <CardDescription>
            Paid minus their share of expenses, after recorded payments. Owed means they should receive money; owes means they should pay.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {Object.values(balances).length === 0 && <p className="text-sm text-muted-foreground">No balances yet.</p>}
          {Object.values(balances).map((b) => {
            const net = BigInt(b.netBalance);
            return (
              <div key={b.userId} className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 last:border-0">
                <div>
                  <p className="font-medium text-foreground">{nameOf(b.userId)}</p>
                  <p className="text-xs text-muted-foreground">
                    {`Paid ${formatMoney(b.paid, currency)} · Share of expenses ${formatMoney(b.consumed, currency)}`}
                  </p>
                </div>
                <Badge variant={net > BigInt(0) ? 'success' : net < BigInt(0) ? 'destructive' : 'muted'}>
                  {net > BigInt(0)
                    ? `Owed ${formatMoney(net, currency)}`
                    : net < BigInt(0)
                      ? `Owes ${formatMoney(-net, currency)}`
                      : 'Settled'}
                </Badge>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Suggested settlement</CardTitle>
          <CardDescription>The fewest payments that settle everyone up right now.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {settlement.length === 0 && <p className="text-sm text-muted-foreground">Everyone is settled up. Nothing outstanding.</p>}
          {settlement.map((t) => {
            const upi = upiOf(t.to);
            const payLink =
              upi && t.from === currentUserId
                ? upiPayLink({ upiId: upi, payeeName: nameOf(t.to), amountMinor: t.amount, currency, note: tripName })
                : null;
            return (
              <div key={`${t.from}-${t.to}`} className="flex flex-col gap-2 rounded-md border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{nameOf(t.from)}</span>
                    <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{nameOf(t.to)}</span>
                    <span className="ml-2 font-semibold text-accent">{formatMoney(t.amount, currency)}</span>
                  </div>
                  {canRecord(t) && (
                    <Button size="sm" variant="outline" onClick={() => openRecord(t)}>
                      <CheckCircle2 className="h-4 w-4" /> Mark as paid
                    </Button>
                  )}
                </div>
                {upi ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm">
                    <Wallet className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                    <span className="text-muted-foreground">{`${nameOf(t.to)}'s UPI ID:`}</span>
                    <span className="font-medium text-foreground">{upi}</span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      onClick={() => copyUpi(upi)}
                      aria-label={`Copy ${nameOf(t.to)}'s UPI ID`}
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
                    </Button>
                    {payLink && (
                      <Button asChild size="sm" variant="accent" className="h-7 px-3">
                        <a href={payLink}>
                          <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> Pay with UPI app
                        </a>
                      </Button>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t.to === currentUserId ? (
                      <>
                        {'You have not added a UPI ID. '}
                        <Link href="/profile" className="font-medium text-primary hover:underline">
                          Add it to your profile
                        </Link>
                        {' so others can pay you directly.'}
                      </>
                    ) : (
                      `${nameOf(t.to)} has not added a UPI ID yet.`
                    )}
                  </p>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Completed payments</CardTitle></CardHeader>
        <CardContent className="flex flex-col gap-2">
          {sortedPayments.length === 0 && <p className="text-sm text-muted-foreground">No payments recorded yet.</p>}
          {sortedPayments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{`${nameOf(p.from_user_id)} paid ${nameOf(p.to_user_id)}${p.note ? ` · ${p.note}` : ''}`}</span>
              <span className="font-medium">{`${formatMoney(p.amount_minor_units, currency)} · ${formatDateIST(p.paid_at)}`}</span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!target} onOpenChange={(open) => !open && !isPending && setTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record a payment</DialogTitle>
            <DialogDescription>
              {target ? `${nameOf(target.from)} pays ${nameOf(target.to)}. Change the amount if only part was paid.` : ''}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pay-amount">{`Amount (${currency})`}</Label>
                <Input id="pay-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="pay-date">Paid on</Label>
                <Input id="pay-date" type="date" min={tripStartDate} max={todayIST()} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="pay-note">Note (optional)</Label>
              <Input id="pay-note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Paid by UPI" />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTarget(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={handleRecord} disabled={isPending || !amount.trim() || !paidOn} variant="accent">
              {isPending ? 'Saving…' : 'Record payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
