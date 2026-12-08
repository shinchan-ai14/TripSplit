<p align="center"><img src="public/brand/tripsplit-logo.png" alt="TripSplit logo" width="220" /></p>

# TripSplit

**Plan Together. Travel Together. Split Fairly.**

TripSplit is a collaborative group-trip planner and expense-settlement app built for the
**GDG IIT Patna × Hack2Skill TripSplit hackathon**. Friends traveling together can plan a
multi-stop route with per-segment travel modes, track shared expenses as the trip progresses
(even as people join mid-trip or leave early), see live running balances, and get a fair,
minimal-transaction settlement when the trip ends.

> **Status of this submission.** This repository contains the complete, real application
> source code — database schema, RLS policies, every page, and (most importantly) the
> financial logic — written and unit-tested. It has **not yet been connected to a live
> Supabase project or deployed**, because doing that requires credentials only you can
> provide (your own free Supabase project and Vercel account). See **Deployment status**
> at the bottom for exactly what remains and how long it takes.

---

## 1. Problem being solved

Group trips are fun to plan and painful to settle: plans live in chat, costs live in
someone's notes app, and at the end someone spends hours figuring out who owes whom. Real
trips also have multiple stops, mixed transport modes, and people who join late or leave
early. TripSplit solves all of this with one shared, database-backed workspace per trip.

## 2. Feature list

**Trip & group management**
- Create a trip (name, origin, destination, dates, base currency: INR/USD/EUR/GBP).
- Shareable invite link **and** join code; join an ongoing trip at any time.
- Two roles: **Trip Admin** and **Member**, enforced server-side (RLS + server actions),
  not just hidden buttons.
- Mark a member as "left" with an exact timestamp (membership history is kept, never
  deleted) and reactivate them later.
- **Leave a trip mid-trip**: any member can leave from the trip header. They stop being
  included in new expenses from that moment, keep their history, and can still view the
  trip. The last admin must hand over admin rights before leaving.
- **End trip early** (admin): closes the trip before its planned end date and moves the
  end date to today, so the final analytics and settlement appear immediately.
- **Estimated cost per person**: optional, set when creating a trip (or later in Settings),
  and shown on the Overview next to your actual share so far. It never affects balances.
- **Top bar on every page**: your name, a Dashboard link, Switch account and Log out.

**Multi-stop itinerary**
- Unlimited intermediate stops: Origin → Stop 1 → … → Destination.
- Add / edit / delete / drag-and-drop reorder stops, including inserting a stop in the
  middle of an existing route (the Day-3 "insert Ajmer between Jaipur and Pushkar" case
  from the brief).
- Independent travel mode per segment: car/cab, bus, train, flight, bike, walking.
- List view and an OpenStreetMap/Leaflet map view with numbered markers and a route line.

**Expense tracking**
- Title, amount, category (stay/food/transport/activities/shopping/other), date & time,
  payer, participants, split type, optional description, optional fixed-cost flag.
- **Equal split** and **exact-amount split**, both computed in integer minor units
  (paise/cents) — never floating point — so shares always sum exactly to the total.
- **Late-joiner / early-departure rule**: a person is only a *default* participant in an
  expense when `joined_at <= expense_at < left_at (or left_at is null)`. An Admin can
  explicitly override this to include someone historically.
- Filter by category, date, and who paid; chronological expense list.

**Live balances & settlement**
- Every member's paid / consumed / net balance, computed from real ledger rows, always.
- A deterministic debt-simplification algorithm (no LLM, ever) that finds the **minimum
  number of transfers** to settle everyone up — verified against the hackathon brief's own
  worked example (see **Settlement algorithm** below).
- Recording an actual payment is stored separately from the generated suggestion, and the
  outstanding plan recalculates immediately.

**Analytics (on trip close)**
- Total cost, expense count, participant count, average spend/person, total paid,
  outstanding amount.
- Category-wise pie chart, day-wise spending trend (with highest-spending day), and a
  paid-vs-consumed bar chart per person — all from Recharts, all computed from real rows.

