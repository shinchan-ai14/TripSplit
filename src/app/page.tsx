import Link from 'next/link';
import { buildDemo } from '@/lib/demo-data';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import ThemeToggle from '@/components/theme-toggle';
import {
  ArrowRight,
  BarChart3,
  Bus,
  Car,
  CheckCircle2,
  Clock,
  HandCoins,
  Map as MapIcon,
  Receipt,
  Route,
  Train,
  UserPlus,
  Users,
  type LucideIcon,
} from 'lucide-react';

const FEATURES: { icon: LucideIcon; title: string; desc: string }[] = [
  {
    icon: Route,
    title: 'Routes with any number of stops',
    desc: 'Delhi to Jaipur to Ajmer to Udaipur. Insert a stop mid-route, drag to reorder, and pick train, bus, cab, flight, bike or walking for every leg.',
  },
  {
    icon: UserPlus,
    title: 'Join late, leave early',
    desc: 'Friends join with a link or code at any point. Join and leave times are recorded, so nobody pays for meals before they arrived.',
  },
  {
    icon: Receipt,
    title: 'Expenses in a few taps',
    desc: 'Split equally or by exact amounts, mark bookings as fixed costs, and filter by day, category or person. Totals always match to the paisa.',
  },
  {
    icon: HandCoins,
    title: 'The fewest payments to settle',
    desc: 'When the trip ends, TripSplit works out the smallest set of transfers that brings everyone to zero, then tracks who has paid.',
  },
  {
    icon: BarChart3,
    title: 'Clear end-of-trip analytics',
    desc: 'Spending by category and by day, and what each person paid against what they used.',
  },
  {
    icon: Users,
    title: 'Everyone sees the same trip',
    desc: 'Changes appear for the whole group straight away, on any phone or laptop. Roles keep trip settings in the admin’s hands.',
  },
];

const STEPS = [
  { title: 'Create the trip', desc: 'Name it, set the dates, the route and the currency.' },
  { title: 'Invite your group', desc: 'Share a link or a join code. People can join mid-trip.' },
  { title: 'Log as you go', desc: 'Add stops and expenses from any phone. Balances update live.' },
  { title: 'Close and settle', desc: 'Get the final breakdown and the minimum payments.' },
];

const LEG_ICONS: Record<string, LucideIcon> = { train: Train, car: Car, bus: Bus };

