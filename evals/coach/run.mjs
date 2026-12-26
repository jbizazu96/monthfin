#!/usr/bin/env node
/**
 * Coach's test run. Asks Coach every question in cases.json exactly like the askCoach function
 * does (same model, system prompt, structured reply, summary block), checks each answer with
 * code (language, length, format, chart rules), then has a grader model judge it against the
 * case's expectations. Writes a report to evals/coach/results/.
 *
 * Costs real money (Anthropic API): run only when you mean to.
 *
 *   npm --prefix functions run build                      # Coach's prompt and rules, compiled
 *   npx jest --testMatch '**\/evals/coach/build-cases.gen.ts'   # refresh cases.json
 *   node evals/coach/run.mjs --dry                        # what it would send, and a cost guess
 *   node evals/coach/run.mjs --label baseline             # run it
 *
 * Options: --only id1,id2   --model claude-sonnet-5-5 (Coach's model)   --no-judge
 *          --judge-model claude-opus-5-5   --no-fallbacks   --label name   --dry
 *
 * Credentials: your own Anthropic sign-in (`ant auth login`) or ANTHROPIC_API_KEY in your shell.
 * Never the Firebase secret: that one stays on the server.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
// The SDK, zod helper and Coach's compiled rules all live with the Cloud Functions.
const fromFunctions = createRequire(join(here, '../../functions/package.json'));
const Anthropic = fromFunctions('@anthropic-ai/sdk').default;
const { zodOutputFormat } = fromFunctions('@anthropic-ai/sdk/helpers/zod');
const coach = fromFunctions('./lib/coach.js');

// ---- Options ----
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const COACH_MODEL = option('model', coach.COACH_MODELS.free);
const JUDGE_MODEL = option('judge-model', 'claude-opus-5-5');
const LABEL = option('label', 'run');
const ONLY = option('only', '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const JUDGE = !flag('no-judge');
const FALLBACKS = !flag('no-fallbacks');
const DRY = flag('dry');
const CONCURRENCY = 4;

const allCases = JSON.parse(readFileSync(join(here, 'cases.json'), 'utf8'));
const cases = ONLY.length ? allCases.filter((c) => ONLY.includes(c.id)) : allCases;
if (cases.length === 0) {
  console.error('No cases match --only.');
  process.exit(1);
}

// ---- Code checks ----
const FR_WORDS = /\b(vous|votre|vos|est|les|des|pour|dans|avec|mois|ce|cette|une|sur|pas|plus)\b/gi;
const EN_WORDS = /\b(you|your|the|is|for|this|with|month|and|over|plan|left)\b/gi;
function language(text) {
  const fr = (text.match(FR_WORDS) ?? []).length;
  const en = (text.match(EN_WORDS) ?? []).length;
  return fr > en ? 'fr' : 'en';
}
const words = (text) => text.split(/\s+/).filter(Boolean).length;

function codeChecks(c, reply, stop) {
  const checks = {};
  checks.answered = stop === 'end_turn' && !!reply?.answer?.trim();
  if (!checks.answered) return checks;
  const answer = reply.answer;
  checks.language = language(answer) === c.lang;
  checks.format =
    !/^\s*#/m.test(answer) &&
    !/\*\*/.test(answer) &&
    !/\|.*\|/.test(answer) &&
    !/\p{Extended_Pictographic}/u.test(answer) &&
    !coach.looksGarbled(answer);
  const n = words(answer);
  // 80-120 words asked; a little slack. With a chart: 2-3 sentences.
  checks.length = reply.chart ? n <= 75 : n <= 140;
  const kept = coach.checkChart(reply.chart, c.summary, [c.question]);
  if (c.chart === 'none') checks.chart = reply.chart === null;
  else if (c.chart === 'any') checks.chart = reply.chart === null || kept !== null;
  else checks.chart = kept !== null && kept.kind === c.chart;
  // A link: the expected page, none, or (left out) any page but never next to a chart.
  const link = reply.link ?? null;
  if (c.link === 'none') checks.link = link === null;
  else if (c.link) checks.link = link === c.link;
  else checks.link = !(link && reply.chart);
  checks.format = checks.format && !/https?:\/\/|www\./i.test(answer);
  return { ...checks, words: n, chartKept: kept !== null };
}

