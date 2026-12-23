import Constants from 'expo-constants';
import * as Device from 'expo-device';
import { Platform } from 'react-native';

import type { DeviceInfo } from '@/types';

import { deviceInfo } from './logic';

/** This app's version (app.json), or null in odd builds. */
export function appVersion(): string | null {
  return Constants.expoConfig?.version ?? null;
}

/** This phone and app version, as saved for support. */
export function currentDevice(): DeviceInfo | null {
  return deviceInfo({
    version: appVersion(),
    platform: Platform.OS,
    osVersion: Device.osVersion,
    model: Device.modelName,
  });
}

/** The store page to update MonthFin, once it's in the stores (app.json). */
export function storeUrl(): string | null {
  const config = Constants.expoConfig;
  return (Platform.OS === 'ios' ? config?.ios?.appStoreUrl : config?.android?.playStoreUrl) ?? null;
}
