// Every text the server sends people (emails, the partner push, error messages), in English and
// French (as in France). The app's own texts are in src/lib/i18n; keep the tone the same.
// Templates use {name} placeholders, filled by `fill`.

export type Lang = 'en' | 'fr';

/** A language from the app or a profile field: 'fr', or English for anything else. */
export function langOf(value: unknown): Lang {
  return value === 'fr' ? 'fr' : 'en';
}

/** users/{uid}: the language picked in Your account, else the phone's, else English. */
export function userLang(user: { language?: unknown; phoneLanguage?: unknown } | undefined): Lang {
  if (user?.language === 'en' || user?.language === 'fr') return user.language;
  return langOf(user?.phoneLanguage);
}

/**
 * A template with its {placeholders} filled. French puts a non-breaking space before ? ! : ;
 * (added to the template only, never to names people typed).
 */
export function fill(
  template: string,
  params: Record<string, string | number> = {},
  lang: Lang = 'en',
): string {
  const text = lang === 'fr' ? template.replace(/ ([?!:;])/g, ' $1') : template;
  return text.replace(/\{(\w+)\}/g, (all, key: string) =>
    Object.hasOwn(params, key) ? String(params[key]) : all,
  );
}

/** "Alex’s" / "d’Alex", "de Bo" (French elides before a vowel). */
export function whose(name: string, lang: Lang): string {
  if (lang === 'en') return `${name}’s`;
  return /^[aeiouyhàâäéèêëîïôöùûü]/i.test(name) ? `d’${name}` : `de ${name}`;
}

