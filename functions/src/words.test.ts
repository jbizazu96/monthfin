import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  checkinEmail,
  checkinMonth,
  coupleEndedPartnerEmail,
  paydayEmail,
  verifyEmail,
  winsEmail,
  winWords,
} from './email';
import { partnerMessage } from './logic';
import { fill, langOf, shortDate, userLang, whose, words } from './words';

/** Every key of the English texts, as paths ("verify.subject"). */
function paths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix];
  if (Array.isArray(value)) return [`${prefix}[${value.length}]`];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, inner]) =>
    paths(inner, prefix ? `${prefix}.${key}` : key),
  );
}

test('French has every English text, none left empty', () => {
  assert.deepEqual(paths(words('fr')).sort(), paths(words('en')).sort());
  const texts = (value: unknown): string[] =>
    typeof value === 'string'
      ? [value]
      : Object.values(value as Record<string, unknown>).flatMap(texts);
  assert.ok(texts(words('fr')).every((text) => text.trim().length > 0));
});

test('picks the language: the chosen one, then the phone’s, then English', () => {
  assert.equal(langOf('fr'), 'fr');
  assert.equal(langOf('de'), 'en');
  assert.equal(langOf(undefined), 'en');
  assert.equal(userLang({ language: 'en', phoneLanguage: 'fr' }), 'en');
  assert.equal(userLang({ phoneLanguage: 'fr' }), 'fr');
  assert.equal(userLang(undefined), 'en');
});

test('fills templates, with French spacing before ? ! : ; but not in names', () => {
  assert.equal(fill('Hi {name}!', { name: 'Ana' }), 'Hi Ana!');
  assert.equal(fill('Bravo {name} !', { name: 'Ana !' }, 'fr'), 'Bravo Ana ! !');
  assert.equal(fill('{missing}'), '{missing}');
  assert.equal(whose('Alex', 'en'), 'Alex’s');
  assert.equal(whose('Alex', 'fr'), 'd’Alex');
  assert.equal(whose('Bo', 'fr'), 'de Bo');
  assert.equal(shortDate('2026-12-26'), 'Dec 26');
  assert.equal(shortDate('2026-12-26', 'fr'), '26 déc.');
});

test('writes the emails in French', () => {
  const verify = verifyEmail('Ana', 'https://x.test/a', 2026, 'fr');
  assert.equal(verify.subject, 'Confirmez votre e-mail pour MonthFin');
  assert.ok(verify.html.includes('<html lang="fr">'));
  assert.ok(verify.html.includes('Bonjour Ana, bienvenue'));
  assert.ok(verify.html.includes('Votre argent, un mois à la fois.'));
  assert.ok(verify.text.includes('https://x.test/a'));

  const payday = paydayEmail('Ana', 2026, 'https://stop', 'fr');
  assert.ok(payday.html.includes('Bonne paie, Ana !'));
  assert.ok(payday.text.includes('Ne plus recevoir les e-mails de paie: https://stop'));
  assert.ok(!payday.html.includes('$'));

  const due = checkinMonth('2026-10-28', 'fr');
  assert.equal(due, null);
  assert.deepEqual(checkinMonth('2026-10-29', 'fr'), {
    month: '2026-10',
    label: 'octobre',
    nextLabel: 'novembre',
    late: false,
  });
  assert.equal(
    checkinEmail('Ana', 'décembre', 'janvier', 2026, 'x', 'fr', true).subject,
    'C’est le moment de préparer janvier',
  );
  const checkin = checkinEmail('Ana', 'octobre', 'novembre', 2026, 'x', 'fr');
  assert.equal(checkin.subject, 'C’est l’heure du bilan d’octobre');
  assert.equal(
    checkinEmail('', 'décembre', 'janvier', 2026, 'x', 'fr').subject.endsWith('de décembre'),
    true,
  );

  const ended = coupleEndedPartnerEmail('Bo', 'Alex', '2027-01-02', 2026, 'fr');
  assert.equal(ended.subject, 'La formule MonthFin Pro Couple d’Alex est terminée');
  assert.match(ended.text, /jusqu’au 2 janv\./);
});

test('writes wins and the partner push in French', () => {
  const best = winWords('best-month-2026-11', {}, 'fr');
  assert.equal(best?.line, 'Novembre 2026 a été votre meilleur mois jusqu’ici.');
  const goal = winWords('goal-g1-50', { g1: 'Vacances' }, 'fr');
  assert.equal(goal?.title, 'À mi-chemin de Vacances');
  const email = winsEmail('Ana', [goal!], 2026, 'x', 'fr');
  assert.equal(email.subject, 'Bravo ! À mi-chemin de Vacances');
  assert.deepEqual(partnerMessage('', 'fr'), {
    title: 'Votre partenaire a noté une grosse dépense',
    body: 'Ouvrez MonthFin pour la voir.',
  });
});
