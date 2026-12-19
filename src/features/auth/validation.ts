import { z } from 'zod';

import { t, type TextKey } from '@/lib/i18n';

// Messages are text keys (the schemas are made once); fieldErrors turns them into words.

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'auth.errors.emailEmpty')
  .email('auth.errors.emailBad');

/** At least 8 characters with a letter and a number. Firebase also enforces its own minimum. */
export const newPasswordSchema = z
  .string()
  .min(8, 'auth.errors.passwordShort')
  .max(128, 'auth.errors.passwordLong')
  .regex(/[A-Za-z]/, 'auth.errors.passwordLetter')
  .regex(/\d/, 'auth.errors.passwordNumber');

const nameSchema = (empty: TextKey) =>
  z.string().trim().min(1, empty).max(60, 'auth.errors.nameLong');

export const signUpSchema = z
  .object({
    firstName: nameSchema('auth.errors.firstNameEmpty'),
    lastName: nameSchema('auth.errors.lastNameEmpty'),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((form) => form.confirmPassword === form.password, {
    path: ['confirmPassword'],
    message: 'auth.errors.noMatch',
  });
export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'auth.errors.passwordEmpty'),
});

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

/** The first message for each field, in the person's language, for showing under the inputs. */
export function fieldErrors<T extends Record<string, unknown>>(
  error: z.ZodError<T>,
): FieldErrors<T> {
  const out: FieldErrors<T> = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof T | undefined;
    if (field !== undefined && out[field] === undefined) out[field] = t(issue.message as TextKey);
  }
  return out;
}

/** The first message of a failed check, in the person's language. */
export function firstError(error: z.ZodError): string | undefined {
  const issue = error.issues[0];
  return issue ? t(issue.message as TextKey) : undefined;
}
