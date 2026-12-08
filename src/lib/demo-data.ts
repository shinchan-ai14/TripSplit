/**
 * Pre-filled, read-only demo of the hackathon's sample scenario ("Rajasthan
 * Trip"), served at /demo with no login and no database.
 *
 * Only the RAW FACTS of the scenario are written here: who joined when, what
 * was paid by whom and when, and the route. Everything derived is calculated
 * by the same code the real app uses:
 *   - who shares each expense  -> membership.ts (late-joiner rule)
 *   - each person's share      -> split.ts (equal split, exact rounding)
 *   - balances                 -> balances.ts
 *   - minimised settlement     -> settlement.ts
 * So the demo proves the logic instead of showing hardcoded answers.
 */
import { equalSplit } from './split';
import { defaultEligibleParticipants, isEligible, type MembershipWindow } from './membership';
import { computeBalances } from './balances';
import { simplifyDebts, verifyConservation } from './settlement';
import { formatMoney, sumMinorUnits } from './money';
import { toPlainJSON } from './utils';
import { TRAVEL_MODES, EXPENSE_CATEGORIES, type ExpenseCategory, type TravelMode } from './types';

const TRIP_START = '2026-01-01';

interface DemoMember {
  user_id: string;
  name: string;
  role: 'admin' | 'member';
  joined_at: string;
  left_at: string | null;
  joinedVia: string;
}

interface DemoStopRaw {
  id: string;
  place_name: string;
  latitude: number;
  longitude: number;
  arrival_at: string | null;
  departure_at: string | null;
  stay: string;
  notes: string;
  addedOnDay: number | null;
  visit: string[];
  food: string[];
}

interface DemoLegRaw {
  from: string;
  to: string;
  mode: TravelMode;
  approx: string;
  distance: string;
  isNew: boolean;
}

interface DemoExpenseRaw {
  id: string;
  title: string;
  amount_minor_units: bigint;
  category: ExpenseCategory;
  expense_at: string;
  paid_by: string;
  is_fixed_cost: boolean;
  note: string;
}

const MEMBERS: DemoMember[] = [
  { user_id: 'aman', name: 'Aman', role: 'admin', joined_at: '2026-01-01T07:30:00+05:30', left_at: null, joinedVia: 'Created the trip' },
  { user_id: 'riya', name: 'Riya', role: 'member', joined_at: '2026-01-01T08:10:00+05:30', left_at: null, joinedVia: 'Invite link' },
  { user_id: 'karan', name: 'Karan', role: 'member', joined_at: '2026-01-01T08:25:00+05:30', left_at: null, joinedVia: 'Invite link' },
  { user_id: 'neha', name: 'Neha', role: 'member', joined_at: '2026-01-04T10:00:00+05:30', left_at: null, joinedVia: 'Invite link, mid-trip' },
];

const STOPS: DemoStopRaw[] = [
  {
    id: 'delhi', place_name: 'Delhi', latitude: 28.6139, longitude: 77.209,
    arrival_at: null, departure_at: '2026-01-01T09:00:00+05:30', stay: 'Starting point',
    notes: 'Morning train from New Delhi station.', addedOnDay: null,
    visit: ['India Gate', 'Chandni Chowk'], food: ['Chole bhature', 'Paranthe Wali Gali parathas'],
  },
  {
    id: 'jaipur', place_name: 'Jaipur', latitude: 26.9124, longitude: 75.7873,
    arrival_at: '2026-01-01T13:30:00+05:30', departure_at: '2026-01-03T08:30:00+05:30', stay: '2 nights',
    notes: 'Hotel booked in advance for the original three.', addedOnDay: null,
    visit: ['Amber Fort', 'Hawa Mahal', 'City Palace'], food: ['Dal baati churma', 'Pyaaz kachori'],
  },
  {
    id: 'ajmer', place_name: 'Ajmer', latitude: 26.4499, longitude: 74.6399,
    arrival_at: '2026-01-03T11:00:00+05:30', departure_at: '2026-01-03T16:00:00+05:30', stay: 'About 5 hours',
    notes: 'Inserted on Day 3 between Jaipur and Pushkar.', addedOnDay: 3,
    visit: ['Ajmer Sharif Dargah', 'Ana Sagar Lake'], food: ['Sohan halwa', 'Kadhi kachori'],
  },
  {
    id: 'pushkar', place_name: 'Pushkar', latitude: 26.4897, longitude: 74.5511,
    arrival_at: '2026-01-03T16:45:00+05:30', departure_at: '2026-01-05T08:00:00+05:30', stay: '2 nights',
    notes: 'Neha joins the group here on Day 4.', addedOnDay: null,
    visit: ['Pushkar Lake ghats', 'Brahma Temple', 'Savitri Temple at sunset'], food: ['Malpua', 'Lassi'],
  },
  {
    id: 'udaipur', place_name: 'Udaipur', latitude: 24.5854, longitude: 73.7125,
    arrival_at: '2026-01-05T14:30:00+05:30', departure_at: null, stay: '1 night, trip ends Day 6',
    notes: 'Final stop. Aman closes the trip here on Day 6.', addedOnDay: null,
    visit: ['City Palace', 'Boat ride on Lake Pichola', 'Bagore ki Haveli'], food: ['Gatte ki sabzi', 'Mirchi vada'],
  },
];

