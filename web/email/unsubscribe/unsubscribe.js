// The page a reminder email's "Stop payday emails" / "Stop check-in emails" link opens
// (https://monthfin.web.app/email/unsubscribe/?u=...&k=...&t=...). Nothing changes until the
// person taps the button, so a mail scanner opening the link can't unsubscribe anyone.

const ENDPOINT = 'https://us-central1-monthfin.cloudfunctions.net/emailUnsubscribe';

const KINDS = {
  payday: { name: 'payday emails', setting: 'Payday email' },
  checkin: { name: 'check-in emails', setting: 'Check-in email' },
  wins: { name: 'wins emails', setting: 'Wins email' },
};

const params = new URLSearchParams(location.search);
const u = params.get('u') ?? '';
const k = params.get('k') ?? '';
const t = params.get('t') ?? '';
const kind = Object.hasOwn(KINDS, k) ? KINDS[k] : null;

// The link holds a secret: take it out of the address bar (and so the history).
history.replaceState(null, '', location.pathname);

function show(id) {
  for (const section of document.querySelectorAll('section')) section.hidden = section.id !== id;
}

if (!u || !t || !kind) {
  show('problem');
} else {
  document.getElementById('ask-title').textContent = `Stop ${kind.name}?`;
  document.getElementById('ask-text').textContent =
    `You won’t get MonthFin ${kind.name} anymore. You can turn them back on any time in MonthFin: Profile, then Reminders, then “${kind.setting}”.`;
  const button = document.getElementById('stop');
  button.textContent = `Stop ${kind.name}`;
  const errorBox = document.getElementById('ask-error');

  button.addEventListener('click', async () => {
    button.disabled = true;
    button.textContent = 'One moment…';
    errorBox.hidden = true;
    try {
      const response = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ u, k, t }),
      });
      if (response.status === 400 || response.status === 403) {
        show('problem');
        return;
      }
      if (!response.ok) throw new Error(String(response.status));
      document.getElementById('done-text').textContent =
        `You won’t get ${kind.name} anymore. To turn them back on: MonthFin, Profile, Reminders, “${kind.setting}”.`;
      show('done');
    } catch {
      button.disabled = false;
      button.textContent = `Stop ${kind.name}`;
      errorBox.textContent = 'That didn’t work. Check your connection and try again.';
      errorBox.hidden = false;
    }
  });
}
