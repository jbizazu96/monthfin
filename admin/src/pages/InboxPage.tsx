import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { Icon, type IconName } from '../components/icons';
import { ReplyDialog } from '../components/ReplyDialog';
import {
  Badge,
  Loaded,
  PageHeader,
  Paged,
  timeAgo,
  useProblem,
  useToast,
  type Tone,
} from '../components/parts';
import { call, errorText } from '../firebase';
import { shareInboxCount } from '../inboxCount';
import type { FeedbackItem, FeedbackKind, Inbox } from '../types';

const KINDS: Record<FeedbackKind, { label: string; icon: IconName; tone: Tone }> = {
  problem: { label: 'Something’s wrong', icon: 'alert', tone: 'amber' },
  idea: { label: 'Idea', icon: 'activity', tone: 'mint' },
  other: { label: 'Something else', icon: 'mail', tone: 'ink' },
};

type Show = 'new' | 'done' | 'all';

const TABS: { show: Show; label: string }[] = [
  { show: 'new', label: 'New' },
  { show: 'done', label: 'Done' },
  { show: 'all', label: 'All' },
];

/** Messages sent from the app (Profile, then Send feedback). Reply from info@, or mark done. */
export function InboxPage() {
  const [show, setShow] = useState<Show>('new');
  const [data, setData] = useState<Inbox>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date>();
  const [busy, setBusy] = useState('');
  const [replying, setReplying] = useState<FeedbackItem | null>(null);
  const drafts = useRef(new Map<string, string>()).current;
  const toast = useToast();
  const problem = useProblem();

  const load = useCallback(() => {
    setLoading(true);
    setError('');
    call<Inbox>('adminFeedback', { status: show })
      .then((answer) => {
        setData(answer);
        setUpdatedAt(new Date());
        shareInboxCount(answer.newCount);
      })
      .catch((err) => setError(errorText(err)))
      .finally(() => setLoading(false));
  }, [show]);
  useEffect(load, [load]);

  async function mark(item: FeedbackItem) {
    const status = item.status === 'new' ? 'done' : 'new';
    setBusy(item.id);
    try {
      await call('adminFeedbackStatus', { id: item.id, status });
      toast.show(status === 'done' ? 'Marked done.' : 'Moved back to New.');
      load();
    } catch (err) {
      problem.show(errorText(err));
    }
    setBusy('');
  }

  return (
    <>
      <PageHeader
        icon="inbox"
        title="Inbox"
        subtitle="What people sent from the app. Reply from info@monthfin.com, or mark it done."
        onReload={load}
        loading={loading}
        updatedAt={updatedAt}
      />
      <div className="tabs" role="tablist" aria-label="Show">
        {TABS.map((tab) => (
          <button
            key={tab.show}
            type="button"
            role="tab"
            aria-selected={show === tab.show}
            className="tab"
            onClick={() => {
              setData(undefined);
              setShow(tab.show);
            }}
          >
            {tab.label}
            {tab.show === 'new' && data?.newCount ? (
              <span className="tab-count">{data.newCount}</span>
            ) : null}
          </button>
        ))}
      </div>
      <Loaded data={data} error={error} reload={load} stats={0}>
        {(inbox) =>
          inbox.items.length === 0 ? (
            <div className="card empty-state">
              <span className="empty-icon">
                <Icon name="inbox" size={24} />
              </span>
              <p>
                {show === 'new'
                  ? 'Nothing waiting. New messages from the app show up here.'
                  : 'No messages here yet.'}
              </p>
            </div>
          ) : (
            <Paged
              id="inbox"
              title="Inbox messages"
              items={inbox.items}
              render={(rows) => (
                <ul className="inbox">
                  {rows.map((item) => {
                    const kind = KINDS[item.kind] ?? KINDS.other;
                    return (
                      <li
                        key={item.id}
                        className={`card message${item.status === 'done' ? ' done' : ''}`}
                      >
                        <div className="message-head">
                          <Badge tone={kind.tone} icon={kind.icon}>
                            {kind.label}
                          </Badge>
                          {item.status === 'done' ? (
                            <Badge tone="ink" icon="check">
                              Done
                            </Badge>
                          ) : null}
                          <time
                            dateTime={item.createdAt ?? undefined}
                            title={
                              item.createdAt ? new Date(item.createdAt).toLocaleString('en-US') : ''
                            }
                          >
                            {timeAgo(item.createdAt)}
                          </time>
                        </div>
                        <p className="message-text">{item.text}</p>
                        {item.replies.map((reply, index) => (
                          <div key={index} className="message-reply">
                            <span className="message-reply-head">
                              <Icon name="mail" size={14} /> Replied by{' '}
                              {reply.byEmail || 'an admin'}{' '}
                              <time
                                dateTime={reply.at ?? undefined}
                                title={reply.at ? new Date(reply.at).toLocaleString('en-US') : ''}
                              >
                                {timeAgo(reply.at)}
                              </time>
                            </span>
                            <p className="message-text">{reply.text}</p>
                          </div>
                        ))}
                        <div className="message-foot">
                          <span className="message-meta">
                            {item.email ? (
                              <Link to={`/support?email=${encodeURIComponent(item.email)}`}>
                                {item.email}
                              </Link>
                            ) : (
                              'Account deleted'
                            )}
                            <span>{item.language}</span>
                            {item.device ? (
                              <span>
                                Version {item.device.app} · {item.device.phone}
                              </span>
                            ) : null}
                          </span>
                          <span className="message-actions">
                            {item.email ? (
                              <button
                                type="button"
                                className="btn primary small"
                                onClick={() => setReplying(item)}
                              >
                                <Icon name="mail" size={16} /> Reply
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="btn secondary small"
                              disabled={busy === item.id}
                              onClick={() => void mark(item)}
                            >
                              <Icon name={item.status === 'new' ? 'check' : 'inbox'} size={16} />
                              {item.status === 'new' ? 'Mark done' : 'Move to New'}
                            </button>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            />
          )
        }
      </Loaded>
      <p className="footnote">
        <Icon name="lock" size={16} /> Only what people chose to write, with their app version and
        phone. Never their budget.
      </p>
      <ReplyDialog
        item={replying}
        drafts={drafts}
        onClose={() => setReplying(null)}
        onSent={(item) => {
          setReplying(null);
          toast.show(`Reply sent to ${item.email}. Marked done.`);
          load();
        }}
      />
      {toast.view}
      {problem.view}
    </>
  );
}
