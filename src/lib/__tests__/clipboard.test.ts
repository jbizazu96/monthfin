import { copyText } from '../clipboard';

// Jest can't load modules with import() (the app loads expo-clipboard on first use), which is
// the same as a build without the clipboard part: copying answers false and the Invite page
// opens the share menu instead.
describe('copyText', () => {
  it('answers false when the clipboard part is missing', async () => {
    await expect(copyText('https://monthfin.app/join/7KQ2PX')).resolves.toBe(false);
  });
});
