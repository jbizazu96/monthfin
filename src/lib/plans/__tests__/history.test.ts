import {
  canGoBack,
  firstDataMonth,
  firstOpenMonth,
  historyGate,
  oldestFreeMonth,
  startMonth,
  type HistoryLimits,
} from '../history';

const free: HistoryLimits = { current: '2028-03', start: '2027-01', pro: false };
const pro: HistoryLimits = { ...free, pro: true };

describe('history limits', () => {
  it('shows MonthFin Free the last 12 months, this one included', () => {
    expect(oldestFreeMonth('2028-03', false)).toBe('2027-04');
    expect(oldestFreeMonth('2028-03', true)).toBeNull();
  });

  it('opens from the start, or from Free’s limit when it is later', () => {
    expect(firstOpenMonth(free)).toBe('2027-04');
    expect(firstOpenMonth(pro)).toBe('2027-01');
    expect(firstOpenMonth({ ...free, start: '2027-09' })).toBe('2027-04');
    expect(firstOpenMonth({ ...free, start: '2028-02' })).toBe('2028-01');
    expect(firstOpenMonth({ ...pro, start: '2027-06' })).toBe('2027-01');
  });

  it('opens back to January of the start year, but charts only from the start', () => {
    const started = { current: '2028-03', start: '2028-02', pro: false };
    expect(historyGate('2028-01', started)).toBeNull();
    expect(historyGate('2027-12', started)).toBe('before-start');
    expect(canGoBack('2028-01', started)).toBe(true);
    expect(canGoBack('2027-12', started)).toBe(false);
    expect(firstDataMonth(started)).toBe('2028-02');
    expect(firstDataMonth(free)).toBe('2027-04');
    expect(firstDataMonth(pro)).toBe('2027-01');
  });

  it('says why a month is closed', () => {
    expect(historyGate('2028-03', free)).toBeNull();
    expect(historyGate('2027-04', free)).toBeNull();
    expect(historyGate('2027-03', free)).toBe('pro');
    expect(historyGate('2026-12', free)).toBe('before-start');
    expect(historyGate('2027-03', pro)).toBeNull();
    expect(historyGate('2026-12', pro)).toBe('before-start');
  });

  it('lets the back arrow reach one closed month, and no further', () => {
    expect(canGoBack('2027-04', free)).toBe(true);
    expect(canGoBack('2027-03', free)).toBe(false);
    expect(canGoBack('2027-01', pro)).toBe(true);
    expect(canGoBack('2026-12', pro)).toBe(false);
  });

  it('starts with the household, or an older month with entries', () => {
    expect(startMonth('2027-01', ['2027-02', '2026-12'])).toBe('2026-12');
    expect(startMonth('2027-01', [])).toBe('2027-01');
    expect(startMonth(null, ['2027-03'])).toBe('2027-03');
    expect(startMonth(null, [])).toBeNull();
  });
});