// Travel times and distances are approximate suggestions, not live data.
const LEGS: DemoLegRaw[] = [
  { from: 'delhi', to: 'jaipur', mode: 'train', approx: 'about 4.5 h', distance: 'about 280 km', isNew: false },
  { from: 'jaipur', to: 'ajmer', mode: 'car', approx: 'about 2.5 h', distance: 'about 135 km', isNew: true },
  { from: 'ajmer', to: 'pushkar', mode: 'car', approx: 'about 30 min', distance: 'about 15 km', isNew: true },
  { from: 'pushkar', to: 'udaipur', mode: 'bus', approx: 'about 6.5 h', distance: 'about 280 km', isNew: false },
];

const EXPENSES: DemoExpenseRaw[] = [
  {
    id: 'hotel', title: 'Jaipur hotel booking', amount_minor_units: 900000n, category: 'stay',
    expense_at: '2026-01-01T14:30:00+05:30', paid_by: 'aman', is_fixed_cost: true,
    note: 'Booked in advance as a fixed cost.',
  },
  {
    id: 'dinner', title: 'Dinner in Jaipur', amount_minor_units: 240000n, category: 'food',
    expense_at: '2026-01-02T20:30:00+05:30', paid_by: 'riya', is_fixed_cost: false,
    note: 'Split equally.',
  },
  {
    id: 'scooter', title: 'Scooter rental in Pushkar', amount_minor_units: 120000n, category: 'transport',
    expense_at: '2026-01-04T11:30:00+05:30', paid_by: 'karan', is_fixed_cost: false,
    note: 'Split equally among everyone on the trip at the time.',
  },
];

// India has no daylight saving, so a fixed +05:30 offset gives the India-time
// calendar date without depending on locale data being installed.
const IST_OFFSET_MS = 330 * 60 * 1000;
function dateKey(iso: string): string {
  return new Date(Date.parse(iso) + IST_OFFSET_MS).toISOString().slice(0, 10);
}

function dayNumber(iso: string): number {
  const ms = Date.parse(`${dateKey(iso)}T00:00:00Z`) - Date.parse(`${TRIP_START}T00:00:00Z`);
  return Math.round(ms / 86400000) + 1;
}

