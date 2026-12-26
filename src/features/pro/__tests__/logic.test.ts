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
        'You’ve used your 30 Coach questions for December. MonthFin Pro gives you 120 questions a month.',
    });
    expect(proSheetText({ kind: 'start' }).title).toBe('Start your 14-day free trial');
    expect(proSheetText({ kind: 'start' }, false).title).toBe('Pick your plan');
    expect(proSheetText({ kind: 'locked' }).title).toBe('Pick a plan to keep going');
    expect(proSheetText({ kind: 'couple' }).title).toBe('Budget together with Pro Couple');
    expect(proSheetText({ kind: 'upgrade' }).title).toBe('Get MonthFin Pro');
  });

  it('offers only Couple when inviting a partner', () => {
    expect(sheetPlans({ kind: 'couple' }).map((p) => p.id)).toEqual(['couple']);
    expect(sheetPlans({ kind: 'upgrade' }).map((p) => p.id)).toEqual(['single', 'couple']);
    expect(sheetPlans({ kind: 'start' }).map((p) => p.id)).toEqual(['basic', 'single', 'couple']);
    expect(sheetPlans({ kind: 'locked' })).toHaveLength(3);
    expect(startingPlan({ kind: 'couple' })).toBe('couple');
    expect(startingPlan({ kind: 'start', couple: true })).toBe('couple');
    expect(startingPlan({ kind: 'start' })).toBe('single');
    expect(startingPlan({ kind: 'coach', month: '2026-12' })).toBe('single');
  });

  it('starts the free trial, or names the plan once the trial is used', () => {
    expect(buyLabel(sheetPlans({ kind: 'upgrade' })[1])).toBe('Continue with Pro Couple');
    expect(buyLabel(sheetPlans({ kind: 'upgrade' })[1], true)).toBe('Start 14-day free trial');
  });
});

describe('Your plan page', () => {
  const access = (over: Partial<ProAccess>): ProAccess => ({
    plan: 'none',
    pro: false,
    hasPlan: false,
    trial: false,
    status: 'none',
    via: null,
    graceEndsOn: null,
    renews: false,
    endsOn: null,
    given: false,
    ...over,
  });
  const people = { ownerName: 'Alex', partnerName: 'Sam', memberCount: 1 };

  it('shows no plan, with every plan to choose from', () => {
    const view = planView(access({}), people);
    expect(view).toMatchObject({ name: 'No plan', tone: 'warning', upgrade: 'all' });
    expect(view.manage).toBe(false);
  });

  it('shows when their own plan renews or ends', () => {
    const own = access({ plan: 'single', pro: true, hasPlan: true, status: 'active', via: 'own' });
    expect(planView({ ...own, renews: true, endsOn: '2027-01-18' }, people)).toMatchObject({
      name: 'MonthFin Pro Single',
      status: 'Renews Jan 18, 2027.',
      upgrade: 'couple',
      manage: true,
    });
    expect(planView({ ...own, endsOn: '2027-01-18' }, people).status).toBe(
      'Cancelled. Your plan stays on until Jan 18, 2027.',
    );
  });

  it('shows MonthFin Essential and the free trial', () => {
    const basic = access({ plan: 'basic', hasPlan: true, status: 'active', via: 'own' });
    expect(
      planView({ ...basic, trial: true, renews: true, endsOn: '2027-01-08' }, people),
    ).toMatchObject({
      name: 'MonthFin Essential',
      status: 'Free trial until Jan 8, 2027. Then your plan starts and renews automatically.',
      upgrade: 'pro',
      manage: true,
    });
    expect(planView({ ...basic, trial: true, endsOn: '2027-01-08' }, people).status).toBe(
      'Free trial until Jan 8, 2027. Cancelled, so nothing will be charged.',
    );
  });

  it('shows a plan the team gave, with nothing to manage in the store', () => {
    const own = access({ plan: 'single', pro: true, hasPlan: true, status: 'active', via: 'own' });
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
      hasPlan: true,
      status: 'active',
      via: 'own',
      endsOn: '2027-01-18',
      renews: true,
    });
    expect(planView(couple, { ...people, memberCount: 2 }).switchNote).toBe(
      'To switch to Pro Single, remove Sam first in Household members.',
    );
    expect(planView(couple, people)).toMatchObject({ switchNote: null, upgrade: null });
  });

  it('shows a partner whose plan comes from the owner', () => {
    const partner = access({
      plan: 'couple',
      pro: true,
      hasPlan: true,
      status: 'active',
      via: 'partner',
    });
    expect(planView(partner, people)).toMatchObject({
      status: 'Included with Alex’s Pro Couple plan.',
      manage: false,
      restore: false,
      upgrade: null,
    });
    const grace = { ...partner, status: 'grace' as const, graceEndsOn: '2026-12-26' };
    expect(planView(grace, { ...people, ownerName: '' })).toMatchObject({
      tone: 'warning',
      status:
        'Your partner’s Pro Couple plan has ended. You keep MonthFin Pro and your shared budget until Dec 26.',
    });
  });

  it('tells an owner whose Couple plan ended how to keep budgeting together', () => {
    const lapsed = access({ status: 'lapsed', graceEndsOn: '2026-12-26' });
    expect(planView(lapsed, { ...people, partnerName: '' })).toMatchObject({
      tone: 'warning',
      upgrade: 'couple',
      status:
        'Your Pro Couple plan has ended. Your partner keeps your shared budget until Dec 26. Renew to keep budgeting together.',
    });
  });
});

describe('MonthFin Pro notices', () => {
  const free: ProAccess = {
    plan: 'none',
    pro: false,
    hasPlan: false,
    trial: false,
    status: 'none',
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
      hasPlan: true,
      status: 'grace' as const,
      via: 'partner' as const,
      graceEndsOn: '2026-12-26',
    };
    expect(proNotice({ ...base, access })).toEqual({
      title: 'Alex’s Pro Couple plan has ended',
      message:
        'You keep MonthFin Pro and your shared budget until Dec 26. If Alex renews, nothing changes.',
      action: { label: 'See your plan', kind: 'plan' },
    });
  });

  it('asks the owner to renew', () => {
    const access = { ...free, status: 'lapsed' as const, graceEndsOn: '2026-12-26' };
    expect(proNotice({ ...base, uid: 'alex', access, partnerName: '' })).toMatchObject({
      title: 'Your Pro Couple plan has ended',
      message:
        'Your partner keeps your shared budget until Dec 26. Renew Pro Couple to keep budgeting together.',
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
      title: 'You’re on Your partner’s Pro Couple plan',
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
      hasPlan: true,
      status: 'active' as const,
      via: 'own' as const,
    };
    expect(deleteWarning({ ...own, renews: true })).toBe(true);
    expect(deleteWarning(own)).toBe(false);
    expect(deleteWarning(free)).toBe(false);
    expect(deleteWarning(undefined)).toBe(false);
  });
});
