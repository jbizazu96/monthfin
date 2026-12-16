import { getDay, getDaysInMonth, startOfMonth } from 'date-fns';

/** The days of one month laid out in weeks (Sunday first); null pads the first week. */
export function monthGrid(month: Date): (Date | null)[][] {
  const first = startOfMonth(month);
  const cells: (Date | null)[] = Array.from({ length: getDay(first) }, () => null);
  for (let day = 1; day <= getDaysInMonth(first); day += 1) {
    cells.push(new Date(first.getFullYear(), first.getMonth(), day));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, week) => cells.slice(week * 7, week * 7 + 7));
}
