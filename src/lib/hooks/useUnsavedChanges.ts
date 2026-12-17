import { usePreventRemove } from 'expo-router';
import { Alert } from 'react-native';

export interface SavePrompt {
  /** e.g. "Save your changes?" */
  title?: string;
  message?: string;
}

/**
 * Ask "Save your changes?" with YES and NO. YES runs `save` (which returns false, after
 * showing why, when something is missing: then nothing else happens and the person stays to
 * fix it); NO drops the changes. Either way `then` runs after.
 */
export function askToSave(save: () => boolean, then: () => void, prompt: SavePrompt = {}): void {
  Alert.alert(
    prompt.title ?? 'Save your changes?',
    prompt.message ?? 'You changed something here. Do you want to save it?',
    [
      { text: 'NO', style: 'destructive', onPress: then },
      {
        text: 'YES',
        onPress: () => {
          if (save()) then();
        },
      },
    ],
    { cancelable: false },
  );
}

/**
 * For any screen with a form: while `dirty`, leaving it any way (Cancel or Back, swiping it
 * away, Android's back button) first asks YES / NO to save. `save` must only save, not
 * navigate. Call the returned `allowLeaving()` right before navigating away after a save.
 */
export function useUnsavedChanges(
  dirty: boolean,
  save: () => boolean,
  prompt?: SavePrompt,
): () => void {
  return usePreventRemove(dirty, ({ repeat }) => askToSave(save, repeat, prompt));
}
