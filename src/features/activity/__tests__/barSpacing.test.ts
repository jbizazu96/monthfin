import { barChartLayout, MAX_MONTH_SLOT } from '../barSpacing';

describe('barChartLayout', () => {
  it('keeps a few months narrow, with room for the end bars', () => {
    const layout = barChartLayout(330, 2, 0.3, 20);
    expect(layout.chartWidth).toBe(2 * MAX_MONTH_SLOT);
    // Each month's bars are 70% of 90 wide: half of that at each end.
    expect(layout.side).toBe(32);
  });

  it('uses the whole width with many months', () => {
    expect(barChartLayout(330, 12, 0.3, 20)).toEqual({ chartWidth: 330, side: 20 });
  });

  it('waits for the width, and treats no months as one', () => {
    expect(barChartLayout(0, 0, 0.3, 28)).toEqual({ chartWidth: 0, side: 28 });
  });
});
