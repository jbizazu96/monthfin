import { appLinkRoute, inviteCodeFromLink, isAppLink } from '../appLinks';

describe('monthfin.app links', () => {
  it('knows monthfin.app web links from other links', () => {
    expect(isAppLink('https://monthfin.app/bills')).toBe(true);
    expect(isAppLink('https://www.monthfin.app')).toBe(true);
    expect(isAppLink('https://monthfin.app?x=1')).toBe(true);
    expect(isAppLink('http://monthfin.app/bills')).toBe(false);
    expect(isAppLink('https://monthfin.application.com/bills')).toBe(false);
    expect(isAppLink('https://www.monthfin.com/help')).toBe(false);
    expect(isAppLink('monthfin://bills')).toBe(false);
    expect(isAppLink('/bills')).toBe(false);
  });

  it('opens the listed pages', () => {
    expect(appLinkRoute('https://monthfin.app')).toBe('/');
    expect(appLinkRoute('https://monthfin.app/')).toBe('/');
    expect(appLinkRoute('https://monthfin.app/Bills/')).toBe('/bills');
    expect(appLinkRoute('https://monthfin.app/checkin')).toBe('/checkin/recap');
    expect(appLinkRoute('https://monthfin.app/debts')).toBe('/accounts');
    expect(appLinkRoute('https://monthfin.app/reminders')).toBe('/settings/reminders');
    expect(appLinkRoute('https://monthfin.app/household')).toBe('/settings/invite');
  });

  it('keeps only the params a page allows', () => {
    expect(appLinkRoute('https://monthfin.app/coach?q=How%20am%20I%20doing%3F&send=1')).toBe(
      '/coach?q=How%20am%20I%20doing%3F',
    );
    expect(appLinkRoute('https://monthfin.app/entries?month=2026-11')).toBe(
      '/entries?month=2026-11',
    );
    expect(appLinkRoute('https://monthfin.app/bills?id=abc')).toBe('/bills');
    expect(appLinkRoute('https://monthfin.app/coach?q=')).toBe('/coach');
  });

  it('opens Home for anything else', () => {
    expect(appLinkRoute('https://monthfin.app/dev/components')).toBe('/');
    expect(appLinkRoute('https://monthfin.app/entry/abc')).toBe('/');
    expect(appLinkRoute('not a url')).toBe('/');
  });
});

describe('invite links', () => {
  it('reads the code from monthfin.app/join/<code>', () => {
    expect(inviteCodeFromLink('https://monthfin.app/join/7KQ2PX')).toBe('7KQ2PX');
    expect(inviteCodeFromLink('https://monthfin.app/join/7kq2px/')).toBe('7KQ2PX');
  });

  it('ignores anything that is not a code', () => {
    expect(inviteCodeFromLink('https://monthfin.app/join')).toBeNull();
    expect(inviteCodeFromLink('https://monthfin.app/join/7KQ2P')).toBeNull();
    expect(inviteCodeFromLink('https://monthfin.app/join/7KQ2P0')).toBeNull();
    expect(inviteCodeFromLink('https://monthfin.app/join/7KQ2PX/more')).toBeNull();
    expect(inviteCodeFromLink('https://monthfin.app/bills')).toBeNull();
    expect(inviteCodeFromLink('nonsense')).toBeNull();
  });

  it('opens Home, where the Join page takes over', () => {
    expect(appLinkRoute('https://monthfin.app/join/7KQ2PX')).toBe('/');
  });
});
