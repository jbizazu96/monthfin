import { isOlder, NO_APP_CONFIG, noticeText, parseAppConfig } from '../logic';

describe('parseAppConfig', () => {
  it('keeps a good minimum version and notice', () => {
    expect(
      parseAppConfig({ minVersion: '1.2.0', notice: { en: ' Hi ', fr: 'Salut', tone: 'warning' } }),
    ).toEqual({
      minVersion: '1.2.0',
      notice: { en: 'Hi', fr: 'Salut', tone: 'warning' },
      coach: { on: true, dailyLimit: 30, free: { limit: 30, period: 'month' }, proLimit: 120 },
      off: [],
    });
  });

  it('turns off only the parts stored as false', () => {
    expect(
      parseAppConfig({ features: { billHints: false, payCalculator: true, nothing: false } }).off,
    ).toEqual(['billHints']);
    expect(parseAppConfig({ features: { paydayPopup: 'no' } }).off).toEqual([]);
    expect(parseAppConfig({ features: 'all off' }).off).toEqual([]);
  });

  it("reads Coach's switches, and falls back to on with 30 a day", () => {
    expect(
      parseAppConfig({
        coach: { on: false, dailyLimit: 10, freeLimit: 10, freePeriod: 'day', proLimit: 200 },
      }).coach,
    ).toEqual({ on: false, dailyLimit: 10, free: { limit: 10, period: 'day' }, proLimit: 200 });
    expect(
      parseAppConfig({
        coach: { on: 'no', dailyLimit: 99, freeLimit: 31, freePeriod: 'week', proLimit: 301 },
      }).coach,
    ).toEqual({ on: true, dailyLimit: 30, free: { limit: 30, period: 'month' }, proLimit: 120 });
    expect(parseAppConfig({ coach: { dailyLimit: 0 } }).coach.dailyLimit).toBe(30);
  });

  it('leaves out anything odd', () => {
    expect(parseAppConfig(undefined)).toEqual(NO_APP_CONFIG);
    expect(parseAppConfig({ minVersion: 'v2', notice: { en: 'Hi', fr: '' } })).toEqual(
      NO_APP_CONFIG,
    );
    expect(parseAppConfig({ notice: { en: 'Hi', fr: 'Salut', tone: 'loud' } }).notice?.tone).toBe(
      'info',
    );
  });
});

describe('isOlder', () => {
  it('compares versions number by number', () => {
    expect(isOlder('1.0.0', '1.1.0')).toBe(true);
    expect(isOlder('1.9.9', '2')).toBe(true);
    expect(isOlder('1.10.0', '1.9.0')).toBe(false);
    expect(isOlder('1.2', '1.2.0')).toBe(false);
    expect(isOlder('1.2.1', '1.2.0')).toBe(false);
    expect(isOlder('1.2.0', '1.2.1')).toBe(true);
  });

  it('never stops the app without a minimum or a readable version', () => {
    expect(isOlder('1.0.0', null)).toBe(false);
    expect(isOlder(undefined, '2.0.0')).toBe(false);
    expect(isOlder('beta', '2.0.0')).toBe(false);
  });
});

describe('noticeText', () => {
  it('picks the app language', () => {
    const notice = { en: 'Hi', fr: 'Salut', tone: 'info' as const };
    expect(noticeText(notice, 'en')).toBe('Hi');
    expect(noticeText(notice, 'fr')).toBe('Salut');
  });
});
