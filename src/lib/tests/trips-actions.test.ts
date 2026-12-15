import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

type SupabaseCall = { table: string; method: string; filter?: unknown; body?: unknown };

let calls: SupabaseCall[] = [];
let rpcResults: Record<string, unknown> = {};
let rpcErrors: Record<string, { message: string } | null> = {};
let insertErrors: Record<string, { message: string } | null> = {};

// Data returned by the fake for loadTrip (trip_members + trips).
let membershipRow: { id: string; role: string; status: string } | null = {
  id: '00000000-0000-0000-4000-000000000010',
  role: 'member',
  status: 'active',
};
let tripRow: { id: string; name: string; status: string; start_date: string; end_date: string; base_currency: string } | null = {
  id: '00000000-0000-0000-4000-000000000003',
  name: 'Test trip',
  status: 'planning',
  start_date: '2027-01-01',
  end_date: '2027-01-05',
  base_currency: 'INR',
};

function resetFake() {
  calls = [];
  rpcResults = {};
  rpcErrors = {};
  insertErrors = {};
  membershipRow = {
    id: '00000000-0000-0000-4000-000000000010',
    role: 'member',
    status: 'active',
  };
  tripRow = {
    id: '00000000-0000-0000-4000-000000000003',
    name: 'Test trip',
    status: 'planning',
    start_date: '2027-01-01',
    end_date: '2027-01-05',
    base_currency: 'INR',
  };
}

function buildClient() {
  // Captured by the last `from(...)` call so maybeSingle/single know which table.
  let lastTable = '';
  const chain = (resultOverride?: { data?: unknown; error?: unknown } | undefined) => ({
    eq: () => chain(resultOverride),
    maybeSingle: async () => {
      calls.push({ table: lastTable, method: 'select.maybeSingle' });
      if (resultOverride) return resultOverride;
      if (lastTable === 'trip_members') return { data: membershipRow, error: null };
      return { data: null, error: null };
    },
    single: async () => {
      calls.push({ table: lastTable, method: 'select.single' });
      if (resultOverride) return resultOverride;
      if (lastTable === 'trips') return { data: tripRow, error: null };
      return { data: null, error: null };
    },
  });
  const select = () => chain();
  const insert = (table: string) => {
    const doInsert = (body: unknown) => {
      calls.push({ table, method: 'insert', body });
      const err = insertErrors[table];
      const result = err
        ? { error: err }
        : { data: [{ id: '00000000-0000-0000-0000-000000000000' }], error: null };
      // Support both direct await (`.error`) and chained `.select().single()`.
      return Object.assign(result, { select: () => chain(result) });
    };
    return { insert: doInsert };
  };
  const from = (table: string) => {
    lastTable = table;
    return {
      select: (..._args: unknown[]) => select(),
      insert: (body: unknown) => insert(table).insert(body),
      update: (body: unknown) => {
        calls.push({ table, method: 'update', body });
        return { error: null, data: [] };
      },
      delete: () => ({
        eq: (_col: string, _val: unknown) => {
          calls.push({ table, method: 'delete' });
          return { error: null };
        },
      }),
    };
  };
  return {
    auth: {
      getUser: async () => ({
        data: { user: { id: '00000000-0000-0000-4000-000000000001' } },
        error: null,
      }),
    },
    from,
    rpc: async (name: string, _params: Record<string, unknown>) => {
      calls.push({ table: 'rpc', method: name });
      const err = rpcErrors[name];
      if (err) return { data: null, error: err };
      return { data: rpcResults[name], error: null };
    },
  };
}

vi.mock('@/lib/supabase/server', () => ({
  createClient: () => buildClient(),
}));
// data/trips.ts imports 'server-only', which throws outside a server
// component. The future-date check runs before computeTripBalances, so we
// only need the module to load without throwing.
vi.mock('@/lib/data/trips', () => ({
  computeTripBalances: async () => ({}),
}));

beforeEach(() => {
  resetFake();
});
afterEach(() => {
  vi.restoreAllMocks();
});

const MEMBER_ID = '00000000-0000-0000-4000-000000000001';
const OTHER_ID = '00000000-0000-0000-4000-000000000002';
const TRIP_ID = '00000000-0000-0000-4000-000000000003';

describe('recordSettlementPayment (Issue 1 - IST calendar date check)', () => {
  it('rejects a payment date that is in the future in IST', async () => {
    const { recordSettlementPayment } = await import('@/app/trips/actions');

    const result = await recordSettlementPayment(TRIP_ID, {
      fromUserId: MEMBER_ID,
      toUserId: OTHER_ID,
      amount: '100.00',
      paidOn: '2030-01-01',
      note: '',
    });

    expect(result.error).toMatch(/future/);
  });
});

describe('createTrip (Issue 2 - join-code retry surfaces an error)', () => {
  it('returns an error instead of silently creating an unjoinable trip when every invite insert fails', async () => {
    const { createTrip } = await import('@/app/trips/actions');
    // All 5 join-code insert attempts fail.
    insertErrors['trip_invites'] = { message: 'duplicate key value violates unique constraint' };

    const result = await createTrip({
      name: 'Himalayan trek',
      origin: 'Delhi',
      destination: 'Leh',
      startDate: '2027-06-01',
      endDate: '2027-06-10',
      baseCurrency: 'INR',
      estimatedPerPerson: '',
      firstLegMode: 'flight',
    });

    expect(result.error).toMatch(/invite code/);
    // The invite table was attempted 5 times (no early success).
    expect(calls.filter((c) => c.table === 'trip_invites' && c.method === 'insert').length).toBe(5);
  });
});
