import {
  Bug,
  Lightbulb,
  MessageCircle,
  MessageSquareHeart,
  Send,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import {
  AppText,
  Button,
  Card,
  MissingBox,
  NavHeader,
  Screen,
  StepTitle,
  TextField,
} from '@/components';
import { HeroGradient } from '@/features/home/HeroGradient';
import { Rise } from '@/features/home/Rise';
import { WashBackdrop } from '@/features/purchase/WashBackdrop';
import { currentDevice } from '@/lib/device/current';
import { sendFeedback, type FeedbackKind } from '@/lib/firebase';
import { tapHaptic } from '@/lib/haptics';
import { useLargeText } from '@/lib/hooks/useLargeText';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { t, useLanguage, useT } from '@/lib/i18n';
import { goBack } from '@/lib/navigation';
import { useSession } from '@/lib/session';
import { showToast } from '@/lib/toast';
import { categoryColors, colors, radius, sizes, space } from '@/theme';

import { FEEDBACK_MAX, feedbackProblem } from './logic';

type Tint = keyof typeof categoryColors;

const KINDS: { kind: FeedbackKind; label: () => string; Icon: LucideIcon; tint: Tint }[] = [
  { kind: 'problem', label: () => t('feedback.problem'), Icon: Bug, tint: 'clay' },
  { kind: 'idea', label: () => t('feedback.idea'), Icon: Lightbulb, tint: 'amber' },
  { kind: 'other', label: () => t('feedback.other'), Icon: MessageCircle, tint: 'blue' },
];

/**
 * Profile -> Help -> Send feedback: a message to the MonthFin team's inbox (admin dashboard),
 * with the app version and phone. Nothing is picked for the person; both parts are needed.
 */
export function FeedbackScreen() {
  useT();
  const { user } = useSession();
  const language = useLanguage();
  const large = useLargeText();
  const [kind, setKind] = useState<FeedbackKind | null>(null);
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<'kind' | 'text' | null>(null);

  const dirty = kind !== null || text.trim().length > 0;

  function send(): boolean {
    const missing = feedbackProblem(kind, text);
    if (missing || !kind || !user) {
      setProblem(missing);
      return false;
    }
    sendFeedback(user.uid, { kind, text: text.trim(), language, device: currentDevice() });
    showToast(t('feedback.sentTitle'), t('feedback.sentBody'));
    return true;
  }

  const allowLeaving = useUnsavedChanges(dirty, send, {
    title: t('feedback.askTitle'),
    message: t('feedback.askBody'),
  });

  function sendAndLeave() {
    if (!send()) return;
    allowLeaving();
    goBack('/profile');
  }

  const left = FEEDBACK_MAX - text.length;

  return (
    <Screen
      backdrop={<WashBackdrop color={colors.mintWash} />}
      footer={
        <Button
          label={t('feedback.send')}
          icon={<Send size={sizes.iconSmall} color={colors.white} strokeWidth={sizes.iconStroke} />}
          onPress={sendAndLeave}
        />
      }
      floatFooter
    >
      <NavHeader
        title={t('feedback.title')}
        left={{ label: t('common.cancel'), onPress: () => goBack('/profile') }}
      />

      <Rise order={0}>
        <Card tone="green" style={[styles.hero, !large && styles.heroRow]}>
          <HeroGradient />
          <View style={styles.heroIcon} importantForAccessibility="no-hide-descendants">
            <MessageSquareHeart
              size={sizes.icon}
              color={colors.ink}
              strokeWidth={sizes.iconStroke}
            />
          </View>
          <View style={styles.flex}>
            <AppText variant="h2" color="white" accessibilityRole="header">
              {t('feedback.heroTitle')}
            </AppText>
            <AppText variant="caption" color="onGreenMuted">
              {t('feedback.heroBody')}
            </AppText>
          </View>
        </Card>
      </Rise>

      <Rise order={1}>
        <View style={styles.section}>
          <StepTitle n={1} title={t('feedback.kindLabel')} />
          <MissingBox missing={problem === 'kind'}>
            <View
              style={[styles.kinds, large && styles.kindsStacked]}
              accessibilityRole="radiogroup"
              accessibilityLabel={t('feedback.kindLabel')}
            >
              {KINDS.map(({ kind: k, label, Icon, tint }) => {
                const selected = kind === k;
                const tones = categoryColors[tint];
                return (
                  <Pressable
                    key={k}
                    accessibilityRole="radio"
                    accessibilityLabel={label()}
                    accessibilityState={{ checked: selected }}
                    onPress={() => {
                      tapHaptic();
                      setKind(k);
                      if (problem === 'kind') setProblem(null);
                    }}
                    style={({ pressed }) => [
                      styles.tile,
                      large && styles.tileRow,
                      selected && styles.tileSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View
                      style={[styles.tileIcon, { backgroundColor: tones.bg }]}
                      importantForAccessibility="no-hide-descendants"
                      accessibilityElementsHidden
                    >
                      <Icon size={sizes.icon} color={tones.fg} strokeWidth={sizes.iconStroke} />
                    </View>
                    <AppText
                      variant={selected ? 'bodyStrong' : 'body'}
                      style={large ? styles.flex : styles.tileLabel}
                    >
                      {label()}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </MissingBox>
        </View>
      </Rise>

      <Rise order={2}>
        <View style={styles.section}>
          <StepTitle n={2} title={t('feedback.message')} />
          <TextField
            label={t('feedback.message')}
            hideLabel
            placeholder={t('feedback.placeholder')}
            value={text}
            multiline
            maxLength={FEEDBACK_MAX}
            error={problem === 'text'}
            onChangeText={(value) => {
              setText(value);
              if (problem === 'text') setProblem(null);
            }}
            tall
          />
          <AppText variant="caption" color="inkMuted" style={styles.counter}>
            {t('feedback.charactersLeft', {
              count: left,
              n: left.toLocaleString(language === 'fr' ? 'fr-FR' : 'en-US'),
            })}
          </AppText>
          {problem ? (
            <AppText color="overInk" accessibilityLiveRegion="polite">
              {problem === 'kind' ? t('feedback.kindMissing') : t('feedback.textMissing')}
            </AppText>
          ) : null}
        </View>
      </Rise>

      <Rise order={3}>
        <Card tone="mint" style={styles.note}>
          <ShieldCheck
            size={sizes.iconSmall}
            color={colors.evergreen}
            strokeWidth={sizes.iconStroke}
          />
          <AppText variant="caption" color="inkMuted" style={styles.flex}>
            {t('feedback.privacy')}
          </AppText>
        </Card>
      </Rise>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, gap: 2 },
  hero: { gap: space.md },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: radius.pill,
    backgroundColor: colors.harvest,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { gap: space.md },
  kinds: { flexDirection: 'row', gap: space.sm },
  kindsStacked: { flexDirection: 'column' },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  tileRow: { flexDirection: 'row', paddingHorizontal: space.md, gap: space.md },
  tileSelected: { backgroundColor: colors.mintWash, borderColor: colors.evergreen },
  tileIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { textAlign: 'center' },
  pressed: { opacity: 0.7 },
  counter: { alignSelf: 'flex-end' },
  note: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
});
