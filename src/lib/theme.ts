/**
 * Light / dark theme. The choice is saved in the browser; without a saved
 * choice the device setting is used. THEME_SCRIPT runs in <head> before the
 * page is painted, so the right theme shows immediately with no flash.
 */
export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'tripsplit-theme';

export const THEME_SCRIPT = `(function(){try{var s=localStorage.getItem('${THEME_STORAGE_KEY}');var d=s?s==='dark':window.matchMedia('(prefers-color-scheme: dark)').matches;var r=document.documentElement;r.classList.toggle('dark',d);r.style.colorScheme=d?'dark':'light';}catch(e){}})();`;

/** Switch the page to a theme and remember the choice. Browser only. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  } catch {
    // Private browsing can block storage; the theme still applies for this visit.
  }
}

/** The theme currently shown. Browser only. */
export function currentTheme(): Theme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}
