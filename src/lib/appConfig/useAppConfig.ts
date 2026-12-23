import { doc, onSnapshot } from '@react-native-firebase/firestore';
import { useEffect, useState } from 'react';

import { db } from '@/lib/firebase/app';
import { paths } from '@/lib/firebase/paths';

import { NO_APP_CONFIG, parseAppConfig, type AppConfig } from './logic';

/**
 * The settings set on the admin dashboard (`config/app`), live. Anyone can read them, even
 * before logging in. Undefined while loading; without a connection, the last copy (or none).
 */
export function useAppConfig(): AppConfig | undefined {
  const [config, setConfig] = useState<AppConfig>();
  useEffect(
    () =>
      onSnapshot(
        doc(db, paths.appConfig()),
        (snapshot) => setConfig(parseAppConfig(snapshot.data())),
        () => setConfig(NO_APP_CONFIG),
      ),
    [],
  );
  return config;
}
