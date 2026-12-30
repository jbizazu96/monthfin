import { router, useIsFocused, useLocalSearchParams, useNavigation } from 'expo-router';
import { History, SquarePen, X } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScrollView, StyleSheet, View, type ScrollViewInstance } from 'react-native';

import { AppText, IconButton, LoadingScreen, Screen, useFooterRoom } from '@/components';
import { Frost } from '@/components/Frost';
import { useAppConfig } from '@/lib/appConfig';
import { COACH_DAILY_LIMIT, COACH_LIMITS, coachProLimit } from '@/lib/coach';
import {
  askCoach,
  FunctionError,
  markCoachWelcomed,
  saveCoachConsent,
  useAccounts,
  useBalanceEntries,
  useBudgets,
  useCategories,
  useCoachMessages,
  useCoachState,
  useGoals,
  useMonth,
} from '@/lib/firebase';
import { ProPlans, ProSheet } from '@/features/pro/ProSheet';
import { useProAccess } from '@/features/pro/useProAccess';
import { canWrite, hasProFeature, SUBSCRIPTIONS_LIVE } from '@/lib/plans';
import { storeReady } from '@/lib/purchases';
import { useToday } from '@/lib/hooks/useToday';
import {
  emptySummary,
  formatMonth,
  isDebtAccount,
  moneyAvailable,
  monthOfDateKey,
  spending,
  totalDebt,
} from '@/lib/money';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, screenPadding, sizes, space } from '@/theme';
import type { CoachChart, CoachLink } from '@/types';

import { planForMonth } from '@/features/activity/logic';
import { greeting } from '@/features/home/logic';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';

import {
  Bubble,
  DailyCapCard,
  MonthCapCard,
  FreeUsedCard,
  PausedCard,
  InputBar,
  ProblemCard,
  CoachWelcome,
  TypingDots,
  type Typing,
} from './ChatParts';
import {
  answerNote,
  coachLimit,
  coachProblem,
  coachSubtitle,
  freeBackDate,
  freeBackText,
  mostOverCategory,
  pillText,
  problemText,
  suggestions,
  withPlan,
  type CoachProblem,
  isFirstWelcome,
  welcomeTexts,
} from './logic';
import { MeetCoach } from './MeetCoach';
import { SparkleMark } from './SparkleMark';
import { isAppQuestion, linkDraft } from './openCoach';
import { useCoachSummary } from './useCoachSummary';
import { t, useT } from '@/lib/i18n';

/**
 * Links into Coach: `q` carries a question, `thread` opens a past chat ('new' starts a new one).
 * `at` makes each link unique, so the same one can be used twice. A question is sent only when
 * this app asked for it (openCoach, the Activity chips); from any other link it only fills the
 * question box, so nothing is asked for the person without them tapping send.
 */
export type CoachParams = { q?: string; thread?: string; at?: string };

/** How long the first question waits for the consent to reach the server. */
const CONSENT_WAIT_MS = 8000;

/** Coach opened over another page (its floating "Ask Coach" button): closing goes back there. */
export function CoachSheetScreen() {
  return <CoachScreen inSheet />;
}

/** The Coach tab: Meet Coach the first time, then the chat. */
export function CoachScreen({ inSheet = false }: { inSheet?: boolean }) {
  const session = useHousehold();
  const [agreed, setAgreed] = useState(false);
  const consentSaved = useRef<Promise<void> | null>(null);
  // "Stop using Coach" takes the agreement back: show Meet Coach again.
  const consented = !!session?.profile.coachConsentAt;
  const [hadConsent, setHadConsent] = useState(consented);
  if (consented !== hadConsent) {
    setHadConsent(consented);
    if (!consented) setAgreed(false);
  }
  if (!session) return null;
  const uid = session.user.uid;

  // The profile only shows coachConsentAt once the server has set the time, so remember the tap.
  if (!session.profile.coachConsentAt && !agreed) {
    return (
      <MeetCoach
        inSheet={inSheet}
        onAgree={() => {
          consentSaved.current = saveCoachConsent(uid);
          setAgreed(true);
        }}
        onNotNow={() => {
          if (inSheet) {
            goBack('/');
            return;
          }
          // Drop a question carried from a chip, so it isn't sent later.
          router.setParams({ q: '' });
          router.navigate('/');
        }}
      />
    );
  }
  return (
    <CoachChat
      uid={uid}
      hid={session.household.id}
      firstName={session.profile.name.trim()}
      inSheet={inSheet}
      consentSaved={consentSaved}
      // The long hello only the first time, right after agreeing in Meet Coach (Josue's rule).
      welcome={{
        welcomedAt: session.profile.coachWelcomedAt ?? null,
        consentAt: session.profile.coachConsentAt,
        agreedNow: agreed,
      }}
    />
  );
}