**Realtime collaboration**
- Supabase Realtime subscriptions refresh every trip member's view automatically when
  anyone adds an expense, edits the route, or changes membership — no manual refresh
  needed.

## 3. Tech stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript (strict mode) |
| Styling / UI | Tailwind CSS + a small hand-written shadcn/ui-style component set (Radix primitives) |
| Forms / validation | React Hook Form + Zod |
| Charts | Recharts |
| Drag & drop | @dnd-kit |
| Maps | Leaflet + react-leaflet + OpenStreetMap tiles (free, no API key) |
| Backend / DB | Supabase (PostgreSQL), Supabase Auth, Supabase Realtime, Row Level Security |
| Deployment target | Vercel (app) + Supabase (backend) |
| Tests | Vitest |

## 4. Application architecture

```
tripsplit/
├── src/
│   ├── app/
│   │   ├── page.tsx                      # Landing page
│   │   ├── (auth)/login|signup|reset-password/...
│   │   ├── dashboard/page.tsx             # Dashboard (trip list, balances)
│   │   ├── join/[code]/page.tsx           # Join-by-link flow
│   │   └── trips/
│   │       ├── new/page.tsx               # Create-trip wizard
│   │       ├── actions.ts                 # ALL mutations (server actions)
│   │       └── [tripId]/
│   │           ├── layout.tsx             # Tab nav + realtime subscription
│   │           ├── page.tsx               # Overview
│   │           ├── itinerary/             # Route planner (list/map, DnD)
│   │           ├── expenses/              # Expense tracker
│   │           ├── balances/              # Live balances + settlement
│   │           ├── analytics/             # Charts (Recharts)
│   │           ├── members/               # Members, invites, roles
│   │           └── settings/              # Budget, close/reopen trip
│   ├── components/
│   │   ├── ui/                            # Button, Card, Dialog, Select, Tabs, ...
│   │   └── trip/                          # Feature components (itinerary editor, map, etc.)
│   └── lib/
│       ├── money.ts         # decimal <-> integer minor units, NEVER floats
│       ├── split.ts         # equal / exact split algorithms
│       ├── membership.ts    # late-joiner / early-departure eligibility
│       ├── balances.ts      # paid/consumed/net balance computation
│       ├── settlement.ts    # debt-simplification (min-transaction settlement)
│       ├── permissions.ts   # centralised role/permission checks
│       ├── validations.ts   # Zod schemas shared by client & server
│       ├── types.ts         # shared TS types mirroring the DB schema
│       ├── data/trips.ts    # all read queries (server-only)
│       ├── supabase/        # browser / server / middleware Supabase clients
│       └── tests/           # Vitest unit tests for the 5 files above
├── supabase/migrations/
│   ├── 0001_schema.sql      # 11 tables, constraints, indexes, triggers
│   ├── 0002_rls.sql         # RLS policies + 3 security-definer RPCs
│   └── 0003_realtime.sql    # enables Realtime on the live-collaboration tables
├── scripts/seed-demo.ts     # seeds the hackathon's own "Rajasthan Trip" scenario
└── .env.example
```

Financial logic is deliberately isolated in `src/lib/` with **zero UI or Supabase
imports**, so it can be (and is) unit-tested in complete isolation and never duplicated.

## 5. Database schema overview

11 tables, all with UUID primary keys, foreign keys with appropriate cascade behaviour,
indexes on every foreign key and common filter column, and check constraints for every
enum-like field:

`profiles` · `trips` · `trip_members` · `trip_invites` · `route_stops` · `route_legs` ·
`expenses` · `expense_splits` · `expense_receipts` · `settlement_payments` · `activity_logs`

Key design decisions:
- **All money columns are `bigint` minor units** (e.g. paise), never `numeric`/`float`.
- **`trip_members` is never deleted** — a departure is `status='left'` + `left_at`, so
  historical expenses and balances stay correct forever.
