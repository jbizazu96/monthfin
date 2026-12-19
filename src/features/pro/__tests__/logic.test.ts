import { buyLabel, proSheetText, sheetPlans, startingPlan } from '../logic';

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
