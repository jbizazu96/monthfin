import { router, useLocalSearchParams } from 'expo-router';
import { Plus } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  AmountPad,
  AppText,
  Button,
  Card,
  CheckRow,
  Chip,
  EmptyState,
  Fab,
  ListRow,
  Logo,
  Money,
  MoneyInput,
  NavHeader,
  ProgressBar,
  Screen,
  SegmentedControl,
  StepHeader,
  TextField,
} from '@/components';
import { Bubble, LinkCard } from '@/features/coach/ChatParts';
import { ProSheet } from '@/features/pro/ProSheet';
import type { ProSheetReason } from '@/features/pro/logic';
import { SpendingDonut } from '@/features/activity/SpendingDonut';
import { AffordGauge } from '@/features/purchase/AffordGauge';
import { Milestones } from '@/features/purchase/Milestones';
import { CategoryTrendChart } from '@/features/activity/CategoryTrendChart';
import { MoneyLeftChart } from '@/features/activity/MoneyLeftChart';
import { BlurredCode } from '@/features/settings/BlurredCode';
import { CodeBoxes } from '@/features/settings/CodeBoxes';
import { PlanSheet } from '@/features/settings/PlanSheet';
import {
  alertText,
  reminderContent,
  scheduledReminders,
  sendTestReminder,
} from '@/lib/notifications';
import { colors, sizes, space } from '@/theme';

const TEST_REMINDERS = [
  { label: 'Daily check (opens Quick add)', content: reminderContent.daily() },
  { label: 'Bill due soon (opens Bills)', content: reminderContent.bill('Rent', 2) },
  { label: 'Payday', content: reminderContent.payday() },
  { label: 'Monthly check-in (opens the check-in)', content: reminderContent.checkin() },
  {
    // The real one opens that category's page; with no category here, Activity.
    label: 'Over budget heads-up (opens Activity)',
    content: { ...alertText('Food', 'over', 'December', 105), data: { url: '/activity' } },
  },
];

/** Made-up spending for the donut preview (nothing is saved). */
const SAMPLE_CATEGORIES = [
  { id: 'rent', name: 'Rent', icon: 'house', kind: 'expense' as const },
  { id: 'food', name: 'Groceries', icon: 'shopping-cart', kind: 'expense' as const },
  { id: 'car', name: 'Car', icon: 'car', kind: 'expense' as const },
  { id: 'out', name: 'Eating out', icon: 'utensils', kind: 'expense' as const },
  { id: 'phone', name: 'Phone', icon: 'smartphone', kind: 'expense' as const },
  { id: 'gas', name: 'Gas', icon: 'fuel', kind: 'expense' as const },
  { id: 'gifts', name: 'Gifts', icon: 'gift', kind: 'expense' as const },
  { id: 'pets', name: 'Pets', icon: 'paw-print', kind: 'expense' as const },
  { id: 'fun', name: 'Movies', icon: 'film', kind: 'expense' as const },
];
const SAMPLE_TREND = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((label, i) => ({
  month: `2026-${String(i + 7).padStart(2, '0')}`,
  label,
  spent: [420, 510, 380, 600, 450, 480][i]!,
  plan: 500,
}));

const SAMPLE_SPENDING = {
  rent: 120000,
  food: 65000,
  car: 30000,
  out: 18000,
  phone: 8000,
  gas: 12000,
  gifts: 5000,
  pets: 4000,
  fun: 2500,
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <AppText variant="label" color="inkMuted">
        {title.toUpperCase()}
      </AppText>
      {children}
    </View>
  );
}

