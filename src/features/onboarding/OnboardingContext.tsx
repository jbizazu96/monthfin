import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { DEFAULT_REMINDERS } from '@/lib/notifications';

import { DEFAULT_CATEGORIES, newKey, type OnboardingDraft } from './draft';

interface OnboardingContextValue {
  draft: OnboardingDraft;
  update: (changes: Partial<OnboardingDraft>) => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

function initialDraft(): OnboardingDraft {
  return {
    audience: null,
    people: null,
    incomes: [],
    debts: [],
    categories: DEFAULT_CATEGORIES.map((category) => ({ ...category, key: newKey('cat') })),
    goal: null,
    reminders: { ...DEFAULT_REMINDERS, enabled: false },
  };
}

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<OnboardingDraft>(initialDraft);
  const value = useMemo<OnboardingContextValue>(
    () => ({ draft, update: (changes) => setDraft((current) => ({ ...current, ...changes })) }),
    [draft],
  );
  return <OnboardingContext.Provider value={value}>{children}</OnboardingContext.Provider>;
}

export function useOnboarding(): OnboardingContextValue {
  const value = useContext(OnboardingContext);
  if (!value) throw new Error('useOnboarding must be used inside <OnboardingProvider>');
  return value;
}
