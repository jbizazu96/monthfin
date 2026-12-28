import { setPickedLanguage } from '@/lib/i18n';
import type { Entry, RecurringItem } from '@/types';

import {
  billForPayment,
  billSubtitle,
  billTotals,
  billsForMonth,
  billsNextMonth,
  dueDatesInMonth,
  earlierOpenDue,
  latestPayment,
  nextPaycheckLine,
  ordinal,
  paidThisItem,
  previousDue,
  repeatHint,
  undoPaidDate,
} from '../logic';

function item(partial: Partial<RecurringItem>): RecurringItem {
  return {
    id: 'rent',
    name: 'Rent',
    template: { type: 'expense', amountCents: 98404, categoryId: 'rent', memberId: 'u' },
    frequency: 'monthly',
    dueDay: 1,
    nextDate: '2027-01-01',
    remind: true,
    ...partial,
  };
}

function entry(partial: Partial<Entry>): Entry {
  return {
    id: 'e',
    type: 'expense',
    amountCents: 98404,
    date: '2026-12-01',
    month: '2026-12',
    memberId: 'u',
    createdAt: null,
    updatedAt: null,
    ...partial,
  };
}

describe('due dates', () => {
  it('steps back one period', () => {
    expect(previousDue('2026-12-19', 'weekly')).toBe('2026-12-12');
    expect(previousDue('2026-12-19', 'biweekly')).toBe('2026-12-05');
    expect(previousDue('2027-03-31', 'monthly', 31)).toBe('2027-02-28');
    expect(previousDue('2027-03-15', 'monthly')).toBe('2027-02-15');
    expect(previousDue('2027-06-01', 'yearly')).toBe('2026-06-01');
  });

  it('lists the due dates in a month', () => {
    expect(dueDatesInMonth(item({}), '2026-12')).toEqual(['2026-12-01']);
    expect(
      dueDatesInMonth(item({ frequency: 'weekly', nextDate: '2026-12-19' }), '2026-12'),
    ).toEqual(['2026-12-05', '2026-12-12', '2026-12-19', '2026-12-26']);
    expect(
      dueDatesInMonth(item({ frequency: 'yearly', nextDate: '2027-06-01' }), '2026-12'),
    ).toEqual([]);
  });

  it('finds paydays many months back (every 2 weeks, logged in June from December)', () => {
    expect(
      dueDatesInMonth(item({ frequency: 'biweekly', nextDate: '2026-12-25' }), '2026-06'),
    ).toEqual(['2026-06-12', '2026-06-26']);
    expect(
      dueDatesInMonth(item({ frequency: 'weekly', nextDate: '2026-12-25' }), '2026-06'),
    ).toHaveLength(4);
  });
});

describe('which entries paid a bill', () => {
  const rent = item({});
  it('matches by link, or by name for older entries', () => {
    expect(paidThisItem(entry({ recurringId: 'rent' }), rent)).toBe(true);
    expect(
      paidThisItem(entry({ recurringId: 'other', note: 'Rent', categoryId: 'rent' }), rent),
    ).toBe(false);
    expect(paidThisItem(entry({ note: 'Rent', categoryId: 'rent' }), rent)).toBe(true);
    expect(paidThisItem(entry({ note: 'Rent', categoryId: 'food' }), rent)).toBe(false);
  });
});