export default function LandingPage() {
  // The preview below uses the real demo scenario, calculated by the app's own split and settlement code.
  const demo = buildDemo();

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/85 backdrop-blur">
        <div className="container flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav aria-label="Main" className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#how-it-works" className="hover:text-foreground">How it works</a>
            <Link href="/demo" className="hover:text-foreground">Demo</Link>
          </nav>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" className="hidden sm:inline-flex">
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild variant="accent">
              <Link href="/signup">Create a trip</Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" aria-hidden="true" />
          <div className="container relative grid items-center gap-12 py-16 lg:grid-cols-[1.05fr_1fr] lg:py-24">
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent-soft px-3 py-1 text-sm font-medium text-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                Plan together. Travel together. Split fairly.
              </p>
              <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] tracking-tight text-primary sm:text-5xl lg:text-6xl">
                Group trips.
                <br />
                <span className="text-gradient">Zero money confusion.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted-foreground">
                Build a multi-stop route with your friends, log shared costs as you travel and get a fair settlement at the end,
                even when people join halfway or head home early.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Button asChild size="lg" variant="accent">
                  <Link href="/signup">
                    Create a trip <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/demo">Explore the demo</Link>
                </Button>
              </div>
              <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                {['Free to use', 'No app to install', 'Works on any phone'].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-success" aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Product preview, built from the demo trip's real numbers */}
            <figure aria-label={`Preview: ${demo.trip.name} settlement`} className="relative mx-auto w-full max-w-md">
              <div className="bg-sunset absolute -inset-6 rounded-[2rem] opacity-25 blur-3xl" aria-hidden="true" />
              <div className="relative rounded-2xl border border-border bg-card p-5 shadow-lifted">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-medium text-muted-foreground">Trip</p>
                    <p className="text-lg font-bold text-foreground">{demo.trip.name}</p>
                  </div>
                  <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">Closed</span>
                </div>

                <ol className="mt-4 flex flex-wrap items-center gap-1 text-xs">
                  {demo.stops.map((s, i) => {
                    const leg = demo.legs.find((l) => l.from === s.id);
                    const Icon = leg ? LEG_ICONS[leg.mode] ?? Car : null;
                    return (
                      <li key={s.id} className="flex min-w-0 items-center gap-1">
                        <span className={`truncate rounded-md px-1.5 py-1 font-medium ${i === 0 || i === demo.stops.length - 1 ? 'bg-brand text-white' : 'bg-muted text-foreground'}`}>
                          {s.place_name}
                        </span>
                        {Icon && <Icon className="h-3.5 w-3.5 shrink-0 text-accent" aria-label={leg?.modeLabel} />}
                      </li>
                    );
                  })}
                </ol>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-xs text-muted-foreground">Total spent</p>
                    <p className="tabular text-xl font-bold text-foreground">{demo.stats.total}</p>
                  </div>
                  <div className="rounded-xl bg-muted p-3">
                    <p className="text-xs text-muted-foreground">Members</p>
                    <p className="text-xl font-bold text-foreground">{`${demo.stats.memberCount} friends`}</p>
                  </div>
                </div>

                <p className="mt-4 text-xs font-medium text-muted-foreground">Final settlement</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {demo.transfers.map((t) => (
                    <li key={`${t.from}-${t.to}`} className="flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                      <span className="font-medium">{t.from}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="pays" />
                      <span className="font-medium">{t.to}</span>
                      <span className="tabular ml-auto font-semibold text-accent">{t.amount}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Neha joined on day 4, so she only pays her share of the scooters.
                </p>
              </div>
            </figure>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="border-t border-border bg-card py-20">
          <div className="container">
            <div className="max-w-2xl">
              <h2 className="text-3xl font-bold tracking-tight text-primary">Built for how group trips really go</h2>
              <p className="mt-3 text-muted-foreground">
                Real trips have several stops, mixed transport, and friends who arrive late or leave early. TripSplit handles all of it.
              </p>
            </div>
            <ul className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <li key={f.title}>
                  <span className="bg-sunset flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-md shadow-accent/20">
                    <f.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 font-semibold text-foreground">{f.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{f.desc}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="py-20">
          <div className="container">
            <h2 className="text-3xl font-bold tracking-tight text-primary">Four steps from plan to settled</h2>
            <ol className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map((s, i) => (
                <li key={s.title} className="relative rounded-2xl border border-border bg-card p-6 shadow-card">
                  <span className="bg-brand flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 font-semibold text-foreground">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{s.desc}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Call to action */}
        <section className="container pb-20">
          <div className="bg-brand relative overflow-hidden rounded-3xl px-6 py-14 text-center text-white shadow-lifted sm:px-12">
            <div className="bg-dots-light absolute inset-0" aria-hidden="true" />
            <div className="bg-sunset absolute -bottom-24 -left-16 h-64 w-64 rounded-full opacity-40 blur-3xl" aria-hidden="true" />
            <div className="relative">
              <MapIcon className="mx-auto h-10 w-10 text-orange-200" aria-hidden="true" />
              <h2 className="mt-4 text-3xl font-bold">Your next trip, sorted before you pack</h2>
              <p className="mx-auto mt-3 max-w-lg text-white/80">
                Set up the trip in under a minute, then share the link with the group.
              </p>
              <div className="mt-8 flex flex-wrap justify-center gap-3">
                <Button asChild size="lg" variant="accent">
                  <Link href="/signup">Create a trip</Link>
                </Button>
                <Button asChild size="lg" variant="outline" className="border-white/40 bg-transparent text-white hover:bg-white/10">
                  <Link href="/demo">See the Rajasthan demo</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-card py-8">
        <div className="container flex flex-col items-center justify-between gap-4 text-sm text-muted-foreground sm:flex-row">
          <div className="flex items-center gap-3">
            <Logo />
            <span>Built for the GDG IIT Patna × Hack2Skill hackathon.</span>
          </div>
          <nav aria-label="Footer" className="flex gap-5">
            <Link href="/demo" className="hover:text-foreground">Demo</Link>
            <Link href="/login" className="hover:text-foreground">Log in</Link>
            <Link href="/signup" className="hover:text-foreground">Sign up</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