- **`expense_splits` stores the actual resolved participants and shares** for an expense,
  not a live re-computation — so a later membership change never silently rewrites history.
  `is_historical_override` flags an Admin's explicit override.
- **Optimistic concurrency**: `trips.version` and `expenses.version` auto-increment via a
  trigger on every update, so concurrent-edit detection is possible at the application layer.
- **RLS on every table.** Two `security definer` helper functions
  (`is_trip_member`, `is_trip_admin`) avoid recursive-policy issues. Three RPCs
  (`validate_invite`, `join_trip_via_invite`, `mark_member_left`) handle the operations that
  need atomicity or a safe non-member lookup path.

## 6. Late-joiner & early-departure logic

A trip member row has `joined_at` and `left_at` (nullable) timestamps — **real timestamps,
not calendar days**. An expense's default participant eligibility is:

```
eligible  <=>  joined_at <= expense_at   AND   (left_at IS NULL OR expense_at < left_at)
```

This is deliberately timestamp-based, not date-based: an expense on the same calendar day
as someone's join is still evaluated by actual time (`src/lib/membership.ts`, tested in
`src/lib/tests/membership.test.ts`). An Admin can explicitly add someone to an expense that
predates their join (or exclude someone who'd otherwise default in) — see
`resolveParticipants()` — and that choice is persisted as the real `expense_splits` rows,
so it is never silently undone later.

## 7. Expense-splitting algorithm

All money arithmetic happens in `src/lib/money.ts` and `src/lib/split.ts`, entirely in
`BigInt` integer minor units — the decimal string a user types is converted once via
string parsing (never `parseFloat`), so the classic `0.1 + 0.2 !== 0.3` float bug is
structurally impossible.

- **Equal split**: `base = total / n`, `remainder = total % n`; participant ids are sorted
  and the first `remainder` of them get one extra minor unit each. Deterministic regardless
  of input order; shares always sum exactly to the total.
- **Exact split**: caller-supplied per-person amounts are summed and the expense is
  **rejected outright** if they don't match the total exactly — never silently rescaled.

## 8. Balance calculation

`src/lib/balances.ts`: for each member, `paid` = sum of expenses they're `paid_by`,
`consumed` = sum of their `expense_splits` shares, `netBalance = paid - consumed`
(adjusted for any confirmed `settlement_payments`). A payer who is also a participant
simply has both a `paid` and a `consumed` entry — their own share is never counted as
money owed to themselves. **Invariant, enforced by construction and checked in tests:**
the sum of every member's net balance is always exactly zero.

## 9. Debt-simplification (settlement) algorithm

`src/lib/settlement.ts` — **100% deterministic TypeScript, no LLM involved, ever.**

- For typical group sizes (≤10 people with a nonzero balance): an exact,
  branch-and-bound DFS ("Optimal Account Balancing") that explores every way to pair a
  debtor with a creditor and keeps the branch with the fewest transactions. This is
  provably optimal for the group sizes a real trip has.
- For unusually large groups (>10): a deterministic greedy fallback (largest creditor ↔
  largest debtor, repeat) — not guaranteed minimal, but always conserves every balance
  exactly and runs in O(n log n).
- `verifyConservation()` double-checks that a generated plan's transfers exactly reproduce
  the input net balances before it's ever shown to a user.

**This was verified against the hackathon brief's own worked example** (Aman +₹1,000, Riya
+₹500, Karan −₹900, Neha −₹600) and produces exactly the plan the brief describes:
`Karan → Aman ₹900`, `Neha → Aman ₹100`, `Neha → Riya ₹500` — see
`src/lib/tests/settlement.test.ts`.

## 10. Implemented edge cases

