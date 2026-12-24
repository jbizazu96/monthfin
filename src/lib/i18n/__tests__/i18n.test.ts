import { act, renderHook } from '@testing-library/react-native';

import { formatMoney, formatMonth } from '@/lib/money';

import {
  currentLanguage,
  languageOf,
  phoneLanguage,
  setPhoneLanguage,
  possessive,
  setPickedLanguage,
  setStartLanguage,
  startLanguage,
  subscribeLanguage,
  t,
  useLanguage,
  useT,
} from '..';
import { en } from '../en';
import { fr } from '../fr';

afterEach(() => {
  setPickedLanguage(null);
  setStartLanguage(null);
  setPhoneLanguage('en');
});

it('keeps the phone language apart from the pick', () => {
  setPhoneLanguage('fr-FR');
  setPickedLanguage('en');
  expect(phoneLanguage()).toBe('fr');
  expect(currentLanguage()).toBe('en');
});

it('reads the phone language: any French is French, anything else English', () => {
  expect(languageOf('fr')).toBe('fr');
  expect(languageOf('fr-CA')).toBe('fr');
  expect(languageOf('FR')).toBe('fr');
  expect(languageOf('sw')).toBe('en');
  expect(languageOf(null)).toBe('en');
  expect(languageOf(undefined)).toBe('en');
});

it('follows the phone until the person picks a language', () => {
  setPhoneLanguage('fr-FR');
  expect(currentLanguage()).toBe('fr');
  expect(t('common.save')).toBe('Enregistrer');
  setPickedLanguage('en');
  expect(t('common.save')).toBe('Save');
  setPickedLanguage(null);
  expect(currentLanguage()).toBe('fr');
});

it('uses the sign-in screen’s choice over the phone, and the account’s over both', () => {
  setPhoneLanguage('en');
  setStartLanguage('fr');
  expect(startLanguage()).toBe('fr');
  expect(currentLanguage()).toBe('fr');
  setPickedLanguage('en');
  expect(currentLanguage()).toBe('en');
  setPickedLanguage(null);
  setStartLanguage(null);
  expect(startLanguage()).toBeNull();
  expect(currentLanguage()).toBe('en');
});

it('fills in places and picks plurals by language', () => {
  expect(t('common.days', { count: 1 })).toBe('1 day');
  expect(t('common.days', { count: 0 })).toBe('0 days');
  expect(t('common.days')).toBe('{count} days');
  expect(t('profile.planLabel', { plan: 'Single' })).toBe('Your plan: Single');
  setPickedLanguage('fr');
  expect(t('common.days', { count: 0 })).toBe('0 jour');
  expect(t('common.days', { count: 1 })).toBe('1 jour');
  expect(t('common.days', { count: 2 })).toBe('2 jours');
});

it('keeps French ? ! : and ; on the same line as the word before them', () => {
  expect(t('auth.forgot')).toBe('Forgot password?');
  setPickedLanguage('fr');
  expect(t('auth.forgot')).toBe('Mot de passe oublié\u00a0?');
  expect(t('profile.planLabel', { plan: 'Single' })).toBe('Ma formule\u00a0: Single');
});

it('switches money and month formats with the language', () => {
  setPickedLanguage('fr');
  expect(formatMonth('2026-12')).toBe('Décembre 2026');
  expect(formatMoney(100)).toContain('$');
  expect(formatMoney(100).startsWith('1,00')).toBe(true);
  setPickedLanguage('en');
  expect(formatMonth('2026-12')).toBe('December 2026');
  expect(formatMoney(100)).toBe('$1.00');
});

it('tells listeners only when the language really changes', () => {
  const listener = jest.fn();
  const stop = subscribeLanguage(listener);
  setPhoneLanguage('en');
  expect(listener).not.toHaveBeenCalled();
  setPickedLanguage('fr');
  setPhoneLanguage('fr');
  expect(listener).toHaveBeenCalledTimes(1);
  stop();
  setPickedLanguage('en');
  expect(listener).toHaveBeenCalledTimes(1);
});

it('re-renders components when the language changes', async () => {
  const { result } = await renderHook(() => ({ language: useLanguage(), t: useT() }));
  expect(result.current.t('common.cancel')).toBe('Cancel');
  await act(async () => setPickedLanguage('fr'));
  expect(result.current.language).toBe('fr');
  expect(result.current.t('common.cancel')).toBe('Annuler');
});

it('has every English key in French, and no French text left empty', () => {
  const keys = (node: object, prefix = ''): string[] =>
    Object.entries(node).flatMap(([key, value]) =>
      typeof value === 'string' ? [prefix + key] : keys(value as object, `${prefix}${key}.`),
    );
  expect(keys(fr)).toEqual(keys(en));
  const texts = (node: object): string[] =>
    Object.values(node).flatMap((value) =>
      typeof value === 'string' ? [value] : texts(value as object),
    );
  expect(texts(fr).every((text) => text.trim().length > 0)).toBe(true);
});

it('writes who owns something the way each language does', () => {
  expect(possessive('Alex')).toBe('Alex’s');
  setPickedLanguage('fr');
  expect(possessive('Alex')).toBe('d’Alex');
  expect(possessive('Hélène')).toBe('d’Hélène');
  expect(possessive('Jordan')).toBe('de Jordan');
});
