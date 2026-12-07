'use client';

import { useState, useTransition } from 'react';
import dynamic from 'next/dynamic';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { addStop, updateStop, deleteStop, reorderStops, setLegTravelMode } from '@/app/trips/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/select';
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { TRAVEL_MODES } from '@/lib/types';
import { GripVertical, Plus, Trash2, Pencil, List, Map as MapIcon } from 'lucide-react';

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

export default function ItineraryEditor({
  tripId,
  initialStops,
  initialLegs,
  canEdit,
}: {
  tripId: string;
  initialStops: Stop[];
  initialLegs: Leg[];
  canEdit: boolean;
}) {
  const [stops, setStops] = useState<Stop[]>(initialStops);
  const [legs, setLegs] = useState<Leg[]>(initialLegs);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [isPending, startTransition] = useTransition();
  const [addOpen, setAddOpen] = useState(false);
  const [newStop, setNewStop] = useState({ placeName: '', address: '', arrivalAt: '', departureAt: '', notes: '', travelMode: 'car' });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  function legFor(fromId: string, toId: string) {
    return legs.find((l) => l.from_stop_id === fromId && l.to_stop_id === toId);
  }

  async function handleAddStop() {
    startTransition(async () => {
      const result = await addStop(
        tripId,
        {
          placeName: newStop.placeName,
          address: newStop.address,
          arrivalAt: newStop.arrivalAt || null,
          departureAt: newStop.departureAt || null,
          notes: newStop.notes,
        },
        stops.length > 0 ? newStop.travelMode : undefined
      );
      if (result?.success) {
        setAddOpen(false);
        setNewStop({ placeName: '', address: '', arrivalAt: '', departureAt: '', notes: '', travelMode: 'car' });
        window.location.reload();
      }
    });
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = stops.findIndex((s) => s.id === active.id);
    const newIndex = stops.findIndex((s) => s.id === over.id);
    const reordered = arrayMove(stops, oldIndex, newIndex);
    setStops(reordered);
    startTransition(async () => {
      await reorderStops(tripId, reordered.map((s) => s.id));
    });
  }

  async function handleDeleteStop(stopId: string) {
    if (!confirm('Remove this stop? The route will be reconnected automatically.')) return;
    setStops((prev) => prev.filter((s) => s.id !== stopId));
    startTransition(async () => {
      await deleteStop(tripId, stopId);
      window.location.reload();
    });
  }

  async function handleModeChange(legId: string, mode: string) {
    setLegs((prev) => prev.map((l) => (l.id === legId ? { ...l, travel_mode: mode } : l)));
    startTransition(async () => {
      await setLegTravelMode(tripId, legId, mode);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-foreground">Itinerary & route</h1>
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
            <Dialog open={addOpen} onOpenChange={setAddOpen}>
              <DialogTrigger asChild>
                <Button variant="accent"><Plus className="h-4 w-4" /> Add stop</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader><DialogTitle>Add a stop</DialogTitle></DialogHeader>
                <div className="flex flex-col gap-3">
                  <div>
                    <Label>Place name</Label>
                    <Input value={newStop.placeName} onChange={(e) => setNewStop({ ...newStop, placeName: e.target.value })} placeholder="Ajmer" />
                  </div>
                  <div>
                    <Label>Address / location</Label>
                    <Input value={newStop.address} onChange={(e) => setNewStop({ ...newStop, address: e.target.value })} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label>Arrival</Label>
                      <Input type="datetime-local" value={newStop.arrivalAt} onChange={(e) => setNewStop({ ...newStop, arrivalAt: e.target.value })} />
                    </div>
                    <div>
                      <Label>Departure</Label>
                      <Input type="datetime-local" value={newStop.departureAt} onChange={(e) => setNewStop({ ...newStop, departureAt: e.target.value })} />
                    </div>
                  </div>
                  {stops.length > 0 && (
                    <div>
                      <Label>Travel mode from previous stop</Label>
                      <Select value={newStop.travelMode} onValueChange={(v) => setNewStop({ ...newStop, travelMode: v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {TRAVEL_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                  <div>
                    <Label>Notes</Label>
                    <Input value={newStop.notes} onChange={(e) => setNewStop({ ...newStop, notes: e.target.value })} />
                  </div>
                </div>
                <DialogFooter>
                  <Button onClick={handleAddStop} disabled={!newStop.placeName.trim() || isPending} variant="accent">
                    {isPending ? 'Adding…' : 'Add stop'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {stops.length === 0 ? (
        <Card className="py-14 text-center">
          <CardContent>
            <p className="text-muted-foreground">No stops yet. Add your origin to get started.</p>
          </CardContent>
        </Card>
      ) : view === 'map' ? (
        <TripMap stops={stops} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={stops.map((s) => s.id)} strategy={verticalListSortingStrategy}>
            <div className="flex flex-col gap-3">
              {stops.map((stop, i) => (
                <div key={stop.id}>
                  <SortableStopCard stop={stop} index={i} canEdit={canEdit} onDelete={() => handleDeleteStop(stop.id)} />
                  {i < stops.length - 1 && (
                    <LegBadge
                      leg={legFor(stop.id, stops[i + 1].id)}
                      canEdit={canEdit}
                      onChange={(mode) => {
                        const leg = legFor(stop.id, stops[i + 1].id);
                        if (leg) handleModeChange(leg.id, mode);
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function SortableStopCard({ stop, index, canEdit, onDelete }: { stop: Stop; index: number; canEdit: boolean; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: stop.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <Card ref={setNodeRef} style={style}>
      <CardContent className="flex items-center gap-3 pt-5">
        {canEdit && (
          <button {...attributes} {...listeners} className="cursor-grab text-muted-foreground" aria-label="Drag to reorder">
            <GripVertical className="h-5 w-5" />
          </button>
        )}
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
          {index + 1}
        </div>
        <div className="flex-1">
          <p className="font-medium text-foreground">{stop.place_name}</p>
          <p className="text-xs text-muted-foreground">
            {stop.address || 'No address'}
            {stop.arrival_at && ` · Arrives ${new Date(stop.arrival_at).toLocaleString()}`}
          </p>
          {stop.notes && <p className="mt-1 text-xs text-muted-foreground">{stop.notes}</p>}
        </div>
        {canEdit && (
          <Button variant="ghost" size="icon" onClick={onDelete} title="Remove stop">
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function LegBadge({ leg, canEdit, onChange }: { leg?: Leg; canEdit: boolean; onChange: (mode: string) => void }) {
  if (!leg) return null;
  return (
    <div className="ml-10 flex items-center gap-2 py-2 text-sm text-muted-foreground">
      <span>↓</span>
      {canEdit ? (
        <Select value={leg.travel_mode} onValueChange={onChange}>
          <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
          <SelectContent>
            {TRAVEL_MODES.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
      ) : (
        <span>{TRAVEL_MODES.find((m) => m.value === leg.travel_mode)?.label}</span>
      )}
    </div>
  );
}
