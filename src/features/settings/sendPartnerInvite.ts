import { Share } from 'react-native';

import { createInvite, FunctionError } from '@/lib/firebase';
import { t } from '@/lib/i18n';

import { inviteMessage } from './logic';

/** Right after buying Pro Couple, the server may not have the plan yet: try again a few times. */
const TRIES = 5;
const WAIT_MS = 3000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Make the one-time code and open the phone's share menu with the invite message (it carries
 * the monthfin.app/join link). Used by the "Invite <partner>" page after onboarding and the
 * Home card. Resolves true once the share menu was shown; throws a message to show otherwise.
 */
export async function sendPartnerInvite(fromName: string): Promise<boolean> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const invite = await createInvite();
      const result = await Share.share({ message: inviteMessage(fromName, invite.code) });
      return result.action !== Share.dismissedAction;
    } catch (e) {
      const waitingForPlan = e instanceof FunctionError && e.reason === 'needs-couple';
      if (waitingForPlan && attempt < TRIES) {
        await wait(WAIT_MS);
        continue;
      }
      throw new Error(e instanceof FunctionError ? e.message : t('invite.couldntMake'));
    }
  }
}
