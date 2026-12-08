'use client';

import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { AlertTriangle, GripVertical, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { formatDateTimeIST } from '@/lib/time';
import { formatDuration } from '@/lib/stop-form';
import type { Stop } from './types';

export interface StopCardProps {
  stop: Stop;
  index: number;
  total: number;
  canEdit: boolean;
  warning: string | null;
  onEdit: () => void;
  onDelete: () => void;
}

/** One stop in the route list. Draggable (mouse, touch or keyboard) when the user can edit. */
export function StopCard({ stop, index, total, canEdit, warning, onEdit, onDelete }: StopCardProps) {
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
          <button
            {...attributes}
            {...listeners}
            className="mt-1 cursor-grab text-muted-foreground"
            aria-label={`Drag to reorder ${stop.place_name}`}
          >
            <GripVertical className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        <div className="bg-brand mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white">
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
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> {warning}
            </p>
          )}
        </div>
        {canEdit && (
          <div className="flex shrink-0 gap-1">
            <Button variant="ghost" size="icon" onClick={onEdit} title={`Edit ${stop.place_name}`} aria-label={`Edit ${stop.place_name}`}>
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Button variant="ghost" size="icon" onClick={onDelete} title={`Remove ${stop.place_name}`} aria-label={`Remove ${stop.place_name}`}>
              <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
