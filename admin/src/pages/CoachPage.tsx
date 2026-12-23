import { CountList, DayChart, Loaded, PageTitle, Stat, useCall } from '../components/parts';
import type { CoachStats } from '../types';

const dollars = (v: number) =>
  v < 1 && v > 0 ? `$${v.toFixed(3)}` : `$${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/** Coach's use and cost. Never questions, answers or anyone's numbers. */
export function CoachPage() {
  const { data, error, reload } = useCall<CoachStats>('adminCoach');
  return (
    <>
      <PageTitle title="Coach" onReload={reload} />
      <Loaded data={data} error={error} reload={reload}>
        {(c) => {
          const byModel = new Map<string, number>();
          for (const day of c.perDay) {
            for (const [model, n] of Object.entries(day.byModel)) {
              byModel.set(model, (byModel.get(model) ?? 0) + n);
            }
          }
          const answered = c.questions + c.failures;
          return (
            <>
              <div className="grid stats">
                <Stat label="Questions answered, 30 days" value={c.questions} />
                <Stat label="Estimated cost, 30 days" value={dollars(c.cost)} />
                <Stat
                  label="Couldn’t answer"
                  value={c.failures}
                  note={answered ? `${Math.round((c.failures / answered) * 100)}% of tries` : ''}
                />
                <Stat label="Agreed in Meet Coach" value={c.agreed} />
                <Stat label="Stopped using Coach" value={c.stopped} note={`of ${c.askedEver} who asked`} />
                <Stat label={`At the ${c.dailyLimit}-a-day limit`} value={c.atDailyLimit} note="Today or yesterday" />
              </div>
              <DayChart title="Questions per day" data={c.perDay} dataKey="questions" />
              <DayChart title="Cost per day" data={c.perDay} dataKey="cost" format={dollars} />
              <div className="grid lists">
                <CountList
                  title="Claude calls by model, 30 days"
                  items={[...byModel].map(([name, count]) => ({ name, count }))}
                />
              </div>
              <p className="muted small-text">
                Counted from today on (the counts started with this dashboard). Costs are estimates from
                token counts; the Anthropic console has the bill.
              </p>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
