import type { FeedbackKind } from '@/lib/firebase';

/** The rules allow up to this many characters. */
export const FEEDBACK_MAX = 1000;

/** What's missing before a message can go: the kind first, then the text. */
export function feedbackProblem(kind: FeedbackKind | null, text: string): 'kind' | 'text' | null {
  if (!kind) return 'kind';
  if (!text.trim()) return 'text';
  return null;
}
