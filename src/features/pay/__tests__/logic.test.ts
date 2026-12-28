import { compareTakeHome, payBreakdown } from '@/lib/money';

import {
  frequencyLabel,
  fromPayParams,
  payHeadline,
  payQuestions,
  payRows,
  payMissing,
  payMissingText,
  readFrequency,
  readPayForm,
  shortMoney,
  startPayForm,
  toPayParams,
} from '../logic';

describe('readPayForm', () => {
  it('starts with nothing picked, and waits for the pay and hours (a year is 52 weeks)', () => {
    const form = startPayForm();
    expect(form).toEqual({ basis: null, amountCents: null, hours: '', overtime: '' });
    expect(readPayForm({ ...form, amountCents: 2300, hours: '40' }).input).toBeNull();
    expect(readPayForm(form)).toEqual({
      ready: false,
      problem: null,
      problemField: null,
      input: null,
    });
    expect(readPayForm({ ...form, amountCents: 2300 }).ready).toBe(false);
    expect(
      readPayForm({ ...form, basis: 'yearly', amountCents: 6_000_000, hours: '40' }).input,
    ).toEqual({
      basis: 'yearly',
      amountCents: 6_000_000,
      hoursPerWeek: 40,
      weeksPerYear: 52,
      overtimeHours: 0,
    });
  });

  it('takes overtime only for hourly pay', () => {
    const form = { ...startPayForm('hourly'), amountCents: 2300, hours: '37.5', overtime: '5' };
    expect(readPayForm(form).input).toMatchObject({ hoursPerWeek: 37.5, overtimeHours: 5 });
    expect(readPayForm({ ...form, basis: 'yearly' }).input?.overtimeHours).toBe(0);
  });

  it('explains numbers over the limits, kindly', () => {
    const form = { ...startPayForm('hourly'), amountCents: 2300, hours: '40' };
    expect(readPayForm({ ...form, hours: '101' }).problem).toBe('Hours a week go up to 100.');
    expect(readPayForm({ ...form, overtime: '61' }).problem).toBe(
      'Overtime goes up to 60 hours a week.',
    );
    expect(readPayForm({ ...form, hours: 'abc' })).toMatchObject({
      ready: false,
      problemField: 'hours',
    });
    expect(readPayForm({ ...form, hours: '101' }).problemField).toBe('hours');
    expect(readPayForm({ ...form, overtime: '61' }).problemField).toBe('overtime');
    expect(readPayForm({ ...form, overtime: 'x' }).problemField).toBe('overtime');
    expect(readPayForm({ ...form, hours: '' }).ready).toBe(false);
  });
});

describe('pay params', () => {
  it('go there and back', () => {
    const input = readPayForm({
      ...startPayForm('hourly'),
      amountCents: 2300,
      hours: '40',
      overtime: '5',
    }).input!;
    expect(fromPayParams(toPayParams(input))).toEqual(input);
    const salary = readPayForm({
      ...startPayForm('yearly'),
      amountCents: 6_000_000,
      hours: '40',
    }).input!;
    expect(fromPayParams(toPayParams(salary))).toEqual(salary);
  });

  it('are null when missing or wrong', () => {
    expect(fromPayParams({})).toBeNull();
    expect(fromPayParams({ basis: 'hourly', amount: 'x', hours: '40' })).toBeNull();
    expect(fromPayParams({ basis: 'hourly', amount: '2300' })).toBeNull();
  });
});

describe('payHeadline', () => {
  it('shows the hourly rate for a salary', () => {
    const input = readPayForm({
      ...startPayForm('yearly'),
      amountCents: 6_000_000,
      hours: '40',
    }).input!;
    expect(payHeadline(input, payBreakdown(input))).toEqual({
      label: 'An hour, before taxes',
      cents: 6_000_000 / 2080,
      sentence:
        '$60,000 a year is $28.85 an hour before taxes, at 40 hours a week for 52 weeks (2,080 hours).',
    });
  });

  it('shows the year for hourly pay, with overtime when there is some', () => {
    const input = readPayForm({ ...startPayForm('hourly'), amountCents: 2300, hours: '40' }).input!;
    const head = payHeadline(input, payBreakdown(input));
    expect(head.label).toBe('A year, before taxes');
    expect(head.sentence).toBe(
      'At $23 an hour, you make $47,840 a year before taxes, at 40 hours a week for 52 weeks (2,080 hours).',
    );
    const ot = { ...input, overtimeHours: 5, weeksPerYear: 1, hoursPerWeek: 1 };
    expect(payHeadline(ot, payBreakdown(ot)).sentence).toMatch(
      /at 1 hour a week for 1 week \(1 hour\), plus 5 overtime hours a week at \$34\.50\.$/,
    );
    const one = { ...input, overtimeHours: 1 };
    expect(payHeadline(one, payBreakdown(one)).sentence).toMatch(/plus 1 overtime hour a week/);
  });
});

