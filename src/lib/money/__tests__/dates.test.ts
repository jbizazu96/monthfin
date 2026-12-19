import {
  addMonthsToKey,
  formatDate,
  formatMonth,
  isValidDateKey,
  isValidMonthKey,
  monthOfDateKey,
  monthsBetween,
  parseDateKey,
  parseMonthKey,
  setDateLanguage,
  toDateKey,
  toMonthKey,
} from '../dates';

describe('date keys', () => {
  it('uses local time, not UTC', () => {
    const lateNight = new Date(2026, 11, 31, 23, 30); // Dec 31, 11:30 PM local
    expect(toDateKey(lateNight)).toBe('2026-12-31');
    expect(toMonthKey(lateNight)).toBe('2026-12');
  });

  it('round-trips date and month keys', () => {
    expect(toDateKey(parseDateKey('2026-02-28'))).toBe('2026-02-28');
    expect(toMonthKey(parseMonthKey('2026-02'))).toBe('2026-02');
    expect(monthOfDateKey('2026-12-16')).toBe('2026-12');
  });

  it('adds months across years', () => {
    expect(addMonthsToKey('2026-12', 1)).toBe('2027-01');
    expect(addMonthsToKey('2026-01', -1)).toBe('2025-12');
  });

  it('counts months between', () => {
    expect(monthsBetween('2026-12', '2027-12')).toBe(12);
    expect(monthsBetween('2026-12', '2026-12')).toBe(0);
    expect(monthsBetween('2027-01', '2026-12')).toBe(-1);
  });

  it('formats a month for people', () => {
    expect(formatMonth('2026-12')).toBe('December 2026');
    expect(formatMonth('2030-01', 'MMM yyyy')).toBe('Jan 2030');
  });

  it('validates keys', () => {
    expect(isValidDateKey('2026-02-28')).toBe(true);
    expect(isValidDateKey('2026-02-30')).toBe(false);
    expect(isValidDateKey('2026-2-3')).toBe(false);
    expect(isValidMonthKey('2026-12')).toBe(true);
    expect(isValidMonthKey('2026-13')).toBe(false);
  });
});

describe('dates in French', () => {
  afterEach(() => setDateLanguage('en'));

  it('uses French month names, capitalized for months', () => {
    setDateLanguage('fr');
    expect(formatMonth('2026-12')).toBe('Décembre 2026');
    expect(formatMonth('2027-02', 'MMM yyyy')).toBe('Févr. 2027');
    expect(formatDate(new Date(2026, 11, 19), 'EEEE d MMMM')).toBe('samedi 19 décembre');
    setDateLanguage('en');
    expect(formatDate(new Date(2026, 11, 19), 'EEEE, MMM d')).toBe('Saturday, Dec 19');
  });
});
