import { Bug, Lightbulb, MessageCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Chip, MissingBox, NavHeader, Screen, TextField } from '@/components';
import { currentDevice } from '@/lib/device/current';
import { sendFeedback, type FeedbackKind } from '@/lib/firebase';
import { useUnsavedChanges } from '@/lib/hooks/useUnsavedChanges';
import { t, useLanguage, useT } from '@/lib/i18n';
import { goBack } from '@/lib/navigation';
import { useSession } from '@/lib/session';
import { showToast } from '@/lib/toast';
import { colors, sizes, space } from '@/theme';

import { FEEDBACK_MAX, feedbackProblem } from './logic';

const KINDS: { kind: FeedbackKind; label: () => string; Icon: typeof Bug }[] = [
  { kind: 'problem', label: () => t('feedback.problem'), Icon: Bug },
  { kind: 'idea', label: () => t('feedback.idea'), Icon: Lightbulb },
  { kind: 'other', label: () => t('feedback.other'), Icon: MessageCircle },
];

/**
 * Profile -> Help -> Send feedback: a message to the MonthFin team's inbox (admin dashboard),
 * with the app version and phone. Nothing is picked for the person; both parts are needed.
 */
export function FeedbackScreen() {
  useT();
  const { user } = useSession();
  const language = useLanguage();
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

  return (
    <Screen footer={<Button label={t('feedback.send')} onPress={sendAndLeave} />}>
      <NavHeader
        title={t('feedback.title')}
        left={{ label: t('common.cancel'), onPress: () => goBack('/profile') }}
      />
      <AppText color="inkMuted">{t('feedback.intro')}</AppText>

      <View style={styles.group}>
        <AppText variant="label" color="inkMuted">
          {t('feedback.kindLabel')}
        </AppText>
        <MissingBox missing={problem === 'kind'} style={styles.kinds}>
          {KINDS.map(({ kind: k, label, Icon }) => (
            <Chip
              key={k}
              shape="tile"
              label={label()}
              selected={kind === k}
              icon={
                <Icon
                  size={sizes.iconSmall}
                  color={kind === k ? colors.card : colors.evergreen}
                  strokeWidth={sizes.iconStroke}
                />
              }
              onPress={() => {
                setKind(k);
                if (problem === 'kind') setProblem(null);
              }}
            />
          ))}
        </MissingBox>
      </View>

      <TextField
        label={t('feedback.message')}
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
      {problem ? (
        <AppText color="overInk" accessibilityLiveRegion="polite">
          {problem === 'kind' ? t('feedback.kindMissing') : t('feedback.textMissing')}
        </AppText>
      ) : null}
      <AppText variant="caption" color="inkMuted">
        {t('feedback.privacy')}
      </AppText>
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.xs + 2 },
  kinds: { gap: space.sm },
});
