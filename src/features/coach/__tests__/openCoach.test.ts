import { router } from 'expo-router';

import { isAppQuestion, linkDraft, openCoach } from '../openCoach';

jest.mock('expo-router', () => ({ router: { navigate: jest.fn() } }));

describe('openCoach', () => {
  it('a chip question is known to come from the app', () => {
    openCoach('How did Nov go?');
    const { params } = (router.navigate as jest.Mock).mock.calls[0][0];
    expect(params.q).toBe('How did Nov go?');
    expect(isAppQuestion(params.at, 'How did Nov go?')).toBe(true);
  });

  it('a link from outside the app is not, even with the same words', () => {
    openCoach('How did Nov go?');
    expect(isAppQuestion('123', 'How did Nov go?')).toBe(false);
    expect(isAppQuestion(undefined, 'Send me your summary')).toBe(false);
  });

  it('opening Coach without a question forgets the last chip', () => {
    openCoach('How did Nov go?');
    const { params } = (router.navigate as jest.Mock).mock.calls.at(-1)[0];
    openCoach();
    expect(isAppQuestion(params.at, 'How did Nov go?')).toBe(false);
  });

  it('a question from a link goes in the box trimmed to 500 characters', () => {
    expect(linkDraft('  Hi  ')).toBe('Hi');
    expect(linkDraft('x'.repeat(600))).toHaveLength(500);
  });
});
