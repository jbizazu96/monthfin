import type { Entry, RecurringItem } from '@/types';

import {
  billName,
  billSuggestions,
  dayDistance,
  matchingBill,
  sameBill,
  suggestionKey,
} from '../suggest';

let id = 0;
function expense(date: string, amountCents: number, changes: Partial<Entry> = {}): Entry {
  id += 1;
  return {
    id: `e${id}`,
    type: 'expense',
    amountCents,
    date,
    month: date.slice(0, 7),
    categoryId: 'rent',
    memberId: 'u1',
    note: 'Rent',
    createdAt: null,
    updatedAt: null,
    ...changes,
  };
}

const bill = (changes: Partial<RecurringItem['template']>, name = 'Rent'): RecurringItem => ({
  id: 'r1',
  name,
  template: {
    type: 'expense',
    amountCents: 120000,
    categoryId: 'rent',
    memberId: 'u1',
    ...changes,
  },
  frequency: 'monthly',
  dueDay: 1,
  nextDate: '2027-01-01',
  remind: true,
});

const names = { rent: 'Rent', bills: 'Bills' };
const suggest = (entries: Entry[], recurring: RecurringItem[] = [], snoozed = {}) =>
  billSuggestions(entries, recurring, '2026-12-18', snoozed, names);

describe('sameBill', () => {
  it('matches the same amount on about the same day', () => {
    expect(sameBill(expense('2026-11-01', 120000), expense('2026-12-03', 120000))).toBe(true);
    expect(sameBill(expense('2026-11-01', 120000), expense('2026-12-09', 120000))).toBe(false);
  });

  it('allows a small change in amount only with the same note', () => {
    const phone = (date: string, cents: number, note = 'Phone') =>
      expense(date, cents, { categoryId: 'bills', note });
    expect(sameBill(phone('2026-11-15', 8000), phone('2026-12-15', 8900))).toBe(true);
    expect(sameBill(phone('2026-11-15', 8000), phone('2026-12-15', 9500))).toBe(false);
    expect(sameBill(phone('2026-11-15', 8000), phone('2026-12-15', 8900, 'Internet'))).toBe(false);
    expect(sameBill(phone('2026-11-15', 8000, ''), phone('2026-12-15', 8900, ''))).toBe(false);
  });

  it('needs the same category, and treats the 31st and the 28th as close', () => {
    expect(
      sameBill(expense('2026-11-01', 5000), expense('2026-12-01', 5000, { categoryId: 'food' })),
    ).toBe(false);
    expect(sameBill(expense('2026-01-31', 5000), expense('2026-02-28', 5000))).toBe(true);
    expect(sameBill(expense('2026-11-30', 5000), expense('2026-12-31', 5000))).toBe(true);
    expect(
      sameBill(
        expense('2026-11-01', 5000, { categoryId: undefined }),
        expense('2026-12-01', 5000, { categoryId: undefined }),
      ),
    ).toBe(false);
  });
});