| Case | Handling |
|---|---|
| Late joiner | Excluded from earlier expenses by default (`membership.ts`) |
| Early departure | Excluded from later expenses by default; history preserved, not deleted |
| Admin historical override | `resolveParticipants()` + `is_historical_override` flag |
| Partial participation | Only selected participants get a split row |
| Payer is also a participant | `paid` and `consumed` tracked independently per person |
| Equal split remainder | Deterministic extra-minor-unit distribution, sum always exact |
| Exact split mismatch | Rejected with `EXACT_SPLIT_MISMATCH` before it's ever saved |
| Circular debts (A→B→C→A) | Net balances collapse them; settlement finds the true minimum |
| Concurrent edits | `version` columns + RLS; server actions always re-check live DB state |
| Insert stop mid-route | `addStop()` shifts `stop_order` and rebuilds only the affected legs |
| Delete stop mid-route | Re-sequences remaining stops and reconnects the surrounding legs |
| Change travel mode | `setLegTravelMode()` updates just that leg, independent of others |
| Invalid/expired/exhausted invite | `join_trip_via_invite()` RPC raises a specific, user-facing error |
| Non-member accessing trip data | RLS denies it at the database layer, not just hidden UI |
| Non-admin attempting admin action | Every server action re-checks role server-side |
| Admin closes trip | `closeTrip()` timestamps `closed_at`; analytics/settlement freeze-view |
| Refresh / open on another device | Pure server-rendered reads; no client-only state |
| Settlement payment marked paid | Stored in `settlement_payments`; outstanding plan recalculates live |

## 11. Automated tests

`npm test` runs Vitest unit tests covering exactly the areas the brief asks for:

- `money.test.ts` — decimal⇄minor-unit conversion, no float drift, formatting.
- `split.test.ts` — equal split (even & with remainder, order-independent), exact split
  (accepted & rejected), negative-share rejection.
- `membership.test.ts` — the hackathon's own Aman/Riya/Karan/Neha join-timeline, same-day
  boundary timing, early-departure inclusive boundary, admin overrides.
- `balances.test.ts` — the full demo-trip scenario end to end, payer-is-participant case,
  confirmed-payment adjustment, zero-sum conservation invariant.
- `settlement.test.ts` — the brief's own worked example (exact 3-transaction match),
  circular-debt collapse, zero-transaction case, key-order independence, large-group
  greedy fallback.

All of this logic was additionally hand-verified against the exact numbers in this
README with an executable scratch script before being committed, so the algorithms are
known-correct independent of the test harness as well.

## 12. Extra features implemented

- **Group budget**: optional overall trip budget with remaining-budget display on Overview.
- **Activity timeline**: chronological log of trip/member/expense events.
- **Fixed-cost flag**: expenses known in advance (bookings) are flagged distinctly.
- **Map view**: Leaflet + OpenStreetMap with numbered route markers and a connecting line,
  with a graceful fallback message when stops have no coordinates yet (itinerary still
  works normally either way).
- **Join by link or code**: a dedicated `/join/[code]` landing page in addition to the
  in-app "Join a trip" dialog.

## 13. Environment variables

See `.env.example`:

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=      # server-only, used by the seed script
NEXT_PUBLIC_APP_URL=
```

## 14. Local setup

1. **Create a free Supabase project** at supabase.com.
2. **Run the migrations**, in order, in the Supabase SQL editor (or via the Supabase CLI):
   `supabase/migrations/0001_schema.sql` → `0002_rls.sql` → `0003_realtime.sql` → `0004_fix_permissions.sql` → `0005_leave_trip_and_estimates.sql` → `0006_validation_and_security.sql`.
3. Copy `.env.example` to `.env.local` and fill in your project's URL, anon key, and
   (for seeding only) service role key from **Project Settings → API**.
4. Install dependencies and run:
   ```bash
   npm install
   npm run dev
   ```
5. Open `http://localhost:3000`, sign up, and create a trip — or seed the demo scenario:
   ```bash
   npm run seed
   ```
   This creates 4 real Supabase Auth users (`aman@tripsplit.demo` … `neha@tripsplit.demo`,
   password `TripSplit2026!`) and the full "Rajasthan Trip" scenario from the hackathon
   brief, with balances and settlement computed live by the app — nothing is hardcoded.
