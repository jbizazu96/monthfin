import type { AccountType, EntryType } from '@/types';

// Which icon an entry row shows. Pure logic (no React), so it is easy to test.

/** Every icon the app can show for a category or account. */
export const ICON_KEYS = [
  'house',
  'shopping-cart',
  'utensils',
  'coffee',
  'fuel',
  'car',
  'bus',
  'smartphone',
  'wifi',
  'plug',
  'droplet',
  'paw-print',
  'graduation-cap',
  'baby',
  'dumbbell',
  'stethoscope',
  'pill',
  'shield',
  'gift',
  'church',
  'hand-heart',
  'heart-handshake',
  'shirt',
  'plane',
  'film',
  'gamepad-2',
  'music',
  'tv',
  'book-open',
  'scissors',
  'wrench',
  'sofa',
  'briefcase',
  'hand-coins',
  'banknote',
  'shapes',
  'piggy-bank',
  'landmark',
  'credit-card',
  'receipt',
  'wallet',
  'calendar-arrow',
] as const;

export type IconKey = (typeof ICON_KEYS)[number];

/** Words in a category name and the icon they suggest. The first match wins. */
const KEYWORDS: [RegExp, IconKey][] = [
  [/\b(rent|mortgage|housing)\b/, 'house'],
  [/\b(grocer(y|ies)|food|supermarket)\b/, 'shopping-cart'],
  [/\b(eat(ing)? out|restaurants?|dining|take ?out|lunch|dinner)\b/, 'utensils'],
  [/\b(coffee|cafe)\b/, 'coffee'],
  [/\b(gas|fuel)\b/, 'fuel'],
  [/\b(car|cars|auto|uber|lyft|parking)\b/, 'car'],
  [/\b(bus|transit|train|metro|subway|transport(ation)?)\b/, 'bus'],
  [/\b(phones?|mobile|cell)\b/, 'smartphone'],
  [/\b(internet|wifi|wi-fi)\b/, 'wifi'],
  [/\b(electric(ity)?|power|utilit(y|ies)|bills?)\b/, 'plug'],
  [/\bwater\b/, 'droplet'],
  [/\b(pets?|dogs?|cats?|vet)\b/, 'paw-print'],
  [/\b(school|tuition|education|student|college)\b/, 'graduation-cap'],
  [/\b(child ?care|kids?|children|baby|daycare|diapers?)\b/, 'baby'],
  [/\b(gym|fitness|sports?)\b/, 'dumbbell'],
  [/\b(doctor|health|medical|dental|dentist|clinic|hospital)\b/, 'stethoscope'],
  [/\b(pharmacy|medicines?|meds|pills?)\b/, 'pill'],
  [/\binsurance\b/, 'shield'],
  [/\b(gifts?|birthdays?|christmas|holidays?)\b/, 'gift'],
  [/\b(church|tithes?)\b/, 'church'],
  [/\b(giving|charity|donations?)\b/, 'hand-heart'],
  [/\bfamily\b/, 'heart-handshake'],
  [/\b(clothes|clothing|shoes|shirts?)\b/, 'shirt'],
  [/\b(travel|vacation|trips?|flights?|hotels?)\b/, 'plane'],
  [/\b(movies?|cinema|entertainment|fun)\b/, 'film'],
  [/\b(games?|gaming)\b/, 'gamepad-2'],
  [/\b(music|spotify)\b/, 'music'],
  [/\b(streaming|netflix|tv|subscriptions?)\b/, 'tv'],
  [/\bbooks?\b/, 'book-open'],
  [/\b(hair|beauty|salon|barber)\b/, 'scissors'],
  [/\b(repairs?|maintenance)\b/, 'wrench'],
  [/\b(home|household|furniture)\b/, 'sofa'],
  [/\b(paychecks?|salary|wages?|job|work)\b/, 'briefcase'],
  [/\b(bonus|side|tips?|freelance|gig)\b/, 'hand-coins'],
  [/\b(cash|other income)\b/, 'banknote'],
  [/\b(misc|miscellaneous|other|everything else)\b/, 'shapes'],
  [/\bsavings?\b/, 'piggy-bank'],
  [/\b(loans?|bank)\b/, 'landmark'],
  [/\b(credit cards?|cards?)\b/, 'credit-card'],
];

