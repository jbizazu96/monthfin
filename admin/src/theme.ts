import { useSyncExternalStore } from 'react';

// Light or dark. Follows the computer's setting until the switch is used, then remembers the
// choice in this browser. public/theme.js applies it before the page draws (same key and rule).

export type Theme = 'light' | 'dark';

const KEY = 'monthfin-admin.theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function saved(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function current(): Theme {
  return saved() ?? (media.matches ? 'dark' : 'light');
}

function apply() {
  document.documentElement.dataset.theme = current();
  listeners.forEach((listener) => listener());
}

// The computer's setting changed (say, at sunset): follow it unless a choice was made here.
media.addEventListener('change', () => {
  if (!saved()) apply();
});

/** Switch theme with a short fade (none for people who ask for less motion). */
export function setTheme(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private browsing without storage: the theme still changes for this visit.
  }
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!calm) root.classList.add('theme-switching');
  apply();
  if (!calm) window.setTimeout(() => root.classList.remove('theme-switching'), 300);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, current);
}

/** Colors for the charts (SVG attributes can't read CSS variables everywhere). */
export function chartColors(theme: Theme) {
  return theme === 'dark'
    ? {
        barTop: '#5FB894',
        barBottom: '#2A6E57',
        grid: '#26332D',
        tick: '#A3B2AB',
        cursor: '#1B3A2F',
        average: '#F2B544',
      }
    : {
        barTop: '#2A6E57',
        barBottom: '#1F5F4A',
        grid: '#EFEBE3',
        tick: '#4A5651',
        cursor: '#E4EFE9',
        average: '#C9861A',
      };
}

apply();
