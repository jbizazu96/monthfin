// The page the "Confirm email" and "Reset password" email buttons open
// (https://www.monthfin.com/auth/action?mode=...&oobCode=...&apiKey=...).
// It talks straight to Firebase Authentication's REST API, so no outside code is loaded.
// Nothing from the link is stored or sent anywhere else.

const IDENTITY = 'https://identitytoolkit.googleapis.com/v1';
// MonthFin's own reset email (sendPasswordReset, the same one the app's "Forgot password?" uses).
const RESET_FUNCTION = 'https://us-central1-monthfin.cloudfunctions.net/sendPasswordReset';
const PASSWORD_CHANGED_FUNCTION = 'https://us-central1-monthfin.cloudfunctions.net/passwordChanged';

const params = new URLSearchParams(location.search);
const mode = params.get('mode');
const oobCode = params.get('oobCode');
const apiKey = params.get('apiKey');

// The code is a one-time secret: take it out of the address bar (and so the history).
history.replaceState(null, '', location.pathname);

/** Show one section of the page. */
function show(id) {
  for (const section of document.querySelectorAll('section')) section.hidden = section.id !== id;
  document.getElementById(id)?.querySelector('h1')?.focus?.();
}

function problem(title, text) {
  document.getElementById('problem-title').textContent = title;
  document.getElementById('problem-text').textContent = text;
  show('problem');
}

/** Firebase's error code (like EXPIRED_OOB_CODE), or ''. */
async function call(path, body) {
  const response = await fetch(`${IDENTITY}/${path}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const code = String(data?.error?.message ?? 'UNKNOWN').split(' ')[0];
    throw Object.assign(new Error(code), { code });
  }
  return data;
}

/**
 * A brand-new link can be "invalid" for a minute or two right after the email arrives: Firebase
 * hasn't finished saving the code everywhere yet. So check again for a while before giving up.
 * Expired or used links answer differently (or keep failing) and still show the problem.
 */
const NEW_LINK_WAIT_MS = 2 * 60 * 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function checkLink(path, body) {
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      return await call(path, body);
    } catch (error) {
      if (error?.code !== 'INVALID_OOB_CODE' || Date.now() - started > NEW_LINK_WAIT_MS) {
        throw error;
      }
      document.getElementById('loading-text').textContent =
        'Getting your link ready. Right after the email arrives this can take a minute or two.';
      await sleep(Math.min(3000 * attempt, 15000));
    }
  }
}

function linkProblem(error) {
  if (error?.code === 'EXPIRED_OOB_CODE' || error?.code === 'INVALID_OOB_CODE') {
    if (mode === 'resetPassword') {
      problem(
        'This link doesn’t work anymore',
        'It may have expired or been used already. Enter your email and we’ll send you a new one.',
      );
      offerNewResetLink();
      return;
    }
    problem(
      'This link doesn’t work anymore',
      'It may have expired or been used already. Open MonthFin to ask for a new one.',
    );
  } else if (error?.code === 'USER_DISABLED') {
    problem('This account is turned off', 'Write to info@monthfin.com and we’ll help.');
  } else {
    problem(
      'Something went wrong',
      'Check your connection, then tap the button in the email again.',
    );
  }
}

/**
 * An old reset link: send a new one right here. The link can't say which email it was for, so
 * they type it. The answer is the same whether or not the email has an account.
 */
function offerNewResetLink() {
  const form = document.getElementById('resend-form');
  const input = document.getElementById('resend-email');
  const errorBox = document.getElementById('resend-error');
  const submit = document.getElementById('resend-submit');
  const sent = document.getElementById('resend-sent');
  form.hidden = false;

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = input.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      errorBox.textContent = 'Enter the email you use for MonthFin.';
      errorBox.hidden = false;
      input.parentElement.classList.add('bad');
      return;
    }
    errorBox.hidden = true;
    input.parentElement.classList.remove('bad');
    submit.disabled = true;
    submit.textContent = 'Sending…';
    try {
      const response = await fetch(RESET_FUNCTION, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ data: { email } }),
      });
      if (!response.ok) throw new Error(String(response.status));
    } catch {
      submit.disabled = false;
      submit.textContent = 'Send a new link';
      errorBox.textContent = 'We couldn’t send it. Check your connection and try again.';
      errorBox.hidden = false;
      return;
    }
    form.hidden = true;
    document.getElementById('problem-title').textContent = 'Check your email';
    document.getElementById('problem-text').hidden = true;
    sent.textContent = `If ${email} has a MonthFin account, a new link to pick a password is on its way. It can take a minute; check your spam folder too.`;
    sent.hidden = false;
  });
}

/** Same rule as sign-up in the app: 8+ characters with a letter and a number. */
function passwordProblem(password, confirm) {
  if (password.length < 8) return 'Use at least 8 characters.';
  if (password.length > 128) return 'That password is too long.';
  if (!/[A-Za-z]/.test(password)) return 'Add at least one letter.';
  if (!/\d/.test(password)) return 'Add at least one number.';
  if (password !== confirm) return 'The passwords don’t match.';
  return null;
}

async function verifyEmail() {
  try {
    await checkLink('accounts:update', { oobCode });
    show('verified');
  } catch (error) {
    linkProblem(error);
  }
}

/** "Your password was changed" email (passwordChanged function). Best effort: never blocks. */
function tellPasswordChanged(email) {
  if (!email) return;
  fetch(PASSWORD_CHANGED_FUNCTION, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ data: { email } }),
    keepalive: true,
  }).catch(() => undefined);
}

async function resetPassword() {
  let accountEmail = '';
  try {
    const { email } = await checkLink('accounts:resetPassword', { oobCode });
    accountEmail = email ?? '';
    document.getElementById('reset-email').textContent = email ?? 'your account';
    show('reset');
    document.getElementById('password').focus();
  } catch (error) {
    linkProblem(error);
    return;
  }

  const form = document.getElementById('reset-form');
  const errorBox = document.getElementById('reset-error');
  const submit = document.getElementById('reset-submit');

  for (const button of document.querySelectorAll('.show')) {
    button.addEventListener('click', () => {
      const input = document.getElementById(button.dataset.for);
      const hidden = input.type === 'password';
      input.type = hidden ? 'text' : 'password';
      button.textContent = hidden ? 'Hide' : 'Show';
      button.setAttribute('aria-label', hidden ? 'Hide password' : 'Show password');
    });
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = document.getElementById('password').value;
    const confirm = document.getElementById('confirm').value;
    const why = passwordProblem(password, confirm);
    for (const field of document.querySelectorAll('.field')) field.classList.toggle('bad', !!why);
    if (why) {
      errorBox.textContent = why;
      errorBox.hidden = false;
      return;
    }
    errorBox.hidden = true;
    submit.disabled = true;
    submit.textContent = 'Saving…';
    try {
      await call('accounts:resetPassword', { oobCode, newPassword: password });
      show('changed');
      tellPasswordChanged(accountEmail);
    } catch (error) {
      submit.disabled = false;
      submit.textContent = 'Save new password';
      if (error?.code === 'WEAK_PASSWORD') {
        errorBox.textContent = 'Pick a stronger password.';
        errorBox.hidden = false;
      } else {
        linkProblem(error);
      }
    }
  });
}

if (!oobCode || !apiKey) {
  problem('This link isn’t complete', 'Tap the button in the email again, or ask for a new one.');
} else if (mode === 'verifyEmail') {
  verifyEmail();
} else if (mode === 'resetPassword') {
  resetPassword();
} else {
  problem('This link isn’t for MonthFin', 'Open MonthFin to ask for a new one.');
}
