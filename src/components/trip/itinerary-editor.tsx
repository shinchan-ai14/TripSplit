'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { addStop, updateStop, deleteStop, reorderStops, setLegTravelMode } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { TRAVEL_MODES } from '@/lib/types';
import {
  dateTimeLocalToIso,
  formatDateTimeIST,
  formatTripRange,
  isWithinTrip,
  toDateTimeLocalValue,
  tripInputBounds,
} from '@/lib/time';
import { GripVertical, Plus, Trash2, Pencil, List, Map as MapIcon, AlertTriangle, MapPin, Info } from 'lucide-react';

const TripMap = dynamic(() => import('./trip-map'), { ssr: false });

interface Stop {
  id: string;
  stop_order: number;
  place_name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  arrival_at: string | null;
  departure_at: string | null;
  duration_minutes: number | null;
  notes: string | null;
}
interface Leg {
  id: string;
  from_stop_id: string;
  to_stop_id: string;
  travel_mode: string;
}
interface TripInfo {
  start_date: string;
  end_date: string;
  status: string;
}

interface StopForm {
  placeName: string;
  address: string;
  latitude: string;
  longitude: string;
  arrival: string; // datetime-local value
  departure: string; // datetime-local value
  notes: string;
  position: string; // 'start' | 'end' | id of the stop to insert after
  travelMode: string;
}

const EMPTY_FORM: StopForm = {
  placeName: '',
  address: '',
  latitude: '',
  longitude: '',
  arrival: '',
  departure: '',
  notes: '',
  position: 'end',
  travelMode: 'car',
};

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  const parts: string[] = [];
  if (days) parts.push(`${days} day${days === 1 ? '' : 's'}`);
  if (hours) parts.push(`${hours} h`);
  if (mins && !days) parts.push(`${mins} min`);
  return parts.join(' ');
}

