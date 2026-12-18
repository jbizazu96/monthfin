import { router } from 'expo-router';
import { ChevronRight, MessageCircle, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import ReanimatedSwipeable, {
  type SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';

import {
  AppText,
  Button,
  Card,
  CheckRow,
  EmptyState,
  Loading,
  NavHeader,
  Screen,
  ViewMore,
} from '@/components';
import { confirmDanger } from '@/lib/dialog';
import { deleteCoachThread, setCoachNotes, stopUsingCoach, useCoachThreads } from '@/lib/firebase';
import { COACH_CHAT_DAYS } from '@/lib/coach';
import { PAGE_SIZE } from '@/lib/hooks/usePaged';
import { useToday } from '@/lib/hooks/useToday';
import { goBack } from '@/lib/navigation';
import { useHousehold } from '@/lib/session';
import { colors, radius, sizes, space } from '@/theme';
import type { CoachThread } from '@/types';

import { chatDaysLeft, deletesIn, threadSubtitle } from './logic';

/** Open Coach on a chat ('new' starts one). `at` makes each tap a new link. */
function openChat(thread: string) {
  router.navigate({ pathname: '/coach', params: { thread, at: String(Date.now()) } });
}

/** Past chats: this person's Coach chats (never the partner's). Swipe left to delete one. */
export function PastChatsScreen() {
  const session = useHousehold();
  const uid = session?.user.uid ?? '';
  // Newest first, 10 at a time. One more than shown is read, to know if there are older ones.
  const [pages, setPages] = useState(1);
  const shownCount = pages * PAGE_SIZE;
  const today = useToday();
  // A chat unused for 30 days is deleted that night; it's hidden from now.
  const read = useCoachThreads(uid, shownCount + 1)?.filter(
    (thread) => chatDaysLeft(thread.updatedAt, today) > 0,
  );
  const threads = read?.slice(0, shownCount);
  const moreOlder = (read?.length ?? 0) > shownCount;
  if (!session) return null;

  function confirmDelete(thread: CoachThread, close?: () => void) {
    confirmDanger({
      title: 'Delete this chat?',
      message: 'It goes away from Past chats. This can’t be undone.',
      onConfirm: () => deleteCoachThread(uid, thread.id),
      onCancel: close,
    });
  }

  function confirmStop() {
    confirmDanger({
      title: 'Stop using Coach?',
      message:
        'Coach stops getting your numbers, and all your chats are deleted. You can start again any time from the Coach tab.',
      confirmLabel: 'Stop and delete',
      onConfirm: () => {
        stopUsingCoach(uid);
        router.navigate('/');
      },
    });
  }

  return (
    <Screen
      edges={['top', 'bottom']}
      footer={<Button label="New chat" onPress={() => openChat('new')} />}
    >
      <NavHeader title="Past chats" left={{ label: 'Back', onPress: () => goBack('/coach') }} />
      {threads === undefined ? (
        <Loading />
      ) : threads.length === 0 ? (
        <EmptyState
          icon={
            <MessageCircle
              size={sizes.icon}
              color={colors.evergreen}
              strokeWidth={sizes.iconStroke}
            />
          }
          title="No chats yet"
          body="Questions you ask Coach are saved here."
        />
      ) : (
        <View style={styles.list}>
          {threads.map((thread) => (
            <ChatRow
              key={thread.id}
              thread={thread}
              subtitle={`${threadSubtitle(thread.updatedAt, thread.messageCount, today)} · ${deletesIn(chatDaysLeft(thread.updatedAt, today))}`}
              onDelete={(close) => confirmDelete(thread, close)}
            />
          ))}
          <ViewMore
            hidden={moreOlder ? 1 : 0}
            showCount={false}
            onPress={() => setPages(pages + 1)}
          />
        </View>
      )}
      <View style={styles.settings}>
        <AppText variant="h2" accessibilityRole="header">
          What Coach sees
        </AppText>
        <Card flush>
          <CheckRow
            title="Let Coach see notes"
            subtitle="For categories over their plan, Coach also gets the biggest entries this month: amount and note, including notes your partner typed. No names or dates. Off by default."
            checked={session.profile.coachNotes}
            onToggle={() => setCoachNotes(uid, !session.profile.coachNotes)}
            checkboxSide="right"
          />
        </Card>
      </View>
      <AppText variant="caption" color="inkMuted">
        Chats are saved to your account only. Your partner can’t see them. A chat you don’t ask in
        for {COACH_CHAT_DAYS} days is deleted, or delete one now by swiping left.
      </AppText>
      <Button variant="text" label="Stop using Coach" onPress={confirmStop} />
    </Screen>
  );
}

function ChatRow({
  thread,
  subtitle,
  onDelete,
}: {
  thread: CoachThread;
  subtitle: string;
  onDelete: (close: () => void) => void;
}) {
  const swipe = useRef<SwipeableMethods>(null);
  const close = () => swipe.current?.close();
  return (
    <ReanimatedSwipeable
      ref={swipe}
      friction={2}
      rightThreshold={40}
      overshootRight={false}
      onSwipeableOpen={() => onDelete(close)}
      renderRightActions={() => (
        <View style={styles.action}>
          <Trash2 size={sizes.icon} color={colors.white} strokeWidth={sizes.iconStroke} />
        </View>
      )}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${thread.title}, ${subtitle}`}
        accessibilityHint="Opens this chat"
        accessibilityActions={[{ name: 'delete', label: 'Delete' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'delete') onDelete(close);
        }}
        onPress={() => openChat(thread.id)}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <View style={styles.text}>
          <AppText variant="bodyStrong">{thread.title}</AppText>
          <AppText variant="caption" color="inkMuted">
            {subtitle}
          </AppText>
        </View>
        <ChevronRight
          size={sizes.iconSmall}
          color={colors.inkMuted}
          strokeWidth={sizes.iconStroke}
        />
      </Pressable>
    </ReanimatedSwipeable>
  );
}

const styles = StyleSheet.create({
  list: { gap: space.sm },
  settings: { gap: space.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: sizes.touchTarget,
  },
  text: { flex: 1, gap: 2 },
  action: {
    width: 80,
    marginLeft: space.sm,
    borderRadius: radius.lg,
    backgroundColor: colors.overBar,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});