const en = {
  months: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
  shortMonths: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  /** "Dec 26" */
  shortDate: '{month} {day}',
  /** "Mar 26, 2027" */
  longDate: '{month} {day}, {year}',
  layout: {
    tagline: 'Your money, one month at a time.',
    noBank: 'MonthFin never connects to your bank.',
    buttonNotWorking: 'Button not working? Copy this link into your browser:',
    openApp: 'Open MonthFin',
  },
  hi: 'Hi {name},',
  hiNoName: 'Hi,',
  yourPartner: 'Your partner',
  yourPartnerWhose: 'Your partner’s',
  someone: 'Someone',
  yourBudget: 'your budget',
  verify: {
    subject: 'Confirm your email for MonthFin',
    preview: 'One tap to confirm your email.',
    title: 'Confirm your email',
    body: '{hi} welcome to MonthFin. Tap the button to confirm this is your email address. It keeps your account safe and lets us send you payday reminders.',
    button: 'Confirm email',
    footer:
      'You got this because someone signed up for MonthFin with this email. If it wasn’t you, you can ignore it.',
  },
  reset: {
    subject: 'Reset your MonthFin password',
    preview: 'Pick a new password. The link works for 1 hour.',
    title: 'Reset your password',
    body: '{hi} we got a request to reset the password for {email}. Tap the button to pick a new one. The link works for 1 hour.',
    button: 'Reset password',
    footer: 'Didn’t ask for this? You can ignore this email. Your password stays the same.',
  },
  payday: {
    subject: 'It’s payday',
    preview: 'Log what came in, so this month’s money left is right.',
    title: 'Happy payday, {name}!',
    titleNoName: 'Happy payday!',
    body1:
      'Your paycheck is due today. Open MonthFin on your phone and log what came in, so your money left this month is right.',
    body2: 'It only takes a few seconds, and it keeps your plan for the month on track.',
    footer:
      'You get this on paydays you set up in MonthFin. You can also turn it off in MonthFin: Profile, then Reminders, then “Payday email”.',
    stop: 'Stop payday emails',
  },
  checkin: {
    subject: 'Time for your {ofMonth} check-in',
    preview: 'Look back at {month} and plan {next}.',
    title: 'Time for your month-end check-in',
    body1:
      '{hi} {month} is almost over. Open MonthFin on your phone to look back at how the month went and plan {next}.',
    body2: 'It takes about five minutes, and a little planning now makes next month easier.',
    subjectLate: 'Time to plan {next}',
    previewLate: '{month} is done. Look back and set your plan for {next}.',
    titleLate: 'Your month-end check-in is waiting',
    body1Late:
      '{hi} {month} is over. Open MonthFin on your phone to look back at how it went and set your plan for {next}.',
    footer:
      'You get this 2 days before the month ends, then on the 1st, 3rd and 5th until your check-in is done. You can also turn it off in MonthFin: Profile, then Reminders, then “Check-in email”.',
    stop: 'Stop check-in emails',
  },
  welcome: {
    subject: 'Welcome to MonthFin',
    preview: 'Your budget is ready. Here’s how to get the most from it.',
    title: 'Welcome, {name}!',
    titleNoName: 'Welcome to MonthFin!',
    joined: 'You’re in! You now share a budget with your household. Here’s how to get going:',
    ready: 'Your budget is ready. Here’s how to get going:',
    step1: 'Log as you go: tap + and add an expense in a few seconds.',
    step2: 'Check Home to see how much money is left this month.',
    step3: 'At the end of the month, do the check-in to look back and plan the next one.',
    invite: 'Budgeting with someone? Invite them from Profile, then Household members.',
    reply: 'Questions or ideas? Just reply to this email.',
    footer: 'You got this because you set up MonthFin. We send it only once.',
  },
  passwordChanged: {
    subject: 'Your MonthFin password was changed',
    preview: 'If this was you, there’s nothing to do.',
    title: 'Your password was changed',
    body1:
      '{hi} the password for {email} was just changed. If this was you, there’s nothing to do.',
    body2:
      'Wasn’t you? Open MonthFin, tap “Forgot password?” to pick a new password right away, and write to info@monthfin.com so we can help.',
    footer: 'We send this every time the password changes, to keep your account safe.',
  },
  deleted: {
    subject: 'Your MonthFin account is deleted',
    preview: 'Your account and your personal data are gone.',
    title: 'Your account is deleted',
    body1:
      '{hi} your MonthFin account is deleted, along with your settings, Coach chats and other personal data. If you shared a budget, the entries you logged stay with that household.',
    body2: 'Thanks for using MonthFin. You’re welcome back any time.',
    body3: 'Didn’t delete your account? Write to info@monthfin.com right away.',
    footer: 'This is the last email we send to this address.',
  },
  feedbackReply: {
    subject: 'Re: your message to MonthFin',
    preview: 'A reply from the MonthFin team.',
    title: 'A reply from MonthFin',
    youWrote: 'You wrote on {date}:',
    youWroteNoDate: 'You wrote:',
    signoff: 'The MonthFin team',
    footer:
      'You get this because you sent us a message from the MonthFin app. Just reply to this email to write back.',
  },
  memberJoined: {
    subject: '{member} joined your MonthFin budget',
    preview: '{member} used your invite code.',
    title: '{member} joined your budget',
    body1:
      '{hi} {member} used your invite code and now shares “{household}” with you. You’ll both see the same budget and entries.',
    body2:
      'Don’t know who this is? Open MonthFin, then Profile, then Household members, and tap Remove.',
    footer: 'You got this because you own this budget in MonthFin.',
    open: 'See Household members',
  },
  coupleEndedPartner: {
    subject: '{whose} MonthFin Pro Couple plan has ended',
    preview: 'You keep MonthFin Pro and your shared budget until {until}.',
    title: 'Your shared plan has ended',
    body1:
      '{hi} {whose} MonthFin Pro Couple plan has ended. Nothing changes for now: you keep MonthFin Pro and your shared budget until {until}.',
    body2:
      'If {owner} renews before then, everything carries on. If not, you’ll continue with your own budget, on a plan of your own. The entries you logged stay in the shared budget.',
    footer: 'You got this because you share a budget in MonthFin.',
  },
  coupleEndedOwner: {
    subject: 'Your MonthFin Pro Couple plan has ended',
    preview: '{partner} keeps your shared budget until {until}.',
    title: 'Your Pro Couple plan has ended',
    body1:
      '{hi} your MonthFin Pro Couple plan has ended. {partner} keeps MonthFin Pro and your shared budget until {until}.',
    body2:
      'To keep budgeting together, renew Pro Couple in MonthFin: Profile, then Your plan. Your budget and entries stay either way.',
    footer: 'You got this because you own this budget in MonthFin.',
  },
  planGiven: {
    subject: 'You’ve got {plan}, on us',
    preview: 'A gift from the MonthFin team, until {until}. Nothing to pay.',
    title: 'A gift from the MonthFin team',
    body1:
      '{hi} we’ve given you {plan} until {until}. It’s on us: nothing to pay, and it doesn’t renew.',
    body2: 'It’s already on in the app. There’s nothing to do: just open MonthFin.',
    couple:
      'Once your partner joins your budget (Profile, then Household members), they get MonthFin Pro too.',
    body3:
      'When it ends, you can pick a plan in the app to keep going. Everything you log stays yours.',
    footer: 'You got this because the MonthFin team gave you a plan.',
  },
  giftEnded: {
    subject: 'Your {plan} gift has ended',
    preview: 'Everything you logged is still in MonthFin.',
    title: 'Your gift has ended',
    body1: '{hi} the {plan} we gave you has ended. Thank you for using MonthFin!',
    body2:
      'Everything you logged is still there to see. To add and change things again, pick a plan in the app: Profile, then Your plan.',
    footer: 'You got this because the MonthFin team gave you a plan.',
  },
  wins: {
    subjectOne: 'Kudos! {title}',
    subjectMany: 'Kudos! {count} new wins',
    title: 'Way to go, {name}!',
    titleNoName: 'Way to go!',
    earnedOne: 'You just earned a new win in MonthFin:',
    earnedMany: 'You just earned {count} new wins in MonthFin:',
    seeAll: 'Small steps add up. See all your wins in MonthFin: Profile, then Wins.',
    footer:
      'You get this when you earn a win. You can also turn it off in MonthFin: Profile, then Reminders, then “Wins email”.',
    stop: 'Stop wins emails',
    streak: '{count}-day streak',
    streakLine: 'You logged {count} days in a row.',
    firstCheckin: 'First check-in',
    firstCheckinLine: 'You did your first monthly check-in.',
    steady: 'Steady planner',
    steadyLine: '{count} monthly check-ins in a row.',
    debtFirst: 'First debt paid off',
    debtFirstLine: 'One of your debts is paid off.',
    cards: 'Cards paid off',
    cardsLine: 'Every credit card is paid off.',
    debtFree: 'Debt-free',
    debtFreeLine: 'No debt left. That’s huge.',
    yourGoal: 'your goal',
    reached: '{goal} reached',
    reachedLine: 'You reached {goal}. You did it!',
    halfway: 'Halfway to {goal}',
    halfwayLine: 'You’re halfway to {goal}. Keep going!',
    percent: '{goal}: {percent}% there',
    percentLine: 'You’re {percent}% of the way to {goal}.',
    best: 'Best month',
    bestLine: '{month} was your best month yet.',
    under: 'Under plan',
    underLine: 'Every category stayed within plan in {month}.',
  },
  partnerPush: {
    title: '{name} logged a big expense',
    body: 'Open MonthFin to see it.',
  },
  errors: {
    signIn: 'Please sign in first.',
    noHousehold: 'Set up your household first.',
    notInHousehold: 'You are not in this household.',
    noCode: 'Could not make a code. Please try again.',
    chooseWho: 'Choose who to remove.',
    codeShape: 'Enter the 6-character code from the invite.',
    addName: 'Add your first name.',
    questionLong: 'Questions can be up to 500 characters.',
    meetCoach: 'Meet Coach first.',
    chatDeleted: 'That chat was deleted.',
    paywall: 'You’ve used this month’s Coach questions on MonthFin Essential.',
    paywallToday: 'You’ve used today’s Coach questions on MonthFin Essential.',
    noPlan: 'Coach comes with a MonthFin plan. Start your free trial or pick a plan to ask.',
    dailyCap: 'That’s all the questions for today. Coach is back tomorrow.',
    monthCap: 'That’s all of this month’s MonthFin Pro questions. They come back on the 1st.',
    coachUnavailable: 'Coach couldn’t answer just now. Try again in a moment.',
    chartsPro: 'Charts come with MonthFin Pro.',
    coachPaused:
      'Coach is taking a short break. Your entries still save. Try again a little later.',
    emailFailed: 'We couldn’t send the email. Please try again.',
    validEmail: 'Enter a valid email.',
    justSent: 'We just sent one. Check your inbox, or try again in an hour.',
    invite: {
      'not-owner': 'Only the person who set up the household can invite people.',
      'needs-couple': 'Inviting your partner comes with MonthFin Pro Couple.',
      full: 'Your household is full, so there’s no code to share.',
    },
    remove: {
      'not-owner': 'Only the person who set up the household can remove people.',
      'is-owner': 'The person who set up the household can’t be removed.',
      'not-member': 'That person isn’t in this household anymore.',
    },
    join: {
      'not-found': 'That code doesn’t match an invite. Check it and try again.',
      expired: 'That code has expired. Ask for a new one from Profile → Household members.',
      'already-member': 'You’re already in this household.',
      'has-household':
        'You already have your own household. To join this one, delete your account first or use a different account.',
      'household-full': 'This household is full.',
      'too-many-tries':
        'Too many codes that didn’t work. Wait an hour, then try again with the code from your invite.',
    },
  },
};

