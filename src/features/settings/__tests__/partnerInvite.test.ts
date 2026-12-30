import { hideUntil, showPartnerInvite } from '../partnerInvite';

const base = {
  isOwner: true,
  audience: 'couple',
  memberCount: 1,
  couplePaid: true,
  hiddenUntil: null,
  today: '2027-01-10',
};

describe('the Home invite card', () => {
  it('shows for the owner of a Couple budget alone, with Pro Couple', () => {
    expect(showPartnerInvite(base)).toBe(true);
  });

  it('stays away otherwise', () => {
    expect(showPartnerInvite({ ...base, isOwner: false })).toBe(false);
    expect(showPartnerInvite({ ...base, audience: 'solo' })).toBe(false);
    expect(showPartnerInvite({ ...base, audience: undefined })).toBe(false);
    expect(showPartnerInvite({ ...base, memberCount: 2 })).toBe(false);
    expect(showPartnerInvite({ ...base, couplePaid: false })).toBe(false);
  });

  it('comes back on the day it was hidden until', () => {
    expect(showPartnerInvite({ ...base, hiddenUntil: '2027-01-11' })).toBe(false);
    expect(showPartnerInvite({ ...base, hiddenUntil: '2027-01-10' })).toBe(true);
    expect(showPartnerInvite({ ...base, hiddenUntil: '2027-01-01' })).toBe(true);
  });

  it('counts days across months and years', () => {
    expect(hideUntil('2026-12-29', 7)).toBe('2027-01-05');
    expect(hideUntil('2027-02-27', 2)).toBe('2027-03-01');
  });
});