const KNOWN = new Set<string>(ICON_KEYS);

/** The names of the category colors (see categoryColors in the theme). */
export const COLOR_KEYS = [
  'green',
  'amber',
  'blue',
  'pink',
  'purple',
  'teal',
  'clay',
  'olive',
] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];

/** Each icon's color, so a category always looks the same (Food green, Rent blue, ...). */
const ICON_COLORS: Record<IconKey, ColorKey> = {
  house: 'blue',
  'shopping-cart': 'green',
  utensils: 'clay',
  coffee: 'clay',
  fuel: 'amber',
  car: 'teal',
  bus: 'teal',
  smartphone: 'purple',
  wifi: 'purple',
  plug: 'amber',
  droplet: 'blue',
  'paw-print': 'olive',
  'graduation-cap': 'blue',
  baby: 'pink',
  dumbbell: 'teal',
  stethoscope: 'pink',
  pill: 'pink',
  shield: 'olive',
  gift: 'pink',
  church: 'purple',
  'hand-heart': 'pink',
  'heart-handshake': 'clay',
  shirt: 'purple',
  plane: 'blue',
  film: 'purple',
  'gamepad-2': 'teal',
  music: 'purple',
  tv: 'purple',
  'book-open': 'olive',
  scissors: 'pink',
  wrench: 'olive',
  sofa: 'clay',
  briefcase: 'green',
  'hand-coins': 'green',
  banknote: 'green',
  shapes: 'purple',
  'piggy-bank': 'pink',
  landmark: 'olive',
  'credit-card': 'clay',
  receipt: 'amber',
  wallet: 'green',
  'calendar-arrow': 'teal',
};

/** A steady number from a name, so the same name always gets the same color. */
function nameHash(text: string): number {
  let hash = 0;
  for (const char of text) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return hash;
}

/**
 * The category's color: from its icon when there is a matching one, else picked from its name
 * (a category people added, like "Lottery", still gets its own steady color).
 */
export function colorKeyFor(input: IconInput): ColorKey {
  const key = iconKeyFor(input);
  const generic = key === 'receipt' || key === 'wallet' || key === 'landmark';
  const name = input.name?.trim().toLowerCase();
  if (generic && name) return COLOR_KEYS[nameHash(name) % COLOR_KEYS.length];
  return ICON_COLORS[key];
}

export interface IconInput {
  /** The icon saved on the category (e.g. 'shopping-cart'); 'circle' means none chosen. */
  icon?: string;
  /** The category or account name, used to guess an icon for ones people added. */
  name?: string;
  type: EntryType;
  /** For debt and savings entries: what kind of account it is. */
  accountType?: AccountType;
}

/**
 * The icon for an entry: the category's own icon when it has one, else a guess from its name
 * ("Pets" gets a paw print), else one for the kind of entry (a receipt for an expense).
 */
export function iconKeyFor({ icon, name, type, accountType }: IconInput): IconKey {
  if (icon && KNOWN.has(icon)) return icon as IconKey;
  const text = name?.toLowerCase().trim() ?? '';
  if (text) {
    for (const [pattern, key] of KEYWORDS) {
      if (pattern.test(text)) return key;
    }
  }
  if (accountType === 'credit_card') return 'credit-card';
  if (accountType === 'savings') return 'piggy-bank';
  if (accountType === 'debt') return 'landmark';
  switch (type) {
    case 'carry_over':
      return 'calendar-arrow';
    case 'income':
      return 'wallet';
    case 'savings_deposit':
    case 'savings_withdrawal':
      return 'piggy-bank';
    case 'debt_payment':
    case 'new_debt':
      return 'landmark';
    default:
      return 'receipt';
  }
}
