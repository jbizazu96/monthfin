import { router } from 'expo-router';

import { COACH_QUESTION_MAX_CHARS } from '@/lib/coach';

/**
 * The question this app itself asked Coach to send (a chip). A link from outside the app (a
 * website, another app) can carry a question too, but it isn't here: Coach then only puts it
 * in the question box, and the person decides whether to send it.
 */
let fromApp: { at: string; question: string } | null = null;

/**
 * Open the Coach tab. With a question (Activity chips), Coach sends it in a new chat, right
 * after Meet Coach the first time. `at` makes each tap a new link, so the same chip works twice.
 */
export function openCoach(question?: string): void {
  const at = String(Date.now());
  fromApp = question ? { at, question } : null;
  router.navigate({
    pathname: '/coach',
    params: question ? { q: question, at } : { thread: 'new', at },
  });
}

/** Whether a link's question came from openCoach in this app (the latest chip tapped). */
export function isAppQuestion(at: string | undefined, question: string): boolean {
  return fromApp !== null && fromApp.at === at && fromApp.question === question;
}

/** A question from outside the app, as it goes into the question box. */
export function linkDraft(question: string): string {
  return question.trim().slice(0, COACH_QUESTION_MAX_CHARS);
}

/**
 * Open Coach over the page the person is on (the floating "Ask Coach" button), so closing it
 * goes back to that page as it was. With a question, Coach sends it in a new chat.
 */
export function askCoachHere(question?: string): void {
  const at = String(Date.now());
  fromApp = question ? { at, question } : null;
  router.push({
    pathname: '/coach/ask',
    params: question ? { q: question, at } : { thread: 'new', at },
  });
}
