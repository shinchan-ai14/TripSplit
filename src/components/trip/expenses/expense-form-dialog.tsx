'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { formatMoney } from '@/lib/money';
import { isEligible } from '@/lib/membership';
import { dateTimeLocalToIso, formatDateTimeIST } from '@/lib/time';
import { EXPENSE_CATEGORIES } from '@/lib/types';
import {
  asCategory,
  equalSplitPreview,
  exactAllocationTotal,
  notOnTripReason,
  parseAmount,
  type ExpenseFormValues,
} from '@/lib/expense-form';
import type { ExpenseMember } from './types';

export interface ExpenseFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEditing: boolean;
  form: ExpenseFormValues;
  setForm: (form: ExpenseFormValues) => void;
  onTimeChange: (value: string) => void;
  onToggleParticipant: (userId: string) => void;
  members: ExpenseMember[];
  nameOf: (userId: string) => string;
  isAdmin: boolean;
  currency: string;
  bounds: { min: string; max: string };
  tripRange: string;
  error: string | null;
  pending: boolean;
  onSave: () => void;
}

/**
 * Add or edit an expense. People who were not on the trip at the chosen time
 * are greyed out (the late-joiner rule); only an admin can include them.
 */
export function ExpenseFormDialog({
  open,
  onOpenChange,
  isEditing,
  form,
  setForm,
  onTimeChange,
  onToggleParticipant,
  members,
  nameOf,
  isAdmin,
  currency,
  bounds,
  tripRange,
  error,
  pending,
  onSave,
}: ExpenseFormDialogProps) {
  const atIso = dateTimeLocalToIso(form.expenseAt);
  const eligibleAt = (m: ExpenseMember) => (atIso ? isEligible(m, atIso) : true);
  const whyNot = (m: ExpenseMember) => (atIso ? notOnTripReason(m, atIso, formatDateTimeIST) : '');
  const amountMinor = parseAmount(form.amount);
  const equalPreview = form.splitType === 'equal' ? equalSplitPreview(form.amount, form.participantIds, currency) : null;
  const exactTotals = form.splitType === 'exact' ? exactAllocationTotal(form.exactAmounts) : null;

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEditing ? 'Edit expense' : 'Add expense'}</DialogTitle>
          <DialogDescription>Dated between {tripRange}.</DialogDescription>
        </DialogHeader>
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
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: asCategory(v) })}>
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
              <Input id="exp-time" type="datetime-local" min={bounds.min} max={bounds.max} value={form.expenseAt} onChange={(e) => onTimeChange(e.target.value)} />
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
                        onChange={() => onToggleParticipant(m.user_id)}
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
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={pending} variant="accent">
            {pending ? 'Saving…' : isEditing ? 'Save changes' : 'Save expense'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
