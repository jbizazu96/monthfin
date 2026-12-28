import { checkinReminderDay, checkinReminderDays, MAX_CHECKIN_REMINDERS } from '../checkinDays';

const days = (list: { day: string }[]) => list.map((d) => d.day);

describe('checkinReminderDay', () => {
  it('is 2 days before the month ends', () => {
    expect(checkinReminderDay('2026-12')).toBe('2026-12-29');
    expect(checkinReminderDay('2027-02')).toBe('2027-02-26');
    expect(checkinReminderDay('2028-02')).toBe('2028-02-27');
    expect(checkinReminderDay('2027-04')).toBe('2027-04-28');
  });
});

describe('checkinReminderDays', () => {
  it('mid-month: the day before the end, then the first 5 days of next month', () => {
    const out = checkinReminderDays('2026-12-10', { done: [], used: ['2026-12'] });
    expect(days(out)).toEqual([
      '2026-12-29',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
    ]);
    expect(out[0]).toEqual({ day: '2026-12-29', month: '2026-12', late: false });
    expect(out[1]).toEqual({ day: '2027-01-01', month: '2026-12', late: true });
  });

  it('includes today on the day before the end; after it, only next month', () => {
    expect(days(checkinReminderDays('2026-12-29', { done: [], used: [] }))[0]).toBe('2026-12-29');
    expect(days(checkinReminderDays('2026-12-30', { done: [], used: [] }))).toEqual([
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
      '2027-01-04',
      '2027-01-05',
    ]);
  });

  it('stops once the month is checked in or its plan kept', () => {
    expect(checkinReminderDays('2026-12-26', { done: ['2026-12'], used: ['2026-12'] })).toEqual([]);
  });

  it('in the first 5 days: what is left for last month, then this month before its end', () => {
    const out = checkinReminderDays('2027-01-03', { done: [], used: ['2026-12'] });
    expect(days(out)).toEqual(['2027-01-03', '2027-01-04', '2027-01-05', '2027-01-29']);
    expect(out[0].month).toBe('2026-12');
    expect(out[3]).toEqual({ day: '2027-01-29', month: '2027-01', late: false });
  });

  it('skips last month when it is done or has no entries', () => {
    expect(
      days(checkinReminderDays('2027-01-02', { done: ['2026-12'], used: ['2026-12'] })),
    ).toEqual(['2027-01-29']);
    expect(days(checkinReminderDays('2027-01-02', { done: [], used: [] }))).toEqual(['2027-01-29']);
  });

  it('never asks for more than its share of the 64', () => {
    for (const today of ['2027-01-01', '2027-01-06', '2027-02-26', '2027-03-15']) {
      const out = checkinReminderDays(today, { done: [], used: ['2026-12', '2027-01', '2027-02'] });
      expect(out.length).toBeLessThanOrEqual(MAX_CHECKIN_REMINDERS);
    }
  });
});
