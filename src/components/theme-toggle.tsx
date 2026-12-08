'use client';

import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, currentTheme, THEME_STORAGE_KEY, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

/**
 * Sun / moon button that switches between light and dark mode.
 * The icon is chosen with CSS (`dark:`), so it is correct on the very first
 * paint without waiting for JavaScript.
 */
export default function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme | null>(null);

  useEffect(() => {
    setTheme(currentTheme());
    // Follow the device setting until the user picks a theme themselves.
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(THEME_STORAGE_KEY);
      } catch {
        saved = null;
      }
      if (saved) return;
      const next: Theme = e.matches ? 'dark' : 'light';
      document.documentElement.classList.toggle('dark', e.matches);
      document.documentElement.style.colorScheme = next;
      setTheme(next);
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  function toggle() {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    setTheme(next);
  }

  const label = theme === 'dark' ? 'Switch to light mode' : theme === 'light' ? 'Switch to dark mode' : 'Switch colour theme';

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      aria-pressed={theme === null ? undefined : theme === 'dark'}
      title={label}
      className={cn(
        'relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-border bg-card text-foreground transition-colors hover:bg-muted',
        className
      )}
    >
      <Sun className="h-4 w-4 text-accent transition-transform duration-300 dark:hidden" aria-hidden="true" />
      <Moon className="hidden h-4 w-4 text-primary transition-transform duration-300 dark:block" aria-hidden="true" />
    </button>
  );
}
