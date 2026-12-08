import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { signInDemo } from '@/app/(auth)/actions';
import { Map, Receipt, Users, Scale, Route, Sparkles } from 'lucide-react';

const FEATURES = [
  {
    icon: Route,
    title: 'Multi-stop route planner',
    desc: 'Origin, destination, and unlimited stops in between — each leg gets its own travel mode: car, bus, train, flight, bike, or walking.',
  },
  {
    icon: Users,
    title: 'Real collaboration',
    desc: 'Invite with a link or join code. People can join mid-trip or leave early — membership is tracked with real timestamps, not guesswork.',
  },
  {
    icon: Receipt,
    title: 'Fast expense tracking',
    desc: 'Equal or exact splits, categories, fixed costs, and receipts. Late joiners are never charged for expenses before they joined.',
  },
  {
    icon: Scale,
    title: 'Live balances',
    desc: 'Every member always knows exactly what they owe or are owed, calculated from real ledger entries — never a guess.',
  },
  {
    icon: Sparkles,
    title: 'Fair settlement',
    desc: 'When the trip ends, a deterministic algorithm finds the minimum number of payments to settle everyone up.',
  },
  {
    icon: Map,
    title: 'Map or list view',
    desc: 'See the whole route on a map with numbered stops, or browse it as a simple list — your choice.',
  },
];

const STEPS = [
  { n: '01', title: 'Create a trip', desc: 'Name it, set your dates, origin, destination and currency.' },
  { n: '02', title: 'Invite your group', desc: 'Share a link or join code — people can hop in anytime.' },
  { n: '03', title: 'Plan & track', desc: 'Build your route and log expenses as you go, from any phone.' },
  { n: '04', title: 'Settle up', desc: 'Close the trip and get a fair, minimal settlement plan instantly.' },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border">
        <div className="container flex h-16 items-center justify-between">
          <span className="text-xl font-bold text-primary">TripSplit</span>
          <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
            <a href="#features" className="hover:text-foreground">Features</a>
            <a href="#how-it-works" className="hover:text-foreground">How it works</a>
          </nav>
          <div className="flex items-center gap-3">
            <Link href="/login">
              <Button variant="ghost">Log in</Button>
            </Link>
            <Link href="/signup">
              <Button variant="accent">Create a Trip</Button>
            </Link>
          </div>
        </div>
      </header>

      <section className="container py-20 text-center">
        <p className="mb-3 text-sm font-semibold uppercase text-accent">Plan together. Travel together. Split fairly.</p>
        <h1 className="mx-auto max-w-3xl text-4xl font-bold tracking-tight text-primary sm:text-5xl">
          Group trips. Zero money confusion.
        </h1>
        <p className="mx-auto mt-5 max-w-xl text-lg text-muted-foreground">
          Plan multi-stop routes, track shared expenses, and get a fair automatic settlement —
          even when people join mid-trip or leave early.
        </p>
        <div className="mt-8 flex items-center justify-center gap-4">
          <Link href="/signup">
            <Button size="lg" variant="accent">Create a Trip</Button>
          </Link>
          <form action={signInDemo}>
            <Button type="submit" size="lg" variant="outline">
              Explore Demo
            </Button>
          </form>
        </div>
      </section>

      <section id="features" className="container py-16">
        <h2 className="mb-10 text-center text-2xl font-bold text-primary">Everything a real trip needs</h2>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Card key={f.title}>
              <CardHeader>
                <f.icon className="mb-2 h-6 w-6 text-accent" />
                <CardTitle className="text-base">{f.title}</CardTitle>
                <CardDescription>{f.desc}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </section>

      <section id="how-it-works" className="bg-muted py-16">
        <div className="container">
          <h2 className="mb-10 text-center text-2xl font-bold text-primary">How it works</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((s) => (
              <div key={s.n} className="rounded-lg bg-card p-5 shadow-card">
                <span className="text-sm font-bold text-accent">{s.n}</span>
                <h3 className="mt-2 font-semibold text-foreground">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container py-16 text-center">
        <h2 className="text-2xl font-bold text-primary">Ready to plan your next trip?</h2>
        <p className="mt-2 text-muted-foreground">It takes less than a minute to get your group started.</p>
        <Link href="/signup">
          <Button size="lg" variant="accent" className="mt-6">Create a Trip</Button>
        </Link>
      </section>

      <footer className="border-t border-border py-8">
        <div className="container flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
          <span>© 2026 TripSplit. Built for the GDG IIT Patna × Hack2Skill hackathon.</span>
          <div className="flex gap-5">
            <Link href="/login" className="hover:text-foreground">Log in</Link>
            <Link href="/signup" className="hover:text-foreground">Sign up</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
