'use client';

import { useState, useTransition } from 'react';
import { recordSettlementPayment } from '@/app/trips/actions';
import { formatMoney } from '@/lib/money';
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ArrowRight, CheckCircle2 } from 'lucide-react';

interface Member { user_id: string; profile?: { display_name: string } }
interface Balance { userId: string; paid: string | number | bigint; consumed: string | number | bigint; netBalance: string | number | bigint }
interface Transfer { from: string; to: string; amount: string | number | bigint }
interface Payment { id: string; from_user_id: string; to_user_id: string; amount_minor_units: number; note: string | null; paid_at: string }

export default function BalancesView({
  tripId, currency, members, balances, settlement, payments,
}: { tripId: string; currency: string; members: Member[]; balances: Record<string, Balance>; settlement: Transfer[]; payments: Payment[] }) {
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.profile?.display_name ?? 'Unknown';
  const [isPending, startTransition] = useTransition();
  const [markPaidOpen, setMarkPaidOpen] = useState<Transfer | null>(null);
  const [note, setNote] = useState('');

  async function handleMarkPaid() {
    if (!markPaidOpen) return;
    startTransition(async () => {
      await recordSettlementPayment(
        tripId,
        markPaidOpen.from,
        markPaidOpen.to,
        String(markPaidOpen.amount),
        note
      );
      setMarkPaidOpen(null);
      setNote('');
      window.location.reload();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-foreground">Balances</h1>

      <Card>
        <CardHeader><CardTitle>Running balance per person</CardTitle><CardDescription>Positive = should receive money. Negative = should pay money.</CardDescription></CardHeader>
        <CardContent className="flex flex-col gap-3">
          {Object.values(balances).map((b) => (
            <div key={b.userId} className="flex items-center justify-between border-b border-border pb-3 last:border-0">
              <div>
                <p className="font-medium text-foreground">{nameOf(b.userId)}</p>
                <p className="text-xs text-muted-foreground">
                  Paid {formatMoney(b.paid, currency)} · Consumed {formatMoney(b.consumed, currency)}
                </p>
              </div>
              <Badge variant={BigInt(b.netBalance) >= 0n ? 'success' : 'destructive'}>
                {BigInt(b.netBalance) >= 0n ? 'Owed ' : 'Owes '}
                {formatMoney(BigInt(b.netBalance) >= 0n ? b.netBalance : BigInt(b.netBalance) * -1n, currency)}
              </Badge>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Suggested settlement</CardTitle>
          <CardDescription>The minimum number of payments needed to settle everyone up right now.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {settlement.length === 0 && <p className="text-sm text-muted-foreground">Everyone is settled up. Nothing outstanding.</p>}
          {settlement.map((t, i) => (
            <div key={i} className="flex items-center justify-between rounded-md border border-border p-3">
              <div className="flex items-center gap-2 text-sm">
                <span className="font-medium">{nameOf(t.from)}</span>
                <ArrowRight className="h-4 w-4 text-muted-foreground" />
                <span className="font-medium">{nameOf(t.to)}</span>
                <span className="ml-2 font-semibold text-accent">{formatMoney(t.amount, currency)}</span>
              </div>
              <Button size="sm" variant="outline" onClick={() => setMarkPaidOpen(t)}>
                <CheckCircle2 className="h-4 w-4" /> Mark as paid
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>

      {payments.length > 0 && (
        <Card>
          <CardHeader><CardTitle>Completed transfers</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-2">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm">
                <span>{nameOf(p.from_user_id)} → {nameOf(p.to_user_id)}{p.note ? ` (${p.note})` : ''}</span>
                <span className="font-medium">{formatMoney(p.amount_minor_units, currency)} · {new Date(p.paid_at).toLocaleDateString()}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Dialog open={!!markPaidOpen} onOpenChange={(o) => !o && setMarkPaidOpen(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Record payment</DialogTitle></DialogHeader>
          {markPaidOpen && (
            <p className="text-sm text-muted-foreground">
              {nameOf(markPaidOpen.from)} paid {nameOf(markPaidOpen.to)} {formatMoney(markPaidOpen.amount, currency)}.
            </p>
          )}
          <div className="mt-3">
            <Label>Note (optional)</Label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Paid via UPI" />
          </div>
          <DialogFooter>
            <Button onClick={handleMarkPaid} disabled={isPending} variant="accent">
              {isPending ? 'Saving…' : 'Confirm payment'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
