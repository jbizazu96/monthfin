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
import type { SubscriptionStats } from '../types';

const n = (value: number) => value.toLocaleString('en-US');
const dollars = (cents: number) =>
  `$${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** MonthFin Pro: who pays, how, and how it moves. Counts only, never who or their budgets. */
export function SubscriptionsPage() {
  const { data, error, loading, updatedAt, reload } =
    useCall<SubscriptionStats>('adminSubscriptions');
  return (
    <>
      <PageHeader
        icon="card"
        title="Subscriptions"
        subtitle="MonthFin Pro plans today and over the last 30 days. Counts only, never who."
        onReload={reload}
        loading={loading}
        updatedAt={updatedAt}
      />
      <Loaded data={data} error={error} reload={reload} stats={6}>
        {(s) => {
          const o = s.overview;
          return (
            <>
              <div className="grid stats">
                <Stat
                  icon="card"
                  label="Active plans"
                  value={n(o.active)}
                  note={`${n(o.basic)} MonthFin · ${n(o.single)} Single · ${n(o.couple)} Couple · ${n(o.trials)} in free trial`}
                />
                <Stat
                  icon="dollar"
                  tone="harvest"
                  label="Revenue a month"
                  value={dollars(o.monthlyRevenueCents)}
                  note="At list price, before Apple’s and Google’s share; free trials left out"
                />
                <Stat
                  icon="refresh"
                  tone="mint"
                  label="Set to renew"
                  value={n(o.renewing)}
                  note={o.active ? `${percent(o.renewing, o.active)} of active plans` : undefined}
                  progress={o.active ? o.renewing / o.active : undefined}
                />
                <Stat
                  icon="xCircle"
                  tone={o.cancelled ? 'amber' : 'mint'}
                  label="Cancelled, still active"
                  value={n(o.cancelled)}
                  note={`${n(o.endingSoon)} end within 7 days`}
                />
                <Stat
                  icon="history"
                  tone="ink"
                  label="Ended in 30 days"
                  value={n(o.endedRecently)}
                />
                <Stat
                  icon="alert"
                  tone={s.billingIssues ? 'red' : 'mint'}
                  label="Payment problems"
                  value={n(s.billingIssues)}
                  note="Last 30 days; the store retries the charge"
                />
              </div>

              <div className="grid two">
                <DayChart
                  icon="userPlus"
                  title="New plans per day"
                  data={s.perDay}
                  dataKey="started"
                />
                <DayChart
                  icon="xCircle"
                  title="Cancelled per day"
                  data={s.perDay}
                  dataKey="cancelled"
                />
              </div>

              <div className="grid lists">
                <CountList
                  icon="card"
                  title="Active plans"
                  tone="green"
                  empty="No active plans yet"
                  items={[
                    { name: 'Essential', count: o.basic },
                    { name: 'Pro Single', count: o.single },
                    { name: 'Pro Couple', count: o.couple },
                    { name: 'In free trial', count: o.trials },
                  ].filter((item) => item.count > 0)}
                />
                <CountList
                  icon="clock"
                  title="Billing"
                  tone="harvest"
                  empty="No active plans yet"
                  items={[
                    { name: 'Monthly', count: o.monthly },
                    { name: 'Yearly', count: o.yearly },
                  ].filter((item) => item.count > 0)}
                />
                <CountList
                  icon="activity"
                  title="Last 30 days"
                  tone="mint"
                  empty="Nothing yet"
                  items={[
                    { name: 'New plans', count: s.started },
                    { name: 'Renewals', count: s.renewed },
                    { name: 'Cancelled', count: s.cancelled },
                    { name: 'Ended', count: s.ended },
                  ].filter((item) => item.count > 0)}
                />
              </div>

              <p className="footnote">
                <Icon name="clock" size={16} /> Counted since Dec 24, 2026, when subscriptions
                started. Store test purchases (TestFlight) are left out: {n(o.tests)} test{' '}
                {o.tests === 1 ? 'plan' : 'plans'} now,{' '}
                {n(s.perDay.reduce((sum, d) => sum + d.tests, 0))} test events in 30 days.{' '}
                {o.given
                  ? `${n(o.given)} ${o.given === 1 ? 'plan' : 'plans'} given by the team (Support) are running and not counted.`
                  : ''}{' '}
                Real money and refunds are in App Store Connect and the Play Console.
              </p>
            </>
          );
        }}
      </Loaded>
    </>
  );
}
