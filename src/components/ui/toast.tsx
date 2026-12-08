'use client';

import * as React from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

type ToastVariant = 'default' | 'success' | 'destructive';
interface ToastInput {
  title: string;
  description?: string;
  variant?: ToastVariant;
}
interface ToastItem extends Required<Pick<ToastInput, 'title' | 'variant'>> {
  id: number;
  description?: string;
}

const ToastContext = React.createContext<{ toast: (t: ToastInput) => void } | null>(null);

const ICONS: Record<ToastVariant, typeof Info> = { default: Info, success: CheckCircle2, destructive: AlertCircle };
const DURATION_MS = 4500;

/**
 * Small notifications in the bottom corner. They are announced to screen
 * readers (errors assertively, everything else politely), can be dismissed,
 * and pause while hovered so they can be read.
 */
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([]);
  const nextId = React.useRef(1);
  const timers = React.useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = React.useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) clearTimeout(timer);
    timers.current.delete(id);
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const schedule = React.useCallback(
    (id: number) => {
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), DURATION_MS)
      );
    },
    [dismiss]
  );

  const toast = React.useCallback(
    (t: ToastInput) => {
      const id = nextId.current++;
      setToasts((prev) => [...prev.slice(-3), { id, title: t.title, description: t.description, variant: t.variant ?? 'default' }]);
      schedule(id);
    },
    [schedule]
  );

  React.useEffect(() => {
    const map = timers.current;
    return () => map.forEach((timer) => clearTimeout(timer));
  }, []);

  const value = React.useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-20 z-[100] flex flex-col items-end gap-2 sm:bottom-4 sm:left-auto sm:right-4 sm:w-full sm:max-w-sm"
      >
        {toasts.map((t) => {
          const Icon = ICONS[t.variant];
          return (
            <div
              key={t.id}
              role={t.variant === 'destructive' ? 'alert' : 'status'}
              onMouseEnter={() => {
                const timer = timers.current.get(t.id);
                if (timer) clearTimeout(timer);
              }}
              onMouseLeave={() => schedule(t.id)}
              className={cn(
                'pointer-events-auto flex w-full items-start gap-3 rounded-lg border bg-card p-4 text-foreground shadow-popover animate-in slide-in-from-bottom-2',
                t.variant === 'destructive' && 'border-destructive/40',
                t.variant === 'success' && 'border-success/40'
              )}
            >
              <Icon
                aria-hidden="true"
                className={cn(
                  'mt-0.5 h-5 w-5 shrink-0',
                  t.variant === 'destructive' ? 'text-destructive' : t.variant === 'success' ? 'text-success' : 'text-primary'
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.description && <p className="mt-0.5 text-sm text-muted-foreground">{t.description}</p>}
              </div>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                className="rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Dismiss notification"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = React.useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
