type Clipboard = typeof import('expo-clipboard');

// expo-clipboard, loaded on first use: an app built before it was added has no native part, and
// loading it there would fail. Then copying answers false and the caller offers another way.
let loaded: Promise<Clipboard | null> | null = null;
function load(): Promise<Clipboard | null> {
  loaded ??= import('expo-clipboard').then(
    (module) => module,
    () => null,
  );
  return loaded;
}

/** Copy text to the phone's clipboard; false when this build can't. */
export async function copyText(text: string): Promise<boolean> {
  try {
    const clipboard = await load();
    if (!clipboard) return false;
    await clipboard.setStringAsync(text);
    return true;
  } catch {
    return false;
  }
}