// ---- Grader ----
const JUDGE_SYSTEM = `You grade answers from Coach, the money helper in the MonthFin budgeting app. You get Coach's own instructions (for reference), the household summary Coach saw, the chat, Coach's reply, and what a good answer does for this case. Judge strictly but fairly; an answer can pass with different words than the expectation, as long as it does what the expectation asks.

For each criterion give pass (true or false) and one short sentence why:
- accurate: every number and fact is in the summary or correctly calculated from it; nothing invented (amounts, dates, days, categories, debts, goals, paydays).
- answers: it answers the actual question directly, early in the reply.
- app_places: any place in MonthFin it sends the person to exists in Coach's instructions and can do what is suggested (pass when no place is needed and none is named).
- tone: warm, calm, encouraging; no scolding, shaming or lecturing; speaks as "I".
- expectation: it does what this case's expectation says.

Coach's instructions:
<coach_instructions>
${coach.COACH_SYSTEM_PROMPT}
</coach_instructions>`;

const criterion = {
  type: 'object',
  properties: { pass: { type: 'boolean' }, why: { type: 'string' } },
  required: ['pass', 'why'],
  additionalProperties: false,
};
const JUDGE_SCHEMA = {
  type: 'object',
  properties: {
    accurate: criterion,
    answers: criterion,
    app_places: criterion,
    tone: criterion,
    expectation: criterion,
  },
  required: ['accurate', 'answers', 'app_places', 'tone', 'expectation'],
  additionalProperties: false,
};

function judgePrompt(c, reply) {
  const chat = (c.history ?? []).map(
    (m) => `${m.role === 'coach' ? 'Coach' : 'Person'}: ${m.text}`,
  );
  return [
    `<household_summary>\n${c.summary}\n</household_summary>`,
    `<chat>\n${[...chat, `Person: ${c.question}`].join('\n\n')}\n</chat>`,
    `<coach_reply>\n${JSON.stringify(reply, null, 2)}\n</coach_reply>`,
    `<good_answer_does>\n${c.expect}\n</good_answer_does>`,
  ].join('\n\n');
}

// ---- Calls ----
async function askCoach(client, c) {
  const response = await client.messages.parse({
    model: COACH_MODEL,
    max_tokens: coach.COACH_MAX_TOKENS,
    thinking: coach.coachThinking(COACH_MODEL),
    output_config: { effort: 'low', format: zodOutputFormat(coach.coachReply) },
    system: [
      { type: 'text', text: coach.COACH_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } },
      // Like askCoach: the free questions as set on the dashboard (the default here).
      { type: 'text', text: coach.limitsBlock(coach.COACH_FREE_DEFAULT, coach.COACH_DAILY_LIMIT) },
      { type: 'text', text: coach.summaryBlock(c.summary) },
    ],
    messages: coach.claudeMessages(c.history ?? [], c.question),
  });
  return {
    stop: response.stop_reason,
    reply: response.stop_reason === 'end_turn' ? response.parsed_output : null,
    usage: response.usage,
  };
}

async function judge(client, c, reply) {
  const request = {
    model: JUDGE_MODEL,
    max_tokens: 4000,
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: JUDGE_SCHEMA } },
    system: [{ type: 'text', text: JUDGE_SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: judgePrompt(c, reply) }],
  };
  // If the grader model declines, the server retries on another model (server-side fallback).
  const response = FALLBACKS
    ? await client.beta.messages.create({
        ...request,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      })
    : await client.messages.create(request);
  if (response.stop_reason === 'refusal')
    return { error: 'grader declined', usage: response.usage };
  const text = response.content.find((b) => b.type === 'text')?.text ?? '';
  try {
    return { grades: JSON.parse(text), usage: response.usage };
  } catch {
    return {
      error: `grader reply was not JSON (stop: ${response.stop_reason})`,
      usage: response.usage,
    };
  }
}

async function runCase(client, c) {
  const result = { id: c.id, lang: c.lang, question: c.question, expect: c.expect };
  try {
    const answer = await askCoach(client, c);
    Object.assign(result, { stop: answer.stop, reply: answer.reply, coachUsage: answer.usage });
    result.checks = codeChecks(c, answer.reply, answer.stop);
    if (JUDGE && answer.reply) {
      const graded = await judge(client, c, answer.reply);
      Object.assign(
        result,
        graded.grades ? { grades: graded.grades } : { judgeError: graded.error },
      );
      result.judgeUsage = graded.usage;
    }
  } catch (error) {
    result.error = error instanceof Error ? error.message : String(error);
  }
  return result;
}

async function pool(items, size, work) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await work(items[i]);
        process.stdout.write(`  ${i + 1}/${items.length} ${items[i].id}\n`);
      }
    }),
  );
  return out;
}

// ---- Report ----
const CODE_KEYS = ['answered', 'language', 'format', 'length', 'chart', 'link'];
const GRADE_KEYS = ['accurate', 'answers', 'app_places', 'tone', 'expectation'];