describe('bills this month', () => {
  const today = '2026-12-16';

  it('marks paid, late, due soon and upcoming bills', () => {
    const lines = billsForMonth(
      [
        item({}),
        item({ id: 'net', name: 'Internet', dueDay: 18, nextDate: '2026-12-18' }),
        item({ id: 'phone', name: 'Phones', dueDay: 28, nextDate: '2026-12-28' }),
        item({ id: 'gym', name: 'Gym', dueDay: 10, nextDate: '2026-12-10' }),
        item({ id: 'old', name: 'Water', dueDay: 2, nextDate: '2027-01-02' }),
        item({ id: 'late', name: 'Card', dueDay: 25, nextDate: '2026-11-25' }),
        item({
          id: 'pay',
          name: 'Paycheck',
          template: { type: 'income', amountCents: 1, memberId: 'u' },
        }),
      ],
      [entry({ recurringId: 'rent', amountCents: 98000 })],
      '2026-12',
      today,
    );
    expect(lines.map((l) => [l.item.name, l.date, l.state, l.canPay, l.amountCents])).toEqual([
      ['Card', '2026-11-25', 'late', true, 98404],
      ['Rent', '2026-12-01', 'paid', false, 98000],
      ['Gym', '2026-12-10', 'late', true, 98404],
      ['Internet', '2026-12-18', 'due', true, 98404],
      ['Card', '2026-12-25', 'upcoming', false, 98404],
      ['Phones', '2026-12-28', 'upcoming', false, 98404],
    ]);
    expect(billTotals(lines)).toEqual({ paidCents: 98000, leftCents: 98404 * 5 });
  });

  it('fills a weekly bill’s past dates with this month’s payments, earliest first', () => {
    const lines = billsForMonth(
      [
        item({
          id: 'sit',
          name: 'Sitter',
          frequency: 'weekly',
          dueDay: undefined,
          nextDate: '2026-12-19',
        }),
      ],
      [
        entry({ recurringId: 'sit', amountCents: 200, date: '2026-12-12' }),
        entry({ recurringId: 'sit', amountCents: 100, date: '2026-12-05' }),
      ],
      '2026-12',
      today,
    );
    expect(lines.map((l) => [l.date, l.state, l.amountCents])).toEqual([
      ['2026-12-05', 'paid', 100],
      ['2026-12-12', 'paid', 200],
      ['2026-12-19', 'due', 98404],
      ['2026-12-26', 'upcoming', 98404],
    ]);
  });

  it('sorts same-day bills by name', () => {
    const lines = billsForMonth(
      [
        item({ id: 'b', name: 'B', nextDate: '2026-12-20', dueDay: 20 }),
        item({ id: 'a', name: 'A', nextDate: '2026-12-20', dueDay: 20 }),
      ],
      [],
      '2026-12',
      today,
    );
    expect(lines.map((l) => l.item.name)).toEqual(['A', 'B']);
  });

  it('skips items without a template', () => {
    const broken = { ...item({}), template: undefined } as unknown as RecurringItem;
    expect(billsForMonth([broken], [], '2026-12', today)).toEqual([]);
  });
});

describe('the bill a payment pays', () => {
  it('picks the soonest bill of that type and category due within two weeks', () => {
    const rent = item({ nextDate: '2027-01-01' });
    const rentLater = item({ id: 'rent2', nextDate: '2027-01-05' });
    const far = item({ id: 'far', nextDate: '2027-02-01' });
    expect(billForPayment([rentLater, rent, far], 'expense', 'rent', '2026-12-20')).toBe(rent);
    expect(billForPayment([far], 'expense', 'rent', '2026-12-20')).toBeUndefined();
    expect(billForPayment([rent], 'expense', 'food', '2026-12-20')).toBeUndefined();
    expect(billForPayment([rent], 'income', 'rent', '2026-12-20')).toBeUndefined();
  });
});

