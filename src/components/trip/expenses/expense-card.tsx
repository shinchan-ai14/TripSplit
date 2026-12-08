'use client';

import { Pencil, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatMoney } from '@/lib/money';
import { formatDateTimeIST } from '@/lib/time';
import { EXPENSE_CATEGORIES } from '@/lib/types';
import type { ExpenseRow, SplitRow } from './types';

export interface ExpenseCardProps {
  expense: ExpenseRow;
  splits: SplitRow[];
  currency: string;
  nameOf: (userId: string) => string;
  /** Show edit and delete buttons (the author or an admin, on an open trip). */
  canChange: boolean;
  onEdit: () => void;
  onDelete: () => void;
}

/** One expense: who paid, when, how it was split and each person's share. */
export function ExpenseCard({ expense: e, splits, currency, nameOf, canChange, onEdit, onDelete }: ExpenseCardProps) {
  const category = EXPENSE_CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category;
  const payer = e.payer?.display_name ?? nameOf(e.paid_by);
  const how = e.split_type === 'exact' ? 'exact amounts' : 'split equally';

  return (
    <Card>
      <CardContent className="pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-medium text-foreground">{e.title}</h3>
              <Badge variant="outline">{category}</Badge>
              {e.is_fixed_cost && <Badge variant="muted">Fixed cost</Badge>}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{`Paid by ${payer} · ${formatDateTimeIST(e.expense_at)} · ${how}`}</p>
            {e.description && <p className="mt-1 text-xs text-muted-foreground">{e.description}</p>}
          </div>
          <div className="flex items-center gap-1">
            <span className="tabular mr-2 font-semibold">{formatMoney(e.amount_minor_units, currency)}</span>
            {canChange && (
              <>
                <Button variant="ghost" size="icon" onClick={onEdit} aria-label={`Edit ${e.title}`} title="Edit">
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button variant="ghost" size="icon" onClick={onDelete} aria-label={`Delete ${e.title}`} title="Delete">
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                </Button>
              </>
            )}
          </div>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Shares">
          {splits.map((r) => (
            <li
              key={r.user_id}
              className="rounded-full bg-muted px-3 py-1 text-xs text-foreground"
              title={r.is_historical_override ? 'Included by an admin' : undefined}
            >
              {`${nameOf(r.user_id)} ${formatMoney(r.share_minor_units, currency)}${r.is_historical_override ? ' (added by admin)' : ''}`}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
