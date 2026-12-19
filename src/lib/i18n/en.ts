/**
 * English: the source text. Every key here must also be in fr.ts (TypeScript checks it).
 *
 * - `{name}` is filled in by t('key', { name: 'Alex' }).
 * - A `{ one, other }` pair is a plural, picked by the `count` param:
 *   t('common.days', { count: 3 }) -> "3 days".
 * - Group keys by feature (the folder under src/features), with `common` for shared words.
 */
export const en = {
  common: {
    save: 'Save',
    cancel: 'Cancel',
    back: 'Back',
    done: 'Done',
    ok: 'OK',
    yes: 'YES',
    no: 'NO',
    days: { one: '{count} day', other: '{count} days' },
  },
  language: {
    title: 'Language',
    phone: 'Same as my phone',
    phoneHint: 'Now: {language}',
    english: 'English',
    french: 'Français',
  },
};