describe('bills next month', () => {
  it('lists every due date next month, paid-ahead ones as paid', () => {
    const rent = item({ nextDate: '2027-02-01' }); // January's rent already paid
    const car = item({ id: 'car', name: 'Car', nextDate: '2026-12-27', dueDay: 27 });
    const sitter = item({
      id: 'sit',
      name: 'Sitter',
      frequency: 'biweekly',
      dueDay: undefined,
      nextDate: '2026-12-19',
    });
    const ins = item({ id: 'ins', name: 'Insurance', frequency: 'yearly', nextDate: '2027-06-01' });
    const pay = item({ id: 'pay', template: { type: 'income', amountCents: 1, memberId: 'u' } });
    const broken = { ...item({ id: 'x' }), template: undefined } as unknown as RecurringItem;
    const lines = billsNextMonth([rent, car, sitter, ins, pay, broken], '2027-01');
    expect(lines.map((l) => [l.item.name, l.date, l.state, l.canPay])).toEqual([
      ['Rent', '2027-01-01', 'paid', false],
      ['Sitter', '2027-01-02', 'upcoming', false],
      ['Sitter', '2027-01-16', 'upcoming', false],
      ['Car', '2027-01-27', 'upcoming', false],
      ['Sitter', '2027-01-30', 'upcoming', false],
    ]);
    const same = billsNextMonth(
      [
        item({ id: 'b', name: 'B', nextDate: '2027-01-05', dueDay: 5 }),
        item({ id: 'a', name: 'A', nextDate: '2027-01-05', dueDay: 5 }),
      ],
      '2027-01',
    );
    expect(same.map((l) => l.item.name)).toEqual(['A', 'B']);
  });
});

describe('labels', () => {
  it('describes a bill', () => {
    expect(billSubtitle(item({}), 98404)).toBe('Monthly · $984.04');
    expect(
      billSubtitle(
        item({
          frequency: 'monthly',
          template: { type: 'debt_payment', amountCents: 1, memberId: 'u' },
        }),
        35000,
      ),
    ).toBe('Debt · monthly · $350.00');
  });

  it('mentions the next paycheck', () => {
    const fmt = (d: string) => d.slice(5);
    const pay = (nextDate: string, estimate?: boolean) =>
      item({
        nextDate,
        estimate,
        template: { type: 'income', amountCents: 259600, memberId: 'u' },
      });
    expect(nextPaycheckLine([item({}), pay('2026-12-26'), pay('2026-12-19', true)], fmt)).toBe(
      'Paychecks repeat too: next one 12-19, about $2,596.',
    );
    expect(nextPaycheckLine([pay('2026-12-19')], fmt)).toBe(
      'Paychecks repeat too: next one 12-19, $2,596.',
    );
    expect(nextPaycheckLine([item({})], fmt)).toBeNull();
  });

  it('writes the day of the month the French way', () => {
    setPickedLanguage('fr');
    expect([1, 2, 21].map(ordinal)).toEqual(['1er', '2', '21']);
    setPickedLanguage(null);
  });

  it('writes ordinals and repeat hints', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 31].map(ordinal)).toEqual([
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '31st',
    ]);
    expect(repeatHint('monthly', '2026-12-20')).toBe('Then the 20th of each month.');
    expect(repeatHint('weekly', '2026-12-20')).toBe('Then every week on the same day.');
    expect(repeatHint('biweekly', '2026-12-20')).toBe('Then every 2 weeks on the same day.');
    expect(repeatHint('yearly', '2026-12-20')).toBe('Then once a year on the same date.');
  });
});