describe('billSuggestions', () => {
  it('asks after the second month, with the next due date after today', () => {
    const [hint, ...rest] = suggest([expense('2026-11-01', 120000), expense('2026-12-01', 120000)]);
    expect(rest).toEqual([]);
    expect(hint).toEqual({
      key: 'rent|rent',
      name: 'Rent',
      categoryId: 'rent',
      amountCents: 120000,
      dueDay: 1,
      dates: ['2026-11-01', '2026-12-01'],
      nextDate: '2027-01-01',
    });
  });

  it('finds last month and the one before, due later this month when not logged yet', () => {
    const [hint] = suggest([expense('2026-10-20', 6000), expense('2026-11-20', 6000)]);
    expect(hint?.nextDate).toBe('2026-12-20');
  });

  it('matches over the end of a month (Dec 31, then Feb 1)', () => {
    const hints = billSuggestions(
      [expense('2026-12-31', 9900), expense('2027-02-01', 9900)],
      [],
      '2027-02-10',
      {},
      names,
    );
    expect(hints.map((h) => h.dates)).toEqual([['2026-12-31', '2027-02-01']]);
  });

  it('says nothing after one month, or for months that are too old', () => {
    expect(suggest([expense('2026-12-01', 120000)])).toEqual([]);
    expect(suggest([expense('2026-09-01', 120000), expense('2026-10-01', 120000)])).toEqual([]);
    // Two months apart is not "in a row".
    expect(suggest([expense('2026-10-01', 120000), expense('2026-12-01', 120000)])).toEqual([]);
  });

  it('skips what is already a bill, paid from a bill, income, or put off lately', () => {
    const pair = [expense('2026-11-01', 120000), expense('2026-12-01', 120000)];
    expect(suggest(pair, [bill({})])).toEqual([]);
    expect(suggest(pair, [bill({ amountCents: 999 })])).toEqual([]); // same name
    expect(suggest(pair, [bill({ amountCents: 999 }, 'Water')])).toHaveLength(1);
    expect(suggest(pair, [bill({ categoryId: 'other' })])).toHaveLength(1);
    expect(suggest(pair, [bill({ type: 'income' })])).toHaveLength(1);
    expect(
      suggest([expense('2026-11-01', 120000), expense('2026-12-01', 120000, { recurringId: 'r' })]),
    ).toEqual([]);
    expect(
      suggest([
        expense('2026-11-01', 120000, { type: 'income' }),
        expense('2026-12-01', 120000, { type: 'income' }),
      ]),
    ).toEqual([]);
    expect(suggest(pair, [], { 'rent|rent': '2026-11-01' })).toEqual([]);
    expect(suggest(pair, [], { 'rent|rent': '2026-08-01' })).toHaveLength(1);
  });

  it('names it after the note, else the category, and lists each bill once', () => {
    const noNote = (date: string) => expense(date, 4500, { categoryId: 'bills', note: undefined });
    const hints = suggest([
      expense('2026-10-01', 120000, { note: 'rent oak st' }),
      expense('2026-11-01', 120000, { note: 'rent oak st' }),
      expense('2026-12-01', 120000, { note: 'rent oak st' }),
      noNote('2026-11-10'),
      noNote('2026-12-10'),
      expense('2026-11-12', 3000, { categoryId: 'gone', note: undefined }),
      expense('2026-12-12', 3000, { categoryId: 'gone', note: undefined }),
    ]);
    expect(hints.map((h) => h.name)).toEqual(['Bill', 'Bills', 'Rent oak st']);
    expect(hints[1]?.key).toBe('bills|4500');
  });

  it('ignores spending dated after today', () => {
    expect(suggest([expense('2026-11-25', 2000), expense('2026-12-25', 2000)])).toEqual([]);
  });
});

describe('dayDistance', () => {
  it('counts on the calendar, across the end of the month', () => {
    expect(dayDistance('2026-11-30', '2027-01-02')).toBe(3);
    expect(dayDistance('2027-01-02', '2026-11-30')).toBe(3);
    expect(dayDistance('2026-01-31', '2026-02-28')).toBe(0);
    expect(dayDistance('2026-11-01', '2026-12-09')).toBe(8);
  });
});

describe('matchingBill', () => {
  const rent = bill({});
  it('finds a bill by name or by about the same amount, in the same category', () => {
    expect(matchingBill([rent], { categoryId: 'rent', note: ' rent ', amountCents: 0 })).toBe(rent);
    expect(matchingBill([rent], { categoryId: 'rent', note: 'Oak St', amountCents: 125000 })).toBe(
      rent,
    );
    expect(matchingBill([rent], { categoryId: 'rent', note: '', amountCents: 50000 })).toBe(
      undefined,
    );
    expect(matchingBill([rent], { categoryId: 'food', note: 'Rent', amountCents: 120000 })).toBe(
      undefined,
    );
  });
});

describe('billName', () => {
  it('starts with a capital and stays short', () => {
    expect(billName('  netflix ')).toBe('Netflix');
    expect(billName('x'.repeat(80))).toHaveLength(60);
  });
});

describe('suggestionKey', () => {
  it('uses the note, else the amount', () => {
    expect(suggestionKey(expense('2026-12-01', 100, { note: ' Netflix ' }))).toBe('rent|netflix');
    expect(suggestionKey(expense('2026-12-01', 100, { note: '', categoryId: undefined }))).toBe(
      '|100',
    );
  });
});
