import { askState, checkinAskKey, nextAsk } from '../logic';

describe('askState', () => {
  it('asks in a popup first, then leaves the card on Home', () => {
    expect(askState('invite', {})).toBe('popup');
    expect(askState('invite', { invite: '2026-12-30' })).toBe('card');
  });
  it('waits while loading, and shows the card when it can’t be read', () => {
    expect(askState('invite', undefined)).toBe('wait');
    expect(askState('invite', null)).toBe('card');
  });
  it('keeps each question apart', () => {
    expect(askState('bill-food|gym', { 'bill-food|rent': '2026-12-30' })).toBe('popup');
    expect(askState('constructor', {})).toBe('popup');
  });
});

describe('nextAsk', () => {
  it('shows the most important one first', () => {
    const year = { kind: 'year' as const };
    const bill = { kind: 'bill' as const };
    const checkin = { kind: 'checkin' as const };
    expect(nextAsk([year, bill, checkin])).toBe(checkin);
    expect(nextAsk([year, bill])).toBe(bill);
    expect(nextAsk([])).toBeNull();
  });
});

describe('checkinAskKey', () => {
  it('asks again once the month has ended', () => {
    expect(checkinAskKey('2026-12', '2026-12-30')).toBe('checkin-2026-12');
    expect(checkinAskKey('2026-12', '2027-01-02')).toBe('checkin-2026-12-ended');
  });
});
