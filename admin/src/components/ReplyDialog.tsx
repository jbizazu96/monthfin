import { useEffect, useId, useRef, useState } from 'react';

import { call, errorText } from '../firebase';
import type { FeedbackItem } from '../types';
import { Icon } from './icons';

/** The same limit as the server's (FEEDBACK_REPLY_MAX in functions/src/email.ts). */
export const REPLY_MAX = 4000;

/**
 * Answers one Inbox message by email: the person's address (fixed), their message, and a box
 * for the reply. Sent by the server from info@monthfin.com in their language, so the person
 * never sees an admin's own address. A draft is kept while the page is open (`drafts`).
 */
export function ReplyDialog({
  item,
  drafts,
  onSent,
  onClose,
}: {
  item: FeedbackItem | null;
  drafts: Map<string, string>;
  onSent: (item: FeedbackItem) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (item && !dialog.open) {
      setText(drafts.get(item.id) ?? '');
      setError('');
      setSending(false);
      dialog.showModal();
      textRef.current?.focus();
    } else if (!item && dialog.open) {
      dialog.close();
    }
  }, [item, drafts]);

  function type(value: string) {
    setText(value);
    setError('');
    if (item) drafts.set(item.id, value);
  }

  function close() {
    if (!sending) onClose();
  }

  async function send() {
    if (!item || sending) return;
    const reply = text.trim();
    if (!reply) {
      setError('Write your reply first.');
      textRef.current?.focus();
      return;
    }
    setSending(true);
    try {
      await call('adminReplyFeedback', { id: item.id, text: reply });
      drafts.delete(item.id);
      onSent(item);
    } catch (err) {
      setError(errorText(err));
      setSending(false);
    }
  }

  const french = item?.language === 'French';
  return (
    <dialog
      ref={ref}
      className="dialog wide"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      {item ? (
        <form
          className="dialog-body reply"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <div className="reply-head">
            <span className="dialog-icon small">
              <Icon name="mail" size={22} />
            </span>
            <h2 id={titleId}>Reply</h2>
          </div>
          <dl className="reply-meta">
            <dt>To</dt>
            <dd>{item.email}</dd>
            <dt>From</dt>
            <dd>MonthFin &lt;info@monthfin.com&gt;</dd>
          </dl>
          <blockquote className="reply-quote">
            <strong>They wrote</strong>
            {item.text}
          </blockquote>
          <label className="field">
            <span>
              Your reply{' '}
              <em className="count">
                {text.length}/{REPLY_MAX}
              </em>
            </span>
            <span className={`input-wrap textarea${error ? ' invalid' : ''}`}>
              <textarea
                ref={textRef}
                rows={7}
                maxLength={REPLY_MAX}
                value={text}
                placeholder={french ? 'They wrote in French: reply in French.' : 'Type your reply.'}
                onChange={(e) => type(e.target.value)}
                aria-invalid={!!error}
              />
            </span>
            {error ? (
              <span className="field-error" role="alert">
                {error}
              </span>
            ) : null}
          </label>
          <p className="reply-note">
            Sent in {item.language} with a greeting, “
            {french ? 'L’équipe MonthFin' : 'The MonthFin team'}” and their message quoted. Their
            answer comes back to info@monthfin.com. The message is then marked done.
          </p>
          <div className="dialog-buttons">
            <button type="submit" className="btn primary" disabled={sending}>
              <Icon name="mail" size={18} /> {sending ? 'Sending…' : 'Send reply'}
            </button>
            <button type="button" className="btn secondary" onClick={close} disabled={sending}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
