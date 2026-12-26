import {
  PRO_PLANS,
  bestYearlySaving,
  billingNote,
  canSwitchToSingle,
  canWrite,
  hasProFeature,
  inviteBlock,
  planPrice,
  proAccess,
  upgradeOffer,
  yearlySavingPercent,
  type OwnSubscription,
  type ProAccess,
} from '..';

const basic = PRO_PLANS[0];
const single = PRO_PLANS[1];
const couple = PRO_PLANS[2];

describe('prices', () => {
  it('has MonthFin, Single and Couple at the agreed prices', () => {
    expect(PRO_PLANS.map((p) => [p.id, p.pro, p.people, p.monthlyCents, p.yearlyCents])).toEqual([
      ['basic', false, 1, 399, 2999],
      ['single', true, 1, 599, 4499],
      ['couple', true, 2, 799, 5999],
    ]);
  });

  it('rounds the yearly saving down', () => {
    expect(yearlySavingPercent(basic.monthlyCents, basic.yearlyCents)).toBe(37);
    expect(yearlySavingPercent(599, 4499)).toBe(37);
    expect(yearlySavingPercent(799, 5999)).toBe(37);
    expect(bestYearlySaving(PRO_PLANS)).toBe(37);
  });

  it('never shows a negative or impossible saving', () => {
    expect(yearlySavingPercent(100, 2000)).toBe(0);
    expect(yearlySavingPercent(0, 1000)).toBe(0);
    expect(bestYearlySaving([])).toBe(0);
  });

  it('shows the yearly price with its monthly share, rounded down', () => {
    expect(planPrice(single, 'yearly')).toEqual({
      price: '$44.99',
      per: '/year',
      perMonth: '$3.74 a month',
      cents: 4499,
    });
    expect(planPrice(couple, 'yearly').perMonth).toBe('$4.99 a month');
  });

  it('shows the monthly price alone', () => {
    expect(planPrice(couple, 'monthly')).toEqual({
      price: '$7.99',
      per: '/month',
      perMonth: null,
      cents: 799,
    });
  });

  it('uses the store price when there is one', () => {
    const store = { cents: 4299, text: '42,99 €' };
    expect(planPrice(single, 'yearly', store)).toMatchObject({ price: '42,99 €', cents: 4299 });
  });

  it('writes the small print, with the free trial while the account gets it', () => {
    expect(billingNote(single, 'yearly')).toBe(
      '$44.99 a year, renews automatically. Billed through the App Store or Google Play. ' +
        'Cancel anytime in your store settings.',
    );
    expect(billingNote(couple, 'monthly')).toMatch(/^\$7\.99 a month, /);
    expect(billingNote(single, 'yearly')).not.toMatch(/trial/i);
    expect(billingNote(basic, 'monthly', undefined, 14)).toBe(
      'Free for 14 days, then $3.99 a month. Renews automatically. Cancel in your App Store ' +
        'or Google Play settings at least a day before the trial ends and you won’t be charged.',
    );
  });
});

