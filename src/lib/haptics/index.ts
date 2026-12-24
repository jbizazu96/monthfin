type Haptics = typeof import('expo-haptics');

// expo-haptics, loaded on first use: an app built before it was added has no native part, and
// loading it there would fail. Then the phone simply doesn't buzz.
let loaded: Promise<Haptics | null> | null = null;
function load(): Promise<Haptics | null> {
  loaded ??= import('expo-haptics').then(
    (module) => module,
    () => null,
  );
  return loaded;
}

/** A light tap under the finger: a number key, picking a tile. */
export function tapHaptic() {
  void load()
    .then((h) => h?.impactAsync(h.ImpactFeedbackStyle.Light))
    .catch(() => undefined);
}

/** A small "done" buzz: an entry saved. */
export function successHaptic() {
  void load()
    .then((h) => h?.notificationAsync(h.NotificationFeedbackType.Success))
    .catch(() => undefined);
}

/** A short "not yet" buzz: Save tapped with something missing. */
export function warningHaptic() {
  void load()
    .then((h) => h?.notificationAsync(h.NotificationFeedbackType.Warning))
    .catch(() => undefined);
}
