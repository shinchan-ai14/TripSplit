'use client';

import { useMemo, useState, useTransition } from 'react';
import { createExpense, deleteExpense } from '@/app/trips/actions';
import { formatMoney, decimalToMinorUnits } from '@/lib/money';
import { EXPENSE_CATEGORIES } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Plus, Trash2 } from 'lucide-react';

interface Member { user_id: string; status: string; profile?: { display_name: string } }
interface Expense {
  id: string; title: string; amount_minor_units: number; category: string; expense_at: string;
  paid_by: string; split_type: string; created_by: string; is_fixed_cost: boolean;
  payer?: { display_name: string };
}
interface SplitRow { expense_id: string; user_id: string; share_minor_units: number; profile?: { display_name: string } }

export default function ExpensesView({
  tripId, currency, members, expenses, splits,
}: { tripId: string; currency: string; members: Member[]; expenses: Expense[]; splits: SplitRow[] }) {
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPayer, setFilterPayer] = useState('all');
  const [addOpen, setAddOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  const activeMembers = members.filter((m) => m.status === 'active');

  const [form, setForm] = useState({
    title: '', amount: '', category: 'food', expenseAt: new Date().toISOString().slice(0, 16),
    paidBy: activeMembers[0]?.user_id ?? '', description: '', isFixedCost: false,
    splitType: 'equal' as 'equal' | 'exact',
    participantIds: activeMembers.map((m) => m.user_id),
    exactAmounts: {} as Record<string, string>,
  });
  const [formError, setFormError] = useState<string | null>(null);

  const filtered = expenses.filter((e) => {
    if (filterCategory !== 'all' && e.category !== filterCategory) return false;
    if (filterPayer !== 'all' && e.paid_by !== filterPayer) return false;
    return true;
  });

  const splitsByExpense = useMemo(() => {
    const map = new Map<string, SplitRow[]>();
    for (const s of splits) {
      const arr = map.get(s.expense_id) ?? [];
      arr.push(s);
      map.set(s.expense_id, arr);
    }
    return map;
  }, [splits]);

  function toggleParticipant(id: string) {
    setForm((f) => ({
      ...f,
      participantIds: f.participantIds.includes(id) ? f.participantIds.filter((p) => p !== id) : [...f.participantIds, id],
    }));
  }

  async function handleSubmit() {
    setFormError(null);
    const splitPayload = form.splitType === 'equal'
      ? { splitType: 'equal' as const, participantIds: form.participantIds }
      : {
          splitType: 'exact' as const,
          allocations: Object.entries(form.exactAmounts)
            .filter(([, v]) => v)
            .map(([userId, amount]) => ({ userId, amount })),
        };

    startTransition(async () => {
      const result = await createExpense(tripId, {
        title: form.title,
        amount: form.amount,
        category: form.category,
        expenseAt: new Date(form.expenseAt).toISOString(),
        paidBy: form.paidBy,
        description: form.description,
        isFixedCost: form.isFixedCost,
        split: splitPayload,
      });
      if (result?.error) {
        setFormError(result.error);
      } else {
        setAddOpen(false);
        setForm({ ...form, title: '', amount: '', description: '' });
        window.location.reload();
      }
    });
  }

  async function handleDelete(expenseId: string) {
    if (!confirm('Delete this expense? Balances will be recalculated.')) return;
    startTransition(async () => {
      await deleteExpense(tripId, expenseId);
      window.location.reload();
    });
  }

  const exactTotal = Object.values(form.exactAmounts).reduce((sum, v) => sum + (parseFloat(v) || 0), 0);
  const exactTarget = parseFloat(form.amount) || 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">Expenses</h1>
        <Dialog open={addOpen} onOpenChange={setAddOpen}>
          <DialogTrigger asChild>
            <Button variant="accent"><Plus className="h-4 w-4" /> Add Expense</Button>
          </DialogTrigger>
          <DialogContent className="max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Add expense</DialogTitle></DialogHeader>
            <div className="flex flex-col gap-3">
              <div>
                <Label>Title</Label>
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Jaipur hotel booking" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Amount ({currency})</Label>
                  <Input value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="9000" />
                </div>
                <div>
                  <Label>Category</Label>
                  <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Date & time</Label>
                  <Input type="datetime-local" value={form.expenseAt} onChange={(e) => setForm({ ...form, expenseAt: e.target.value })} />
                </div>
                <div>
                  <Label>Paid by</Label>
                  <Select value={form.paidBy} onValueChange={(v) => setForm({ ...form, paidBy: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {activeMembers.map((m) => <SelectItem key={m.user_id} value={m.user_id}>{m.profile?.display_name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label>Split type</Label>
                <Select value={form.splitType} onValueChange={(v) => setForm({ ...form, splitType: v as any })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="equal">Equal split</SelectItem>
                    <SelectItem value="exact">Exact amounts</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {form.splitType === 'equal' ? (
                <div>
                  <Label>Split among</Label>
                  <div className="mt-1 flex flex-col gap-2 rounded-md border border-border p-3">
                    {activeMembers.map((m) => (
                      <label key={m.user_id} className="flex items-center gap-2 text-sm">
                        <input
                          type="checkbox"
                          checked={form.participantIds.includes(m.user_id)}
                          onChange={() => toggleParticipant(m.user_id)}
                        />
                        {m.profile?.display_name}
                      </label>
                    ))}
                  </div>
                  {form.amount && form.participantIds.length > 0 && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      ≈ {formatMoney(decimalToMinorUnits(form.amount) / BigInt(form.participantIds.length), currency)} each
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <Label>Exact amounts per person</Label>
                  <div className="mt-1 flex flex-col gap-2 rounded-md border border-border p-3">
                    {activeMembers.map((m) => (
                      <div key={m.user_id} className="flex items-center justify-between gap-2">
                        <span className="text-sm">{m.profile?.display_name}</span>
                        <Input
                          className="w-28"
                          placeholder="0.00"
                          value={form.exactAmounts[m.user_id] ?? ''}
                          onChange={(e) => setForm({ ...form, exactAmounts: { ...form.exactAmounts, [m.user_id]: e.target.value } })}
                        />
                      </div>
                    ))}
                  </div>
                  <p className={`mt-1 text-xs ${Math.abs(exactTotal - exactTarget) < 0.001 ? 'text-success' : 'text-destructive'}`}>
                    Total allocated: {exactTotal.toFixed(2)} / {exactTarget.toFixed(2) || '0.00'}
                  </p>
                </div>
              )}

              <div>
                <Label>Description (optional)</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isFixedCost} onChange={(e) => setForm({ ...form, isFixedCost: e.target.checked })} />
                This is a fixed/committed cost known in advance (e.g. a booking)
              </label>

              {formError && <p className="text-sm text-destructive">{formError}</p>}
            </div>
            <DialogFooter>
              <Button onClick={handleSubmit} disabled={isPending || !form.title || !form.amount} variant="accent">
                {isPending ? 'Saving…' : 'Save expense'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="flex flex-wrap gap-3">
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Category" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPayer} onValueChange={setFilterPayer}>
          <SelectTrigger className="w-44"><SelectValue placeholder="Paid by" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Anyone</SelectItem>
            {activeMembers.map((m) => <SelectItem key={m.user_id} value={m.user_id}>{m.profile?.display_name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-3">
        {filtered.length === 0 && (
          <Card className="py-12 text-center"><CardContent><p className="text-muted-foreground">No expenses match these filters.</p></CardContent></Card>
        )}
        {filtered.map((e) => {
          const expSplits = splitsByExpense.get(e.id) ?? [];
          return (
            <Card key={e.id}>
              <CardContent className="flex items-start justify-between gap-3 pt-5">
                <div>
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-foreground">{e.title}</p>
                    <Badge variant="outline">{e.category}</Badge>
                    {e.is_fixed_cost && <Badge variant="muted">Fixed cost</Badge>}
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Paid by {e.payer?.display_name ?? 'Unknown'} · {new Date(e.expense_at).toLocaleString()} · {e.split_type} split
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Split among: {expSplits.map((s) => s.profile?.display_name).filter(Boolean).join(', ') || '—'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-semibold">{formatMoney(e.amount_minor_units, currency)}</span>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(e.id)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
