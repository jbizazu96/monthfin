import type { DateKey, Entry } from '@/types';

/** Entries grouped by day, newest day first and newest entry first within a day. */
export function groupByDay(entries: Entry[]): { date: DateKey; entries: Entry[] }[] {
  const sorted = [...entries].sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0),
  );
  const groups: { date: DateKey; entries: Entry[] }[] = [];
  for (const entry of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.date === entry.date) last.entries.push(entry);
    else groups.push({ date: entry.date, entries: [entry] });
  }
  return groups;
}
