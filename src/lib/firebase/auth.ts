import {
  AppleAuthProvider,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  signInWithCredential,
  signInWithEmailAndPassword,
  reauthenticateWithCredential,
  signOut,
  updatePassword,
  updateProfile,
  type UserCredential,
} from '@react-native-firebase/auth';
import { GoogleSignin, isSuccessResponse } from '@react-native-google-signin/google-signin';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { auth } from './app';
import { reportWriteError } from './errors';
import { saveNewProfile } from './profile';
import { sendVerifyEmail, tellPasswordChanged } from './functions';
import { forgetPush } from './push';
import { forgetStreak } from './streak';

/**
 * The "Web client" OAuth id from google-services.json (client_type 3). Firebase needs an ID
 * token issued for this client to sign in with Google. It is a public id, not a secret.
 */
const GOOGLE_WEB_CLIENT_ID =
  '998052379183-8lhdta6n2vkm55ionjqiqv11gake360i.apps.googleusercontent.com';

// iOS reads its own client id from GoogleService-Info.plist.
GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

/** Returned when the person closes the Apple or Google sheet: not an error, show nothing. */
export const CANCELLED = 'cancelled';
export type SocialResult = 'signedIn' | typeof CANCELLED;

export interface SignUpInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
}

/**
 * Create an account, send "Confirm your email", then log out again: nobody uses MonthFin before
 * confirming (they log in after tapping the link). Everything is awaited because it needs the
 * new sign-in. `emailSent` is false when the email couldn't go out (they can send it again from
 * "Check your email" after logging in).
 */
export async function signUpWithEmail(input: SignUpInput): Promise<{ emailSent: boolean }> {
  const email = input.email.trim();
  const credential = await createUserWithEmailAndPassword(auth, email, input.password);
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const [, , emailSent] = await Promise.all([
    saveNewProfile(credential.user.uid, { firstName, lastName, email }),
    updateProfile(credential.user, { displayName: `${firstName} ${lastName}`.trim() }).catch(
      reportWriteError('updateProfile'),
    ),
    // "Confirm your email" (MonthFin's own email, through Resend).
    sendVerifyEmail().then(
      () => true,
      () => false,
    ),
  ]);
  await signOutUser();
  return { emailSent };
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

/** Apple only shows the system sheet on iOS 13+; the button is hidden elsewhere. */
export function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS !== 'ios') return Promise.resolve(false);
  return AppleAuthentication.isAvailableAsync();
}

/**
 * Sign in with Apple. A one-time random "nonce" ties Apple's answer to this request, so a
 * stolen token can't be replayed: Apple gets its SHA-256 hash, Firebase gets the original.
 * Apple shares the name only the very first time, so it is saved then.
 */
export async function signInWithApple(): Promise<SocialResult> {
  const rawNonce = Crypto.randomUUID() + Crypto.randomUUID();
  const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
  let apple: AppleAuthentication.AppleAuthenticationCredential;
  try {
    apple = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
  } catch (error) {
    if (codeOf(error) === 'ERR_REQUEST_CANCELED') return CANCELLED;
    throw error;
  }
  if (!apple.identityToken) throw new Error('auth/missing-token');
  const result = await signInWithCredential(
    auth,
    AppleAuthProvider.credential(apple.identityToken, rawNonce),
  );
  saveProfileIfNew(result, apple.fullName?.givenName, apple.fullName?.familyName);
  return 'signedIn';
}

/** Sign in with Google (Android and iOS). */
export async function signInWithGoogle(): Promise<SocialResult> {
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const response = await GoogleSignin.signIn();
  if (!isSuccessResponse(response)) return CANCELLED;
  const { idToken, user } = response.data;
  if (!idToken) throw new Error('auth/missing-token');
  const result = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
  saveProfileIfNew(result, user.givenName, user.familyName);
  return 'signedIn';
}

/**
 * First sign-in with Apple or Google: create the profile with the name they shared.
 * Without a first name we skip it, and "Who is this budget for?" asks for it instead.
 */
function saveProfileIfNew(
  result: UserCredential,
  firstName: string | null | undefined,
  lastName: string | null | undefined,
): void {
  if (!getAdditionalUserInfo(result)?.isNewUser) return;
  const first = firstName?.trim().slice(0, 60);
  if (!first) return;
  saveNewProfile(result.user.uid, {
    firstName: first,
    lastName: lastName?.trim().slice(0, 60) ?? '',
    email: result.user.email ?? '',
  });
}

/** How the signed-in person logs in: their own password, Apple or Google. */
export type SignInMethod = 'password' | 'apple' | 'google' | 'other';

export function signInMethod(): SignInMethod {
  const providers = auth.currentUser?.providerData.map((p) => p.providerId) ?? [];
  if (providers.includes('password')) return 'password';
  if (providers.includes('apple.com')) return 'apple';
  if (providers.includes('google.com')) return 'google';
  return 'other';
}

/**
 * Change the password while logged in (Profile, Your account). Firebase asks for the current
 * password first. Then "Your password was changed" goes out by email (best effort).
 */
export async function changePassword(current: string, next: string): Promise<void> {
  const user = auth.currentUser;
  if (!user?.email) throw Object.assign(new Error('Not signed in'), { code: 'auth/no-user' });
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, current));
  await updatePassword(user, next);
  tellPasswordChanged(user.email).catch(() => undefined);
}

/** Change password errors in plain words. */
export function changePasswordError(error: unknown): string {
  switch (codeOf(error)) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
      return 'Your current password isn’t right. Try again.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Pick a stronger password: at least 8 characters, with a letter and a number.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, then try again.';
    case 'auth/network-request-failed':
      return 'You’re offline. Connect to the internet to change your password.';
    case 'auth/requires-recent-login':
      return 'For your safety, log out and log in again, then change your password.';
    default:
      return 'Something went wrong. Please try again.';
  }
}

export async function signOutUser(): Promise<void> {
  await forgetPush();
  forgetStreak();
  // Also forget the Google account on this phone, so the next sign-in can pick another one.
  GoogleSignin.signOut().catch(() => undefined);
  await signOut(auth);
}

function codeOf(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';
}

/** Firebase and sign-in error codes in plain, friendly words. Never shows raw errors to people. */
export function friendlyAuthError(error: unknown): string {
  switch (codeOf(error)) {
    case 'auth/email-already-in-use':
      return 'That email already has an account. Try logging in instead.';
    case 'auth/account-exists-with-different-credential':
      return 'That email already has an account with another sign-in. Use the way you signed up before.';
    case 'auth/invalid-email':
      return 'That email doesn’t look right. Check it and try again.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Pick a stronger password: at least 8 characters, with a letter and a number.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password don’t match. Try again or reset your password.';
    case 'auth/too-many-requests':
      return 'Too many tries. Wait a few minutes, then try again.';
    case 'auth/network-request-failed':
      return 'You’re offline. Connect to the internet to sign in.';
    case 'auth/user-disabled':
      return 'This account is turned off. Contact support for help.';
    case 'PLAY_SERVICES_NOT_AVAILABLE':
      return 'Google sign-in needs Google Play services on this phone. Try email instead.';
    case 'IN_PROGRESS':
      return 'Sign-in is already open. Finish it there.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
