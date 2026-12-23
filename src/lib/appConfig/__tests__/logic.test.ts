import { isOlder, NO_APP_CONFIG, noticeText, parseAppConfig } from '../logic';

describe('parseAppConfig', () => {
  it('keeps a good minimum version and notice', () => {
    expect(
      parseAppConfig({ minVersion: '1.2.0', notice: { en: ' Hi ', fr: 'Salut', tone: 'warning' } }),
    ).toEqual({ minVersion: '1.2.0', notice: { en: 'Hi', fr: 'Salut', tone: 'warning' } });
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
