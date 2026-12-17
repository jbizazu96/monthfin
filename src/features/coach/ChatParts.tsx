import { ArrowUp, Moon, Sparkles } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText, Button, Money } from '@/components';
import { COACH_QUESTION_MAX_CHARS } from '@/lib/coach';
import { colors, radius, sizes, space, type } from '@/theme';
import type { Cents } from '@/types';

import { canSend } from './logic';

/** The small green tile with sparkles (Meet Coach, Coach Pro sheet). */
export function CoachMark() {
  return (
    <View style={styles.mark}>
      <Sparkles size={sizes.iconSmall} color={colors.harvest} strokeWidth={sizes.iconStroke} />
    </View>
  );
}

/** One message: the person's question on the right (green), Coach's answer on the left. */
export function Bubble({
  role,
  text,
  note,
}: {
  role: 'user' | 'coach';
  text: string;
  note?: string;
}) {
  const mine = role === 'user';
  return (
    <View style={[styles.bubbleWrap, mine ? styles.mineWrap : styles.coachWrap]}>
      <View
        style={[styles.bubble, mine ? styles.mine : styles.coach]}
        accessible
        accessibilityLabel={`${mine ? 'You' : 'Coach'}: ${text}`}
      >
        <AppText color={mine ? 'white' : 'ink'} selectable>
          {text}
        </AppText>
      </View>
      {note ? (
        <AppText variant="small" color="inkMuted" style={styles.note}>
          {note}
        </AppText>
      ) : null}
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
    <View
      style={[styles.bubble, styles.coach, styles.dots]}
      accessible
      accessibilityLabel="Coach is writing"
      accessibilityLiveRegion="polite"
    >
      {dots.map((opacity, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity }]} />
      ))}
    </View>
  );
}

/** "December so far": money left, spent and debt left, on an empty chat. */
export function SnapshotCard({
  monthName,
  leftCents,
  spentCents,
  debtCents,
}: {
  monthName: string;
  leftCents: Cents;
  spentCents: Cents;
  debtCents: Cents | null;
}) {
  return (
    <View style={styles.snapshot}>
      <AppText variant="caption" color="onGreenMuted">
        {monthName} so far
      </AppText>
      <View style={styles.stats}>
        <Stat label="Money left" cents={leftCents} below={leftCents < 0} />
        <Stat label="Spent" cents={spentCents} />
        {debtCents !== null ? <Stat label="Debt left" cents={debtCents} /> : null}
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
      <Money cents={cents} color={below ? 'overRed' : 'white'} />
    </View>
  );
}

/** Pro's 30 a day used up: replaces the input until midnight. */
export function DailyCapCard() {
  return (
    <View style={styles.cap} accessibilityLiveRegion="polite">
      <Moon size={sizes.iconSmall} color={colors.amberInk} strokeWidth={sizes.iconStroke} />
      <View style={styles.capText}>
        <AppText variant="bodyStrong">That’s 30 questions for today</AppText>
        <AppText variant="caption" color="inkMuted">
          Coach is back at midnight. Your chats are saved, and the rest of MonthFin works as usual.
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
        <Button variant="text" label="Try again" onPress={onRetry} style={styles.retry} />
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
          placeholder="Ask about your money"
          placeholderTextColor={colors.placeholder}
          maxLength={COACH_QUESTION_MAX_CHARS}
          multiline
          accessibilityLabel="Ask about your money"
          style={styles.input}
          maxFontSizeMultiplier={2}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          onPress={onSend}
          style={({ pressed }) => [
            styles.send,
            !ready && styles.sendOff,
            pressed && styles.pressed,
          ]}
        >
          <ArrowUp size={sizes.icon} color={colors.white} strokeWidth={sizes.iconStroke} />
        </Pressable>
      </View>
      <AppText variant="small" color="inkMuted" align="center">
        {nearLimit
          ? `${value.length} of ${COACH_QUESTION_MAX_CHARS} characters`
          : 'Coach gives general guidance, not financial advice.'}
      </AppText>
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
  dots: { flexDirection: 'row', gap: space.xs, alignSelf: 'flex-start', paddingVertical: space.md },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.inkMuted },
  snapshot: {
    backgroundColor: colors.evergreen,
    borderRadius: radius.xl,
    padding: space.lg,
    gap: space.sm,
  },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg },
  stat: { gap: 2 },
  cap: {
    flexDirection: 'row',
    gap: space.md,
    backgroundColor: colors.amberWash,
    borderRadius: radius.lg,
    padding: space.lg,
  },
  capText: { flex: 1, gap: space.xs },
  problem: { backgroundColor: colors.amberWash, borderRadius: radius.lg, padding: space.md },
  retry: { alignSelf: 'flex-start', paddingHorizontal: 0 },
  inputArea: { gap: space.xs },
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
    borderRadius: radius.lg,
    paddingHorizontal: space.md,
    paddingTop: space.md,
    paddingBottom: space.md,
  },
  send: {
    width: sizes.touchTarget + 4,
    height: sizes.touchTarget + 4,
    borderRadius: radius.md,
    backgroundColor: colors.evergreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.45 },
  pressed: { opacity: 0.85 },
});
