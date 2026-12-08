'use client';

import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TRAVEL_MODES } from '@/lib/types';
import { asTravelMode, type StopFormValues } from '@/lib/stop-form';
import type { InputBounds } from './types';

export interface StopFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Name of the stop being edited, or null when adding a new one. */
  editingName: string | null;
  /** Show the "where in the route" and travel mode pickers (only when adding to a non-empty route). */
  showPosition: boolean;
  positionOptions: { value: string; label: string }[];
  form: StopFormValues;
  setForm: (form: StopFormValues) => void;
  bounds: InputBounds;
  tripRange: string;
  error: string | null;
  pending: boolean;
  lookingUp: boolean;
  onLookup: () => void;
  onSave: () => void;
}

/** Add or edit a stop. Date pickers are limited to the trip dates. */
export function StopFormDialog({
  open,
  onOpenChange,
  editingName,
  showPosition,
  positionOptions,
  form,
  setForm,
  bounds,
  tripRange,
  error,
  pending,
  lookingUp,
  onLookup,
  onSave,
}: StopFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editingName ? `Edit ${editingName}` : 'Add a stop'}</DialogTitle>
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

          {showPosition && (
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
                <Select value={form.travelMode} onValueChange={(v) => setForm({ ...form, travelMode: asTravelMode(v) })}>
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
              <Button type="button" size="sm" variant="ghost" onClick={onLookup} disabled={lookingUp}>
                <MapPin className="h-4 w-4" /> {lookingUp ? 'Searching…' : 'Find from place name'}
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
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>
            Cancel
          </Button>
          <Button onClick={onSave} disabled={!form.placeName.trim() || pending} variant="accent">
            {pending ? 'Saving…' : editingName ? 'Save changes' : 'Add stop'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
