import type { ProAccess } from '@/lib/plans';

import { buyLabel, planView, proSheetText, sheetPlans, startingPlan } from '../logic';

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
