import { requireOptionalNativeModule } from 'expo';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import type { DeviceInfo } from '@/types';

import { deviceInfo } from './logic';

/**
 * The two values we need from expo-device's native part, read one by one. We don't import
 * 'expo-device' itself: its JavaScript reads every value as it loads, including the CPU type,
 * and on recent iOS that read crashes the app (Apple's NXGetLocalArchInfo returns nothing).
 */
type DeviceNative = { modelName?: string | null; osVersion?: string | null };

function readDevice(key: keyof DeviceNative): string | null {
  try {
    return requireOptionalNativeModule<DeviceNative>('ExpoDevice')?.[key] ?? null;
  } catch {
    return null;
  }
}

/** This app's version (app.json), or null in odd builds. */
export function appVersion(): string | null {
  return Constants.expoConfig?.version ?? null;
}

/** This phone and app version, as saved for support. */
export function currentDevice(): DeviceInfo | null {
  return deviceInfo({
    version: appVersion(),
    platform: Platform.OS,
    osVersion: readDevice('osVersion'),
    model: readDevice('modelName'),
  });
}

/** The store page to update MonthFin, once it's in the stores (app.json). */
export function storeUrl(): string | null {
  const config = Constants.expoConfig;
  return (Platform.OS === 'ios' ? config?.ios?.appStoreUrl : config?.android?.playStoreUrl) ?? null;
}
