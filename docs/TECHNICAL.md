# TripSplit: technical details

The short overview is in the main [README](../README.md). This file has the full design notes, schema and audit log.

<p align="center"><img src="../public/brand/tripsplit-logo.png" alt="TripSplit logo" width="200" /></p>

<h3 align="center">Plan together. Travel together. Split fairly.</h3>

<p align="center">
  <a href="https://trip-split-4bgx.vercel.app/"><b>Live site</b></a> ·
  <a href="https://trip-split-4bgx.vercel.app/demo"><b>Demo trip (no login)</b></a> ·
  <a href="https://github.com/shinchan-ai14/TripSplit"><b>GitHub</b></a>
</p>

TripSplit is a group trip planner and expense splitter built for the **GDG IIT Patna × Hack2Skill** hackathon. A group plans a route with any number of stops and a travel mode for every leg, logs shared costs as the trip goes on, and gets a fair settlement with the fewest payments at the end, even when people join late or leave early.

**Live:** https://trip-split-4bgx.vercel.app/
**Try it without an account:** https://trip-split-4bgx.vercel.app/demo shows the problem statement's Rajasthan Trip, pre-filled and calculated by the app's own code.

## Screenshots

| Landing page | Dashboard |
|---|---|
| ![Landing page](docs/screenshots/landing.png) | ![Dashboard](docs/screenshots/dashboard.png) |
| **Itinerary** | **Analytics and settlement** |
| ![Itinerary with stops and travel modes](docs/screenshots/itinerary.png) | ![Analytics charts and final settlement](docs/screenshots/analytics.png) |

## Core features (problem statement section 4)

**Trips and groups**
- Create a trip with name, origin, destination, dates and base currency (INR, USD, EUR, GBP).
- Invite with a shareable link or an 8-character join code. People can join an ongoing trip at any time; the exact join time is recorded.
- Members can be marked as left from a chosen time, or leave themselves, so they are not charged for later expenses. History is kept, never deleted.
- Two roles: **Trip Admin** (settings, members, roles, closing the trip) and **Member**. Rules are enforced on the server and in the database, not just by hiding buttons.
- Everyone sees the same data, with **real-time sync** (Supabase Realtime) and a Live/Offline indicator.

**Multi-stop routes**
- Origin, destination and any number of stops in between.
- Add, edit, remove and drag to reorder stops, including inserting a stop in the middle of the route.
- A travel mode for every leg: car/cab, bus, train, flight, bike/two-wheeler or walking.
- Each stop has arrival and departure date and time, length of stay and notes. Times must fall within the trip dates.
- List view and map view (OpenStreetMap) with numbered stops.

**Expenses**
- Title, amount, category (stay, food, transport, activities, shopping, other), date and time, who paid and who it is split among.
- **Equal split** among selected people, or **exact amounts** per person (must add up to the total).
- Fixed costs known in advance (hotels, cabs, rentals, tickets) can be entered up front for the people who must pay.
- Edit and delete expenses, filter by category, day, payer or participant.

**Balances and settlement**
- Every member's running balance: what they paid, their share, and whether they owe or are owed.
- When the admin closes the trip: total cost, average per person, a category chart, a day-wise trend, paid versus share per person, and the **minimum set of payments** to settle up.
- Record payments (full or partial); the remaining settlement updates straight away.

## How the money logic works

All money logic is deterministic TypeScript in `src/lib/`, fully unit-tested. No AI is used to calculate anything.

**Late joiners and early leavers.** A person is included in an expense by default only if `joined_at ≤ expense time < left_at` (or they have not left). Actual times are compared, not just days, so someone who joins at 10 am is not charged for a 9 am breakfast on the same day. Only an admin can include someone outside their window; that share is flagged as an admin override. The saved split never changes when membership changes later.

**Exact rounding.** Amounts are stored as whole paise (integers), never decimals. An equal split gives everyone `total ÷ people` and hands the leftover paise to the first people in a fixed order, so the shares always add up to the total exactly. For example ₹1,000.01 among 3 becomes ₹333.34, ₹333.34 and ₹333.33.

**Balances.** For each person, balance = what they paid − their share of expenses, adjusted for recorded payments. Positive means they should receive money, negative means they owe. A payer who is also in the split just has both, so their own share is never "owed to themselves". All balances always add up to zero.

**Debt simplification.** The settlement looks for the fewest payments that bring everyone to zero. For up to 10 people with a non-zero balance it searches every pairing (exact minimum); for bigger groups it uses a fast greedy method. Circular debts (A→B→C→A) cancel out automatically. For the sample Rajasthan Trip it gives: Riya pays Aman ₹1,700, Karan pays Aman ₹2,900, Neha pays Aman ₹300.

