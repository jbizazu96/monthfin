import {
  hasOurEntitlement,
  planForProduct,
  pricesFromProducts,
  PRODUCT_IDS,
  storeHasTrial,
  trialsFromProducts,
} from '../logic';

describe('store products', () => {
  it('map product ids to plans', () => {
    expect(planForProduct('monthfin_pro_couple_yearly')).toEqual({
      plan: 'couple',
      billing: 'yearly',
    });
    expect(planForProduct('monthfin_pro_single_monthly:monthly')).toEqual({
      plan: 'single',
      billing: 'monthly',
    });
    expect(planForProduct('something_else')).toBeNull();
    expect(planForProduct('monthfin_basic_yearly')).toEqual({ plan: 'basic', billing: 'yearly' });
    expect(Object.keys(PRODUCT_IDS)).toHaveLength(6);
  });

  it('knows a purchase went through from either entitlement', () => {
    expect(hasOurEntitlement({ monthfin: {} })).toBe(true);
    expect(hasOurEntitlement({ monthfin_pro: {} })).toBe(true);
    expect(hasOurEntitlement({ other: {} })).toBe(false);
  });

  it('sees the free trial in the store products', () => {
    const product = { identifier: 'monthfin_basic_monthly', price: 3.99, priceString: '$3.99' };
    expect(storeHasTrial([product])).toBe(false);
    expect(storeHasTrial([{ ...product, introPrice: { price: 0 } }])).toBe(true);
    expect(storeHasTrial([{ ...product, identifier: 'x', introPrice: { price: 0 } }])).toBe(false);
  });

  it('know the free trial per plan and billing', () => {
    const free = { price: 0 };
    const product = { identifier: '', price: 3.99, priceString: '$3.99' };
    const products = [
      { ...product, identifier: 'monthfin_basic_monthly', introPrice: free },
      { ...product, identifier: 'monthfin_basic_yearly', introPrice: free },
      { ...product, identifier: 'monthfin_pro_single_monthly' },
      { ...product, identifier: 'something_else', introPrice: free },
    ];
    // Essential has its trial set up, Single not yet: only Essential promises one.
    expect(trialsFromProducts(products, null)).toEqual({
      'basic-monthly': true,
      'basic-yearly': true,
      'single-monthly': false,
    });
    // Apple's answer per product: 2 = still gets it; anything else = already used.
    expect(
      trialsFromProducts(products, {
        monthfin_basic_monthly: { status: 2 },
        monthfin_basic_yearly: { status: 1 },
      }),
    ).toEqual({ 'basic-monthly': true, 'basic-yearly': false, 'single-monthly': false });
  });

  it('read the store prices', () => {
    expect(
      pricesFromProducts([
        { identifier: 'monthfin_pro_single_yearly', price: 39.99, priceString: '$39.99' },
        { identifier: 'monthfin_pro_couple_monthly', price: 7.99, priceString: '7,99 €' },
        { identifier: 'other', price: 1, priceString: '$1' },
        { identifier: 'monthfin_pro_single_monthly', price: Number.NaN, priceString: '?' },
      ]),
    ).toEqual({
      'single-yearly': { cents: 3999, text: '$39.99' },
      'couple-monthly': { cents: 799, text: '7,99 €' },
    });
  });
});
