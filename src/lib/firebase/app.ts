import { getAuth } from '@react-native-firebase/auth';
import { getFirestore } from '@react-native-firebase/firestore';

// The native Firebase SDKs read their config from GoogleService-Info.plist (iOS) and
// google-services.json (Android), so there are no keys in JavaScript.
// Firestore's offline cache is on by default on mobile: it is the app's local store.

export const auth = getAuth();
export const db = getFirestore();
