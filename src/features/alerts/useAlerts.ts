import { useEffect, useRef } from 'react';

import {
  readAlertRecord,
  registerForPush,
  reportWriteError,
  saveAlertRecord,
  saveReminderSettings,
  useBudgets,
  useCategories,
  useMonth,
  useReminderSettings,
} from '@/lib/firebase';
import { useToday } from '@/lib/hooks/useToday';
import { monthInText } from '@/lib/money';
import {
  alertLevels,
  alertText,
  nextAlerts,
  notifySoon,
  spentPercent,
  type AlertLevel,
} from '@/lib/notifications';
import type { MonthKey, ReminderSettings } from '@/types';

import { planForMonth } from '@/features/activity/logic';

/** Renders nothing; mounted once the household is loaded, so the listeners have an id. */
export function AlertsWatcher({ hid, uid }: { hid: string; uid: string }): null {
  useAlerts(hid, uid);
  return null;
}

// One check at a time, so two quick updates can't send the same heads-up twice.
let queue: Promise<void> = Promise.resolve();

/**
 * Notifications that come from what happens in the household, while the app is running:
 * - Over-budget heads-up: when a category reaches 80% of its plan (the text says
 *   the real percent), when it has used all of it, and when it goes over.
 *   Works for anyone's entries, because it watches the month totals both phones share.
 * - Partner activity: registers this phone for push, so the server can say when someone
 *   else logs a big expense (even with the app closed).
 */
export function useAlerts(hid: string, uid: string): void {
  const today = useToday();
  const month: MonthKey = today.slice(0, 7);
  const settings = useReminderSettings(uid);
  const summary = useMonth(hid, month);
  const budgets = useBudgets(hid);
  const categories = useCategories(hid);
  const lastKey = useRef('');

  useEffect(() => {
    if (!settings?.budgetAlerts || summary === undefined || !budgets || !categories) return;
    const planned = planForMonth(budgets, month);
    const spent = summary?.byCategory ?? {};
    const levels = alertLevels(planned, spent);
    const key = JSON.stringify([uid, month, levels]);
    if (key === lastKey.current) return;
    lastKey.current = key;
    const names = Object.fromEntries(categories.map((c) => [c.id, c.name]));
    const percents = Object.fromEntries(
      Object.keys(levels).map((id) => [id, spentPercent(planned[id] ?? 0, spent[id] ?? 0)]),
    );
    queue = queue
      .then(() => checkBudget(uid, month, levels, names, percents, settings))
      .catch(reportWriteError('budgetAlerts'));
  }, [uid, month, settings, summary, budgets, categories]);

  const partner = settings?.partner ?? false;
  const timeZone = settings?.timeZone;
  useEffect(() => {
    if (!partner || !settings) return;
    registerForPush(uid).catch(() => undefined);
    // The server needs the phone's time zone for quiet hours.
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (zone && zone !== timeZone) {
      saveReminderSettings(uid, { ...settings, timeZone: zone }).catch(
        reportWriteError('saveReminderSettings'),
      );
    }
  }, [uid, partner, timeZone, settings]);
}

async function checkBudget(
  uid: string,
  month: MonthKey,
  levels: Record<string, AlertLevel>,
  names: Record<string, string>,
  percents: Record<string, number>,
  settings: ReminderSettings,
): Promise<void> {
  const before = await readAlertRecord(uid);
  const { send, record } = nextAlerts(month, levels, before);
  if (JSON.stringify(before) !== JSON.stringify(record)) {
    saveAlertRecord(uid, record).catch(reportWriteError('saveAlertRecord'));
  }
  const monthName = monthInText(month, 'MMMM');
  for (const alert of send) {
    const name = names[alert.categoryId];
    if (!name) continue;
    await notifySoon(
      {
        ...alertText(name, alert.level, monthName, percents[alert.categoryId] ?? 80),
        url: `/category/${alert.categoryId}`,
      },
      settings,
    );
  }
}
