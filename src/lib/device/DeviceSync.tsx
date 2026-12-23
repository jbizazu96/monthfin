import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { updateDevice } from '@/lib/firebase';
import { useSession } from '@/lib/session';

import { deviceInfo, sameDevice } from './logic';

/**
 * Keeps the app version and phone model on the profile (users/{uid}.device), so support can
 * see what someone is using when they write in. No amounts, no ids, nothing else about the
 * phone. Renders nothing; sits inside SessionProvider in the root layout.
 */
export function DeviceSync() {
  const { user, profile } = useSession();
  const uid = user?.uid;
  const saved = profile?.device;
  const hasProfile = !!profile;

  useEffect(() => {
    if (!uid || !hasProfile) return;
    const now = deviceInfo({
      version: Constants.expoConfig?.version,
      platform: Platform.OS,
      osVersion: Device.osVersion,
      model: Device.modelName,
    });
    if (now && !sameDevice(saved, now)) updateDevice(uid, now);
  }, [uid, hasProfile, saved]);

  return null;
}
