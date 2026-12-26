import {
  hasOurEntitlement,
  planForProduct,
  pricesFromProducts,
  PRODUCT_IDS,
  storeHasTrial,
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
