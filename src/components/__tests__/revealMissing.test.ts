import { revealOffset } from '../revealMissing';

describe('revealOffset', () => {
  const view = { scrollY: 400, height: 700, coveredBottom: 120 };

  it('leaves a field already in view', () => {
    expect(revealOffset({ y: 500, height: 60 }, view, 24)).toBeNull();
  });

  it('scrolls up to a field above what is shown', () => {
    expect(revealOffset({ y: 100, height: 60 }, view, 24)).toBe(76);
    expect(revealOffset({ y: 10, height: 60 }, view, 24)).toBe(0);
  });

  it('scrolls down to a field under the bottom or the floating footer', () => {
    // Visible down to 400 + 700 - 120 = 980.
    expect(revealOffset({ y: 950, height: 60 }, view, 24)).toBe(926);
    expect(revealOffset({ y: 1500, height: 60 }, view, 24)).toBe(1476);
  });
});
