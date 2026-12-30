import { MAIL_APPS, installedMailApps } from '../mailApps';

describe('mail apps', () => {
  it('lists only the apps the phone can open, in order', async () => {
    const have = new Set(['mailto:', 'ms-outlook://']);
    const apps = await installedMailApps(async (url) => have.has(url));
    expect(apps.map((a) => a.id)).toEqual(['default', 'outlook']);
  });

  it('treats a failed check as not installed', async () => {
    const apps = await installedMailApps(async (url) => {
      if (url === 'googlegmail://') throw new Error('not allowed');
      return url === 'mailto:';
    });
    expect(apps.map((a) => a.id)).toEqual(['default']);
  });

  it('builds each app’s new-email link with the address and subject', () => {
    const links = Object.fromEntries(
      MAIL_APPS.map((a) => [a.id, a.compose('info@monthfin.com', 'MonthFin help')]),
    );
    expect(links).toEqual({
      default: 'mailto:info@monthfin.com?subject=MonthFin%20help',
      gmail: 'googlegmail://co?to=info%40monthfin.com&subject=MonthFin%20help',
      outlook: 'ms-outlook://compose?to=info%40monthfin.com&subject=MonthFin%20help',
      yahoo: 'ymail://mail/compose?to=info%40monthfin.com&subject=MonthFin%20help',
      spark: 'readdle-spark://compose?recipient=info%40monthfin.com&subject=MonthFin%20help',
    });
  });
});
