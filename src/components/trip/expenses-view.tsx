'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createExpense, updateExpense, deleteExpense } from '@/app/trips/actions';
import { formatMoney, decimalToMinorUnits, minorUnitsToDecimal } from '@/lib/money';
import { equalSplit } from '@/lib/split';
import { isEligible } from '@/lib/membership';
import { EXPENSE_CATEGORIES } from '@/lib/types';
import {
  dateKeyIST,
  dateTimeLocalToIso,
  defaultTimeWithinTrip,
  formatDateIST,
  formatDateTimeIST,
  formatTripDate,
  formatTripRange,
  isWithinTrip,
  toDateTimeLocalValue,
  tripInputBounds,
} from '@/lib/time';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { Plus, Trash2, Pencil, Info } from 'lucide-react';

interface Member {
  user_id: string;
  status: string;
  role: string;
  joined_at: string;
  left_at: string | null;
  profile?: { display_name: string } | null;
}
interface Expense {
  id: string;
  title: string;
  amount_minor_units: number | string;
  category: string;
  expense_at: string;
  paid_by: string;
  split_type: string;
  created_by: string;
  is_fixed_cost: boolean;
  description: string | null;
  version: number;
  payer?: { display_name: string } | null;
}
interface SplitRow {
  expense_id: string;
  user_id: string;
  share_minor_units: number | string;
  is_historical_override: boolean;
}

interface ExpenseForm {
  title: string;
  amount: string;
  category: string;
  expenseAt: string; // datetime-local value
  paidBy: string;
  description: string;
  isFixedCost: boolean;
  splitType: 'equal' | 'exact';
  participantIds: string[];
  exactAmounts: Record<string, string>;
}

const AMOUNT_RE = /^\d{1,10}(\.\d{1,2})?$/;

/** Minor units from a typed amount, or null if it is not a valid amount. */
function parseAmount(text: string): bigint | null {
  const t = text.trim();
  if (!AMOUNT_RE.test(t)) return null;
  return decimalToMinorUnits(t);
}