6. Run the test suite: `npm test`. Type-check: `npm run typecheck`. Lint: `npm run lint`.
   Production build: `npm run build`.

## 15. Deploying

1. Push this repository to GitHub.
2. Import it into Vercel, set the four environment variables above in the Vercel project
   settings, and deploy — Next.js App Router projects deploy on Vercel with zero config.
3. Supabase itself needs no separate deployment; it's already a hosted Postgres + Auth +
   Realtime backend once you've run the migrations.

## 16. Deployment status (honesty section)

**Not yet deployed.** This codebase was written and its financial algorithms were
hand-verified, but it has not been run against a live Supabase project or built on Vercel
in this environment, because:
- No Supabase project credentials exist yet — step 14.1–14.3 above takes about five
  minutes on a free Supabase account.
- No Vercel account/GitHub remote is connected here — step 15 takes about five minutes
  once the code is pushed to a repository.

**What has been verified**, independent of a running server: every function in
`src/lib/` (money, split, membership, balances, settlement) was executed against real
numeric scenarios — including the hackathon brief's own worked settlement example — with
assertions, and those exact scenarios are captured as the permanent Vitest suite in
`src/lib/tests/`. Running `npm install && npm test` after cloning will execute that same
suite and should pass without modification.

**What a judge should do to see it live**: follow **Local setup** above (≈10 minutes with
a free Supabase account), or deploy to Vercel (≈5 more minutes) for a public URL.

## 17. Demo credentials

After running `npm run seed`:

| Email | Role | Notes |
|---|---|---|
| aman@tripsplit.demo | Admin | Created the trip |
| riya@tripsplit.demo | Member | Joined Day 1 |
| karan@tripsplit.demo | Member | Joined Day 1 |
| neha@tripsplit.demo | Member | Joined Day 4 — correctly excluded from Day 1–2 expenses |

Password for all demo accounts: `TripSplit2026!`

No real user data is used anywhere in the seed script.

## 18. Troubleshooting: signup/login failing with "email rate limit exceeded" or stuck on login

Supabase projects use a shared, heavily-rate-limited email service by default (a
handful of emails per hour) for sign-up confirmation and password-reset mail. On a
fresh project this limit is hit almost immediately during testing, which causes two
symptoms:

- **Sign-up fails outright** with the error `email rate limit exceeded`.
- **Login fails** with `Email not confirmed` — the account was created, but Supabase
  requires clicking a confirmation link in an email that was never delivered (same
  rate limit). The login error used to be hidden behind a generic "Incorrect email or
  password" message; this has been fixed so the real reason is shown.

**Fix for local testing / hackathon demos** — in your Supabase project dashboard:
**Authentication → Providers → Email**, turn **Confirm email** OFF. New accounts can
then log in immediately after signing up, with no email involved. For a real
production deployment, configure your own SMTP provider instead
(**Authentication → Settings → SMTP Settings**) so confirmation/reset emails send
reliably without Supabase's shared-service limits.

The **"Explore Demo"** button on the landing page signs in directly as the seeded
`aman@tripsplit.demo` account (`scripts/seed-demo.ts`) — it does not depend on email
at all. If you see "The demo account is not set up on this deployment yet," it means
`npm run seed` has not been run against this Supabase project yet.

## 19. No-login demo (`/demo`)

The **Explore Demo** button opens `/demo`, a public, read-only page with the hackathon's
sample scenario pre-filled: the Rajasthan Trip, Ajmer inserted on Day 3, Neha joining on
Day 4, the three expenses and the Day 6 close. It needs no login and no database.

Only the raw facts of the scenario are written in `src/lib/demo-data.ts`. Who shares each
expense, each share, every balance and the minimised settlement are calculated by the same
`membership.ts`, `split.ts`, `balances.ts` and `settlement.ts` code the real app uses. The
page also lists places to visit, local food and approximate travel times for each stop.


## 20. Bug and security audit (fixes)

Run `supabase/migrations/0006_validation_and_security.sql` once in the Supabase SQL editor
to apply the database side of these fixes. It is safe to run more than once.