export type Words = typeof en;

const fr: Words = {
  months: [
    'janvier',
    'février',
    'mars',
    'avril',
    'mai',
    'juin',
    'juillet',
    'août',
    'septembre',
    'octobre',
    'novembre',
    'décembre',
  ],
  shortMonths: [
    'janv.',
    'févr.',
    'mars',
    'avr.',
    'mai',
    'juin',
    'juil.',
    'août',
    'sept.',
    'oct.',
    'nov.',
    'déc.',
  ],
  shortDate: '{day} {month}',
  longDate: '{day} {month} {year}',
  layout: {
    tagline: 'Votre argent, un mois à la fois.',
    noBank: 'MonthFin ne se connecte jamais à votre banque.',
    buttonNotWorking: 'Le bouton ne marche pas ? Copiez ce lien dans votre navigateur :',
    openApp: 'Ouvrir MonthFin',
  },
  hi: 'Bonjour {name},',
  hiNoName: 'Bonjour,',
  yourPartner: 'Votre partenaire',
  yourPartnerWhose: 'de votre partenaire',
  someone: 'Quelqu’un',
  yourBudget: 'votre budget',
  verify: {
    subject: 'Confirmez votre e-mail pour MonthFin',
    preview: 'Un geste pour confirmer votre e-mail.',
    title: 'Confirmez votre e-mail',
    body: '{hi} bienvenue sur MonthFin. Touchez le bouton pour confirmer que cette adresse e-mail est bien la vôtre. Cela protège votre compte et nous permet de vous envoyer les rappels de paie.',
    button: 'Confirmer l’e-mail',
    footer:
      'Vous recevez cet e-mail car quelqu’un s’est inscrit sur MonthFin avec cette adresse. Si ce n’est pas vous, vous pouvez l’ignorer.',
  },
  reset: {
    subject: 'Réinitialisez votre mot de passe MonthFin',
    preview: 'Choisissez un nouveau mot de passe. Le lien est valable 1 heure.',
    title: 'Réinitialisez votre mot de passe',
    body: '{hi} nous avons reçu une demande de réinitialisation du mot de passe pour {email}. Touchez le bouton pour en choisir un nouveau. Le lien est valable 1 heure.',
    button: 'Réinitialiser le mot de passe',
    footer:
      'Vous n’avez rien demandé ? Vous pouvez ignorer cet e-mail. Votre mot de passe ne change pas.',
  },
  payday: {
    subject: 'C’est jour de paie',
    preview: 'Notez ce qui est arrivé, pour que votre reste du mois soit juste.',
    title: 'Bonne paie, {name} !',
    titleNoName: 'Bonne paie !',
    body1:
      'Votre paie arrive aujourd’hui. Ouvrez MonthFin sur votre téléphone et notez ce qui est arrivé, pour que votre reste du mois soit juste.',
    body2: 'Cela ne prend que quelques secondes, et votre plan du mois reste sur la bonne voie.',
    footer:
      'Vous recevez cet e-mail les jours de paie configurés dans MonthFin. Vous pouvez aussi le désactiver dans MonthFin : Profil, puis Rappels, puis « E-mail de paie ».',
    stop: 'Ne plus recevoir les e-mails de paie',
  },
  checkin: {
    subject: 'C’est l’heure du bilan {ofMonth}',
    preview: 'Revenez sur {month} et préparez {next}.',
    title: 'C’est l’heure du bilan du mois',
    body1:
      '{hi} {month} touche à sa fin. Ouvrez MonthFin sur votre téléphone pour voir comment s’est passé le mois et préparer {next}.',
    body2:
      'Cela prend environ cinq minutes, et un peu de préparation maintenant rend le mois prochain plus simple.',
    subjectLate: 'C’est le moment de préparer {next}',
    previewLate: 'Le mois de {month} est terminé. Faites le point et fixez votre plan pour {next}.',
    titleLate: 'Votre bilan du mois vous attend',
    body1Late:
      '{hi} Le mois de {month} est terminé. Ouvrez MonthFin sur votre téléphone pour voir comment il s’est passé et fixer votre plan pour {next}.',
    footer:
      'Vous recevez cet e-mail 2 jours avant la fin du mois, puis le 1er, le 3 et le 5 tant que le bilan n’est pas fait. Vous pouvez aussi le désactiver dans MonthFin : Profil, puis Rappels, puis « E-mail du bilan ».',
    stop: 'Ne plus recevoir les e-mails du bilan',
  },
  welcome: {
    subject: 'Bienvenue sur MonthFin',
    preview: 'Votre budget est prêt. Voici comment en tirer le meilleur.',
    title: 'Bienvenue, {name} !',
    titleNoName: 'Bienvenue sur MonthFin !',
    joined:
      'C’est fait ! Vous partagez maintenant un budget avec votre foyer. Voici comment démarrer :',
    ready: 'Votre budget est prêt. Voici comment démarrer :',
    step1: 'Notez au fur et à mesure : touchez + et ajoutez une dépense en quelques secondes.',
    step2: 'Regardez l’Accueil pour voir combien il vous reste ce mois-ci.',
    step3: 'À la fin du mois, faites le bilan pour revenir sur le mois et préparer le suivant.',
    invite:
      'Vous gérez votre budget à deux ? Invitez l’autre personne depuis Profil, puis Membres du foyer.',
    reply: 'Des questions ou des idées ? Répondez simplement à cet e-mail.',
    footer:
      'Vous recevez cet e-mail car vous avez configuré MonthFin. Nous ne l’envoyons qu’une fois.',
  },
  passwordChanged: {
    subject: 'Votre mot de passe MonthFin a été changé',
    preview: 'Si c’était vous, vous n’avez rien à faire.',
    title: 'Votre mot de passe a été changé',
    body1:
      '{hi} le mot de passe de {email} vient d’être changé. Si c’était vous, vous n’avez rien à faire.',
    body2:
      'Ce n’était pas vous ? Ouvrez MonthFin, touchez « Mot de passe oublié ? » pour en choisir un nouveau tout de suite, et écrivez à info@monthfin.com pour que nous puissions vous aider.',
    footer:
      'Nous envoyons cet e-mail à chaque changement de mot de passe, pour protéger votre compte.',
  },
  deleted: {
    subject: 'Votre compte MonthFin est supprimé',
    preview: 'Votre compte et vos données personnelles ont été effacés.',
    title: 'Votre compte est supprimé',
    body1:
      '{hi} votre compte MonthFin est supprimé, avec vos réglages, vos conversations avec Coach et vos autres données personnelles. Si vous partagiez un budget, les opérations que vous avez saisies restent dans ce foyer.',
    body2: 'Merci d’avoir utilisé MonthFin. Vous pouvez revenir à tout moment.',
    body3: 'Vous n’avez pas supprimé votre compte ? Écrivez tout de suite à info@monthfin.com.',
    footer: 'C’est le dernier e-mail que nous envoyons à cette adresse.',
  },
  feedbackReply: {
    subject: 'Re : votre message à MonthFin',
    preview: 'Une réponse de l’équipe MonthFin.',
    title: 'Une réponse de MonthFin',
    youWrote: 'Vous avez écrit le {date} :',
    youWroteNoDate: 'Vous avez écrit :',
    signoff: 'L’équipe MonthFin',
    footer:
      'Vous recevez cet e-mail parce que vous nous avez écrit depuis l’application MonthFin. Répondez simplement à cet e-mail pour nous écrire.',
  },
  memberJoined: {
    subject: '{member} a rejoint votre budget MonthFin',
    preview: '{member} a utilisé votre code d’invitation.',
    title: '{member} a rejoint votre budget',
    body1:
      '{hi} {member} a utilisé votre code d’invitation et partage maintenant « {household} » avec vous. Vous verrez tous les deux le même budget et les mêmes opérations.',
    body2:
      'Vous ne savez pas qui c’est ? Ouvrez MonthFin, puis Profil, puis Membres du foyer, et touchez Retirer.',
    footer: 'Vous recevez cet e-mail car vous êtes propriétaire de ce budget dans MonthFin.',
    open: 'Voir les membres du foyer',
  },
  coupleEndedPartner: {
    subject: 'La formule MonthFin Pro Couple {whose} est terminée',
    preview: 'Vous gardez MonthFin Pro et votre budget partagé jusqu’au {until}.',
    title: 'Votre formule partagée est terminée',
    body1:
      '{hi} la formule MonthFin Pro Couple {whose} est terminée. Rien ne change pour l’instant : vous gardez MonthFin Pro et votre budget partagé jusqu’au {until}.',
    body2:
      'Si {owner} la renouvelle d’ici là, tout continue. Sinon, vous continuerez avec votre propre budget, avec votre propre formule. Les opérations que vous avez saisies restent dans le budget partagé.',
    footer: 'Vous recevez cet e-mail car vous partagez un budget dans MonthFin.',
  },
  coupleEndedOwner: {
    subject: 'Votre formule MonthFin Pro Couple est terminée',
    preview: '{partner} garde votre budget partagé jusqu’au {until}.',
    title: 'Votre formule Pro Couple est terminée',
    body1:
      '{hi} votre formule MonthFin Pro Couple est terminée. {partner} garde MonthFin Pro et votre budget partagé jusqu’au {until}.',
    body2:
      'Pour continuer à gérer votre budget à deux, renouvelez Pro Couple dans MonthFin : Profil, puis Ma formule. Votre budget et vos opérations restent dans tous les cas.',
    footer: 'Vous recevez cet e-mail car vous êtes propriétaire de ce budget dans MonthFin.',
  },
  planGiven: {
    subject: 'MonthFin vous offre {plan}',
    preview: 'Un cadeau de l’équipe MonthFin, jusqu’au {until}. Rien à payer.',
    title: 'Un cadeau de l’équipe MonthFin',
    body1:
      '{hi} nous vous offrons {plan} jusqu’au {until}. C’est offert : rien à payer, et rien ne se renouvelle.',
    body2:
      'C’est déjà actif dans l’application. Vous n’avez rien à faire : ouvrez simplement MonthFin.',
    couple:
      'Une fois votre partenaire dans votre budget (Profil, puis Membres du foyer), il ou elle a aussi MonthFin Pro.',
    body3:
      'À la fin, vous pourrez choisir une formule dans l’application pour continuer. Tout ce que vous saisissez reste à vous.',
    footer: 'Vous recevez cet e-mail car l’équipe MonthFin vous a offert une formule.',
  },
  giftEnded: {
    subject: 'Votre cadeau {plan} est terminé',
    preview: 'Tout ce que vous avez saisi est toujours dans MonthFin.',
    title: 'Votre cadeau est terminé',
    body1:
      '{hi} la formule {plan} que nous vous avions offerte est terminée. Merci d’utiliser MonthFin !',
    body2:
      'Tout ce que vous avez saisi est toujours visible. Pour ajouter et modifier à nouveau, choisissez une formule dans l’application : Profil, puis Ma formule.',
    footer: 'Vous recevez cet e-mail car l’équipe MonthFin vous a offert une formule.',
  },
  wins: {
    subjectOne: 'Bravo ! {title}',
    subjectMany: 'Bravo ! {count} nouvelles victoires',
    title: 'Bravo, {name} !',
    titleNoName: 'Bravo !',
    earnedOne: 'Vous venez d’obtenir une nouvelle victoire dans MonthFin :',
    earnedMany: 'Vous venez d’obtenir {count} nouvelles victoires dans MonthFin :',
    seeAll:
      'Les petits pas comptent. Retrouvez toutes vos victoires dans MonthFin : Profil, puis Victoires.',
    footer:
      'Vous recevez cet e-mail quand vous obtenez une victoire. Vous pouvez aussi le désactiver dans MonthFin : Profil, puis Rappels, puis « E-mail des victoires ».',
    stop: 'Ne plus recevoir les e-mails des victoires',
    streak: '{count} jours d’affilée',
    streakLine: 'Vous avez fait vos saisies {count} jours d’affilée.',
    firstCheckin: 'Premier bilan',
    firstCheckinLine: 'Vous avez fait votre premier bilan mensuel.',
    steady: 'Planificateur régulier',
    steadyLine: '{count} bilans mensuels d’affilée.',
    debtFirst: 'Première dette remboursée',
    debtFirstLine: 'Une de vos dettes est remboursée.',
    cards: 'Cartes remboursées',
    cardsLine: 'Toutes vos cartes de crédit sont remboursées.',
    debtFree: 'Plus de dettes',
    debtFreeLine: 'Plus aucune dette. C’est énorme.',
    yourGoal: 'votre objectif',
    reached: '{goal} atteint',
    reachedLine: 'Vous avez atteint {goal}. Vous avez réussi !',
    halfway: 'À mi-chemin de {goal}',
    halfwayLine: 'Vous êtes à mi-chemin de {goal}. Continuez !',
    percent: '{goal} : {percent} % atteints',
    percentLine: 'Vous avez fait {percent} % du chemin vers {goal}.',
    best: 'Meilleur mois',
    bestLine: '{month} a été votre meilleur mois jusqu’ici.',
    under: 'Dans le budget',
    underLine: 'Chaque catégorie est restée dans son budget en {month}.',
  },
  partnerPush: {
    title: '{name} a noté une grosse dépense',
    body: 'Ouvrez MonthFin pour la voir.',
  },
  errors: {
    signIn: 'Connectez-vous d’abord.',
    noHousehold: 'Configurez d’abord votre foyer.',
    notInHousehold: 'Vous ne faites pas partie de ce foyer.',
    noCode: 'Impossible de créer un code. Réessayez.',
    chooseWho: 'Choisissez qui retirer.',
    codeShape: 'Saisissez le code de 6 caractères de l’invitation.',
    addName: 'Ajoutez votre prénom.',
    questionLong: 'Les questions peuvent faire jusqu’à 500 caractères.',
    meetCoach: 'Découvrez d’abord Coach.',
    chatDeleted: 'Cette conversation a été supprimée.',
    paywall: 'Vous avez utilisé les questions au Coach de ce mois-ci avec la formule Essential.',
    paywallToday:
      'Vous avez utilisé les questions au Coach d’aujourd’hui avec la formule Essential.',
    noPlan:
      'Coach est inclus dans les formules MonthFin. Commencez votre essai gratuit ou choisissez une formule.',
    dailyCap: 'C’est tout pour les questions d’aujourd’hui. Coach revient demain.',
    monthCap: 'C’est tout pour les questions MonthFin Pro de ce mois-ci. Elles reviennent le 1er.',
    coachUnavailable: 'Coach n’a pas pu répondre pour l’instant. Réessayez dans un moment.',
    chartsPro: 'Les graphiques sont inclus dans MonthFin Pro.',
    coachPaused:
      'Coach fait une courte pause. Vos opérations sont bien enregistrées. Réessayez un peu plus tard.',
    emailFailed: 'Nous n’avons pas pu envoyer l’e-mail. Réessayez.',
    validEmail: 'Saisissez une adresse e-mail valide.',
    justSent:
      'Nous venons d’en envoyer un. Regardez votre boîte de réception, ou réessayez dans une heure.',
    invite: {
      'not-owner': 'Seule la personne qui a créé le foyer peut inviter.',
      'needs-couple': 'Inviter votre partenaire est inclus dans MonthFin Pro Couple.',
      full: 'Votre foyer est complet : il n’y a pas de code à partager.',
    },
    remove: {
      'not-owner': 'Seule la personne qui a créé le foyer peut retirer quelqu’un.',
      'is-owner': 'La personne qui a créé le foyer ne peut pas être retirée.',
      'not-member': 'Cette personne ne fait plus partie de ce foyer.',
    },
    join: {
      'not-found': 'Ce code ne correspond à aucune invitation. Vérifiez-le et réessayez.',
      expired: 'Ce code a expiré. Demandez-en un nouveau depuis Profil → Membres du foyer.',
      'already-member': 'Vous faites déjà partie de ce foyer.',
      'has-household':
        'Vous avez déjà votre propre foyer. Pour rejoindre celui-ci, supprimez d’abord votre compte ou utilisez un autre compte.',
      'household-full': 'Ce foyer est complet.',
      'too-many-tries':
        'Trop de codes qui n’ont pas marché. Attendez une heure, puis réessayez avec le code de votre invitation.',
    },
  },
};

export function words(lang: Lang): Words {
  return lang === 'fr' ? fr : en;
}

/** "Mar 26, 2027" / "26 mars 2027" from 'YYYY-MM-DD'. */
export function longDate(day: string, lang: Lang = 'en'): string {
  const [year, month, date] = day.split('-').map(Number);
  const w = words(lang);
  return fill(w.longDate, {
    month: w.months[(month ?? 1) - 1] ?? '',
    day: date ?? '',
    year: year ?? '',
  }).trim();
}

/** "Dec 26" / "26 déc." from 'YYYY-MM-DD' (no time zones involved). */
export function shortDate(day: string, lang: Lang = 'en'): string {
  const [, month, date] = day.split('-').map(Number);
  const w = words(lang);
  return fill(w.shortDate, {
    month: w.shortMonths[(month ?? 1) - 1] ?? '',
    day: date ?? '',
  }).trim();
}

/** "December" / "décembre" for a month number 1-12. */
export function monthWord(month: number, lang: Lang = 'en'): string {
  return words(lang).months[month - 1] ?? '';
}
