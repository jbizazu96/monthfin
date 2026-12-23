/**
 * Writes evals/coach/cases.json: every test question with its household summary, built by the
 * app's own buildCoachSummary (so Coach sees exactly what the phone would send).
 *
 *   npx jest --testMatch '**\/evals/coach/build-cases.gen.ts'
 *
 * Not part of the normal test run (its name doesn't end in .test.ts).
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildCoachSummary } from '@/lib/coach/summary';
import { COACH_SUMMARY_MAX_CHARS } from '@/lib/coach/constants';

import { CASES } from './cases';
import { HOUSEHOLDS } from './households';

it('writes the Coach test cases with their summaries', () => {
  const summaries = Object.fromEntries(
    Object.entries(HOUSEHOLDS).map(([id, household]) => [id, buildCoachSummary(household)]),
  );
  for (const summary of Object.values(summaries)) {
    expect(summary.length).toBeLessThanOrEqual(COACH_SUMMARY_MAX_CHARS);
  }
  const ids = new Set(CASES.map((c) => c.id));
  expect(ids.size).toBe(CASES.length);
  const out = CASES.map((c) => ({ ...c, summary: summaries[c.household] }));
  writeFileSync(join(__dirname, 'cases.json'), `${JSON.stringify(out, null, 2)}\n`);
});
