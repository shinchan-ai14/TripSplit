import type { LucideIcon } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';

type Tone = 'default' | 'success' | 'destructive' | 'accent';

const VALUE_TONE: Record<Tone, string> = {
  default: 'text-foreground',
  success: 'text-success',
  destructive: 'text-destructive',
  accent: 'text-accent',
};

const ICON_TONE: Record<Tone, string> = {
  default: 'bg-brand text-white',
  success: 'bg-success/10 text-success',
  destructive: 'bg-destructive/10 text-destructive',
  accent: 'bg-sunset text-white',
};

/** A labelled number for dashboards and summaries. */
export function StatCard({
  label,
  value,
  icon: Icon,
  tone = 'default',
  hint,
  hintTone,
  className,
}: {
  label: string;
  value: string;
  icon?: LucideIcon;
  tone?: Tone;
  hint?: string;
  hintTone?: 'destructive';
  className?: string;
}) {
  return (
    <Card className={cn('overflow-hidden', className)}>
      <CardContent className="flex items-start gap-3 pt-5">
        {Icon && (
          <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', ICON_TONE[tone])}>
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className={cn('tabular mt-0.5 truncate text-xl font-bold', VALUE_TONE[tone])}>{value}</p>
          {hint && (
            <p className={cn('mt-1 text-xs', hintTone === 'destructive' ? 'text-destructive' : 'text-muted-foreground')}>{hint}</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