/** Hidden screen (development builds only) showing every shared component. */
export function ComponentsScreen() {
  const [segment, setSegment] = useState<'a' | 'b' | 'c'>('a');
  const [chip, setChip] = useState('Biweekly');
  const [checked, setChecked] = useState(true);
  const [pad, setPad] = useState('24.50');
  const [cents, setCents] = useState<number | null>(98400);
  // ?pro=coach|upgrade|couple opens the MonthFin Pro sheet right away (for checking it).
  const { pro } = useLocalSearchParams<{ pro?: string }>();
  const [proSheet, setProSheet] = useState<ProSheetReason | null>(null);
  const [proLink, setProLink] = useState<string | undefined>(undefined);
  if (pro !== proLink) {
    // A new link: open its sheet (state adjusted while rendering, not in an effect).
    setProLink(pro);
    if (pro === 'coach') setProSheet({ kind: 'coach', month: '2026-12' });
    else if (pro === 'upgrade' || pro === 'couple') setProSheet({ kind: pro });
  }
  const [inviteCode, setInviteCode] = useState('');
  const [planPreview, setPlanPreview] = useState(false);
  const [scheduled, setScheduled] = useState<string[] | null>(null);

  return (
    <Screen>
      <NavHeader title="Components" left={{ label: 'Back', onPress: () => router.back() }} />

      <Section title="Test notifications">
        <AppText variant="caption" color="inkMuted">
          Each one shows in 5 seconds. Go to the Home screen of the phone to see it, then tap it.
        </AppText>
        {TEST_REMINDERS.map((test) => (
          <Button
            key={test.label}
            variant="secondary"
            label={test.label}
            onPress={() => {
              sendTestReminder(test.content).catch(() => undefined);
            }}
          />
        ))}
        <Button
          variant="secondary"
          label="Show what is scheduled on this phone"
          onPress={() => {
            scheduledReminders()
              .then((list) =>
                setScheduled(
                  list.map(
                    (r) => `${r.at ? r.at.toLocaleString() : 'now'} · ${r.title}: ${r.body}`,
                  ),
                ),
              )
              .catch(() => setScheduled(['Could not read them.']));
          }}
        />
        {scheduled ? (
          <AppText variant="caption" color="inkMuted">
            {scheduled.length === 0
              ? 'Nothing is scheduled.'
              : `${scheduled.length} scheduled:\n${scheduled.join('\n')}`}
          </AppText>
        ) : null}
      </Section>

      <Section title="Type">
        <AppText variant="display">$1,412.80</AppText>
        <AppText variant="h1">Heading one</AppText>
        <AppText variant="h2">Heading two</AppText>
        <AppText>Body text for everything else.</AppText>
        <AppText variant="caption" color="inkMuted">
          Caption, muted
        </AppText>
        <AppText variant="label" color="overInk">
          $112 over (red)
        </AppText>
      </Section>

      <Section title="Coach">
        <AppText variant="caption" color="inkMuted">
          The MonthFin Pro sheet only opens by itself once COACH_LIMITS.paywall is on.
        </AppText>
        <Button
          variant="secondary"
          label="Pro sheet: free questions used"
          onPress={() => setProSheet({ kind: 'coach', month: '2026-12' })}
        />
        <Button
          variant="secondary"
          label="Pro sheet: Upgrade"
          onPress={() => setProSheet({ kind: 'upgrade' })}
        />
        <Button
          variant="secondary"
          label="Pro sheet: Couple"
          onPress={() => setProSheet({ kind: 'couple' })}
        />
        <AppText variant="caption" color="inkMuted">
          An answer with a guide link (in French the card adds that the page is in English):
        </AppText>
        <Bubble
          role="coach"
          text="Aim for 3 months of spending, about $12,500 for you. You have $4,200 saved, so $8,300 to go. The guide below explains it step by step."
          link={{
            id: 'emergency-fund',
            kind: 'guide',
            title: 'How to build an emergency fund',
            url: 'https://www.monthfin.com/guides/emergency-fund',
          }}
        />
        <LinkCard
          link={{
            id: 'privacy',
            kind: 'privacy',
            title: 'Privacy Policy',
            url: 'https://www.monthfin.com/privacy',
          }}
        />
        <ProSheet
          visible={proSheet !== null}
          reason={proSheet ?? { kind: 'upgrade' }}
          onClose={() => setProSheet(null)}
        />
      </Section>

      <Section title="Activity">
        <SpendingDonut categories={SAMPLE_CATEGORIES} byCategory={SAMPLE_SPENDING} />
        <CategoryTrendChart name="Food" bars={SAMPLE_TREND} />
        <MoneyLeftChart
          bars={[42000, 18000, -9000, 25000, 31000, -4000].map((cents, i) => ({
            month: `2026-${String(i + 7).padStart(2, '0')}`,
            cents,
          }))}
        />
      </Section>

      <Section title="Big purchase">
        <Card tone="green">
          <AffordGauge share={0.34} level="comfortable" />
        </Card>
        <Card tone="green">
          <AffordGauge share={0.62} level="doable" />
        </Card>
        <Card>
          <Milestones
            withYear={false}
            milestones={[
              { share: 0.25, month: '2027-02' },
              { share: 0.5, month: '2027-04' },
              { share: 0.75, month: '2027-06' },
              { share: 1, month: '2027-08' },
            ]}
          />
        </Card>
      </Section>

      <Section title="Invite code boxes">
        <CodeBoxes value={inviteCode} onChange={setInviteCode} />
        <AppText variant="caption" color="inkMuted">
          Blurred code (a couple with both people in):
        </AppText>
        <BlurredCode />
        <AppText variant="caption" color="inkMuted">
          Change plan sheet (a fake household: Switch saves nothing real):
        </AppText>
        <Button
          variant="secondary"
          label="Change plan sheet"
          onPress={() => setPlanPreview(true)}
        />
        <PlanSheet
          visible={planPreview}
          onClose={() => setPlanPreview(false)}
          householdId="dev-preview"
          current="couple"
          people={2}
        />
      </Section>

      <Section title="Logo">
        <View style={styles.row}>
          <Logo size={64} />
          <Logo size={40} />
        </View>
      </Section>

      <Section title="Buttons">
        <Button label="Primary" onPress={() => undefined} />
        <Button variant="secondary" label="Secondary" onPress={() => undefined} />
        <Button variant="celebration" label="Celebration" onPress={() => undefined} />
        <Button variant="text" label="Text button" onPress={() => undefined} />
        <Button label="Loading" loading onPress={() => undefined} />
        <Button label="Disabled" disabled onPress={() => undefined} />
      </Section>

      <Section title="Cards and rows">
        <Card tone="green">
          <AppText variant="caption" color="onGreenMuted">
            Money left this month
          </AppText>
          <Money cents={141280} variant="display" color="white" />
          <ProgressBar value={0.42} tone="harvest" onGreen />
        </Card>
        <Card flush>
          <ListRow
            title="Household members"
            value="Josue, Wife"
            showChevron
            onPress={() => undefined}
          />
          <ListRow
            divider
            title="Groceries"
            subtitle="Food · Wife"
            right={<Money cents={-8640} variant="bodyStrong" />}
          />
          <CheckRow
            divider
            title="Daily check"
            subtitle="8:00 PM"
            checked={checked}
            onToggle={() => setChecked(!checked)}
          />
          <CheckRow
            divider
            checkboxSide="left"
            title="Rent or mortgage"
            checked
            onToggle={() => undefined}
            right={
              <MoneyInput cents={cents} onChange={setCents} accessibilityLabel="Rent amount" />
            }
          />
        </Card>
        <Card tone="mint">
          <AppText variant="caption">Mint info box</AppText>
        </Card>
      </Section>

      <Section title="Progress">
        <ProgressBar value={0.48} />
        <ProgressBar value={0.38} tone="harvest" />
        <ProgressBar value={1} tone="over" />
        <ProgressBar value={0.48} preview={0.08} />
        <StepHeader step={2} onBack={() => undefined} />
      </Section>

      <Section title="Chips and segments">
        <View style={styles.row}>
          {['Weekly', 'Biweekly', 'Monthly', 'Varies'].map((label) => (
            <Chip
              key={label}
              label={label}
              selected={chip === label}
              onPress={() => setChip(label)}
            />
          ))}
        </View>
        <Chip
          shape="tile"
          label="Me and my partner"
          subtitle="Two people, one shared budget"
          selected
          onPress={() => undefined}
        />
        <SegmentedControl
          accessibilityLabel="Example"
          options={[
            { value: 'a', label: 'Expense' },
            { value: 'b', label: 'Income' },
            { value: 'c', label: 'Debt' },
          ]}
          value={segment}
          onChange={setSegment}
        />
      </Section>

      <Section title="Inputs">
        <TextField label="Email" placeholder="you@example.com" />
        <TextField label="With an error" value="nope" error="That email doesn’t look right." />
      </Section>

      <Section title="Amount pad">
        <AppText variant="display" align="center">
          ${pad || '0'}
        </AppText>
        <AmountPad value={pad} onChange={setPad} />
      </Section>

      <Section title="Empty state and Fab">
        <Card>
          <EmptyState
            icon={
              <Plus size={sizes.icon} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
            }
            title="Nothing here yet"
            body="Tap + to log your first expense."
            actionLabel="Log an expense"
            onAction={() => undefined}
          />
        </Card>
        <View style={styles.fabRow}>
          <Fab onPress={() => undefined} />
        </View>
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, alignItems: 'center' },
  fabRow: { alignItems: 'flex-end' },
});
