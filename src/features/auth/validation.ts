import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .min(1, 'Enter your email.')
  .email('That email doesn’t look right.');

/** At least 8 characters with a letter and a number. Firebase also enforces its own minimum. */
export const newPasswordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128, 'That password is too long.')
  .regex(/[A-Za-z]/, 'Add at least one letter.')
  .regex(/\d/, 'Add at least one number.');

const nameSchema = (empty: string) =>
  z.string().trim().min(1, empty).max(60, 'That name is too long.');

export const signUpSchema = z
  .object({
    firstName: nameSchema('Enter your first name.'),
    lastName: nameSchema('Enter your last name.'),
    email: emailSchema,
    password: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((form) => form.confirmPassword === form.password, {
    path: ['confirmPassword'],
    message: 'The passwords don’t match.',
  });
export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.'),
});

export type FieldErrors<T> = Partial<Record<keyof T, string>>;

/** The first message for each field, for showing under the inputs. */
export function fieldErrors<T extends Record<string, unknown>>(
  error: z.ZodError<T>,
): FieldErrors<T> {
  const out: FieldErrors<T> = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as keyof T | undefined;
    if (field !== undefined && out[field] === undefined) out[field] = issue.message;
  }
  return out;
}
