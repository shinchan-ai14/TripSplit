'use client';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { TRAVEL_MODES } from '@/lib/types';
import type { Leg } from './types';

export interface LegRowProps {
  /** Missing while the route is being rebuilt after an edit. */
  leg?: Leg;
  canEdit: boolean;
  disabled: boolean;
  onChange: (mode: string) => void;
}

/** The travel mode between two consecutive stops. */
export function LegRow({ leg, canEdit, disabled, onChange }: LegRowProps) {
  const frame = 'ml-10 flex items-center gap-2 border-l-2 border-dashed border-border py-2 pl-4 text-sm text-muted-foreground';
  if (!leg) return <div className={frame}>Updating route…</div>;
  return (
    <div className={frame}>
      {canEdit ? (
        <Select value={leg.travel_mode} onValueChange={onChange} disabled={disabled}>
          <SelectTrigger className="h-8 w-48" aria-label="Travel mode for this part of the route">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TRAVEL_MODES.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <span>{TRAVEL_MODES.find((m) => m.value === leg.travel_mode)?.label ?? leg.travel_mode}</span>
      )}
    </div>
  );
}
