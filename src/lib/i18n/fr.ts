import type { Texts } from './types';

/**
 * French (as in France). Same keys as en.ts: a missing or extra key is a type error.
 * Keep the tone of the English: calm, short, never scolding. Use "vous".
 */
export const fr: Texts = {
  common: {
    save: 'Enregistrer',
    cancel: 'Annuler',
    back: 'Retour',
    done: 'Terminé',
    ok: 'OK',
    yes: 'OUI',
    no: 'NON',
    days: { one: '{count} jour', other: '{count} jours' },
  },
  language: {
    title: 'Langue',
    phone: 'Comme mon téléphone',
    phoneHint: 'Actuellement : {language}',
    english: 'English',
    french: 'Français',
  },
};