**Dates and times**
- Stop arrival and departure times must fall within the trip dates, and departure cannot be
  before arrival. Checked in the form (the date picker is limited to the trip), in the server
  action, and by a database trigger. A trip from 1 to 5 Jan allows 1 Jan 00:00 to 5 Jan 23:59 IST.
- Expense dates must also fall within the trip dates (same three layers).
- A trip cannot end before it starts, cannot be longer than a year, and impossible dates
  such as 30 Feb are rejected.
- A member cannot be marked as left before the time they joined.
- Payment dates cannot be in the future or before the trip started.
- Date-and-time fields used to default to UTC shown as local time, so in India they were 5½ hours
  early. An expense added "now" could be dated before a member joined and wrongly exclude them.
  The fields now use local time.
- Times typed for stops were saved without a timezone and shifted by 5½ hours. Fixed.
- Pages rendered on the server showed dates in UTC, and day-wise analytics grouped late-night
  expenses under the previous day. All dates are now shown and grouped in India time.

**Money**
- "Mark as paid" recorded 100 times the real amount (paise were treated as rupees). Fixed. A
  payment can now be partial but never more than is outstanding, and the date is recorded.
- Negative budgets, zero or oversized amounts, and exact splits with zero shares are rejected.
- The server now works out every share itself and checks that everyone in a split, and the
  payer, is a trip member. Previously any user ID could be put into a split.

**Late joiners and admin overrides**
- The expense form shows who was on the trip at the chosen time. People who joined later or had
  already left are greyed out. Only an admin can include them, and those shares are flagged as
  admin overrides. The server enforces this, so a member cannot bypass it.
- Rejoining after leaving now starts a new stay from the rejoin time, so you are not charged for
  expenses from while you were away.

**Route editing**
- Re-ordering stops and inserting a stop in the middle failed with a "duplicate key" error,
  because stops were renumbered one row at a time. Route changes now run in one database
  transaction (`normalize_route`) that renumbers safely and rebuilds the legs, keeping the
  travel mode of every leg that still connects the same two stops.
- Added: edit a stop, choose where a new stop goes, and look up map coordinates from the place
  name (OpenStreetMap, optional). New trips start with their origin and destination as stops.

**Permissions and security**
- The update-stop action accepted any columns from the browser, so a crafted request could move
  a stop to another trip. Only the stop's own fields can be changed now.
- Any member could rewrite anyone's expenses and splits directly through the database API (the
  public key is in the browser). Now only the expense's author or an admin can, and only members
  who have not left can change trip data. Payments can only be recorded by the payer, the
  receiver or an admin. Activity log entries can only be written as yourself.
- Profiles were readable by every signed-in user; now only by people who share a trip.
- Closed trips are read-only (route, expenses, members) until an admin reopens them, and closed
  trips cannot be joined.
- The last admin cannot be demoted or marked as left while other members remain.
- Join codes are now 8 characters from the cryptographic random generator (they used
  `Math.random`).
- The login page's redirect only goes to paths on this site (no open redirect), and invite links
  survive logging in.
- Password reset did not work: the email link was never exchanged for a session. Added
  `/auth/callback`. Signing up when email confirmation is on now says to check your email.
- Security headers added (no framing, no MIME sniffing, strict referrer, HSTS).

**Reliability**
- Live updates subscribed to columns that do not exist on two tables, which could stop real-time
  sync working. Fixed, with a Live or Offline indicator in the trip header.
- Errors from actions were swallowed and the page reloaded anyway, so failures looked like
  successes. Every action now returns a clear message, shown in the form or as a notification.
- Expenses can now be edited, with a version check so two people editing the same expense cannot
  overwrite each other.


## 21. Code structure, accessibility and tests

**Code structure**
- `src/lib/` holds all business rules as pure, framework-free TypeScript: money (`money.ts`),
  splitting (`split.ts`), late-joiner windows (`membership.ts`), balances (`balances.ts`),
  settlement (`settlement.ts`), permissions (`permissions.ts`), stop/expense/payment rules
  (`trip-rules.ts`), error messages (`action-errors.ts`) and join codes (`join-code.ts`).
