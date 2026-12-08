'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import dynamic from 'next/dynamic';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Info, List, Map as MapIcon, Plus } from 'lucide-react';
import { addStop, deleteStop, reorderStops, setLegTravelMode, updateStop } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { useToast } from '@/components/ui/toast';
import { formatTripRange, toDateTimeLocalValue, tripInputBounds } from '@/lib/time';
import { geocodePlace } from '@/lib/geocode';
import {
  EMPTY_STOP_FORM,
  defaultPosition,
  positionOptions,
  sequenceWarning,
  validateStopForm,
  type StopFormValues,
} from '@/lib/stop-form';
import { LegRow } from './itinerary/leg-row';
import { StopCard } from './itinerary/stop-card';
import { StopFormDialog } from './itinerary/stop-form-dialog';
import type { InputBounds, Leg, Stop, TripInfo } from './itinerary/types';

const TripMap = dynamic(() => import('./trip-map'), { ssr: false });

export interface ItineraryEditorProps {
  tripId: string;
  trip: TripInfo;
  initialStops: Stop[];
  initialLegs: Leg[];
  canEdit: boolean;
  readOnlyReason: string | null;
}

/** The trip route: ordered stops with a travel mode for every leg, as a list or a map. */
export default function ItineraryEditor({ tripId, trip, initialStops, initialLegs, canEdit, readOnlyReason }: ItineraryEditorProps) {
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
  const [form, setForm] = useState<StopFormValues>(EMPTY_STOP_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [bounds, setBounds] = useState<InputBounds>({ min: '', max: '' });
  const [deleteTarget, setDeleteTarget] = useState<Stop | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const tripRange = formatTripRange(trip.start_date, trip.end_date);
  const legFor = (fromId: string, toId: string) => legs.find((l) => l.from_stop_id === fromId && l.to_stop_id === toId);

  function openForm(stop: Stop | null) {
    setEditing(stop);
    setFormError(null);
    setBounds(tripInputBounds(trip.start_date, trip.end_date));
    setForm(
      stop
        ? {
            ...EMPTY_STOP_FORM,
            placeName: stop.place_name,
            address: stop.address ?? '',
            latitude: stop.latitude != null ? String(stop.latitude) : '',
            longitude: stop.longitude != null ? String(stop.longitude) : '',
            arrival: stop.arrival_at ? toDateTimeLocalValue(stop.arrival_at) : '',
            departure: stop.departure_at ? toDateTimeLocalValue(stop.departure_at) : '',
            notes: stop.notes ?? '',
          }
        : { ...EMPTY_STOP_FORM, position: defaultPosition(stops) }
    );
    setDialogOpen(true);
  }

  function handleSave() {
    const checked = validateStopForm(form, trip);
    if ('error' in checked) {
      setFormError(checked.error);
      return;
    }
    setFormError(null);
    const editingNow = editing;
    startTransition(async () => {
      const result = editingNow
        ? await updateStop(tripId, editingNow.id, checked.payload)
        : await addStop(tripId, checked.payload, form.position, stops.length > 0 ? form.travelMode : null);
      if (result.error) {
        setFormError(result.error);
        return;
      }
      setDialogOpen(false);
      toast({ title: editingNow ? 'Stop updated' : 'Stop added', variant: 'success' });
      router.refresh();
    });
  }

  async function handleLookup() {
    const query = [form.placeName.trim(), form.address.trim()].filter(Boolean).join(', ');
    if (!query) {
      setFormError('Enter a place name first.');
      return;
    }
    setLookingUp(true);
    setFormError(null);
    try {
      const hit = await geocodePlace(query);
      if (hit) {
        setForm((f) => ({ ...f, latitude: hit.latitude.toFixed(5), longitude: hit.longitude.toFixed(5) }));
      } else {
        setFormError('No location found for that name. You can type the coordinates, or leave them empty.');
      }
    } catch {
      setFormError('The location search is not available right now. You can type the coordinates, or leave them empty.');
    } finally {
      setLookingUp(false);
    }
  }

  function handleDragEnd({ active, over }: DragEndEvent) {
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

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-foreground">Itinerary and route</h2>
          <p className="text-sm text-muted-foreground">Trip dates: {tripRange}. Stop times must fall within these dates.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-border p-1" role="group" aria-label="Route view">
            <Button size="sm" variant={view === 'list' ? 'default' : 'ghost'} aria-pressed={view === 'list'} onClick={() => setView('list')}>
              <List className="h-4 w-4" aria-hidden="true" /> List
            </Button>
            <Button size="sm" variant={view === 'map' ? 'default' : 'ghost'} aria-pressed={view === 'map'} onClick={() => setView('map')}>
              <MapIcon className="h-4 w-4" aria-hidden="true" /> Map
            </Button>
          </div>
          {canEdit && (
            <Button variant="accent" onClick={() => openForm(null)}>
              <Plus className="h-4 w-4" aria-hidden="true" /> Add stop
            </Button>
          )}
        </div>
      </div>

      {readOnlyReason && (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          <Info className="h-4 w-4 shrink-0" aria-hidden="true" /> {readOnlyReason}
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
            <ol className="flex flex-col" aria-label="Stops in route order">
              {stops.map((stop, i) => {
                const next = stops[i + 1];
                const leg = next ? legFor(stop.id, next.id) : undefined;
                return (
                  <li key={stop.id}>
                    <StopCard
                      stop={stop}
                      index={i}
                      total={stops.length}
                      canEdit={canEdit}
                      warning={sequenceWarning(stops, i)}
                      onEdit={() => openForm(stop)}
                      onDelete={() => setDeleteTarget(stop)}
                    />
                    {next && <LegRow leg={leg} canEdit={canEdit} disabled={isPending} onChange={(mode) => leg && handleModeChange(leg, mode)} />}
                  </li>
                );
              })}
            </ol>
          </SortableContext>
        </DndContext>
      )}
      {canEdit && stops.length > 1 && view === 'list' && (
        <p className="text-xs text-muted-foreground">
          Drag the handle on a stop to change the order. Travel modes are kept for parts of the route that do not change.
        </p>
      )}

      <StopFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingName={editing?.place_name ?? null}
        showPosition={!editing && stops.length > 0}
        positionOptions={positionOptions(stops)}
        form={form}
        setForm={setForm}
        bounds={bounds}
        tripRange={tripRange}
        error={formError}
        pending={isPending}
        lookingUp={lookingUp}
        onLookup={handleLookup}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.place_name ?? 'this stop'}?`}
        description="The stops on either side are joined up automatically, keeping the travel mode of the leg that led here."
        confirmLabel="Remove stop"
        pendingLabel="Removing…"
        pending={isPending}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