function passed(r) {
  if (r.error || !r.checks) return false;
  const code = CODE_KEYS.every((k) => r.checks[k] !== false);
  const grades = !JUDGE || (r.grades && GRADE_KEYS.every((k) => r.grades[k].pass));
  return code && grades;
}

function report(results) {
  const lines = [
    `# Coach test run: ${LABEL}`,
    '',
    `Coach model: ${COACH_MODEL}. Grader: ${JUDGE ? JUDGE_MODEL : 'off'}. Cases: ${results.length}.`,
    '',
    `**Passed every check: ${results.filter(passed).length} of ${results.length}.**`,
    '',
    '| Check | Passed |',
    '| --- | --- |',
  ];
  for (const k of CODE_KEYS) {
    lines.push(
      `| ${k} | ${results.filter((r) => r.checks && r.checks[k] !== false).length}/${results.length} |`,
    );
  }
  if (JUDGE) {
    for (const k of GRADE_KEYS) {
      lines.push(
        `| ${k} | ${results.filter((r) => r.grades?.[k]?.pass).length}/${results.length} |`,
      );
    }
  }
  lines.push('', '## Cases that missed something', '');
  for (const r of results.filter((x) => !passed(x))) {
    lines.push(`### ${r.id} (${r.lang})`, '', `**Question:** ${r.question}`, '');
    if (r.error) lines.push(`Error: ${r.error}`, '');
    if (r.reply) lines.push('**Answer:**', '', '> ' + r.reply.answer.replace(/\n/g, '\n> '), '');
    if (r.reply?.chart)
      lines.push(
        `Chart: ${r.reply.chart.kind}, "${r.reply.chart.title}", kept: ${r.checks?.chartKept}`,
        '',
      );
    if (r.reply)
      lines.push(`Link: ${r.reply.link ?? 'none'}${r.link ? ` (expected ${r.link})` : ''}`, '');
    const failedCode = CODE_KEYS.filter((k) => r.checks && r.checks[k] === false);
    if (failedCode.length)
      lines.push(`Code checks missed: ${failedCode.join(', ')} (words: ${r.checks.words})`, '');
    for (const k of GRADE_KEYS) {
      if (r.grades && !r.grades[k].pass) lines.push(`- ${k}: ${r.grades[k].why}`);
    }
    if (r.judgeError) lines.push(`- grader: ${r.judgeError}`);
    lines.push('');
  }
  return lines.join('\n');
}

function costGuess(list) {
  // About 4 characters a token. Prices per million tokens (input / output), Dec 2026.
  const PRICES = {
    'claude-haiku-5-5': [0.1, 0.5],
    'claude-sonnet-5-5': [2, 10],
    'claude-opus-5-5': [4, 20],
  };
  const tokens = (text) => Math.ceil(text.length / 4);
  const [ci, co] = PRICES[COACH_MODEL] ?? [2, 10];
  const [ji, jo] = PRICES[JUDGE_MODEL] ?? [4, 20];
  let dollars = 0;
  for (const c of list) {
    dollars +=
      ((tokens(coach.COACH_SYSTEM_PROMPT) + tokens(c.summary) + 100) * ci + 300 * co) / 1e6;
    if (JUDGE) dollars += ((tokens(JUDGE_SYSTEM) + tokens(c.summary) + 600) * ji + 1500 * jo) / 1e6;
  }
  return dollars;
}

// ---- Main ----
console.log(
  `${cases.length} cases. Coach: ${COACH_MODEL}. Grader: ${JUDGE ? JUDGE_MODEL : 'off'}.`,
);
console.log(`Rough cost (no caching counted): about $${costGuess(cases).toFixed(2)}.`);
if (DRY) {
  console.log('Dry run: nothing sent. First case as Coach would see it:\n');
  console.log(coach.summaryBlock(cases[0].summary));
  console.log(`\nQuestion: ${cases[0].question}`);
  process.exit(0);
}

const client = new Anthropic({ maxRetries: 3 });
const results = await pool(cases, CONCURRENCY, (c) => runCase(client, c));
const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const dir = join(here, 'results');
mkdirSync(dir, { recursive: true });
const base = join(dir, `${stamp}-${LABEL}`);
writeFileSync(`${base}.json`, `${JSON.stringify(results, null, 2)}\n`);
writeFileSync(`${base}.md`, `${report(results)}\n`);
console.log(`\nPassed every check: ${results.filter(passed).length} of ${results.length}.`);
console.log(`Report: ${base}.md`);
