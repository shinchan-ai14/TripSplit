'use client';

import { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { DemoData } from '@/lib/demo-data';
import type { TravelMode } from '@/lib/types';
import AnalyticsView from '@/components/trip/analytics-view';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import ThemeToggle from '@/components/theme-toggle';
import {
  ArrowRight, Bike, Bus, Car, CheckCircle2, Footprints, Info, Landmark, List,
  Map as MapIcon, Plane, Train, Utensils,
} from 'lucide-react';

const TripMap = dynamic(() => import('@/components/trip/trip-map'), { ssr: false });

const MODE_ICON: Record<TravelMode, typeof Car> = {
  car: Car, bus: Bus, train: Train, flight: Plane, bike: Bike, walking: Footprints,
};

export default function DemoView({ data }: { data: DemoData }) {
  const [view, setView] = useState<'list' | 'map'>('list');

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-40 border-b border-border bg-card/80 backdrop-blur">
        <div className="container flex h-14 items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Logo />
            <Badge variant="accent">Demo</Badge>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button asChild variant="ghost" size="sm">
              <Link href="/login">Log in</Link>
            </Button>
            <Button asChild variant="accent" size="sm">
              <Link href="/signup">Create your own trip</Link>
            </Button>
          </div>
        </div>
      </header>

      <div className="border-b border-border bg-muted">
        <div className="container flex items-start gap-2 py-3 text-sm text-muted-foreground">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p>
            A read-only demo of the hackathon sample scenario. No login needed. Every share, balance and
            settlement payment below is calculated live by the same code the real app uses.
          </p>
        </div>
      </div>

      <main id="main-content" className="container flex flex-col gap-6 py-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-foreground">{data.trip.name}</h1>
            <p className="text-muted-foreground">{data.trip.route}</p>
            <p className="text-sm text-muted-foreground">{data.trip.dates}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="muted">closed</Badge>
            <span className="text-sm text-muted-foreground">{data.trip.closedNote}</span>
          </div>
        </div>

        <Tabs defaultValue="story">
          <div className="overflow-x-auto">
            <TabsList>
              <TabsTrigger value="story">Story</TabsTrigger>
              <TabsTrigger value="overview">Balances</TabsTrigger>
              <TabsTrigger value="itinerary">Itinerary</TabsTrigger>
              <TabsTrigger value="expenses">Expenses</TabsTrigger>
              <TabsTrigger value="members">Members</TabsTrigger>
              <TabsTrigger value="analytics">Analytics</TabsTrigger>
            </TabsList>
          </div>

          {/* Story: the 9 steps of the sample scenario */}
          <TabsContent value="story">
            <ol className="flex flex-col gap-3">
              {data.story.map((step, i) => (
                <li key={step.title}>
                  <Card>
                    <CardContent className="flex gap-3 pt-5">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-brand rounded-full text-xs font-bold text-white">
                        {i + 1}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-foreground">{step.title}</p>
                          <Badge variant="outline">{step.day}</Badge>
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">{step.text}</p>
                      </div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ol>
          </TabsContent>

          {/* Balances and final settlement */}
          <TabsContent value="overview" className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Total trip cost" value={data.stats.total} />
              <Stat label="Expenses" value={String(data.stats.expenseCount)} />
              <Stat label="Members" value={String(data.stats.memberCount)} />
              <Stat label="Average per person" value={data.stats.perPerson} />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Balances</CardTitle>
                  <CardDescription>Paid minus consumed. Positive means the person should receive money.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {data.people.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                      <div>
                        <p className="font-medium text-foreground">{p.name}</p>
                        <p className="text-xs text-muted-foreground">Paid {p.paid} · Consumed {p.consumed}</p>
                      </div>
                      <Badge variant={p.direction === 'receives' ? 'success' : p.direction === 'pays' ? 'destructive' : 'muted'}>
                        {p.direction === 'receives' ? `Receives ${p.net}` : p.direction === 'pays' ? `Pays ${p.net}` : 'Settled'}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Final settlement</CardTitle>
                  <CardDescription>The fewest payments that settle everyone up.</CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-3">
                  {data.transfers.map((t) => (
                    <div key={`${t.from}-${t.to}`} className="flex flex-wrap items-center gap-2 rounded-md border border-border p-3 text-sm">
                      <span className="font-medium">{t.from}</span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{t.to}</span>
                      <span className="ml-auto font-semibold text-accent">{t.amount}</span>
                    </div>
                  ))}
                  {data.conservationOk && (
                    <p className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                      Checked: these payments bring every balance to exactly zero.
                    </p>
                  )}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Itinerary with suggestions and map */}
          <TabsContent value="itinerary" className="flex flex-col gap-4">
            <div className="flex w-fit rounded-md border border-border p-1">
              <Button size="sm" variant={view === 'list' ? 'default' : 'ghost'} onClick={() => setView('list')}>
                <List className="h-4 w-4" /> List
              </Button>
              <Button size="sm" variant={view === 'map' ? 'default' : 'ghost'} onClick={() => setView('map')}>
                <MapIcon className="h-4 w-4" /> Map
              </Button>
            </div>

            {view === 'map' ? (
              <TripMap stops={data.stops} />
            ) : (
              <div className="flex flex-col">
                {data.stops.map((s, i) => {
                  const leg = data.legs.find((l) => l.from === s.id);
                  const Icon = leg ? MODE_ICON[leg.mode] : null;
                  return (
                    <div key={s.id}>
                      <Card>
                        <CardContent className="flex gap-3 pt-5">
                          <div className="flex h-7 w-7 shrink-0 items-center justify-center bg-brand rounded-full text-xs font-bold text-white">
                            {i + 1}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-semibold text-foreground">{s.place_name}</p>
                              {s.addedOnDay != null && <Badge variant="accent">Added on Day {s.addedOnDay}</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {[s.arrival && `Arrive ${s.arrival}`, s.departure && `Leave ${s.departure}`, s.stay]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                            <p className="mt-1 text-sm text-muted-foreground">{s.notes}</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <div>
                                <p className="flex items-center gap-1 text-xs font-medium text-foreground">
                                  <Landmark className="h-3.5 w-3.5 text-accent" /> Places to visit
                                </p>
                                <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
                                  {s.visit.map((v) => <li key={v}>{v}</li>)}
                                </ul>
                              </div>
                              <div>
                                <p className="flex items-center gap-1 text-xs font-medium text-foreground">
                                  <Utensils className="h-3.5 w-3.5 text-accent" /> Local food
                                </p>
                                <ul className="mt-1 list-disc pl-5 text-sm text-muted-foreground">
                                  {s.food.map((f) => <li key={f}>{f}</li>)}
                                </ul>
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                      {leg && Icon && (
                        <div className="ml-6 flex flex-wrap items-center gap-2 border-l-2 border-dashed border-border py-3 pl-6 text-sm text-muted-foreground">
                          <Icon className="h-4 w-4 text-primary" />
                          <span className="font-medium text-foreground">{leg.modeLabel}</span>
                          <span>{`${leg.approx} · ${leg.distance}`}</span>
                          {leg.isNew && <Badge variant="outline">New leg after adding Ajmer</Badge>}
                        </div>
                      )}
                    </div>
                  );
                })}
                <p className="mt-3 text-xs text-muted-foreground">
                  Travel times and distances are approximate suggestions.
                </p>
              </div>
            )}
          </TabsContent>

          {/* Expenses */}
          <TabsContent value="expenses" className="flex flex-col gap-3">
            {data.expenses.map((e) => (
              <Card key={e.id}>
                <CardContent className="pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-foreground">{e.title}</p>
                        <Badge variant="outline">{e.category}</Badge>
                        {e.isFixedCost && <Badge variant="muted">Fixed cost</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {`Paid by ${e.paidBy} · ${e.when} · ${e.note}`}
                      </p>
                    </div>
                    <span className="text-lg font-semibold text-foreground">{e.amount}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {e.shares.map((s) => (
                      <span key={s.name} className="rounded-full bg-muted px-3 py-1 text-xs text-foreground">
                        {`${s.name} ${s.share}`}
                      </span>
                    ))}
                  </div>
                  {e.excluded.map((x) => (
                    <p key={x.name} className="mt-2 flex items-start gap-1 text-xs text-muted-foreground">
                      <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                      {`Not charged: ${x.name} ${x.reason}.`}
                    </p>
                  ))}
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          {/* Members */}
          <TabsContent value="members">
            <Card>
              <CardContent className="flex flex-col gap-3 pt-5">
                {data.people.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3 last:border-0 last:pb-0">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center bg-brand rounded-full text-sm font-medium text-white">
                        {p.name.charAt(0)}
                      </div>
                      <div>
                        <p className="font-medium text-foreground">{p.name}</p>
                        <p className="text-xs text-muted-foreground">{`Joined ${p.joined} · ${p.joinedVia}`}</p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Badge variant={p.role === 'admin' ? 'default' : 'outline'}>{p.role}</Badge>
                      <Badge variant="success">active</Badge>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Analytics: the same component the real trip pages use */}
          <TabsContent value="analytics">
            <AnalyticsView
              trip={{ base_currency: 'INR', status: 'closed' }}
              members={data.analyticsMembers}
              totalCost={data.analytics.totalCost}
              expenseCount={data.stats.expenseCount}
              memberCount={data.stats.memberCount}
              balances={data.analytics.balances}
              settlement={data.analytics.settlement}
              categoryTotals={data.analytics.categoryTotals}
              dayTotals={data.analytics.dayTotals}
            />
          </TabsContent>
        </Tabs>

        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-5">
            <p className="text-sm text-muted-foreground">Plan your own trip with friends and split costs the same way.</p>
            <Button asChild variant="accent">
              <Link href="/signup">Create a trip</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="pt-5">
        <p className="text-sm text-muted-foreground">{label}</p>
        <p className="mt-1 text-xl font-bold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}