## Edge cases handled (section 5)

| Scenario | What TripSplit does |
|---|---|
| Person joins mid-trip | Not charged for earlier expenses unless an admin includes them |
| Person leaves early | Not charged for expenses after they left |
| Expense split among some people | Only those people's balances change |
| Payer is also in the split | Their own share is not counted as owed to themselves |
| Amounts that don't divide evenly | Leftover paise assigned so the total matches exactly |
| Circular debts | Cancelled out in the final settlement |
| Two people editing at once | Expenses use a version check; route edits run in one locked database transaction, so nothing is overwritten or corrupted |
| New stop between two stops | Order updates for everyone; other legs keep their travel mode |
| Travel mode changed | Saved for that leg and shown to everyone |

## Extra features

- **No-login demo** of the sample scenario at `/demo`, with places to visit, local food and approximate travel times for each stop, plus a route map.
- **Leave trip** for any member, and **End trip early** for the admin (reopen any time from Settings).
- **Group budget** with a progress bar, and an optional **estimated cost per person** compared with your share so far.
- **Activity timeline** of trip events (joins, stops, expenses, payments).
- **Map coordinates from the place name** using OpenStreetMap search; the itinerary still works if that service is down.
- **Light and dark mode**, remembered per device.
- **Mobile-first layout** with a bottom navigation bar on phones.
- **Closed trips are read-only** until an admin reopens them.
- **Link previews** with the logo when an invite link is shared.
- **Accessibility:** WCAG AA colour contrast, keyboard navigation, screen-reader labels and data tables behind every chart.
- **Security:** row level security on every table, server-side checks on every action, random join codes and a Content Security Policy.

## Tech stack

Next.js 14 (App Router) · TypeScript · Tailwind CSS · Radix UI · Recharts · dnd-kit · Leaflet + OpenStreetMap · Supabase (PostgreSQL, Auth, Realtime, Row Level Security) · Vitest · Vercel

## Run it locally

1. Clone the repo and install: `npm install`
2. Create a free project at [supabase.com](https://supabase.com). In the **SQL Editor**, run the files in `supabase/migrations/` in order, `0001` to `0006`.
3. For quick testing, turn off **Authentication → Sign In / Providers → Confirm email**.
4. Copy `.env.example` to `.env.local` and fill in the values below.
5. Start it: `npm run dev`, then open http://localhost:3000
6. Optional: `npm run seed` adds the Rajasthan Trip with demo accounts. `npm test` runs the test suite.

## Environment variables

See `.env.example`. No real keys are committed.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase public (anon) key |
| `NEXT_PUBLIC_APP_URL` | Site address, used in invite and email links |
| `SUPABASE_SERVICE_ROLE_KEY` | Only for `npm run seed`; never needed by the deployed site |

## More detail

The database schema, security rules, test list and full change log are in [docs/TECHNICAL.md](docs/TECHNICAL.md).


## 24. Code structure (refactor)

```
src/
├── app/trips/actions/      Server actions, one file per area
│   ├── index.ts            Re-exports (import from '@/app/trips/actions')
│   ├── context.ts          Shared access checks: loadTrip, guard, logActivity (server-only)
│   ├── trips.ts · members.ts · itinerary.ts · expenses.ts · payments.ts
├── components/
│   ├── ui/                 Design-system pieces, incl. ConfirmDialog used for every destructive action
│   └── trip/
│       ├── itinerary/      StopCard, LegRow, StopFormDialog
│       └── expenses/       ExpenseCard, ExpenseFilterBar, ExpenseFormDialog
└── lib/                    Pure, framework-free logic (all unit-tested)
    ├── stop-form.ts        Stop form validation, durations, insertion points
    ├── expense-form.ts     Expense form validation, split previews, list filters
    ├── geocode.ts          Optional OpenStreetMap lookup with injectable fetch
    └── members.ts          Member display-name helpers
```

- No file over ~360 lines; the two biggest components were split from ~650 lines to under 290.
- Duplicated helpers were merged: one `isUuid`, one redirect-safety check, one member-name lookup,
  one confirmation dialog.
- Tooling: stricter ESLint rules, Prettier and EditorConfig settings, and a GitHub Actions workflow
  (`.github/workflows/ci.yml`) that runs the type check, lint, tests and a production build on every push.
- New tests: `stop-form.test.ts`, `expense-form.test.ts`, `helpers.test.ts`.
