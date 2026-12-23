import { deviceInfo, sameDevice } from '../logic';

describe('deviceInfo', () => {
  it('keeps the app version, system and model', () => {
    expect(
      deviceInfo({ version: '1.2.0', platform: 'ios', osVersion: '18.2', model: 'iPhone 15' }),
    ).toEqual({ app: '1.2.0', platform: 'ios', os: '18.2', model: 'iPhone 15' });
  });

  it('fills unknown parts with empty text and clips long ones', () => {
    expect(
      deviceInfo({
        version: ' 1.0.0 ',
        platform: 'android',
        osVersion: null,
        model: 'x'.repeat(50),
      }),
    ).toEqual({ app: '1.0.0', platform: 'android', os: '', model: 'x'.repeat(40) });
  });

  it('saves nothing without a version or on the web', () => {
    expect(
      deviceInfo({ version: undefined, platform: 'ios', osVersion: '1', model: 'a' }),
    ).toBeNull();
    expect(
      deviceInfo({ version: '1.0.0', platform: 'web', osVersion: '1', model: 'a' }),
    ).toBeNull();
  });
});

describe('sameDevice', () => {
  const now = { app: '1.2.0', platform: 'ios' as const, os: '18.2', model: 'iPhone 15' };
  it('is true only when every part matches', () => {
    expect(sameDevice(undefined, now)).toBe(false);
    expect(sameDevice({ ...now }, now)).toBe(true);
    expect(sameDevice({ ...now, app: '1.1.0' }, now)).toBe(false);
    expect(sameDevice({ ...now, platform: 'android' }, now)).toBe(false);
    expect(sameDevice({ ...now, os: '18.1' }, now)).toBe(false);
    expect(sameDevice({ ...now, model: 'iPhone 14' }, now)).toBe(false);
  });
});