export default function ExpensesView({
  tripId,
  currency,
  trip,
  members,
  expenses,
  splits,
  currentUserId,
  isAdmin,
  canEdit,
  readOnlyReason,
}: {
  tripId: string;
  currency: string;
  trip: { start_date: string; end_date: string };
  members: Member[];
  expenses: Expense[];
  splits: SplitRow[];
  currentUserId: string;
  isAdmin: boolean;
  canEdit: boolean;
  readOnlyReason: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();

  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPayer, setFilterPayer] = useState('all');
  const [filterPerson, setFilterPerson] = useState('all');
  const [filterDay, setFilterDay] = useState('all');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest'>('newest');

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [form, setForm] = useState<ExpenseForm | null>(null);
  const [touchedPeople, setTouchedPeople] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bounds, setBounds] = useState<{ min: string; max: string }>({ min: '', max: '' });
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null);

  const tripRange = formatTripRange(trip.start_date, trip.end_date);
  const nameOf = (id: string) => members.find((m) => m.user_id === id)?.profile?.display_name ?? 'Former member';

  const splitsByExpense = useMemo(() => {
    const map = new Map<string, SplitRow[]>();
    for (const s of splits) {
      const list = map.get(s.expense_id) ?? [];
      list.push(s);
      map.set(s.expense_id, list);
    }
    return map;
  }, [splits]);

  // --- eligibility at the chosen time (the late-joiner rule) ---
  const atIso = form ? dateTimeLocalToIso(form.expenseAt) : null;
  const eligibleAt = (m: Member) => (atIso ? isEligible(m, atIso) : true);
  const whyNot = (m: Member): string => {
    if (!atIso) return '';
    if (Date.parse(m.joined_at) > Date.parse(atIso)) return `joined ${formatDateTimeIST(m.joined_at)}`;
    if (m.left_at) return `left ${formatDateTimeIST(m.left_at)}`;
    return '';
  };

  function membersEligibleAt(iso: string | null): string[] {
    return members.filter((m) => (iso ? isEligible(m, iso) : m.status === 'active')).map((m) => m.user_id);
  }

  function openAdd() {
    const when = defaultTimeWithinTrip(trip.start_date, trip.end_date);
    const iso = when.toISOString();
    const eligible = membersEligibleAt(iso);
    const me = members.find((m) => m.user_id === currentUserId);
    setEditing(null);
    setTouchedPeople(false);
    setFormError(null);
    setBounds(tripInputBounds(trip.start_date, trip.end_date));
    setForm({
      title: '',
      amount: '',
      category: 'food',
      expenseAt: toDateTimeLocalValue(when),
      paidBy: me && isEligible(me, iso) ? me.user_id : eligible[0] ?? currentUserId,
      description: '',
      isFixedCost: false,
      splitType: 'equal',
      participantIds: eligible,
      exactAmounts: {},
    });
    setDialogOpen(true);
  }

  function openEdit(e: Expense) {
    const rows = splitsByExpense.get(e.id) ?? [];
    setEditing(e);
    setTouchedPeople(true);
    setFormError(null);
    setBounds(tripInputBounds(trip.start_date, trip.end_date));
    setForm({
      title: e.title,
      amount: minorUnitsToDecimal(e.amount_minor_units),
      category: e.category,
      expenseAt: toDateTimeLocalValue(e.expense_at),
      paidBy: e.paid_by,
      description: e.description ?? '',
      isFixedCost: e.is_fixed_cost,
      splitType: e.split_type === 'exact' ? 'exact' : 'equal',
      participantIds: rows.map((r) => r.user_id),
      exactAmounts: Object.fromEntries(rows.map((r) => [r.user_id, minorUnitsToDecimal(r.share_minor_units)])),
    });
    setDialogOpen(true);
  }

  function changeTime(value: string) {
    if (!form) return;
    const iso = dateTimeLocalToIso(value);
    let participantIds = form.participantIds;
    if (iso) {
      if (!touchedPeople && !editing) {
        // Untouched list: follow the default rule for the new time.
        participantIds = membersEligibleAt(iso);
      } else if (!isAdmin) {
        // Drop people who were not on the trip at the new time.
        participantIds = participantIds.filter((id) => {
          const m = members.find((x) => x.user_id === id);
          return m ? isEligible(m, iso) : false;
        });
      }
    }
    setForm({ ...form, expenseAt: value, participantIds });
  }

  function toggleParticipant(id: string) {
    if (!form) return;
    setTouchedPeople(true);
    const has = form.participantIds.includes(id);
    setForm({
      ...form,
      participantIds: has ? form.participantIds.filter((p) => p !== id) : [...form.participantIds, id],
    });
  }

  // --- live split preview, in exact minor units ---
  const amountMinor = form ? parseAmount(form.amount) : null;
  const equalPreview = useMemo(() => {
    if (!form || form.splitType !== 'equal' || !amountMinor || amountMinor <= BigInt(0) || form.participantIds.length === 0) return null;
    const shares = Object.values(equalSplit(amountMinor, form.participantIds));
    const min = shares.reduce((a, b) => (b < a ? b : a));
    const max = shares.reduce((a, b) => (b > a ? b : a));
    return min === max
      ? `${formatMoney(min, currency)} each`
      : `${formatMoney(min, currency)} to ${formatMoney(max, currency)} each (the extra paise go to the first people in the list so the total matches exactly)`;
  }, [form, amountMinor, currency]);

  const exactTotals = useMemo(() => {
    if (!form || form.splitType !== 'exact') return null;
    let total = BigInt(0);
    let invalid = false;
    for (const v of Object.values(form.exactAmounts)) {
      if (!v.trim()) continue;
      const parsed = parseAmount(v);
      if (parsed === null) invalid = true;
      else total += parsed;
    }
    return { total, invalid };
  }, [form]);

  function validate(): { error: string } | { payload: Record<string, unknown> } {
    if (!form) return { error: 'Open the form again.' };
    const title = form.title.trim();
    if (!title) return { error: 'Enter a title.' };
    if (!amountMinor || amountMinor <= BigInt(0)) return { error: 'Enter an amount more than zero, like 1200 or 1200.50.' };
    if (!atIso) return { error: 'Pick a date and time.' };
    if (!isWithinTrip(atIso, trip.start_date, trip.end_date)) {
      return { error: `The expense date must be between ${tripRange}, the trip dates.` };
    }
    const payer = members.find((m) => m.user_id === form.paidBy);
    if (!payer) return { error: 'Choose who paid.' };
    if (!isAdmin && !isEligible(payer, atIso)) return { error: `${nameOf(payer.user_id)} was not on the trip at that time.` };

    let participantIds: string[] = [];
    let allocations: { userId: string; amount: string }[] = [];
    if (form.splitType === 'equal') {
      participantIds = form.participantIds;
      if (participantIds.length === 0) return { error: 'Choose at least one person to split this with.' };
    } else {
      if (!exactTotals || exactTotals.invalid) return { error: 'Enter each amount as a number, like 400 or 400.50.' };
      allocations = Object.entries(form.exactAmounts)
        .filter(([, v]) => v.trim() !== '' && (parseAmount(v) ?? BigInt(0)) > BigInt(0))
        .map(([userId, v]) => ({ userId, amount: v.trim() }));
      if (allocations.length === 0) return { error: 'Enter an amount for at least one person.' };
      if (exactTotals.total !== amountMinor) {
        return {
          error: `The amounts add up to ${formatMoney(exactTotals.total, currency)}, but the expense is ${formatMoney(amountMinor, currency)}.`,
        };
      }
      participantIds = allocations.map((a) => a.userId);
    }
    if (!isAdmin) {
      const blocked = participantIds
        .map((id) => members.find((m) => m.user_id === id))
        .find((m) => !m || !isEligible(m, atIso));
      if (blocked) return { error: `${nameOf(blocked.user_id)} was not on the trip at that time. Only an admin can include them.` };
    }

    return {
      payload: {
        title,
        amount: form.amount.trim(),
        category: form.category,
        expenseAt: atIso,
        paidBy: form.paidBy,
        description: form.description.trim(),
        isFixedCost: form.isFixedCost,
        splitType: form.splitType,
        participantIds: form.splitType === 'equal' ? participantIds : [],
        allocations,
      },
    };
  }

  function handleSubmit() {
    const checked = validate();
    if ('error' in checked) {
      setFormError(checked.error);
      return;
    }
    setFormError(null);
    const editingNow = editing;
    startTransition(async () => {
      const result = editingNow
        ? await updateExpense(tripId, editingNow.id, editingNow.version, checked.payload)
        : await createExpense(tripId, checked.payload);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      setDialogOpen(false);
      toast({ title: editingNow ? 'Expense updated' : 'Expense added', description: 'Balances have been recalculated.', variant: 'success' });
      router.refresh();
    });
  }

  function confirmDelete() {
    const target = deleteTarget;
    if (!target) return;
    startTransition(async () => {
      const result = await deleteExpense(tripId, target.id);
      setDeleteTarget(null);
      if (result.error) {
        toast({ title: 'Could not delete', description: result.error, variant: 'destructive' });
        return;
      }
      toast({ title: `${target.title} deleted`, description: 'Balances have been recalculated.', variant: 'success' });
      router.refresh();
    });
  }

  // --- filters ---
  const dayOptions = useMemo(
    () => Array.from(new Set(expenses.map((e) => dateKeyIST(e.expense_at)))).filter(Boolean).sort(),
    [expenses]
  );

  const filtered = expenses
    .filter((e) => {
      if (filterCategory !== 'all' && e.category !== filterCategory) return false;
      if (filterPayer !== 'all' && e.paid_by !== filterPayer) return false;
      if (filterDay !== 'all' && dateKeyIST(e.expense_at) !== filterDay) return false;
      if (filterPerson !== 'all' && !(splitsByExpense.get(e.id) ?? []).some((s) => s.user_id === filterPerson)) return false;
      return true;
    })
    .sort((a, b) => {
      const diff = Date.parse(a.expense_at) - Date.parse(b.expense_at);
      return sortOrder === 'newest' ? -diff : diff;
    });

  const canChange = (e: Expense) => canEdit && (isAdmin || e.created_by === currentUserId);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground">Expenses</h2>
          <p className="text-sm text-muted-foreground">Expenses must be dated between {tripRange}.</p>
        </div>
        {canEdit && (
          <Button variant="accent" onClick={openAdd}>
            <Plus className="h-4 w-4" /> Add expense
          </Button>
        )}
      </div>

      {readOnlyReason && (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="h-4 w-4 shrink-0" /> {readOnlyReason}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-40" aria-label="Filter by category"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {EXPENSE_CATEGORIES.map((c) => <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPayer} onValueChange={setFilterPayer}>
          <SelectTrigger className="w-40" aria-label="Filter by who paid"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Paid by anyone</SelectItem>
            {members.map((m) => <SelectItem key={m.user_id} value={m.user_id}>{`Paid by ${nameOf(m.user_id)}`}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterPerson} onValueChange={setFilterPerson}>
          <SelectTrigger className="w-44" aria-label="Filter by who shares it"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Shared by anyone</SelectItem>
            {members.map((m) => <SelectItem key={m.user_id} value={m.user_id}>{`Shared by ${nameOf(m.user_id)}`}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterDay} onValueChange={setFilterDay}>
          <SelectTrigger className="w-36" aria-label="Filter by date"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Any date</SelectItem>
            {dayOptions.map((d) => <SelectItem key={d} value={d}>{formatTripDate(d)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={sortOrder} onValueChange={(v) => setSortOrder(v === 'oldest' ? 'oldest' : 'newest')}>
          <SelectTrigger className="w-36" aria-label="Sort order"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Newest first</SelectItem>
            <SelectItem value="oldest">Oldest first</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-3">
        {expenses.length === 0 && (
          <Card className="py-12 text-center">
            <CardContent>
              <p className="text-muted-foreground">No expenses yet.{canEdit ? ' Add the first one with the button above.' : ''}</p>
            </CardContent>
          </Card>
        )}
        {expenses.length > 0 && filtered.length === 0 && (
          <Card className="py-12 text-center">
            <CardContent><p className="text-muted-foreground">No expenses match these filters.</p></CardContent>
          </Card>
        )}
        {filtered.map((e) => {
          const rows = splitsByExpense.get(e.id) ?? [];
          return (
            <Card key={e.id}>
              <CardContent className="pt-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-medium text-foreground">{e.title}</p>
                      <Badge variant="outline">{EXPENSE_CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category}</Badge>
                      {e.is_fixed_cost && <Badge variant="muted">Fixed cost</Badge>}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {`Paid by ${e.payer?.display_name ?? nameOf(e.paid_by)} · ${formatDateTimeIST(e.expense_at)} · ${e.split_type === 'exact' ? 'exact amounts' : 'split equally'}`}
                    </p>
                    {e.description && <p className="mt-1 text-xs text-muted-foreground">{e.description}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    <span className="mr-2 font-semibold">{formatMoney(e.amount_minor_units, currency)}</span>
                    {canChange(e) && (
                      <>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(e)} aria-label={`Edit ${e.title}`} title="Edit">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(e)} aria-label={`Delete ${e.title}`} title="Delete">
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {rows.map((r) => (
                    <span key={r.user_id} className="rounded-full bg-muted px-3 py-1 text-xs text-foreground" title={r.is_historical_override ? 'Included by an admin' : undefined}>
                      {`${nameOf(r.user_id)} ${formatMoney(r.share_minor_units, currency)}${r.is_historical_override ? ' (added by admin)' : ''}`}
                    </span>
                  ))}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Add / edit expense */}
      <Dialog open={dialogOpen} onOpenChange={(open) => !isPending && setDialogOpen(open)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit expense' : 'Add expense'}</DialogTitle>
            <DialogDescription>Dated between {tripRange}.</DialogDescription>
          </DialogHeader>
          {form && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="exp-title">Title</Label>
                <Input id="exp-title" maxLength={140} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Dinner in Jaipur" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="exp-amount">{`Amount (${currency})`}</Label>
                  <Input id="exp-amount" inputMode="decimal" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} placeholder="2400" />
                </div>
                <div className="flex flex-col gap-1.5">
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
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="exp-time">Date and time</Label>
                  <Input id="exp-time" type="datetime-local" min={bounds.min} max={bounds.max} value={form.expenseAt} onChange={(e) => changeTime(e.target.value)} />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>Paid by</Label>
                  <Select value={form.paidBy} onValueChange={(v) => setForm({ ...form, paidBy: v })}>
                    <SelectTrigger><SelectValue placeholder="Choose" /></SelectTrigger>
                    <SelectContent>
                      {members.map((m) => {
                        const ok = eligibleAt(m);
                        return (
                          <SelectItem key={m.user_id} value={m.user_id} disabled={!ok && !isAdmin}>
                            {ok ? nameOf(m.user_id) : `${nameOf(m.user_id)} (not on the trip then)`}
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label>Split</Label>
                <Select value={form.splitType} onValueChange={(v) => setForm({ ...form, splitType: v === 'exact' ? 'exact' : 'equal' })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="equal">Equally among selected people</SelectItem>
                    <SelectItem value="exact">Exact amount per person</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="flex flex-col gap-2 rounded-md border border-border p-3">
                {members.map((m) => {
                  const ok = eligibleAt(m);
                  const locked = !ok && !isAdmin;
                  const reason = ok ? '' : whyNot(m);
                  return (
                    <div key={m.user_id} className="flex items-center justify-between gap-2">
                      {form.splitType === 'equal' ? (
                        <label className={`flex items-center gap-2 text-sm ${locked ? 'text-muted-foreground' : ''}`}>
                          <input
                            type="checkbox"
                            checked={form.participantIds.includes(m.user_id)}
                            disabled={locked}
                            onChange={() => toggleParticipant(m.user_id)}
                          />
                          {nameOf(m.user_id)}
                        </label>
                      ) : (
                        <span className={`text-sm ${locked ? 'text-muted-foreground' : ''}`}>{nameOf(m.user_id)}</span>
                      )}
                      <div className="flex items-center gap-2">
                        {!ok && (
                          <span className="text-right text-xs text-muted-foreground">
                            {isAdmin ? `Not on the trip then (${reason}). Admin can include.` : `Not on the trip then (${reason})`}
                          </span>
                        )}
                        {form.splitType === 'exact' && (
                          <Input
                            className="w-28"
                            inputMode="decimal"
                            aria-label={`Amount for ${nameOf(m.user_id)}`}
                            placeholder="0.00"
                            disabled={locked}
                            value={form.exactAmounts[m.user_id] ?? ''}
                            onChange={(e) => setForm({ ...form, exactAmounts: { ...form.exactAmounts, [m.user_id]: e.target.value } })}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              {form.splitType === 'equal' && equalPreview && <p className="text-xs text-muted-foreground">{equalPreview}</p>}
              {form.splitType === 'exact' && exactTotals && (
                <p className={`text-xs ${!exactTotals.invalid && amountMinor !== null && exactTotals.total === amountMinor ? 'text-success' : 'text-destructive'}`}>
                  {exactTotals.invalid
                    ? 'One of the amounts is not a valid number.'
                    : `Allocated ${formatMoney(exactTotals.total, currency)} of ${amountMinor !== null ? formatMoney(amountMinor, currency) : formatMoney(0, currency)}`}
                </p>
              )}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="exp-desc">Description (optional)</Label>
                <Input id="exp-desc" maxLength={1000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={form.isFixedCost} onChange={(e) => setForm({ ...form, isFixedCost: e.target.checked })} />
                Fixed cost known in advance (a booking, rental or ticket)
              </label>
              {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={isPending || !form} variant="accent">
              {isPending ? 'Saving…' : editing ? 'Save changes' : 'Save expense'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm delete */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && !isPending && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {deleteTarget?.title}?</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `${formatMoney(deleteTarget.amount_minor_units, currency)} on ${formatDateIST(deleteTarget.expense_at)}. Everyone's balances will be recalculated.`
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={isPending}>
              {isPending ? 'Deleting…' : 'Delete expense'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
