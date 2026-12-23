import { Icon } from '../components/icons';
import {
  CountList,
  DayChart,
  Loaded,
  PageHeader,
  percent,
  Stat,
  useCall,
} from '../components/parts';
import type { CoachStats } from '../types';

const dollars = (v: number) =>
  v > 0 && v < 1
    ? `$${v.toFixed(v < 0.01 ? 4 : v < 0.1 ? 3 : 2)}`
    : `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
const n = (value: number) => value.toLocaleString('en-US');

/** Coach's use and cost. Never questions, answers or anyone's numbers. */
export function CoachPage() {
  const { data, error, loading, updatedAt, reload } = useCall<CoachStats>('adminCoach');
  return (
    <>
      <PageHeader
        icon="coach"
        title="Coach"
        subtitle="Questions and cost over the last 30 days. Never what people asked."
        onReload={reload}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Loaded data={data} error={error} reload={reload} stats={6}>
        {(c) => {
          const byModel = new Map<string, number>();
          for (const day of c.perDay) {
            for (const [model, count] of Object.entries(day.byModel)) {
              byModel.set(model, (byModel.get(model) ?? 0) + count);
            }
          }
          const tries = c.questions + c.failures;
          const perQuestion = c.questions ? c.cost / c.questions : 0;
          return (
            <>
              <div className="grid stats">
                <Stat icon="coach" label="Questions answered" value={n(c.questions)} />
                <Stat
                  icon="dollar"
                  tone="harvest"
                  label="Estimated cost"
                  value={dollars(c.cost)}
                  note={perQuestion ? `About ${dollars(perQuestion)} a question` : undefined}
                />
                <Stat
                  icon="xCircle"
                  tone={c.failures ? 'amber' : 'mint'}
                  label="Couldn’t answer"
                  value={n(c.failures)}
                  note={tries ? `${percent(c.failures, tries)} of tries` : undefined}
                />
                <Stat icon="check" tone="mint" label="Agreed in Meet Coach" value={n(c.agreed)} />
                <Stat
                  icon="history"
                  tone="ink"
                  label="Stopped using Coach"
                  value={n(c.stopped)}
                  note={`of ${n(c.askedEver)} who ever asked`}
                />
                <Stat
                  icon="gauge"
                  tone={c.atDailyLimit ? 'amber' : 'mint'}
                  label={`At the ${c.dailyLimit}-a-day limit`}
                  value={n(c.atDailyLimit)}
                  note="Today or yesterday"
                />
              </div>

              <div className="grid two">
                <DayChart
                  icon="coach"
                  title="Questions per day"
                  data={c.perDay}
                  dataKey="questions"
                />
                <DayChart
                  decimals
                  icon="dollar"
                  title="Cost per day"
                  data={c.perDay}
                  dataKey="cost"
                  format={dollars}
                />
              </div>

              <div className="grid lists">
                <CountList
                  icon="cpu"
                  title="Claude calls by model"
                  items={[...byModel]
                    .map(([name, count]) => ({ name, count }))
                    .sort((a, b) => b.count - a.count)}
                  tone="harvest"
                />
              </div>

              <p className="footnote">
                <Icon name="clock" size={16} /> Counted since Dec 23, 2026, when this dashboard
                started. Costs are estimates from token counts; the Anthropic console has the real
                bill.
              </p>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
