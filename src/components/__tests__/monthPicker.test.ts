import { monthLabel, monthOptions, yearOf } from '../monthPicker';

describe('month picker', () => {
  it('lists the 12 months of a year', () => {
    const months = monthOptions(2027);
    expect(months).toHaveLength(12);
    expect(months[0]).toEqual({
      key: '2027-01',
      short: 'Jan',
      long: 'January 2027',
      disabled: false,
    });
    expect(months[11].key).toBe('2027-12');
  });

  it('turns off months outside the range, ends included', () => {
    const months = monthOptions(2027, '2027-02', '2027-11');
    expect(months.filter((m) => m.disabled).map((m) => m.short)).toEqual(['Jan', 'Dec']);
  });

  it('names a month and reads its year', () => {
    expect(monthLabel('2027-06')).toBe('June 2027');
    expect(yearOf('2036-12')).toBe(2036);
  });
});