describe('payRows', () => {
  it('lists an hour to a year and tags the one they typed', () => {
    const input = readPayForm({
      ...startPayForm('yearly'),
      amountCents: 6_000_000,
      hours: '40',
    }).input!;
    const rows = payRows(input, payBreakdown(input));
    expect(rows.map((r) => r.label)).toEqual([
      'Hourly',
      'Daily (8 hrs)',
      'Weekly',
      'Every 2 weeks',
      'Twice a month',
      'Monthly',
      'Yearly',
    ]);
    expect(rows.filter((r) => r.entered).map((r) => r.label)).toEqual(['Yearly']);
  });

  it('names overtime in the week and shows part-day hours', () => {
    const input = readPayForm({
      ...startPayForm('hourly'),
      amountCents: 2300,
      hours: '37.5',
      overtime: '5',
    }).input!;
    const rows = payRows(input, payBreakdown(input));
    expect(rows[0]).toMatchObject({ label: 'Hourly', entered: true });
    expect(rows[1].label).toBe('Daily (7.5 hrs)');
    expect(rows[2].label).toBe('Weekly (with overtime)');
  });
});

describe('small helpers', () => {
  it('formats short money and reads frequencies', () => {
    expect(shortMoney(2300)).toBe('$23');
    expect(shortMoney(2350)).toBe('$23.50');
    expect(readFrequency('weekly')).toBe('weekly');
    expect(readFrequency('nope')).toBe('biweekly');
    expect(readFrequency(undefined)).toBe('biweekly');
    expect(frequencyLabel('semimonthly')).toBe('Twice a month');
  });
});

describe('payMissing', () => {
  it('lists every empty part, and says what to do about the first', () => {
    const form = startPayForm();
    expect(payMissing(form)).toEqual(['basis', 'amount', 'hours']);
    expect(payMissingText(form, 'basis')).toBe(
      'How are you paid? Pick By the hour or Yearly salary.',
    );
    const hourly = { ...form, basis: 'hourly' as const };
    expect(payMissing({ ...hourly, hours: '0' })).toEqual(['amount', 'hours']);
    expect(payMissingText(hourly, 'amount')).toBe('Type your pay an hour.');
    expect(payMissingText({ ...form, basis: 'yearly' }, 'amount')).toBe('Type your yearly salary.');
    expect(payMissingText(hourly, 'hours')).toBe('Type the hours you work a week.');
    expect(payMissing({ ...hourly, amountCents: 2300, hours: '40' })).toEqual([]);
  });
});

describe('payQuestions', () => {
  const input = {
    basis: 'hourly' as const,
    amountCents: 2_500,
    hoursPerWeek: 40,
    weeksPerYear: 52,
    overtimeHours: 0,
  };

  it('asks general questions on step 1 and on compare', () => {
    expect(payQuestions({ kind: 'start' })).toEqual(
      expect.arrayContaining([
        'How much of my pay should go to bills, spending and savings?',
        'How much do taxes usually take from a paycheck?',
        'Is an hourly job or a yearly salary better for budgeting?',
      ]),
    );
    expect(payQuestions({ kind: 'compare' })[1]).toBe(
      'What can be taken out of a paycheck besides taxes?',
    );
  });

  it('carries the pay worked out', () => {
    expect(payQuestions({ kind: 'result', input })).toEqual(
      expect.arrayContaining([
        'I make about $4,333 a month before taxes. How should I budget it?',
        'How much of $4,333 a month should I save?',
        'How much of $52,000 a year will I really take home?',
      ]),
    );
  });

  it('asks about the share kept', () => {
    const kept = compareTakeHome(payBreakdown(input), 'biweekly', 160_000);
    expect(payQuestions({ kind: 'keep', kept })).toEqual(
      expect.arrayContaining([
        'I take home 80% of my pay, about $3,467 a month. How should I budget it?',
        'Where does the other 20% of my pay go?',
        'How can I keep more of my paycheck?',
      ]),
    );
    const odd = compareTakeHome(payBreakdown(input), 'biweekly', 300_000);
    expect(payQuestions({ kind: 'keep', kept: odd })[1]).toBe(
      'My take-home looks higher than my pay. What did I get wrong?',
    );
  });
});
