import { setPickedLanguage } from '@/lib/i18n';
import type { Entry, MonthSummary } from '@/types';

import {
  planChoices,
  planProblem,
  fullMessage,
  fullTitle,
  planLine,
  inviteState,
  memberLimit,
  cleanTypedCode,
  csvAmount,
  csvCell,
  csvFileName,
  entriesCsv,
  exportSummary,
  inviteLink,
  inviteMessage,
  inviteTimeLeft,
  move,
  remindersSummary,
  timeLabel,
} from '../logic';

const settings = {
  daily: true,
  dailyHour: 20,
  dailyMinute: 0,
  bills: true,
  billDaysBefore: 2,
  checkin: true,
  paydays: true,
  paydayEmail: true,
  checkinEmail: true,
  winsEmail: true,
  budgetAlerts: true,
  partner: false,
  partnerMinCents: 10000,
  quiet: true,
  quietStartHour: 22,
  quietEndHour: 7,
  timeZone: '',
};

describe('timeLabel', () => {
  it('reads like a clock', () => {
    expect(timeLabel(20, 0)).toBe('8:00 PM');
    expect(timeLabel(0, 5)).toBe('12:05 AM');
    expect(timeLabel(12, 30)).toBe('12:30 PM');
    expect(timeLabel(9, 0)).toBe('9:00 AM');
  });

  it('uses the French 24-hour way in French', () => {
    setPickedLanguage('fr');
    expect(timeLabel(20, 0)).toBe('20\u00a0h');
    expect(timeLabel(7, 5)).toBe('7\u00a0h\u00a005');
    setPickedLanguage(null);
  });
});

describe('remindersSummary', () => {
  it('shows the daily time, else on or off', () => {
    expect(remindersSummary(settings)).toBe('Daily, 8:00 PM');
    expect(remindersSummary({ ...settings, daily: false })).toBe('On');
    expect(
      remindersSummary({
        ...settings,
        daily: false,
        bills: false,
        checkin: false,
        paydays: false,
        budgetAlerts: false,
      }),
    ).toBe('Off');
  });
});

