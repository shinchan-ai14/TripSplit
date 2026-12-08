/** Row shapes the expense components work with (a subset of the database rows). */

export interface ExpenseMember {
  user_id: string;
  status: string;
  role: string;
  joined_at: string;
  left_at: string | null;
  profile?: { display_name: string } | null;
}

export interface ExpenseRow {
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

export interface SplitRow {
  expense_id: string;
  user_id: string;
  share_minor_units: number | string;
  is_historical_override: boolean;
}