describe('proAccess', () => {
  const today = '2026-12-19';
  const own = (
    plan: 'basic' | 'single' | 'couple',
    expiresOn: string,
    willRenew = true,
  ): OwnSubscription => ({
    plan,
    billing: 'yearly',
    expiresOn,
    willRenew,
  });

  it('has no plan with nothing bought', () => {
    expect(proAccess({ uid: 'a', own: null, couple: null, today })).toEqual({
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
    });
  });

  it('is Pro through their own plan up to its last day', () => {
    expect(proAccess({ uid: 'a', own: own('single', today), couple: null, today })).toEqual({
      plan: 'single',
      pro: true,
      hasPlan: true,
      trial: false,
      status: 'active',
      via: 'own',
      graceEndsOn: null,
      renews: true,
      endsOn: today,
      given: false,
    });
    expect(
      proAccess({
        uid: 'a',
        own: { ...own('basic', '2027-01-02'), trial: true },
        couple: null,
        today,
      }),
    ).toMatchObject({ plan: 'basic', pro: false, hasPlan: true, trial: true });
    expect(
      proAccess({ uid: 'a', own: own('single', '2027-01-01', false), couple: null, today }).renews,
    ).toBe(false);
  });

  it('has no plan once their own plan expired', () => {
    expect(
      proAccess({ uid: 'a', own: own('single', '2026-12-18'), couple: null, today }),
    ).toMatchObject({ status: 'none', hasPlan: false });
  });

  it('gives the partner Pro while the owner pays for Couple', () => {
    const couple = { ownerId: 'owner', expiresOn: '2027-01-10' };
    expect(proAccess({ uid: 'partner', own: null, couple, today })).toMatchObject({
      plan: 'couple',
      pro: true,
      status: 'active',
      via: 'partner',
    });
  });

  it('keeps the owner on their own plan', () => {
    const couple = { ownerId: 'owner', expiresOn: '2027-01-10' };
    expect(
      proAccess({ uid: 'owner', own: own('couple', '2027-01-10'), couple, today }),
    ).toMatchObject({ plan: 'couple', via: 'own', status: 'active' });
  });

  it('gives the partner 7 more days after the Couple plan ends, then ends it', () => {
    const couple = { ownerId: 'owner', expiresOn: '2026-12-15' };
    const day = (d: string) => proAccess({ uid: 'partner', own: null, couple, today: d });
    expect(day('2026-12-16')).toMatchObject({
      pro: true,
      status: 'grace',
      graceEndsOn: '2026-12-22',
    });
    expect(day('2026-12-22').status).toBe('grace');
    expect(day('2026-12-23')).toMatchObject({
      pro: false,
      hasPlan: false,
      status: 'ended',
      plan: 'none',
    });
  });

  it('tells the owner their partner leaves soon, without Pro for them', () => {
    const couple = { ownerId: 'owner', expiresOn: '2026-12-15' };
    expect(
      proAccess({ uid: 'owner', own: own('couple', '2026-12-15'), couple, today }),
    ).toMatchObject({ pro: false, status: 'lapsed', graceEndsOn: '2026-12-22' });
    expect(proAccess({ uid: 'owner', own: null, couple, today: '2026-12-23' }).status).toBe('none');
  });

  it('lets a partner with their own plan keep it', () => {
    const couple = { ownerId: 'owner', expiresOn: '2026-12-01' };
    expect(
      proAccess({ uid: 'partner', own: own('single', '2027-02-01'), couple, today }),
    ).toMatchObject({ plan: 'single', via: 'own' });
  });

  it('puts a partner with their own Essential plan on the Couple plan while it runs', () => {
    const couple = { ownerId: 'owner', expiresOn: '2027-01-10' };
    expect(
      proAccess({ uid: 'partner', own: own('basic', '2027-02-01'), couple, today }),
    ).toMatchObject({ plan: 'couple', via: 'partner', pro: true });
  });
});

describe('what each person can do', () => {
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
  const on = { hasPlan: true, status: 'active' as const };
  const ownCouple = access({ ...on, plan: 'couple', pro: true, via: 'own' });
  const partner = access({ ...on, plan: 'couple', pro: true, via: 'partner' });
  const ownSingle = access({ ...on, plan: 'single', pro: true, via: 'own' });
  const ownBasic = access({ ...on, plan: 'basic', via: 'own' });

  it('lets only the owner on Couple invite one person', () => {
    expect(inviteBlock(ownCouple, true, 1)).toBeNull();
    expect(inviteBlock(ownCouple, true, 2)).toBe('full');
    expect(inviteBlock(ownCouple, false, 1)).toBe('not-owner');
    expect(inviteBlock(ownSingle, true, 1)).toBe('needs-couple');
    expect(inviteBlock(access({}), true, 1)).toBe('needs-couple');
    expect(inviteBlock(partner, true, 1)).toBe('needs-couple');
  });

  it('asks to remove the partner before Single', () => {
    expect(canSwitchToSingle(1)).toBe(true);
    expect(canSwitchToSingle(2)).toBe(false);
  });

  it('offers the right upgrade', () => {
    expect(upgradeOffer(access({}))).toBe('all');
    expect(upgradeOffer(ownBasic)).toBe('pro');
    expect(upgradeOffer(ownSingle)).toBe('couple');
    expect(upgradeOffer(ownCouple)).toBeNull();
    expect(upgradeOffer(partner)).toBeNull();
  });

  it('opens Pro features for everyone until subscriptions are live', () => {
    expect(hasProFeature(access({}), false)).toBe(true);
    expect(hasProFeature(access({}), true)).toBe(false);
    expect(hasProFeature(ownSingle, true)).toBe(true);
    expect(hasProFeature(ownBasic, true)).toBe(false);
  });

  it('is read only without a plan, once plans can be bought', () => {
    expect(canWrite(access({}), true)).toBe(false);
    expect(canWrite(access({}), false)).toBe(true);
    expect(canWrite(ownBasic, true)).toBe(true);
    expect(canWrite(partner, true)).toBe(true);
  });
});
