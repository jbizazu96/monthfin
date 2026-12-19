import type { en } from './en';

/** A word that changes with a number: "1 day" / "3 days". */
export interface Plural {
  one: string;
  other: string;
}

/** The shape of en.ts with every text loosened to `string`, so fr.ts must have the same keys. */
type Loosen<T> = T extends string
  ? string
  : T extends Plural
    ? Plural
    : { [K in keyof T]: Loosen<T[K]> };

export type Texts = Loosen<typeof en>;

/** Every key, written with dots: 'common.save', 'language.title'. */
export type TextKey = Keys<typeof en>;

type Keys<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string | Plural
    ? `${Prefix}${K}`
    : Keys<T[K], `${Prefix}${K}.`>;
}[keyof T & string];

/** Values put into `{name}` places; `count` also picks the plural. */
export type TextParams = Record<string, string | number>;
