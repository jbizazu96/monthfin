import { usePreventRemove } from 'expo-router';

import { askYesNo } from '@/lib/dialog';
import { t } from '@/lib/i18n';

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
  askYesNo({
    title: prompt.title ?? t('notify.saveChanges'),
    message: prompt.message ?? t('notify.saveChangesBody'),
    onYes: () => {
      if (save()) then();
    },
    onNo: then,
  });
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
