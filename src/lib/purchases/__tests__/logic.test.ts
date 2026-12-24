import { planForProduct, pricesFromProducts, PRODUCT_IDS } from '../logic';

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
    expect(Object.keys(PRODUCT_IDS)).toHaveLength(4);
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