/** The question on its way: shown at once, with typing dots, until it is saved in the chat. */
interface Echo {
  threadId: string | null;
  question: string;
  answer: string | null;
  chart?: CoachChart | null;
  link?: CoachLink | null;
  /** Messages the chat had when it was sent: the echo hides once both new ones are there. */
  before: number;
}

function CoachChat({
  uid,
  hid,
  firstName,
  inSheet,
  consentSaved,
  welcome,
}: {
  welcome: { welcomedAt: Date | null; consentAt: Date | null; agreedNow: boolean };
  inSheet: boolean;
  uid: string;
  hid: string;
  firstName: string;
  consentSaved: RefObject<Promise<void> | null>;
}) {
  useT();
  const params = useLocalSearchParams<CoachParams>();
  const today = useToday();
  const month = monthOfDateKey(today);
  const firstWelcome = isFirstWelcome(welcome, today);
  const summary = useCoachSummary(hid);
  const storedState = useCoachState(uid);
  // The plan comes from the live subscription, so a purchase opens Coach at once (the stored
  // counters only learn it at the next question).
  const access = useProAccess();
  const proNow = access ? hasProFeature(access, SUBSCRIPTIONS_LIVE) : storedState?.plan === 'pro';
  const coachState = storedState === undefined ? undefined : withPlan(storedState, proNow);
  const totals = useMonth(hid, month);
  const accounts = useAccounts(hid);
  const entries = useBalanceEntries(hid);
  const categories = useCategories(hid);
  const budgets = useBudgets(hid);
  const hasGoals = (useGoals(hid) ?? []).length > 0;

  const [threadId, setThreadId] = useState<string | null>(null);
  const messages = useCoachMessages(uid, threadId);
  const [draft, setDraft] = useState('');
  const [echo, setEcho] = useState<Echo | null>(null);
  const [problem, setProblem] = useState<{ kind: CoachProblem; question: string } | null>(null);
  const [sheet, setSheet] = useState(false);
  const [chatCount, setChatCount] = useState(0);
  const busy = echo !== null && echo.answer === null;
  const scroll = useRef<ScrollViewInstance>(null);
  // The title floats over the chat (frosted), so the chat leaves room for it at its start.
  const [headerHeight, setHeaderHeight] = useState(0);
  const insets = useSafeAreaInsets();
  // The newest answer types itself out (not past ones, and not with "Reduce motion" on). It is
  // matched by its words, so it keeps typing when the saved copy replaces the one on its way.
  const reduceMotion = useReducedMotion();
  const [fresh, setFresh] = useState<{ text: string; startedAt: number } | null>(null);
  const typing = useMemo<Typing | undefined>(
    () => (fresh ? { startedAt: fresh.startedAt, onDone: () => setFresh(null) } : undefined),
    [fresh],
  );
  const typingFor = (text: string) => (fresh && fresh.text === text ? typing : undefined);

  // The admin dashboard can put Coach to rest, or lower today's limit below 30.
  const coachSwitch = useAppConfig()?.coach;
  const paused = coachSwitch?.on === false;
  const dailyLimit = coachSwitch?.dailyLimit;
  const limit = coachLimit(coachState ?? null, today, COACH_LIMITS, dailyLimit);
  // Free questions used up this month: the plans stay on screen until the 1st (Josue's rule).
  const outOfFree = limit === 'paywall' && !paused;
  // No plan (the trial ended): Coach shows the plans instead, like the rest of MonthFin.
  const noPlan = !paused && !!access && !canWrite(access, SUBSCRIPTIONS_LIVE && storeReady());

  // The welcome plays (dots, typing, sliding in) only when the Coach tab button opens Coach
  // (Josue's rule): back from Past chats or a new chat shows it at once, without repeating it.
  const [playWelcome, setPlayWelcome] = useState(true);
  const [tabOpens, setTabOpens] = useState(0);
  const navigation = useNavigation();
  useEffect(
    () =>
      navigation.addListener('tabPress' as never, () => {
        if (navigation.isFocused()) return;
        setPlayWelcome(true);
        setTabOpens((n) => n + 1);
      }),
    [navigation],
  );
  // Leaving Coach (another tab, Past chats, any page) ends the chat on screen: coming back
  // always starts a new one (Josue's rule). Earlier chats are in Past chats. `visit` counts the
  // times Coach was left, so an answer that arrives after leaving doesn't reopen its chat.
  const focused = useIsFocused();
  const [wasFocused, setWasFocused] = useState(focused);
  const [visit, setVisit] = useState(0);
  if (focused !== wasFocused) {
    setWasFocused(focused);
    if (!focused) {
      setVisit(visit + 1);
      setThreadId(null);
      setEcho(null);
      setFresh(null);
      setProblem(null);
      setDraft('');
      setSheet(false);
      setPlayWelcome(false);
    }
  }
  const currentVisit = useRef(visit);
  useEffect(() => {
    currentVisit.current = visit;
  }, [visit]);

  /** Send a question to `chat` (the open chat by default; null starts a new one). */
  async function send(text: string, chat: string | null = threadId) {
    const question = text.trim();
    if (!question || busy || summary === undefined) return;
    if (limit === 'paywall' || noPlan) {
      setSheet(true);
      return;
    }
    if (limit === 'daily-cap' || limit === 'month-cap' || paused) return;
    const sentOn = currentVisit.current;
    const before = chat === threadId ? (messages?.length ?? 0) : 0;
    setThreadId(chat);
    setProblem(null);
    setDraft('');
    setEcho({ threadId: chat, question, answer: null, before });
    // Right after Meet Coach, let the consent reach the server first (askCoach checks it).
    if (consentSaved.current) {
      await Promise.race([
        consentSaved.current.catch(() => undefined),
        new Promise((resolve) => setTimeout(resolve, CONSENT_WAIT_MS)),
      ]);
    }
    try {
      const result = await askCoach({
        threadId: chat ?? undefined,
        question,
        summary,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      if (currentVisit.current !== sentOn) return; // left Coach meanwhile: it's in Past chats
      setEcho({
        threadId: result.threadId,
        question,
        answer: result.answer,
        chart: result.chart,
        link: result.link,
        before,
      });
      if (!reduceMotion) setFresh({ text: result.answer, startedAt: Date.now() });
      setThreadId(result.threadId);
    } catch (error) {
      if (currentVisit.current !== sentOn) return;
      const kind = coachProblem(error instanceof FunctionError ? error : null);
      setEcho(null);
      if (kind === 'paywall') setSheet(true);
      if (kind === 'deleted') {
        setThreadId(null);
        setDraft(question);
      }
      setProblem({ kind, question });
    }
  }

  // Links: open a past chat or start a new one (right away, while rendering), or handle a
  // question (in an effect, once the numbers are loaded). Each link is handled once.
  const linkKey = `${params.at ?? ''}|${params.thread ?? ''}|${params.q ?? ''}`;
  const linkChat = params.thread && params.thread !== 'new' ? params.thread : null;
  const [openedLink, setOpenedLink] = useState<string | null>(null);
  if (params.thread && !params.q && openedLink !== linkKey) {
    setOpenedLink(linkKey);
    setThreadId(linkChat);
    setEcho(null);
    setProblem(null);
  }
  // From outside the app: a new chat with the question typed in, not sent.
  const [draftedLink, setDraftedLink] = useState<string | null>(null);
  if (params.q && draftedLink !== linkKey && !isAppQuestion(params.at, params.q)) {
    setDraftedLink(linkKey);
    setThreadId(null);
    setEcho(null);
    setProblem(null);
    setDraft(linkDraft(params.q));
  }
  const sentLink = useRef<string | null>(null);
  useEffect(() => {
    if (!params.q || sentLink.current === linkKey || summary === undefined) return;
    if (!isAppQuestion(params.at, params.q)) return;
    sentLink.current = linkKey;
    // A question from a chip starts its own chat (or goes to the chat the link names).
    // Sending is the reaction to the link arriving (an outside event), not derived state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void send(params.q, linkChat);
    // send() reads the latest state; the link key is what matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkKey, summary]);

  if (totals === undefined || coachState === undefined) return <LoadingScreen />;

  // Once both new messages are in the chat, the saved ones replace the echo.
  const saved = messages ?? [];
  const showEcho =
    echo && echo.threadId === threadId && saved.length < echo.before + 2 ? echo : null;
  const empty = saved.length === 0 && !showEcho && !busy;
  const showPlans = empty && (outOfFree || noPlan);
  const lastCoach = showEcho?.answer
    ? null
    : [...saved].reverse().find((m) => m.role === 'coach')?.id;

  const totalsNow = totals ?? emptySummary();
  const debts = (accounts ?? []).filter(isDebtAccount);
  const pill = paused ? null : pillText(coachState, today, COACH_LIMITS, dailyLimit);
  const overCategory = mostOverCategory(
    categories ?? [],
    totalsNow.byCategory,
    planForMonth(budgets ?? [], month),
  );

  function newChat() {
    setPlayWelcome(false);
    setChatCount((n) => n + 1);
    setThreadId(null);
    setEcho(null);
    setProblem(null);
  }

  return (
    <Screen
      underTabBar={!inSheet}
      // The frosted title runs up under the status bar, so it blends with the phone's top.
      edges={inSheet ? ['bottom'] : []}
      scroll={false}
      contentStyle={styles.page}
      // The question box and send button (or the card in their place) float over the chat, which
      // scrolls under them (Josue's request).
      floatFooter
      // The question box rides just above the keyboard, like Messages.
      footerOverKeyboard
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        paused ? (
          <PausedCard />
        ) : noPlan ? (
          <FreeUsedCard
            title={t('coach.noPlanTitle')}
            body={t('coach.noPlanBody')}
            onPlans={showPlans ? undefined : () => setSheet(true)}
          />
        ) : outOfFree ? (
          <FreeUsedCard
            date={freeBackDate(today)}
            onPlans={showPlans ? undefined : () => setSheet(true)}
          />
        ) : limit === 'month-cap' ? (
          <MonthCapCard
            limit={coachProLimit()}
            date={freeBackDate(today, { limit: 0, period: 'month' })}
          />
        ) : limit === 'daily-cap' ? (
          <DailyCapCard limit={dailyLimit ?? COACH_DAILY_LIMIT} />
        ) : (
          <InputBar
            value={draft}
            onChange={setDraft}
            onSend={() => void send(draft)}
            disabled={busy || summary === undefined}
          />
        )
      }
    >
      <View style={styles.chatArea}>
        <View
          style={[styles.header, { paddingTop: insets.top + space.lg }]}
          onLayout={(e) => setHeaderHeight(e.nativeEvent.layout.height)}
        >
          <Frost />
          <SparkleMark />
          <View style={styles.titles}>
            <AppText variant="h1" accessibilityRole="header">
              {t('coach.title')}
            </AppText>
            <AppText variant="caption" color="inkMuted">
              {coachSubtitle(today)}
            </AppText>
            {pill ? (
              <View style={[styles.pill, coachState?.plan === 'pro' && styles.pillPro]}>
                <AppText
                  variant="small"
                  color={coachState?.plan === 'pro' ? 'evergreen' : 'amberInk'}
                >
                  {pill}
                </AppText>
              </View>
            ) : null}
          </View>
          {inSheet ? (
            <IconButton
              bordered
              accessibilityLabel={t('coach.close')}
              onPress={() => goBack('/')}
              icon={<X size={sizes.iconSmall} color={colors.ink} strokeWidth={sizes.iconStroke} />}
            />
          ) : (
            <>
              <IconButton
                bordered
                accessibilityLabel={t('coach.pastChats')}
                onPress={() => router.push('/coach/history')}
                icon={
                  <History
                    size={sizes.iconSmall}
                    color={colors.ink}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
              <IconButton
                bordered
                accessibilityLabel={t('coach.newChat')}
                onPress={newChat}
                icon={
                  <SquarePen
                    size={sizes.iconSmall}
                    color={colors.ink}
                    strokeWidth={sizes.iconStroke}
                  />
                }
              />
            </>
          )}
        </View>

        <ScrollView
          ref={scroll}
          style={styles.list}
          contentContainerStyle={[
            styles.listContent,
            { paddingTop: headerHeight + space.md },
            empty && !showPlans && styles.listEmpty,
          ]}
          keyboardShouldPersistTaps="handled"
          // Any scroll closes the keyboard (Josue's rule), not only a drag down into it.
          keyboardDismissMode="on-drag"
          onContentSizeChange={() => {
            if (!showPlans) scroll.current?.scrollToEnd({ animated: true });
          }}
        >
          {showPlans ? (
            noPlan ? (
              <ProPlans reason={{ kind: 'locked' }} />
            ) : (
              <ProPlans reason={{ kind: 'coach', month }} note={freeBackText(today)} />
            )
          ) : empty ? (
            <>
              <CoachWelcome
                // A new key each time Coach is left, opened from its tab or a new chat starts; it plays
                // only after the tab button (`playWelcome`), otherwise it shows at once.
                key={`${visit}:${chatCount}:${tabOpens}`}
                greetings={welcomeTexts(firstWelcome, greeting(new Date().getHours()), firstName)}
                onShown={firstWelcome ? () => markCoachWelcomed(uid) : undefined}
                animate={!reduceMotion && playWelcome}
                snapshot={{
                  monthName: formatMonth(month, 'MMMM'),
                  leftCents: moneyAvailable(totalsNow),
                  spentCents: spending(totalsNow),
                  debtCents: debts.length ? totalDebt(accounts ?? [], entries ?? []) : null,
                }}
                title={t('coach.tryAsking')}
                // Two questions, so the welcome stays short (Josue's choice).
                questions={suggestions(overCategory, debts.length > 0, hasGoals)}
                disabled={busy || summary === undefined}
                onAsk={(question) => void send(question)}
              />
            </>
          ) : null}

          {saved.map((message) => (
            <Bubble
              key={message.id}
              role={message.role}
              text={message.text}
              chart={message.chart}
              link={message.link}
              note={message.id === lastCoach ? answerNote(month) : undefined}
              typing={message.id === lastCoach ? typingFor(message.text) : undefined}
            />
          ))}
          {showEcho ? (
            <>
              <Bubble role="user" text={showEcho.question} />
              {showEcho.answer ? (
                <Bubble
                  role="coach"
                  text={showEcho.answer}
                  chart={showEcho.chart}
                  link={showEcho.link}
                  note={answerNote(month)}
                  typing={typingFor(showEcho.answer)}
                />
              ) : (
                <TypingDots />
              )}
            </>
          ) : null}
          {problem &&
          problem.kind !== 'paywall' &&
          problem.kind !== 'month-cap' &&
          problem.kind !== 'daily-cap' ? (
            <ProblemCard
              text={problemText(problem.kind)}
              onRetry={problem.kind === 'deleted' ? undefined : () => void send(problem.question)}
            />
          ) : null}
          <FooterSpacer />
        </ScrollView>
      </View>

      <ProSheet
        visible={sheet}
        reason={noPlan ? { kind: 'locked' } : { kind: 'coach', month }}
        onClose={() => setSheet(false)}
      />
    </Screen>
  );
}

/** Room at the end of the chat for the card floating over it (only while one floats). */
function FooterSpacer() {
  const room = useFooterRoom();
  return room ? <View style={{ height: room }} /> : null;
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0 },
  // A thin line under the title, so the chat doesn't scroll right up against it.
  chatArea: { flex: 1 },
  // The title floats over the chat on a frosted layer: what scrolls under it shows but can't be
  // read (Josue's request). A thin line under it, so the edge stays clear.
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: screenPadding,
    paddingBottom: space.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  titles: { flex: 1, gap: 2 },
  pill: {
    alignSelf: 'flex-start',
    marginTop: space.xs,
    backgroundColor: colors.amberWash,
    borderRadius: radius.pill,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  pillPro: { backgroundColor: colors.mintWash },
  list: { flex: 1 },
  listContent: { paddingHorizontal: screenPadding, paddingVertical: space.md, gap: space.md },
  listEmpty: { flexGrow: 1, justifyContent: 'flex-end' },
});
