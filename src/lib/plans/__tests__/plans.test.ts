import {
  PRO_PLANS,
  bestYearlySaving,
  billingNote,
  canSwitchToSingle,
  hasProFeature,
  inviteBlock,
  planPrice,
  proAccess,
  upgradeOffer,
  yearlySavingPercent,
  type OwnSubscription,
  type ProAccess,
} from '..';

const single = PRO_PLANS[0];
const couple = PRO_PLANS[1];

describe('prices', () => {
  it('has Single and Couple at the agreed prices', () => {
    expect(PRO_PLANS.map((p) => [p.id, p.people, p.monthlyCents, p.yearlyCents])).toEqual([
      ['single', 1, 499, 3999],
      ['couple', 2, 799, 5999],
    ]);
  });

  it('rounds the yearly saving down', () => {
    expect(yearlySavingPercent(499, 3999)).toBe(33);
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
      price: '$39.99',
      per: '/year',
      perMonth: '$3.33 a month',
      cents: 3999,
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

  it('writes the small print without a free trial', () => {
    expect(billingNote(single, 'yearly')).toBe(
      '$39.99 a year, renews automatically. Billed through the App Store or Google Play. ' +
        'Cancel anytime in your store settings. Your tracking stays free.',
    );
    expect(billingNote(couple, 'monthly')).toMatch(/^\$7\.99 a month, /);
    expect(billingNote(single, 'yearly')).not.toMatch(/trial/i);
  });
});

describe('proAccess', () => {
  const today = '2026-12-19';
  const own = (
    plan: 'single' | 'couple',
    expiresOn: string,
    willRenew = true,
  ): OwnSubscription => ({
    plan,
    billing: 'yearly',
    expiresOn,
    willRenew,
  });

  it('is free with nothing paid', () => {
    expect(proAccess({ uid: 'a', own: null, couple: null, today })).toEqual({
      plan: 'free',
      pro: false,
      status: 'free',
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
      status: 'active',
      via: 'own',
      graceEndsOn: null,
      renews: true,
      endsOn: today,
      given: false,
    });
    expect(
      proAccess({ uid: 'a', own: own('single', '2027-01-01', false), couple: null, today }).renews,
    ).toBe(false);
  });

  it('is free once their own plan expired', () => {
    expect(
      proAccess({ uid: 'a', own: own('single', '2026-12-18'), couple: null, today }).status,
    ).toBe('free');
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
    expect(day('2026-12-23')).toMatchObject({ pro: false, status: 'ended', plan: 'free' });
  });

  it('tells the owner their partner leaves soon, without Pro for them', () => {
    const couple = { ownerId: 'owner', expiresOn: '2026-12-15' };
    expect(
      proAccess({ uid: 'owner', own: own('couple', '2026-12-15'), couple, today }),
    ).toMatchObject({ pro: false, status: 'lapsed', graceEndsOn: '2026-12-22' });
    expect(proAccess({ uid: 'owner', own: null, couple, today: '2026-12-23' }).status).toBe('free');
  });

  it('lets a partner with their own plan keep it', () => {
    const couple = { ownerId: 'owner', expiresOn: '2026-12-01' };
    expect(
      proAccess({ uid: 'partner', own: own('single', '2027-02-01'), couple, today }),
    ).toMatchObject({ plan: 'single', via: 'own' });
  });
});

describe('what each person can do', () => {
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
  const ownCouple = access({ plan: 'couple', pro: true, status: 'active', via: 'own' });
  const partner = access({ plan: 'couple', pro: true, status: 'active', via: 'partner' });
  const ownSingle = access({ plan: 'single', pro: true, status: 'active', via: 'own' });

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
    expect(upgradeOffer(access({}))).toBe('pro');
    expect(upgradeOffer(ownSingle)).toBe('couple');
    expect(upgradeOffer(ownCouple)).toBeNull();
    expect(upgradeOffer(partner)).toBeNull();
  });

  it('opens Pro features for everyone until subscriptions are live', () => {
    expect(hasProFeature(access({}), false)).toBe(true);
    expect(hasProFeature(access({}), true)).toBe(false);
    expect(hasProFeature(ownSingle, true)).toBe(true);
  });
});