export default function ItineraryEditor({
  tripId,
  trip,
  initialStops,
  initialLegs,
  canEdit,
  readOnlyReason,
}: {
  tripId: string;
  trip: TripInfo;
  initialStops: Stop[];
  initialLegs: Leg[];
  canEdit: boolean;
  readOnlyReason: string | null;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [stops, setStops] = useState<Stop[]>(initialStops);
  const [legs, setLegs] = useState<Leg[]>(initialLegs);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [isPending, startTransition] = useTransition();

  // Keep in step with the server after a save or a live update from someone else.
  useEffect(() => setStops(initialStops), [initialStops]);
  useEffect(() => setLegs(initialLegs), [initialLegs]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Stop | null>(null);
  const [form, setForm] = useState<StopForm>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [lookupState, setLookupState] = useState<'idle' | 'loading'>('idle');
  const [bounds, setBounds] = useState<{ min: string; max: string }>({ min: '', max: '' });
  const [deleteTarget, setDeleteTarget] = useState<Stop | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const tripRange = formatTripRange(trip.start_date, trip.end_date);

  function legFor(fromId: string, toId: string) {
    return legs.find((l) => l.from_stop_id === fromId && l.to_stop_id === toId);
  }

  function openAdd() {
    setEditing(null);
    setFormError(null);
    setBounds(tripInputBounds(trip.start_date, trip.end_date));
    // By default a new stop goes just before the final destination.
    const beforeLast = stops.length >= 2 ? stops[stops.length - 2] : undefined;
    setForm({ ...EMPTY_FORM, position: beforeLast ? beforeLast.id : 'end' });
    setDialogOpen(true);
  }

  function openEdit(stop: Stop) {
    setEditing(stop);
    setFormError(null);
    setBounds(tripInputBounds(trip.start_date, trip.end_date));
    setForm({
      ...EMPTY_FORM,
      placeName: stop.place_name,
      address: stop.address ?? '',
      latitude: stop.latitude != null ? String(stop.latitude) : '',
      longitude: stop.longitude != null ? String(stop.longitude) : '',
      arrival: stop.arrival_at ? toDateTimeLocalValue(stop.arrival_at) : '',
      departure: stop.departure_at ? toDateTimeLocalValue(stop.departure_at) : '',
      notes: stop.notes ?? '',
    });
    setDialogOpen(true);
  }

  /** Checks done in the browser so mistakes show up before saving. The server repeats them. */
  function validate(): { error: string } | { payload: Record<string, unknown> } {
    const placeName = form.placeName.trim();
    if (!placeName) return { error: 'Enter a place name.' };
    if (placeName.length > 120) return { error: 'Place name is too long.' };

    const arrivalAt = dateTimeLocalToIso(form.arrival);
    const departureAt = dateTimeLocalToIso(form.departure);
    if (form.arrival && !arrivalAt) return { error: 'Pick a valid arrival date and time.' };
    if (form.departure && !departureAt) return { error: 'Pick a valid departure date and time.' };
    if (arrivalAt && !isWithinTrip(arrivalAt, trip.start_date, trip.end_date)) {
      return { error: `Arrival must be between ${tripRange}, the trip dates.` };
    }
    if (departureAt && !isWithinTrip(departureAt, trip.start_date, trip.end_date)) {
      return { error: `Departure must be between ${tripRange}, the trip dates.` };
    }
    if (arrivalAt && departureAt && Date.parse(departureAt) < Date.parse(arrivalAt)) {
      return { error: 'Departure cannot be before arrival.' };
    }

    const latText = form.latitude.trim();
    const lngText = form.longitude.trim();
    if ((latText === '') !== (lngText === '')) return { error: 'Enter both latitude and longitude, or leave both empty.' };
    let latitude: number | null = null;
    let longitude: number | null = null;
    if (latText) {
      latitude = Number(latText);
      longitude = Number(lngText);
      if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return { error: 'Latitude must be a number between -90 and 90.' };
      if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return { error: 'Longitude must be a number between -180 and 180.' };
    }

    return {
      payload: {
        placeName,
        address: form.address.trim(),
        latitude,
        longitude,
        arrivalAt,
        departureAt,
        notes: form.notes.trim(),
      },
    };
  }

  function handleSave() {
    const checked = validate();
    if ('error' in checked) {
      setFormError(checked.error);
      return;
    }
    setFormError(null);
    startTransition(async () => {
      const result = editing
        ? await updateStop(tripId, editing.id, checked.payload)
        : await addStop(tripId, checked.payload, form.position, stops.length > 0 ? form.travelMode : null);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      setDialogOpen(false);
      toast({ title: editing ? 'Stop updated' : 'Stop added', variant: 'success' });
      router.refresh();
    });
  }

  /** Optional: find coordinates with OpenStreetMap's free search. The itinerary works without them. */
  async function lookUpCoordinates() {
    const query = [form.placeName.trim(), form.address.trim()].filter(Boolean).join(', ');
    if (!query) {
      setFormError('Enter a place name first.');
      return;
    }
    setLookupState('loading');
    setFormError(null);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`,
        { headers: { Accept: 'application/json' } }
      );
      if (!res.ok) throw new Error(String(res.status));
      const results = (await res.json()) as { lat?: string; lon?: string }[];
      const hit = results[0];
      if (!hit || !hit.lat || !hit.lon) {
        setFormError('No location found for that name. You can type the coordinates, or leave them empty.');
      } else {
        setForm((f) => ({ ...f, latitude: Number(hit.lat).toFixed(5), longitude: Number(hit.lon).toFixed(5) }));
      }
    } catch {
      setFormError('The location search is not available right now. You can type the coordinates, or leave them empty.');
    } finally {
      setLookupState('idle');
    }
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = stops.findIndex((s) => s.id === active.id);
    const newIndex = stops.findIndex((s) => s.id === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    const previous = stops;
    const reordered = arrayMove(stops, oldIndex, newIndex);
    setStops(reordered);
    startTransition(async () => {
      const result = await reorderStops(tripId, reordered.map((s) => s.id));
      if (result.error) {
        setStops(previous);
        toast({ title: 'Could not reorder', description: result.error, variant: 'destructive' });
      }
      router.refresh();
    });
  }

  function confirmDelete() {
    const target = deleteTarget;
    if (!target) return;
    startTransition(async () => {
      const result = await deleteStop(tripId, target.id);
      setDeleteTarget(null);
      if (result.error) {
        toast({ title: 'Could not remove the stop', description: result.error, variant: 'destructive' });
        return;
      }
      toast({ title: `${target.place_name} removed`, variant: 'success' });
      router.refresh();
    });
  }

  function handleModeChange(leg: Leg, mode: string) {
    const previous = legs;
    setLegs((prev) => prev.map((l) => (l.id === leg.id ? { ...l, travel_mode: mode } : l)));
    startTransition(async () => {
      const result = await setLegTravelMode(tripId, leg.id, mode);
      if (result.error) {
        setLegs(previous);
        toast({ title: 'Could not change the travel mode', description: result.error, variant: 'destructive' });
      }
    });
  }

  /** Warn (without blocking) when a stop starts before the previous one ends. */
  function sequenceWarning(index: number): string | null {
    const stop = stops[index];
    const prev = index > 0 ? stops[index - 1] : undefined;
    if (!stop || !prev || !stop.arrival_at) return null;
    const prevEnd = prev.departure_at ?? prev.arrival_at;
    if (prevEnd && Date.parse(stop.arrival_at) < Date.parse(prevEnd)) {
      return `Arrives before leaving ${prev.place_name}. Check the times or the order of stops.`;
    }
    return null;
  }

  const positionOptions = [
    { value: 'start', label: 'At the start' },
    ...stops.map((s, i) => ({
      value: i === stops.length - 1 ? 'end' : s.id,
      label: i === stops.length - 1 ? `After ${s.place_name} (at the end)` : `After ${s.place_name}`,
    })),
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Itinerary and route</h1>
          <p className="text-sm text-muted-foreground">Trip dates: {tripRange}. Stop times must fall within these dates.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-border p-1">
            <Button size="sm" variant={view === 'list' ? 'default' : 'ghost'} onClick={() => setView('list')}>
              <List className="h-4 w-4" /> List
            </Button>
            <Button size="sm" variant={view === 'map' ? 'default' : 'ghost'} onClick={() => setView('map')}>
              <MapIcon className="h-4 w-4" /> Map
            </Button>
          </div>
          {canEdit && (
            <Button variant="accent" onClick={openAdd}>
              <Plus className="h-4 w-4" /> Add stop
            </Button>
          )}
        </div>
      </div>

      {readOnlyReason && (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="h-4 w-4 shrink-0" /> {readOnlyReason}
        </p>
      )}

      {stops.length === 0 ? (
        <Card className="py-14 text-center">
          <CardContent>
            <p className="text-muted-foreground">No stops yet. Add your starting point to begin the route.</p>
          </CardContent>
        </Card>
      ) : view === 'map' ? (
        <TripMap stops={stops} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={stops.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col">
              {stops.map((stop, i) => {
                const next = stops[i + 1];
                const leg = next ? legFor(stop.id, next.id) : undefined;
                return (
                  <div key={stop.id}>
                    <SortableStopCard
                      stop={stop}
                      index={i}
                      total={stops.length}
                      canEdit={canEdit}
                      warning={sequenceWarning(i)}
                      onEdit={() => openEdit(stop)}
                      onDelete={() => setDeleteTarget(stop)}
                    />
                    {next && (
                      <LegRow leg={leg} canEdit={canEdit} disabled={isPending} onChange={(mode) => leg && handleModeChange(leg, mode)} />
                    )}
                  </div>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      )}
      {canEdit && stops.length > 1 && view === 'list' && (
        <p className="text-xs text-muted-foreground">Drag the handle on a stop to change the order. Travel modes are kept for parts of the route that do not change.</p>
      )}

      {/* Add / edit stop */}
      <Dialog open={dialogOpen} onOpenChange={(open) => !isPending && setDialogOpen(open)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? `Edit ${editing.place_name}` : 'Add a stop'}</DialogTitle>
            <DialogDescription>Times must be between {tripRange}.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stop-name">Place name</Label>
              <Input
                id="stop-name"
                maxLength={120}
                value={form.placeName}
                onChange={(e) => setForm({ ...form, placeName: e.target.value })}
                placeholder="Ajmer"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stop-address">Address or area (optional)</Label>
              <Input
                id="stop-address"
                maxLength={240}
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
              />
            </div>

            {!editing && stops.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label>Where in the route</Label>
                  <Select value={form.position} onValueChange={(v) => setForm({ ...form, position: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {positionOptions.map((o) => (
                        <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label>{form.position === 'start' ? 'Travel mode to the next stop' : 'Travel mode to get here'}</Label>
                  <Select value={form.travelMode} onValueChange={(v) => setForm({ ...form, travelMode: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TRAVEL_MODES.map((m) => (
                        <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stop-arrival">Arrival (optional)</Label>
                <Input
                  id="stop-arrival"
                  type="datetime-local"
                  min={bounds.min}
                  max={bounds.max}
                  value={form.arrival}
                  onChange={(e) => setForm({ ...form, arrival: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stop-departure">Departure (optional)</Label>
                <Input
                  id="stop-departure"
                  type="datetime-local"
                  min={form.arrival && form.arrival > bounds.min ? form.arrival : bounds.min}
                  max={bounds.max}
                  value={form.departure}
                  onChange={(e) => setForm({ ...form, departure: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label>Map location (optional)</Label>
                <Button type="button" size="sm" variant="ghost" onClick={lookUpCoordinates} disabled={lookupState === 'loading'}>
                  <MapPin className="h-4 w-4" /> {lookupState === 'loading' ? 'Searching…' : 'Find from place name'}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Input
                  aria-label="Latitude"
                  inputMode="decimal"
                  placeholder="Latitude"
                  value={form.latitude}
                  onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                />
                <Input
                  aria-label="Longitude"
                  inputMode="decimal"
                  placeholder="Longitude"
                  value={form.longitude}
                  onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="stop-notes">Notes (optional)</Label>
              <Input
                id="stop-notes"
                maxLength={1000}
                value={form.notes}
                onChange={(e) => setForm({ ...form, notes: e.target.value })}
              />
            </div>
            {formError && <p className="text-sm text-destructive">{formError}</p>}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)} disabled={isPending}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!form.placeName.trim() || isPending} variant="accent">
              {isPending ? 'Saving…' : editing ? 'Save changes' : 'Add stop'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm removal */}
      <Dialog open={!!deleteTarget} onOpenChange={(open) => !open && !isPending && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {deleteTarget?.place_name}?</DialogTitle>
            <DialogDescription>
              The stops on either side are joined up automatically, keeping the travel mode of the leg that led here.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={confirmDelete} disabled={isPending}>
              {isPending ? 'Removing…' : 'Remove stop'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SortableStopCard({
  stop,
  index,
  total,
  canEdit,
  warning,
  onEdit,
  onDelete,
}: {
  stop: Stop;
  index: number;
  total: number;
  canEdit: boolean;
  warning: string | null;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: stop.id, disabled: !canEdit });
  const style = { transform: CSS.Transform.toString(transform), transition };
  const role = index === 0 ? 'Start' : index === total - 1 ? 'End' : null;
  const times = [
    stop.arrival_at ? `Arrive ${formatDateTimeIST(stop.arrival_at)}` : null,
    stop.departure_at ? `Leave ${formatDateTimeIST(stop.departure_at)}` : null,
    stop.duration_minutes != null && stop.duration_minutes > 0 ? `Stay ${formatDuration(stop.duration_minutes)}` : null,
  ].filter(Boolean);

  return (
    <Card ref={setNodeRef} style={style}>
      <CardContent className="flex items-start gap-3 pt-5">
        {canEdit && (
          <button {...attributes} {...listeners} className="mt-1 cursor-grab text-muted-foreground" aria-label={`Drag to reorder ${stop.place_name}`}>
            <GripVertical className="h-5 w-5" />
          </button>
        )}
        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
          {index + 1}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-medium text-foreground">{stop.place_name}</p>
            {role && <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">{role}</span>}
          </div>
          {stop.address && <p className="text-xs text-muted-foreground">{stop.address}</p>}
          <p className="text-xs text-muted-foreground">{times.length > 0 ? times.join(' · ') : 'No times set'}</p>
          {stop.notes && <p className="mt-1 text-xs text-muted-foreground">{stop.notes}</p>}
          {warning && (
            <p className="mt-1 flex items-center gap-1 text-xs text-destructive">
              <AlertTriangle className="h-3.5 w-3.5" /> {warning}
            </p>
          )}
        </div>
        {canEdit && (
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon" onClick={onEdit} title={`Edit ${stop.place_name}`} aria-label={`Edit ${stop.place_name}`}>
              <Pencil className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onDelete} title={`Remove ${stop.place_name}`} aria-label={`Remove ${stop.place_name}`}>
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function LegRow({
  leg,
  canEdit,
  disabled,
  onChange,
}: {
  leg?: Leg;
  canEdit: boolean;
  disabled: boolean;
  onChange: (mode: string) => void;
}) {
  if (!leg) {
    return <div className="ml-10 border-l-2 border-dashed border-border py-2 pl-4 text-xs text-muted-foreground">Updating route…</div>;
  }
  return (
    <div className="ml-10 flex items-center gap-2 border-l-2 border-dashed border-border py-2 pl-4 text-sm text-muted-foreground">
      {canEdit ? (
        <Select value={leg.travel_mode} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger className="h-8 w-48" aria-label="Travel mode for this part of the route">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRAVEL_MODES.map((m) => (
              <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span>{TRAVEL_MODES.find((m) => m.value === leg.travel_mode)?.label ?? leg.travel_mode}</span>
      )}
    </div>
  );
}