describe('move', () => {
  it('swaps with the neighbour, and stays put at the ends', () => {
    expect(move(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(move(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'c', 'b']);
    const list = ['a', 'b'];
    expect(move(list, 0, -1)).toBe(list);
    expect(move(list, 1, 1)).toBe(list);
    expect(move(list, 5, 1)).toBe(list);
  });
});

describe('invites', () => {
  it('says how long a code still works', () => {
    const hour = 3_600_000;
    expect(inviteTimeLeft(48 * hour, 0)).toBe('Works for 48 more hours');
    expect(inviteTimeLeft(hour - 1, 0)).toBe('Works for 1 more hour');
    expect(inviteTimeLeft(0, 0)).toBe('Expired');
  });

  it('shows and shares the code', () => {
    expect(inviteMessage('Josue', '7KQ2PX')).toContain('enter 7KQ2PX.');
  });

  it('shows the code only to the owner, while there is room', () => {
    const couple = { ownerId: 'j', memberIds: ['j'], audience: 'couple' };
    expect(inviteState(couple, 'j')).toBe('code');
    expect(inviteState({ ...couple, memberIds: ['j', 'k'] }, 'j')).toBe('full');
    expect(inviteState({ ...couple, memberIds: ['j', 'k'] }, 'k')).toBe('not-owner');
    // An old Family household holds 2, like a couple.
    const family = { ownerId: 'j', memberIds: ['j', 'k'], audience: 'family' };
    expect(inviteState(family, 'j')).toBe('full');
    expect(inviteState(family, 'k')).toBe('not-owner');
    expect(memberLimit('family')).toBe(2);
    expect(inviteState({ ownerId: 'j', memberIds: ['j'], audience: 'solo' }, 'j')).toBe('full');
    expect(planLine('couple', 2)).toBe('Couple · 2 of 2 people');
    expect(planLine('solo', 1)).toBe('Just me · 1 of 1 person');
    expect(planLine('family', 3)).toBe('Couple · 3 people (holds 2)');
    expect(fullMessage('solo', 1)).toContain('just you');
    expect(fullMessage('family', 2)).toContain('you’re both in');
    expect(fullMessage('couple', 2)).toContain('you’re both in');
    // Set up before the limits: more people than the type holds.
    expect(planLine('solo', 2)).toBe('Just me · 2 people (holds 1)');
    expect(fullMessage('solo', 2)).toBe(
      'A “Just me” budget holds 1 person, and yours already has 2, so there’s no code to share.',
    );
    expect(fullTitle('solo', 1)).toBe('This budget is just for you');
    expect(fullTitle('solo', 2)).toBe('Your household is full');
  });

  it('needs Couple to invite once MonthFin Pro is live', () => {
    const solo = { ownerId: 'j', memberIds: ['j'], audience: 'solo' };
    expect(inviteState(solo, 'j', false)).toBe('needs-couple');
    expect(inviteState(solo, 'j', true)).toBe('code');
    expect(inviteState({ ...solo, memberIds: ['j', 'k'] }, 'j', true)).toBe('full');
    expect(inviteState(solo, 'k', true)).toBe('not-owner');
  });

  it('lists the plans and which are too small', () => {
    expect(planChoices(2)).toEqual([
      { id: 'solo', name: 'Just me', size: '1 person', tooSmall: true },
      { id: 'couple', name: 'Couple', size: '2 people', tooSmall: false },
    ]);
    expect(planProblem('couple', 2)).toBeNull();
    expect(planProblem('solo', 2)).toBe(
      'Just me holds 1 person, and your household has 2. Remove someone first.',
    );
  });

  it('cleans up a typed code', () => {
    expect(cleanTypedCode('mf-7kq2px')).toBe('7KQ2PX');
    expect(cleanTypedCode('7kq 2px9')).toBe('7KQ2PX');
    expect(cleanTypedCode('MF-7KQ2PX')).toBe('7KQ2PX');
    // A real code can start with MF: typed on its own, it stays.
    expect(cleanTypedCode('MF7KQ2')).toBe('MF7KQ2');
    expect(cleanTypedCode('mf7kq')).toBe('MF7KQ');
    expect(cleanTypedCode('0O1I')).toBe('');
  });
});

describe('CSV', () => {
  it('quotes cells only when needed and keeps formulas from running', () => {
    expect(csvCell('Food')).toBe('Food');
    expect(csvCell('Rent, December')).toBe('"Rent, December"');
    expect(csvCell('5" pipe')).toBe('"5"" pipe"');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('-5')).toBe("'-5");
  });

  it('writes amounts as plain numbers', () => {
    expect(csvAmount(245000)).toBe('2450.00');
    expect(csvAmount(5)).toBe('0.05');
    expect(csvAmount(-1500)).toBe('-15.00');
  });

  it('lists entries oldest first, with names', () => {
    const entry = (changes: Partial<Entry>): Entry => ({
      id: 'e',
      type: 'expense',
      amountCents: 2450,
      date: '2026-12-02',
      month: '2026-12',
      memberId: 'u1',
      createdAt: null,
      updatedAt: null,
      ...changes,
    });
    const csv = entriesCsv(
      [
        entry({ date: '2026-12-05', categoryId: 'food', note: 'Groceries, big shop' }),
        entry({ type: 'debt_payment', amountCents: 35000, accountId: 'car', memberId: 'gone' }),
      ],
      {
        categories: { food: { name: 'Food' } },
        accounts: { car: { name: 'Car loan' } },
        members: { u1: { name: 'Josue' } },
      },
    );
    expect(csv.split('\r\n')).toEqual([
      'Date,Type,Amount,Category,Account,Logged by,Note',
      '2026-12-02,Debt payment,350.00,,Car loan,Former member,',
      '2026-12-05,Expense,24.50,Food,,Josue,"Groceries, big shop"',
      '',
    ]);
  });

  it('names the file by date', () => {
    expect(csvFileName('2026-12-17')).toBe('monthfin-entries-2026-12-17.csv');
  });

  it('counts the entries and the first and last month with any', () => {
    const month = (entryCount: number) => ({ entryCount }) as MonthSummary;
    expect(exportSummary({})).toEqual({ count: 0, first: null, last: null });
    expect(
      exportSummary({ '2026-12': month(4), '2026-09': month(3), '2026-10': month(0) }),
    ).toEqual({ count: 7, first: '2026-09', last: '2026-12' });
  });
});

describe('the invite link', () => {
  it('opens Join with the code', () => {
    expect(inviteLink('7KQ2PX')).toBe('https://monthfin.app/join/7KQ2PX');
  });

  it('is in the message Send invite shares', () => {
    expect(inviteMessage('Josue', '7KQ2PX')).toContain(inviteLink('7KQ2PX'));
  });
});