describe('taking back a payment', () => {
  const today = '2026-12-16';
  const rent = item({});
  const paid = entry({ id: 'p1', recurringId: 'rent', amountCents: 98000 });

  it('finds the last payment, newest logged first on the same day', () => {
    const early = entry({ id: 'a', recurringId: 'rent', createdAt: new Date(2026, 11, 1, 8) });
    const later = entry({ id: 'b', recurringId: 'rent', createdAt: new Date(2026, 11, 1, 9) });
    const noTime = entry({ id: 'c', recurringId: 'rent' });
    expect(latestPayment(rent, [early, later, noTime])?.id).toBe('b');
    expect(latestPayment(rent, [noTime, entry({ id: 'd', recurringId: 'rent' })])?.id).toBe('c');
    expect(latestPayment(rent, [entry({ id: 'x', recurringId: 'net' })])).toBeUndefined();
  });

  it('moves the bill back to the due date it paid, only for this month’s last payment', () => {
    expect(undoPaidDate(rent, paid, [paid], today)).toBe('2026-12-01');
    // An older payment, a payment from an earlier month, or income can't be taken back here.
    const newer = entry({ id: 'p2', recurringId: 'rent', date: '2026-12-10' });
    expect(undoPaidDate(rent, paid, [paid, newer], today)).toBeNull();
    const november = entry({ id: 'n', recurringId: 'rent', date: '2026-11-01', month: '2026-11' });
    expect(undoPaidDate(rent, november, [november], today)).toBeNull();
    const pay = item({ template: { type: 'income', amountCents: 1, memberId: 'u' } });
    expect(undoPaidDate(pay, paid, [paid], today)).toBeNull();
  });

  it('lets this month’s paid line and a bill paid ahead be changed or taken back', () => {
    const [line] = billsForMonth([rent], [paid], '2026-12', today);
    expect(line).toMatchObject({ state: 'paid', canUndo: true, entry: paid });

    // Rent for Jan 1 paid ahead on Dec 28: next month's line holds that payment.
    const ahead = item({ nextDate: '2027-02-01' });
    const dec = entry({ id: 'd', recurringId: 'rent', date: '2026-12-01' });
    const jan = entry({ id: 'j', recurringId: 'rent', date: '2026-12-28', amountCents: 97000 });
    const late = '2026-12-28';
    const [decLine] = billsForMonth([ahead], [dec, jan], '2026-12', late);
    expect(decLine).toMatchObject({ state: 'paid', canUndo: false });
    const [janLine] = billsNextMonth([ahead], '2027-01', { entries: [dec, jan], today: late });
    expect(janLine).toMatchObject({ state: 'paid', canUndo: true, amountCents: 97000 });
    expect(janLine.entry?.id).toBe('j');
    // Without this month's entries (or nothing paid ahead) there is nothing to take back.
    expect(billsNextMonth([ahead], '2027-01')[0].canUndo).toBeUndefined();
    expect(billsNextMonth([rent], '2027-01', { entries: [paid], today })[0].state).toBe('upcoming');
  });
});

describe('a bill paid ahead', () => {
  it('counts the payment once, for the month it was paid ahead for', () => {
    // December's rent was paid in November; January's on December 27th.
    const rent = item({ nextDate: '2027-02-01' });
    const jan = entry({ id: 'j', recurringId: 'rent', date: '2026-12-27', amountCents: 100320 });
    expect(billsForMonth([rent], [jan], '2026-12', '2026-12-28')).toEqual([]);
    const [janLine] = billsNextMonth([rent], '2027-01', { entries: [jan], today: '2026-12-28' });
    expect(janLine).toMatchObject({ state: 'paid', canUndo: true, amountCents: 100320 });
  });

  it('gives a month with two due dates and one payment to the later one', () => {
    const twice = item({ frequency: 'biweekly', nextDate: '2026-12-29' });
    const paid = entry({ id: 'p', recurringId: 'rent', date: '2026-12-16' });
    const lines = billsForMonth([twice], [paid], '2026-12', '2026-12-20');
    expect(lines.map((l) => [l.date, l.state])).toEqual([
      ['2026-12-15', 'paid'],
      ['2026-12-29', 'upcoming'],
    ]);
  });
});

describe('which payment a bill payment is', () => {
  const rent = item({}); // next due Jan 1
  it('asks when this month’s due date is still open', () => {
    expect(earlierOpenDue(rent, [], '2026-12-28')).toBe('2026-12-01');
  });

  it('doesn’t ask when it is already paid, not due yet, in another month, or income', () => {
    const paid = entry({ recurringId: 'rent', date: '2026-12-02' });
    expect(earlierOpenDue(rent, [paid], '2026-12-28')).toBeNull();
    expect(
      earlierOpenDue(item({ dueDay: 30, nextDate: '2027-01-30' }), [], '2026-12-28'),
    ).toBeNull();
    expect(earlierOpenDue(rent, [], '2027-01-02')).toBeNull();
    const pay = item({ template: { type: 'income', amountCents: 1, memberId: 'u' } });
    expect(earlierOpenDue(pay, [], '2026-12-28')).toBeNull();
    expect(earlierOpenDue(item({ template: undefined as never }), [], '2026-12-28')).toBeNull();
  });
});
