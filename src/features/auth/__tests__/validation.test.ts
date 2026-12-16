import { fieldErrors, signInSchema, signUpSchema } from '../validation';

const good = {
  firstName: 'Josue',
  lastName: 'Bizazu',
  email: ' josue@example.com ',
  password: 'family2026',
  confirmPassword: 'family2026',
};

describe('sign up validation', () => {
  it('accepts a full, correct form and trims names and email', () => {
    const result = signUpSchema.safeParse({ ...good, firstName: ' Josue ' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.firstName).toBe('Josue');
      expect(result.data.email).toBe('josue@example.com');
    }
  });

  it('explains what is wrong, one message per field', () => {
    const result = signUpSchema.safeParse({
      firstName: ' ',
      lastName: '',
      email: 'nope',
      password: 'short',
      confirmPassword: 'short',
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({
        firstName: 'Enter your first name.',
        lastName: 'Enter your last name.',
        email: 'That email doesn’t look right.',
        password: 'Use at least 8 characters.',
      });
    }
  });

  it('needs a letter and a number in the password', () => {
    const check = (password: string) =>
      signUpSchema.safeParse({ ...good, password, confirmPassword: password }).success;
    expect(check('12345678')).toBe(false);
    expect(check('abcdefgh')).toBe(false);
  });

  it('needs the two passwords to match', () => {
    const result = signUpSchema.safeParse({ ...good, confirmPassword: 'family2027' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(fieldErrors(result.error)).toEqual({ confirmPassword: 'The passwords don’t match.' });
    }
  });
});

describe('sign in validation', () => {
  it('only needs some password (the server checks it)', () => {
    expect(signInSchema.safeParse({ email: 'a@b.co', password: 'x' }).success).toBe(true);
    expect(signInSchema.safeParse({ email: '', password: '' }).success).toBe(false);
  });
});
