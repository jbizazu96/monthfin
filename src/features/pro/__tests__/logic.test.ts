import type { ProAccess } from '@/lib/plans';

import {
  buyLabel,
  deleteWarning,
  planView,
  proNotice,
  proSheetText,
  sheetPlans,
  startingPlan,
} from '../logic';

describe('MonthFin Pro sheet', () => {
  it('explains why it opened', () => {
    expect(proSheetText({ kind: 'coach', month: '2026-12' })).toEqual({
      title: 'Keep the conversation going',
      message:
        'You’ve used your 3 free questions for December. Pick a plan for up to 30 questions a day.',
    });
    expect(proSheetText({ kind: 'couple' }).title).toBe('Budget together with Couple');
    expect(proSheetText({ kind: 'upgrade' }).title).toBe('Get MonthFin Pro');
  });

  it('offers only Couple when inviting a partner', () => {
    expect(sheetPlans({ kind: 'couple' }).map((p) => p.id)).toEqual(['couple']);
    expect(sheetPlans({ kind: 'upgrade' }).map((p) => p.id)).toEqual(['single', 'couple']);
    expect(startingPlan({ kind: 'couple' })).toBe('couple');
    expect(startingPlan({ kind: 'coach', month: '2026-12' })).toBe('single');
  });

  it('names the plan on the button, with no free trial', () => {
    expect(buyLabel(sheetPlans({ kind: 'upgrade' })[1])).toBe('Continue with Couple');
  });
});

describe('Your plan page', () => {
  const access = (over: Partial<ProAccess>): ProAccess => ({
    plan: 'free',
    pro: false,
    status: 'free',
    via: null,
    graceEndsOn: null,
    renews: false,
    endsOn: null,
    given: false,
    ...over,
  });
  const people = { ownerName: 'Alex', partnerName: 'Sam', memberCount: 1 };

  it('shows Free with an upgrade', () => {
    const view = planView(access({}), people);
    expect(view).toMatchObject({ name: 'MonthFin Free', tone: 'free', upgrade: 'pro' });
    expect(view.manage).toBe(false);
  });

  it('shows when their own plan renews or ends', () => {
    const own = access({ plan: 'single', pro: true, status: 'active', via: 'own' });
    expect(planView({ ...own, renews: true, endsOn: '2027-01-18' }, people)).toMatchObject({
      name: 'MonthFin Pro Single',
      status: 'Renews Jan 18, 2027.',
      upgrade: 'couple',
      manage: true,
    });
    expect(planView({ ...own, endsOn: '2027-01-18' }, people).status).toBe(
      'Cancelled. MonthFin Pro stays on until Jan 18, 2027.',
    );
  });

  it('shows a plan the team gave, with nothing to manage in the store', () => {
    const own = access({ plan: 'single', pro: true, status: 'active', via: 'own' });
    expect(planView({ ...own, given: true, endsOn: '2027-03-25' }, people)).toMatchObject({
      status: 'A gift from the MonthFin team, until Mar 25, 2027. Nothing to pay.',
      manage: false,
      restore: false,
    });
  });

  it('asks a Couple owner to remove their partner before Single', () => {
    const couple = access({
      plan: 'couple',
      pro: true,
      status: 'active',
      via: 'own',
      endsOn: '2027-01-18',
      renews: true,
    });
    expect(planView(couple, { ...people, memberCount: 2 }).switchNote).toBe(
      'To switch to Single, remove Sam first in Household members.',
    );
    expect(planView(couple, people)).toMatchObject({ switchNote: null, upgrade: null });
  });

  it('shows a partner whose plan comes from the owner', () => {
    const partner = access({ plan: 'couple', pro: true, status: 'active', via: 'partner' });
    expect(planView(partner, people)).toMatchObject({
      status: 'Included with Alex’s Couple plan.',
      manage: false,
      restore: false,
      upgrade: null,
    });
    const grace = { ...partner, status: 'grace' as const, graceEndsOn: '2026-12-26' };
    expect(planView(grace, { ...people, ownerName: '' })).toMatchObject({
      tone: 'warning',
      status:
        'Your partner’s Couple plan has ended. You keep MonthFin Pro and your shared budget until Dec 26.',
    });
  });

  it('tells an owner whose Couple plan ended how to keep budgeting together', () => {
    const lapsed = access({ status: 'lapsed', graceEndsOn: '2026-12-26' });
    expect(planView(lapsed, { ...people, partnerName: '' })).toMatchObject({
      tone: 'warning',
      upgrade: 'couple',
      status:
        'Your Couple plan has ended. Your partner keeps your shared budget until Dec 26. Renew to keep budgeting together.',
    });
  });
});

describe('MonthFin Pro notices', () => {
  const free: ProAccess = {
    plan: 'free',
    pro: false,
    status: 'free',
    via: null,
    graceEndsOn: null,
    renews: false,
    endsOn: null,
    given: false,
  };
  const base = {
    uid: 'sam',
    access: free,
    own: null,
    couple: null,
    today: '2026-12-19',
    ownerName: 'Alex',
    partnerName: 'Sam',
  };

  it('says nothing when all is well', () => {
    expect(proNotice(base)).toBeNull();
  });

  it('tells the partner calmly that the Couple plan ended', () => {
    const access = {
      ...free,
      plan: 'couple' as const,
      pro: true,
      status: 'grace' as const,
      via: 'partner' as const,
      graceEndsOn: '2026-12-26',
    };
    expect(proNotice({ ...base, access })).toEqual({
      title: 'Alex’s Couple plan has ended',
      message:
        'You keep MonthFin Pro and your shared budget until Dec 26. If Alex renews, nothing changes.',
      action: { label: 'See your plan', kind: 'plan' },
    });
  });

  it('asks the owner to renew', () => {
    const access = { ...free, status: 'lapsed' as const, graceEndsOn: '2026-12-26' };
    expect(proNotice({ ...base, uid: 'alex', access, partnerName: '' })).toMatchObject({
      title: 'Your Couple plan has ended',
      message:
        'Your partner keeps your shared budget until Dec 26. Renew Couple to keep budgeting together.',
      action: { kind: 'renew' },
    });
  });

  it('tells a partner who also pays for Single to cancel theirs', () => {
    const own = {
      plan: 'single' as const,
      billing: 'yearly' as const,
      expiresOn: '2027-03-01',
      willRenew: true,
    };
    const couple = { ownerId: 'alex', expiresOn: '2027-01-10' };
    expect(proNotice({ ...base, own, couple, ownerName: '' })).toMatchObject({
      title: 'You’re on Your partner’s Couple plan',
      action: { kind: 'manage' },
    });
    expect(proNotice({ ...base, own: { ...own, willRenew: false }, couple })).toBeNull();
    expect(proNotice({ ...base, own, couple: { ...couple, ownerId: 'sam' } })).toBeNull();
    expect(proNotice({ ...base, own, couple: { ...couple, expiresOn: '2026-12-01' } })).toBeNull();
  });

  it('warns before deleting an account that still renews', () => {
    const own = {
      ...free,
      plan: 'single' as const,
      pro: true,
      status: 'active' as const,
      via: 'own' as const,
    };
    expect(deleteWarning({ ...own, renews: true })).toBe(true);
    expect(deleteWarning(own)).toBe(false);
    expect(deleteWarning(free)).toBe(false);
    expect(deleteWarning(undefined)).toBe(false);
  });
});
