import { CHECKIN_URL, notificationUrl } from '../index';

describe('notificationUrl', () => {
  it('reads the screen a reminder opens', () => {
    expect(notificationUrl({ url: CHECKIN_URL })).toBe('/checkin/recap');
  });

  it('ignores anything else', () => {
    expect(notificationUrl(undefined)).toBeNull();
    expect(notificationUrl({})).toBeNull();
    expect(notificationUrl({ url: 42 })).toBeNull();
    expect(notificationUrl({ url: 'https://example.com' })).toBeNull();
  });
});
