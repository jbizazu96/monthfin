import {
  ArrowUp,
  BookOpen,
  CircleHelp,
  ExternalLink,
  FileText,
  MessageCircle,
  ChevronRight,
  Moon,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';
import Reanimated, { FadeInDown, FadeInLeft } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { AppText, Button } from '@/components';
import { CountUpMoney } from '@/features/home/CountUpMoney';
import { HeroGradient } from '@/features/home/HeroGradient';
import { COACH_QUESTION_MAX_CHARS, coachFreeRule, pickOne, pickQuestions } from '@/lib/coach';
import { chartColors, colors, radius, sizes, space, type } from '@/theme';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { openPage } from '@/lib/links';
import type { Cents, CoachChart, CoachLink } from '@/types';

import {
  canSend,
  chartColumns,
  donutPath,
  linkTarget,
  pieSlices,
  typedText,
  typingStep,
} from './logic';
import { currentLanguage, t } from '@/lib/i18n';

/** The small green tile with sparkles (Meet Coach, Coach Pro sheet). */
export function CoachMark() {
  return (
    <View style={styles.mark}>
      <Sparkles size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

/** A new answer typing itself out: when it started, and what to do once it's all shown. */
export interface Typing {
  startedAt: number;
  onDone: () => void;
}

/**
 * The part of `text` typed so far, from `startedAt` (a time, so it carries on where it was if
 * the bubble is drawn again). Calls `onDone` when everything is shown.
 */
function useTyped(text: string, typing: Typing | undefined): string {
  const [now, setNow] = useState(() => Date.now());
  const step = typingStep(text.split(/\s+/).length);
  const result = typing ? typedText(text, now - typing.startedAt) : { shown: text, done: true };
  useEffect(() => {
    if (!typing) return;
    if (result.done) {
      typing.onDone();
      return;
    }
    const timer = setTimeout(() => setNow(Date.now()), step);
    return () => clearTimeout(timer);
  }, [typing, result.done, now, step]);
  return result.shown;
}

/**
 * One message: the person's question on the right (green), Coach's answer on the left. A new
 * answer can type itself out (`typing`): tapping it shows the rest, screen readers get it all
 * at once, and its chart, link and note show when the typing is done.
 */
export function Bubble({
  role,
  text,
  note,
  chart,
  link,
  typing,
}: {
  role: 'user' | 'coach';
  text: string;
  note?: string;
  chart?: CoachChart | null;
  link?: CoachLink | null;
  typing?: Typing;
}) {
  const mine = role === 'user';
  const shown = useTyped(text, typing);
  const body = (
    <View style={[styles.bubbleWrap, mine ? styles.mineWrap : styles.coachWrap]}>
      <Pressable
        style={[styles.bubble, mine ? styles.mine : styles.coach]}
        accessible
        accessibilityLabel={t(mine ? 'coach.you' : 'coach.coachSays', { text })}
        accessibilityHint={typing ? t('coach.showWhole') : undefined}
        disabled={!typing}
        onPress={typing?.onDone}
      >
        <AppText color={mine ? 'white' : 'ink'} selectable={!typing}>
          {shown}
        </AppText>
      </Pressable>
      {typing ? null : (
        <>
          {chart && !mine ? <ChartCard chart={chart} /> : null}
          {link && !mine ? <LinkCard link={link} /> : null}
          {note ? (
            <AppText variant="small" color="inkMuted" style={styles.note}>
              {note}
            </AppText>
          ) : null}
        </>
      )}
    </View>
  );
  if (mine) return body;
  // Coach's answers start with its small round mark, like a person's picture in a chat.
  return (
    <View style={styles.coachRow}>
      <CoachAvatar />
      {body}
    </View>
  );
}

/** Coach's small round mark beside its messages (harvest sparkles on green). Decorative. */
export function CoachAvatar() {
  return (
    <View style={styles.avatar} importantForAccessibility="no-hide-descendants">
      <Sparkles size={14} color={colors.harvest} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

const linkIcons = { guide: BookOpen, help: CircleHelp, privacy: ShieldCheck, terms: FileText };

/**
 * A MonthFin page Coach suggests reading (a guide, Help, Privacy or Terms), opened in the
 * in-app browser. Guides keep their English name; in French the card says the page is in
 * English and the browser can translate it.
 */
export function LinkCard({ link }: { link: CoachLink }) {
  const lang = currentLanguage();
  const target = linkTarget(link, lang);
  if (!target) return null;
  const Icon = linkIcons[link.kind];
  const title =
    link.kind === 'guide'
      ? link.title
      : t(
          link.kind === 'help'
            ? 'coach.linkHelp'
            : link.kind === 'privacy'
              ? 'coach.linkPrivacy'
              : 'coach.linkTerms',
        );
  const heading = t(link.kind === 'guide' ? 'coach.linkGuide' : 'coach.linkMore');
  return (
    <Pressable
      style={({ pressed }) => [styles.link, pressed && styles.linkPressed]}
      accessibilityRole="link"
      accessibilityLabel={`${heading}: ${title}`}
      accessibilityHint={target.englishOnly ? t('coach.linkEnglish') : t('coach.linkHint')}
      onPress={() => openPage(target.url)}
    >
      <View style={styles.linkIcon}>
        <Icon size={sizes.iconSmall} color={colors.evergreen} strokeWidth={sizes.iconStroke} />
      </View>
      <View style={styles.linkText}>
        <AppText variant="small" color="evergreen">
          {heading}
        </AppText>
        <AppText variant="bodyStrong">{title}</AppText>
        {target.englishOnly ? (
          <AppText variant="small" color="inkMuted">
            {t('coach.linkEnglish')}
          </AppText>
        ) : null}
      </View>
      <ExternalLink size={sizes.iconSmall} color={colors.inkMuted} strokeWidth={sizes.iconStroke} />
    </Pressable>
  );
}

const barColor = { evergreen: colors.evergreen, harvest: colors.harvest, over: colors.overBar };

/** A bar chart Coach drew with an answer: one row per bar, with the plan as a mark. */
export function ChartCard({ chart }: { chart: CoachChart }) {
  return chart.kind === 'pie' ? <PieCard chart={chart} /> : <BarCard chart={chart} />;
}

/** Slice colors: the chart hues (each clearly different), in a fixed order. */
const sliceColors = Object.entries(chartColors)
  .filter(([key]) => key !== 'other')
  .map(([, color]) => color);
const PIE_SIZE = 168;
const PIE_THICKNESS = 34;

/** A donut Coach drew (only when the person asked for a pie), with a legend under it. */
function PieCard({ chart }: { chart: CoachChart }) {
  const slices = pieSlices(chart);
  return (
    <View style={styles.chart}>
      <AppText variant="h2" accessibilityRole="header">
        {chart.title}
      </AppText>
      <View
        style={styles.pie}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      >
        <Svg width={PIE_SIZE} height={PIE_SIZE}>
          {slices.map((slice, index) => (
            <Path
              key={index}
              d={donutPath(slice.start, slice.end, PIE_SIZE, PIE_THICKNESS)}
              fill={sliceColors[index % sliceColors.length]}
              stroke={colors.card}
              strokeWidth={2}
            />
          ))}
        </Svg>
      </View>
      {slices.map((slice, index) => (
        <View key={index} style={styles.legendRow} accessible accessibilityLabel={slice.spoken}>
          <View
            style={[styles.swatch, { backgroundColor: sliceColors[index % sliceColors.length] }]}
          />
          <AppText variant="label" style={styles.chartName}>
            {slice.label}
          </AppText>
          <AppText variant="label" style={styles.chartAmount}>
            {slice.amountText}
          </AppText>
          <AppText variant="label" color="inkMuted" style={styles.percent}>
            {slice.percentText}
          </AppText>
        </View>
      ))}
    </View>
  );
}

const COLUMNS_HEIGHT = 140;

/** Coach's bar chart, drawn like Activity's "Income vs spending" card. */
function BarCard({ chart }: { chart: CoachChart }) {
  const large = useLargeText();
  const columns = chartColumns(chart);
  const withPlans = chart.bars.some((b) => b.planCents !== null);
  const anyOver = withPlans && columns.some((c) => c.tone === 'over');
  return (
    <View style={styles.chart}>
      <View style={styles.chartHeader}>
        <AppText variant="h2" accessibilityRole="header" style={styles.fullWidth}>
          {chart.title}
        </AppText>
        {withPlans ? (
          <>
            <Legend color={colors.evergreen} label={t('coach.plan')} />
            <Legend color={colors.harvest} label={t('coach.spent')} />
            {anyOver ? <Legend color={colors.overBar} label={t('coach.over')} /> : null}
          </>
        ) : null}
      </View>
      <View style={styles.columns}>
        {columns.map((column, index) => (
          <View key={index} style={styles.column} accessible accessibilityLabel={column.spoken}>
            <AppText
              variant="small"
              color={column.tone === 'over' ? 'overInk' : 'inkMuted'}
              style={styles.barValue}
              numberOfLines={1}
              maxFontSizeMultiplier={1}
            >
              {column.shortText}
            </AppText>
            <View style={styles.columnBars}>
              {column.planHeight !== null ? (
                <View
                  style={[
                    styles.bar,
                    { height: barHeight(column.planHeight), backgroundColor: colors.evergreen },
                  ]}
                />
              ) : null}
              <View
                style={[
                  styles.bar,
                  { height: barHeight(column.height), backgroundColor: barColor[column.tone] },
                ]}
              />
            </View>
            <AppText
              variant="small"
              color="inkMuted"
              align="center"
              numberOfLines={2}
              maxFontSizeMultiplier={1}
            >
              {column.label}
            </AppText>
          </View>
        ))}
      </View>
      {/* Narrow columns can't hold large text, so (like Activity's chart) their words stay
          small; with large text the full numbers follow as a list, at the phone's size. */}
      {large
        ? columns.map((column, index) => (
            <View
              key={index}
              style={styles.largeRow}
              importantForAccessibility="no-hide-descendants"
            >
              <AppText variant="label">{column.label}</AppText>
              <AppText
                variant="label"
                color={column.tone === 'over' ? 'overInk' : 'inkMuted'}
                style={styles.chartAmount}
              >
                {column.detail}
              </AppText>
            </View>
          ))
        : null}
    </View>
  );
}

/** A bar's height in points; anything above zero shows at least a sliver. */
const barHeight = (share: number) => (share > 0 ? Math.max(3, share * COLUMNS_HEIGHT) : 0);

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legend} importantForAccessibility="no-hide-descendants">
      <View style={[styles.legendSwatch, { backgroundColor: color }]} />
      <AppText variant="caption" color="inkMuted">
        {label}
      </AppText>
    </View>
  );
}

/** Three dots that pulse while Coach writes. */
export function TypingDots() {
  const [dots] = useState(() => [0, 1, 2].map(() => new Animated.Value(0.3)));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.stagger(
        160,
        dots.map((dot) =>
          Animated.sequence([
            Animated.timing(dot, { toValue: 1, duration: 300, useNativeDriver: true }),
            Animated.timing(dot, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          ]),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [dots]);
  return (
    <View style={styles.coachRow}>
      <CoachAvatar />
      <View
        style={[styles.bubble, styles.coach, styles.dots]}
        accessible
        accessibilityLabel={t('coach.writing')}
        accessibilityLiveRegion="polite"
      >
        {dots.map((opacity, i) => (
          <Animated.View key={i} style={[styles.dot, { opacity }]} />
        ))}
      </View>
    </View>
  );
}

/** How long Coach "writes" before its greeting starts typing, and the gap between the parts after it. */
const WELCOME_DOTS_MS = 700;
const WELCOME_STAGGER_MS = 220;

/** Suggested questions under the welcome (Josue's choice: two, so it stays short). */
const WELCOME_QUESTIONS = 2;

/**
 * A new chat: Coach says hello (typing dots, then the greeting typing itself out), then the
 * month's snapshot and the suggested questions slide in one after another. With `animate` off
 * (Reduce motion) everything shows at once. Nothing here is sent or saved.
 */
export function CoachWelcome({
  greetings,
  onShown,
  animate,
  snapshot,
  title,
  questions,
  disabled,
  onAsk,
}: {
  /** One is picked at random (the welcome back messages); the first welcome has one. */
  greetings: string[];
  /** Called once when it first shows (the long first welcome marks itself seen). */
  onShown?: () => void;
  animate: boolean;
  snapshot: SnapshotProps;
  title: string;
  questions: string[];
  disabled: boolean;
  onAsk: (question: string) => void;
}) {
  // Picked once per welcome (a new chat or visit mounts a new one), so they change each time
  // but never while it shows (Josue's rule).
  const [greeting] = useState(() => pickOne(greetings) ?? '');
  const [shown] = useState(() => pickQuestions(questions, WELCOME_QUESTIONS));
  const [phase, setPhase] = useState<'dots' | 'typing' | 'done'>(animate ? 'dots' : 'done');
  const [onFirstShow] = useState(() => onShown);
  useEffect(() => onFirstShow?.(), [onFirstShow]);
  const [startedAt, setStartedAt] = useState(0);
  useEffect(() => {
    if (phase !== 'dots') return;
    const timer = setTimeout(() => {
      setStartedAt(Date.now());
      setPhase('typing');
    }, WELCOME_DOTS_MS);
    return () => clearTimeout(timer);
  }, [phase]);
  const typing = useMemo<Typing | undefined>(
    () => (phase === 'typing' ? { startedAt, onDone: () => setPhase('done') } : undefined),
    [phase, startedAt],
  );
  // After the hello: the card rises in with a little bounce, then each question slides in from
  // Coach's side, one after another, as if Coach were adding them.
  const enter = (place: number) =>
    animate
      ? FadeInDown.springify()
          .damping(14)
          .delay(place * WELCOME_STAGGER_MS)
      : undefined;
  const slideIn = (place: number) =>
    animate ? FadeInLeft.duration(420).delay(place * WELCOME_STAGGER_MS) : undefined;

  return (
    <>
      {phase === 'dots' ? <TypingDots /> : <Bubble role="coach" text={greeting} typing={typing} />}
      {phase === 'done' ? (
        <>
          <Reanimated.View entering={enter(0)}>
            <SnapshotCard {...snapshot} />
          </Reanimated.View>
          <Reanimated.View entering={enter(1)} style={styles.tryTitle}>
            <Sparkles
              size={sizes.iconSmall}
              color={colors.amberInk}
              strokeWidth={sizes.iconStroke}
            />
            <AppText variant="h2">{title}</AppText>
          </Reanimated.View>
          {shown.map((question, i) => (
            <Reanimated.View key={question} entering={slideIn(i + 2)}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={question}
                disabled={disabled}
                onPress={() => onAsk(question)}
                style={({ pressed }) => [styles.suggestion, pressed && styles.suggestionPressed]}
              >
                <View style={styles.suggestionIcon} importantForAccessibility="no-hide-descendants">
                  <MessageCircle
                    size={sizes.iconSmall}
                    color={colors.evergreen}
                    strokeWidth={sizes.iconStroke}
                  />
                </View>
                <AppText variant="bodyStrong" style={styles.suggestionText}>
                  {question}
                </AppText>
                <ChevronRight
                  size={sizes.iconSmall}
                  color={colors.inkMuted}
                  strokeWidth={sizes.iconStroke}
                />
              </Pressable>
            </Reanimated.View>
          ))}
        </>
      ) : null}
    </>
  );
}

interface SnapshotProps {
  monthName: string;
  leftCents: Cents;
  spentCents: Cents;
  debtCents: Cents | null;
}

/** "December so far": money left, spent and debt left, on an empty chat. */
export function SnapshotCard({ monthName, leftCents, spentCents, debtCents }: SnapshotProps) {
  return (
    <View style={styles.snapshot}>
      <HeroGradient />
      <AppText variant="caption" color="onGreenMuted">
        {t('coach.soFar', { month: monthName })}
      </AppText>
      <View style={styles.stats}>
        <Stat label={t('coach.moneyLeft')} cents={leftCents} below={leftCents < 0} />
        <Stat label={t('coach.spent')} cents={spentCents} />
        {debtCents !== null ? <Stat label={t('coach.debtLeft')} cents={debtCents} /> : null}
      </View>
    </View>
  );
}

function Stat({ label, cents, below }: { label: string; cents: Cents; below?: boolean }) {
  return (
    <View style={styles.stat}>
      <AppText variant="small" color="onGreenMuted">
        {label}
      </AppText>
      <CountUpMoney cents={cents} color={below ? 'overRed' : 'white'} />
    </View>
  );
}

/** Pro's 30 a day used up: replaces the input until midnight. */
export function DailyCapCard({ limit }: { limit: number }) {
  return (
    <View style={styles.cap} accessibilityLiveRegion="polite">
      <Moon size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      <View style={styles.capText}>
        <AppText variant="bodyStrong">{t('coach.capTitle', { count: limit })}</AppText>
        <AppText variant="caption" color="inkMuted">
          {t('coach.capBody')}
        </AppText>
      </View>
    </View>
  );
}

/** MonthFin Pro's questions for the month used: replaces the input until the 1st. */
export function MonthCapCard({ limit, date }: { limit: number; date: string }) {
  return (
    <View style={styles.cap} accessibilityLiveRegion="polite">
      <Moon size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      <View style={styles.capText}>
        <AppText variant="bodyStrong">{t('coach.monthCapTitle', { count: limit })}</AppText>
        <AppText variant="caption" color="inkMuted">
          {t('coach.monthCapBody', { date })}
        </AppText>
      </View>
    </View>
  );
}

/**
 * The month's free questions are used: shown instead of the question box until the 1st of next
 * month. The plans are on the page above it; in a past chat, "See plans" opens them.
 */
export function FreeUsedCard({
  date,
  onPlans,
  title,
  body,
}: {
  date?: string;
  onPlans?: () => void;
  /** Its own words (no plan at all) instead of "no questions left". */
  title?: string;
  body?: string;
}) {
  // It floats over the page (Screen floatFooter): see-through amber, so the plans show under it.
  return (
    <View style={[styles.cap, styles.capGlass]} accessibilityLiveRegion="polite">
      <Moon size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      <View style={styles.capText}>
        <AppText variant="bodyStrong">
          {title ??
            t(
              coachFreeRule().period === 'day' ? 'coach.freeUsedTitleToday' : 'coach.freeUsedTitle',
            )}
        </AppText>
        <AppText variant="caption" color="inkMuted">
          {body ?? t('coach.freeUsedBody', { date: date ?? '' })}
        </AppText>
        {onPlans ? (
          <Button
            variant="text"
            label={t('coach.seePlans')}
            onPress={onPlans}
            style={styles.retry}
          />
        ) : null}
      </View>
    </View>
  );
}

/** Coach put to rest on the admin dashboard: shown instead of the question box. */
export function PausedCard() {
  return (
    <View style={styles.cap} accessibilityLiveRegion="polite">
      <Moon size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      <View style={styles.capText}>
        <AppText variant="bodyStrong">{t('coach.pausedTitle')}</AppText>
        <AppText variant="caption" color="inkMuted">
          {t('coach.pausedBody')}
        </AppText>
      </View>
    </View>
  );
}

/** Offline, or Coach couldn't answer: the words and a way to try again. */
export function ProblemCard({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <View style={styles.problem} accessibilityLiveRegion="polite">
      <AppText color="amberInk">{text}</AppText>
      {onRetry ? (
        <Button variant="text" label={t('coach.tryAgain')} onPress={onRetry} style={styles.retry} />
      ) : null}
    </View>
  );
}

/** The question box with its send button, and the "general guidance" line under it. */
export function InputBar({
  value,
  onChange,
  onSend,
  disabled,
}: {
  value: string;
  onChange: (text: string) => void;
  onSend: () => void;
  disabled: boolean;
}) {
  const ready = !disabled && canSend(value);
  const nearLimit = value.length > COACH_QUESTION_MAX_CHARS - 100;
  return (
    <View style={styles.inputArea}>
      <View style={styles.inputRow}>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={t('coach.ask')}
          placeholderTextColor={colors.placeholder}
          maxLength={COACH_QUESTION_MAX_CHARS}
          multiline
          accessibilityLabel={t('coach.ask')}
          style={[styles.input, styles.floating]}
          maxFontSizeMultiplier={2}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('coach.send')}
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={onSend}
          style={({ pressed }) => [
            styles.send,
            styles.floating,
            !ready && styles.sendOff,
            pressed && styles.pressed,
          ]}
        >
          <ArrowUp size={sizes.icon} color={colors.white} strokeWidth={sizes.iconStroke} />
        </Pressable>
      </View>
      {/* The line floats over the chat too: on a small frosted pill, so it stays readable. */}
      <View style={styles.guidance}>
        <AppText variant="small" color="inkMuted" align="center">
          {nearLimit
            ? t('coach.characters', { count: value.length, max: COACH_QUESTION_MAX_CHARS })
            : t('coach.guidance')}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubbleWrap: { maxWidth: '85%', gap: space.xs },
  coachRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.sm },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mineWrap: { alignSelf: 'flex-end' },
  coachWrap: { alignSelf: 'flex-start' },
  bubble: { borderRadius: radius.lg, paddingHorizontal: space.md, paddingVertical: space.sm + 2 },
  mine: { backgroundColor: colors.evergreen, borderBottomRightRadius: space.xs },
  coach: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: space.xs,
  },
  note: { paddingHorizontal: space.xs },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.evergreen,
    backgroundColor: colors.mintWash,
  },
  linkPressed: { opacity: 0.8 },
  linkIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  linkText: { flex: 1, gap: 2 },
  chart: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space.md,
    gap: space.md,
    minWidth: '100%',
  },
  chartName: { flexShrink: 1, flexGrow: 1 },
  chartAmount: { fontFamily: type.display.fontFamily, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  chartHeader: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.md },
  fullWidth: { width: '100%' },
  columns: { flexDirection: 'row', alignItems: 'flex-end', gap: space.xs },
  column: { flex: 1, alignItems: 'center', gap: space.xs },
  columnBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 3,
    alignSelf: 'stretch',
  },
  barValue: { fontFamily: type.display.fontFamily, fontVariant: ['tabular-nums'] },
  bar: { flex: 1, maxWidth: 18, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  pie: { alignItems: 'center', paddingVertical: space.xs },
  largeRow: { gap: 2 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  swatch: { width: 12, height: 12, borderRadius: 3 },
  percent: { minWidth: 40, textAlign: 'right', fontVariant: ['tabular-nums'] },
  dots: { flexDirection: 'row', gap: space.xs, alignSelf: 'flex-start', paddingVertical: space.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.evergreen },
  snapshot: {
    backgroundColor: colors.evergreen,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.sm,
    overflow: 'hidden',
  },
  tryTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.xs },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  suggestion: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.sm + 2,
    minHeight: sizes.touchTarget,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  suggestionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.mintWash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionText: { flex: 1 },
  suggestionPressed: { opacity: 0.7 },
  stat: { gap: 2 },
  cap: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.amberWash,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  capGlass: { backgroundColor: colors.amberGlass, borderWidth: 1, borderColor: colors.glassEdge },
  capText: { flex: 1, gap: space.xs },
  problem: { backgroundColor: colors.amberWash, borderRadius: radius.lg, padding: space.md },
  retry: { alignSelf: 'flex-start', paddingHorizontal: space.lg },
  inputArea: { gap: space.xs },
  // The question box and send button float over the chat (Josue's request): a soft shadow lifts
  // them off what scrolls under.
  floating: {
    shadowColor: colors.black,
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  guidance: {
    alignSelf: 'center',
    backgroundColor: colors.linenFrost,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: 2,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  input: {
    ...type.body,
    flex: 1,
    color: colors.ink,
    minHeight: sizes.touchTarget + 4,
    maxHeight: 140,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.xxl,
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  send: {
    width: sizes.touchTarget + 4,
    height: sizes.touchTarget + 4,
    borderRadius: (sizes.touchTarget + 4) / 2,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Solid, not see-through, so the chat doesn't show through it.
  sendOff: { backgroundColor: colors.onGreenMuted },
  pressed: { opacity: 0.85 },
});