- `src/app/trips/actions.ts` only loads data, checks access and calls those rules.
- `src/lib/data/trips.ts` is the typed, read-only data layer. Every query is wrapped in React
  `cache()`, so a page and its layout never fetch the same rows twice, and `requireTripAccess()`
  is the single place that decides who may open a trip.
- No `any` types and no non-null assertions in app code.

**Accessibility (WCAG 2.1 AA)**
- Colour tokens are checked for contrast: white text on the orange, green and red is 4.8:1 or more,
  and secondary text is 6.3:1 on the page background.
- Skip-to-content link, one `h1` per page, labelled navigation landmarks with `aria-current`,
  visible keyboard focus rings and keyboard-sortable stops.
- Form errors use `role="alert"`, notifications are announced and dismissible, loading states use
  `aria-busy`, and the budget bar is a labelled `progressbar`.
- Every chart has a hidden data table with the same numbers for screen readers.
- Animations are switched off when the device asks for reduced motion.
- On phones, a bottom navigation bar puts the five main trip sections within thumb reach.

**Security headers**
A Content Security Policy limits the browser to this site, the Supabase project, OpenStreetMap
tiles and place search, and blocks framing, plugins and foreign form posts. HSTS, nosniff,
referrer and permissions policies are also set (`next.config.js`).

**Tests** (`npm test`)

| File | What it checks |
|---|---|
| `money.test.ts` | Decimal to paise conversion, no floating-point drift, formatting |
| `split.test.ts` | Equal split with remainders, exact splits, rejection of mismatches |
| `membership.test.ts` | Late joiners, early leavers, same-day timing, admin overrides |
| `balances.test.ts` | Balances for the sample scenario, payer in own split, zero-sum |
| `settlement.test.ts` | Minimum transfers, circular debts, large-group fallback |
| `trip-rules.test.ts` | Server-side expense rules, stop date window, stop insertion, payment caps |
| `permissions.test.ts` | Who can edit, change expenses, manage the trip and record payments |
| `action-errors.test.ts` | Readable error messages that never leak internals, join code format |
| `time.test.ts` | Trip date window in India time, date formatting, redirect safety, validation |
| `demo-data.test.ts` | The full Rajasthan Trip scenario end to end |

`npm run check` runs the type check, lint and tests together.


## 22. Light and dark mode, gradients

- A sun/moon switch in the top-right corner of every page (where the Dashboard button used to be)
  changes between light and dark mode. The choice is remembered on that device; until you pick
  one, the device's own setting is used. A tiny script in `<head>` applies the theme before the
  page paints, so there is no white flash in dark mode (`src/lib/theme.ts`).
- The TripSplit logo in the header is the link back to the dashboard.
- Both themes are defined as CSS variables in `src/app/globals.css`, and every text colour was
  checked for WCAG AA contrast in both. Charts read their colours from the same variables, so they
  switch with the theme too.
- Gradients: navy-to-indigo (`bg-brand`) for banners, the logo and avatars; orange-to-rose
  (`bg-sunset`) for main buttons, icons and the active tab; gradient headline text
  (`text-gradient`); and a soft colour glow behind every page. White text on both gradients is
  4.8:1 or better.


## 23. Logo and tab icon

- The pin logo lives in `public/brand/`: `logo-mark.png` for light backgrounds and
  `logo-mark-dark.png` (navy half turned light) for dark mode and navy banners. The header,
  footer, login page and demo all use it through `src/components/logo.tsx`.
- The browser tab icon is `src/app/icon.png` (plus `favicon.ico` and `apple-icon.png` for
  older browsers and iPhone home screens). It sits on a white rounded tile so it stays visible
  on both light and dark tab bars.
- `src/app/opengraph-image.png` is the preview image shown when an invite link is shared in
  WhatsApp, Slack and similar apps.
