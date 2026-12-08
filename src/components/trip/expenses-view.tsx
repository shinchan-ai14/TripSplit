'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Info, Plus } from 'lucide-react';
import { createExpense, deleteExpense, updateExpense } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { formatMoney, minorUnitsToDecimal } from '@/lib/money';
import { isEligible } from '@/lib/membership';
import { memberNamer } from '@/lib/members';
import {
  dateTimeLocalToIso,
  defaultTimeWithinTrip,
  formatDateIST,
  formatTripRange,
  toDateTimeLocalValue,
  tripInputBounds,
} from '@/lib/time';
import {
  NO_FILTERS,
  asCategory,
  defaultParticipants,
  expenseDays,
  filterExpenses,
  groupByExpense,
  validateExpenseForm,
  type ExpenseFilters,
  type ExpenseFormValues,
} from '@/lib/expense-form';
import { ExpenseCard } from './expenses/expense-card';
import { ExpenseFilterBar } from './expenses/expense-filters';
import { ExpenseFormDialog } from './expenses/expense-form-dialog';
import type { ExpenseMember, ExpenseRow, SplitRow } from './expenses/types';

export interface ExpensesViewProps {
  tripId: string;
  currency: string;
  trip: { start_date: string; end_date: string };
  members: ExpenseMember[];
  expenses: ExpenseRow[];
  splits: SplitRow[];
  currentUserId: string;
  isAdmin: boolean;
  canEdit: boolean;
  readOnlyReason: string | null;
}

/** The expense list with filters, plus adding, editing and deleting expenses. */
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
}: ExpensesViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isPending, startTransition] = useTransition();
  const [filters, setFilters] = useState<ExpenseFilters>(NO_FILTERS);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [form, setForm] = useState<ExpenseFormValues | null>(null);
  const [touchedPeople, setTouchedPeople] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [bounds, setBounds] = useState({ min: '', max: '' });
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRow | null>(null);

  const tripRange = formatTripRange(trip.start_date, trip.end_date);
  const nameOf = useMemo(() => memberNamer(members), [members]);
  const splitsByExpense = useMemo(() => groupByExpense(splits), [splits]);
  const days = useMemo(() => expenseDays(expenses), [expenses]);
  const visible = filterExpenses(expenses, splitsByExpense, filters);
  const people = members.map((m) => ({ id: m.user_id, name: nameOf(m.user_id) }));
  const canChange = (e: ExpenseRow) => canEdit && (isAdmin || e.created_by === currentUserId);

  function openAdd() {
    const when = defaultTimeWithinTrip(trip.start_date, trip.end_date);
    const iso = when.toISOString();
    const eligible = defaultParticipants(members, iso);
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

  function openEdit(e: ExpenseRow) {
    const rows = splitsByExpense.get(e.id) ?? [];
    setEditing(e);
    setTouchedPeople(true);
    setFormError(null);
    setBounds(tripInputBounds(trip.start_date, trip.end_date));
    setForm({
      title: e.title,
      amount: minorUnitsToDecimal(e.amount_minor_units),
      category: asCategory(e.category),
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

  /** Changing the time re-applies the late-joiner rule to the list of people. */
  function changeTime(value: string) {
    if (!form) return;
    const iso = dateTimeLocalToIso(value);
    let participantIds = form.participantIds;
    if (iso) {
      if (!touchedPeople && !editing) {
        participantIds = defaultParticipants(members, iso);
      } else if (!isAdmin) {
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
    setForm({ ...form, participantIds: has ? form.participantIds.filter((p) => p !== id) : [...form.participantIds, id] });
  }

  function handleSubmit() {
    if (!form) return;
    const checked = validateExpenseForm(form, { trip, members, isAdmin, currency, nameOf });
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground">Expenses</h2>
          <p className="text-sm text-muted-foreground">Expenses must be dated between {tripRange}.</p>
        </div>
        {canEdit && (
          <Button variant="accent" onClick={openAdd}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add expense
          </Button>
        )}
      </div>

      {readOnlyReason && (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" /> {readOnlyReason}
        </p>
      )}

      <ExpenseFilterBar filters={filters} onChange={setFilters} people={people} days={days} />

      {expenses.length === 0 || visible.length === 0 ? (
        <Card className="py-12 text-center">
          <CardContent>
            <p className="text-muted-foreground">
              {expenses.length === 0
                ? `No expenses yet.${canEdit ? ' Add the first one with the button above.' : ''}`
                : 'No expenses match these filters.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3" aria-label="Expenses">
          {visible.map((e) => (
            <li key={e.id}>
              <ExpenseCard
                expense={e}
                splits={splitsByExpense.get(e.id) ?? []}
                currency={currency}
                nameOf={nameOf}
                canChange={canChange(e)}
                onEdit={() => openEdit(e)}
                onDelete={() => setDeleteTarget(e)}
              />
            </li>
          ))}
        </ul>
      )}

      {form && (
        <ExpenseFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          isEditing={!!editing}
          form={form}
          setForm={setForm}
          onTimeChange={changeTime}
          onToggleParticipant={toggleParticipant}
          members={members}
          nameOf={nameOf}
          isAdmin={isAdmin}
          currency={currency}
          bounds={bounds}
          tripRange={tripRange}
          error={formError}
          pending={isPending}
          onSave={handleSubmit}
        />
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.title ?? 'this expense'}?`}
        description={
          deleteTarget
            ? `${formatMoney(deleteTarget.amount_minor_units, currency)} on ${formatDateIST(deleteTarget.expense_at)}. Everyone’s balances will be recalculated.`
            : ''
        }
        confirmLabel="Delete expense"
        pendingLabel="Deleting…"
        pending={isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
