'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { ExpenseFilters } from '@/lib/expense-form';
import { formatTripDate } from '@/lib/time';
import { EXPENSE_CATEGORIES } from '@/lib/types';

export interface ExpenseFilterBarProps {
  filters: ExpenseFilters;
  onChange: (filters: ExpenseFilters) => void;
  people: { id: string; name: string }[];
  days: string[];
}

/** Filter the expense list by category, payer, participant and day, and choose the order. */
export function ExpenseFilterBar({ filters, onChange, people, days }: ExpenseFilterBarProps) {
  const set = (patch: Partial<ExpenseFilters>) => onChange({ ...filters, ...patch });
  return (
    <div className="flex flex-wrap gap-3" role="group" aria-label="Filter expenses">
      <Select value={filters.category} onValueChange={(category) => set({ category })}>
        <SelectTrigger className="w-40" aria-label="Filter by category">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All categories</SelectItem>
          {EXPENSE_CATEGORIES.map((c) => (
            <SelectItem key={c.value} value={c.value}>
              {c.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.payer} onValueChange={(payer) => set({ payer })}>
        <SelectTrigger className="w-40" aria-label="Filter by who paid">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Paid by anyone</SelectItem>
          {people.map((p) => (
            <SelectItem key={p.id} value={p.id}>{`Paid by ${p.name}`}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.person} onValueChange={(person) => set({ person })}>
        <SelectTrigger className="w-44" aria-label="Filter by who shares it">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Shared by anyone</SelectItem>
          {people.map((p) => (
            <SelectItem key={p.id} value={p.id}>{`Shared by ${p.name}`}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.day} onValueChange={(day) => set({ day })}>
        <SelectTrigger className="w-36" aria-label="Filter by date">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Any date</SelectItem>
          {days.map((d) => (
            <SelectItem key={d} value={d}>
              {formatTripDate(d)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={filters.sort} onValueChange={(v) => set({ sort: v === 'oldest' ? 'oldest' : 'newest' })}>
        <SelectTrigger className="w-36" aria-label="Sort order">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="newest">Newest first</SelectItem>
          <SelectItem value="oldest">Oldest first</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}
