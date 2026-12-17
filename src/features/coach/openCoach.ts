import { router } from 'expo-router';

/**
 * Open the Coach tab. With a question (Activity chips), Coach sends it in a new chat, right
 * after Meet Coach the first time. `at` makes each tap a new link, so the same chip works twice.
 */
export function openCoach(question?: string): void {
  router.navigate({
    pathname: '/coach',
    params: question
      ? { q: question, at: String(Date.now()) }
      : { thread: 'new', at: String(Date.now()) },
  });
}