function when(iso: string): string {
  const ist = new Date(Date.parse(iso) + IST_OFFSET_MS);
  const h24 = ist.getUTCHours();
  const minutes = String(ist.getUTCMinutes()).padStart(2, '0');
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const time = `${h12}:${minutes} ${h24 < 12 ? 'am' : 'pm'}`;
  return `Day ${dayNumber(iso)}, ${time}`;
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

const money = (v: bigint) => formatMoney(v, 'INR');

export function buildDemo() {
  const windows: MembershipWindow[] = MEMBERS.map((m) => ({
    user_id: m.user_id,
    joined_at: m.joined_at,
    left_at: m.left_at,
  }));
  const nameOf = (id: string) => MEMBERS.find((m) => m.user_id === id)?.name ?? id;

  // --- Expenses: participants from the late-joiner rule, shares from equalSplit ---
  const splits: { expense_id: string; user_id: string; share_minor_units: bigint }[] = [];
  const expenses = EXPENSES.map((e) => {
    const participantIds = defaultEligibleParticipants(windows, e.expense_at);
    const shares = equalSplit(e.amount_minor_units, participantIds);
    for (const [user_id, share] of Object.entries(shares)) {
      splits.push({ expense_id: e.id, user_id, share_minor_units: share });
    }
    const excluded = MEMBERS.filter((m) => !isEligible(m, e.expense_at)).map((m) => ({
      name: m.name,
      reason:
        Date.parse(m.joined_at) > Date.parse(e.expense_at)
          ? `joined on ${when(m.joined_at)}, after this expense`
          : 'had already left the trip',
    }));
    return {
      id: e.id,
      title: e.title,
      category: EXPENSE_CATEGORIES.find((c) => c.value === e.category)?.label ?? e.category,
      isFixedCost: e.is_fixed_cost,
      note: e.note,
      amount: money(e.amount_minor_units),
      when: when(e.expense_at),
      day: `Day ${dayNumber(e.expense_at)}`,
      paidBy: nameOf(e.paid_by),
      shares: MEMBERS.filter((m) => shares[m.user_id] !== undefined).map((m) => ({
        name: m.name,
        share: money(shares[m.user_id] as bigint),
      })),
      excluded,
    };
  });

  // --- Balances and minimised settlement ---
  const balances = computeBalances(
    MEMBERS.map((m) => m.user_id),
    EXPENSES.map((e) => ({ id: e.id, paid_by: e.paid_by, amount_minor_units: e.amount_minor_units })),
    splits
  );
  const net: Record<string, bigint> = {};
  for (const [id, b] of Object.entries(balances)) net[id] = b.netBalance;
  const settlement = simplifyDebts(net);
  const conservationOk = verifyConservation(net, settlement);

  const total = sumMinorUnits(EXPENSES.map((e) => e.amount_minor_units));
  const categoryTotals: Record<string, bigint> = {};
  const dayTotals: Record<string, bigint> = {};
  for (const e of EXPENSES) {
    categoryTotals[e.category] = (categoryTotals[e.category] ?? 0n) + e.amount_minor_units;
    const key = dateKey(e.expense_at);
    dayTotals[key] = (dayTotals[key] ?? 0n) + e.amount_minor_units;
  }

  const people = MEMBERS.map((m) => {
    const b = balances[m.user_id];
    const n = b?.netBalance ?? 0n;
    return {
      id: m.user_id,
      name: m.name,
      role: m.role,
      joined: when(m.joined_at),
      joinedVia: m.joinedVia,
      paid: money(b?.paid ?? 0n),
      consumed: money(b?.consumed ?? 0n),
      net: money(n < 0n ? -n : n),
      direction: n > 0n ? 'receives' : n < 0n ? 'pays' : 'settled',
    };
  });

  const transfers = settlement.map((t) => ({ from: nameOf(t.from), to: nameOf(t.to), amount: money(t.amount) }));

  // --- Itinerary ---
  const stops = STOPS.map((s) => ({
    id: s.id,
    place_name: s.place_name,
    latitude: s.latitude,
    longitude: s.longitude,
    arrival: s.arrival_at ? when(s.arrival_at) : null,
    departure: s.departure_at ? when(s.departure_at) : null,
    stay: s.stay,
    notes: s.notes,
    addedOnDay: s.addedOnDay,
    visit: s.visit,
    food: s.food,
  }));
  const legs = LEGS.map((l) => ({
    from: l.from,
    to: l.to,
    mode: l.mode,
    modeLabel: TRAVEL_MODES.find((t) => t.value === l.mode)?.label ?? l.mode,
    approx: l.approx,
    distance: l.distance,
    isNew: l.isNew,
  }));

  // --- The 9 steps of the sample scenario, with computed numbers ---
  const byId = (id: string) => expenses.find((e) => e.id === id);
  const shareSummary = (id: string) => {
    const e = byId(id);
    if (!e) return '';
    const unique = Array.from(new Set(e.shares.map((s) => s.share)));
    return unique.length === 1
      ? `${unique[0]} each for ${listNames(e.shares.map((s) => s.name))}`
      : e.shares.map((s) => `${s.name} ${s.share}`).join(', ');
  };
  const neha = MEMBERS.find((m) => m.user_id === 'neha');
  const nehaSkipped = expenses.filter((e) => e.excluded.some((x) => x.name === 'Neha')).map((e) => e.title);

  const story = [
    {
      day: 'Day 1',
      title: 'Aman creates the trip',
      text: 'Aman creates Rajasthan Trip (Day 1 to 6) with the route Delhi → Jaipur → Pushkar → Udaipur and shares the invite link. Riya and Karan join through it.',
    },
    {
      day: 'Day 1',
      title: 'Travel modes are set',
      text: 'Delhi → Jaipur by train, Jaipur → Pushkar by cab, Pushkar → Udaipur by bus.',
    },
    {
      day: byId('hotel')?.day ?? 'Day 1',
      title: 'Jaipur hotel added as a fixed cost',
      text: `Aman pays ${byId('hotel')?.amount} for the Jaipur hotel booking. Only the three people on the trip at that time share it: ${shareSummary('hotel')}.`,
    },
    {
      day: byId('dinner')?.day ?? 'Day 2',
      title: 'Riya pays for dinner',
      text: `Riya pays ${byId('dinner')?.amount} for dinner in Jaipur, split equally: ${shareSummary('dinner')}.`,
    },
    {
      day: 'Day 3',
      title: 'Ajmer is added mid-route',
      text: 'The group inserts Ajmer between Jaipur and Pushkar. The Jaipur → Pushkar cab leg becomes two legs, Jaipur → Ajmer and Ajmer → Pushkar, both by cab. The other legs keep their modes.',
    },
    {
      day: neha ? `Day ${dayNumber(neha.joined_at)}` : 'Day 4',
      title: 'Neha joins through the link',
      text: `Neha joins with the invite link. Her join time is recorded: ${neha ? when(neha.joined_at) : 'Day 4'}.`,
    },
    {
      day: byId('scooter')?.day ?? 'Day 4',
      title: 'Karan pays for scooters',
      text: `Karan pays ${byId('scooter')?.amount} for a scooter rental, split among all four: ${shareSummary('scooter')}. Neha is not charged for the ${listNames(nehaSkipped.map((t) => t.toLowerCase()))}, because they happened before she joined.`,
    },
    {
      day: 'Extra',
      title: 'Suggestions and map',
      text: 'Every stop lists places to visit, local food and approximate travel times, and the whole route is shown on a map. See the Itinerary tab.',
    },
    {
      day: 'Day 6',
      title: 'Aman closes the trip',
      text: `Total spend is ${money(total)}. Minimised settlement: ${transfers.map((t) => `${t.from} pays ${t.to} ${t.amount}`).join('; ')}.`,
    },
  ];

  return {
    trip: {
      name: 'Rajasthan Trip',
      route: STOPS.map((s) => s.place_name).join(' → '),
      dates: 'Day 1 to Day 6 (1 to 6 Jan 2026)',
      closedNote: 'Closed by Aman on Day 6',
    },
    stats: {
      total: money(total),
      perPerson: money(total / BigInt(MEMBERS.length)),
      expenseCount: EXPENSES.length,
      memberCount: MEMBERS.length,
    },
    story,
    people,
    transfers,
    conservationOk,
    expenses,
    stops,
    legs,
    // Raw (stringified) figures for the shared analytics component.
    analytics: toPlainJSON({
      totalCost: total.toString(),
      balances,
      settlement,
      categoryTotals,
      dayTotals,
    }),
    analyticsMembers: MEMBERS.map((m) => ({ user_id: m.user_id, profile: { display_name: m.name } })),
  };
}

export type DemoData = ReturnType<typeof buildDemo>;
