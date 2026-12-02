// PROTOTYPE variant A — "List, like Drive". Throwaway; in-memory only.
import { useState } from 'react';
import { MockShell, type NavKey } from './MockShell';
import {
  ROLE_LABEL,
  type IncomingShare,
  type RecipientMockState,
  type RecipientVariantProps,
} from './mockRecipient';
import './VariantA.css';

export const variantAName = 'List, like Drive';

const kindTag = (s: IncomingShare) => (s.target === 'folder' ? '[DIR]' : '[FILE]');
const kindWord = (s: IncomingShare) => (s.target === 'folder' ? 'folder' : 'file');

const OWN_FILES: { name: string; kind: string; size: string; date: string }[] = [
  { name: 'Photos', kind: '[DIR]', size: '214 items', date: 'Nov 28' },
  { name: 'Taxes 2026', kind: '[DIR]', size: '9 items', date: 'Nov 3' },
  { name: 'resume.pdf', kind: '[FILE]', size: '96 KB', date: 'Oct 21' },
  { name: 'notes.txt', kind: '[FILE]', size: '2 KB', date: 'Oct 2' },
];

function PlaceholderTag() {
  return <span className="proto-a-rp-placeholder">placeholder text</span>;
}

function WaitMessage({ share, state }: { share: IncomingShare; state: RecipientMockState }) {
  const first = share.ownerName.split(' ')[0];
  return (
    <div className="proto-a-rp-wait" data-testid="proto-wait">
      {share.waitCause === 'owner-finish' ? (
        <p className="proto-a-rp-text">
          {first}&apos;s app finishes this share the next time {first} opens CipherBox. You do not
          need to do anything. The {kindWord(share)} opens here when it is ready. <PlaceholderTag />
        </p>
      ) : (
        <>
          <p className="proto-a-rp-text">
            {share.ownerName} needs to confirm this share. Read this safety code to {first} by phone
            or chat. When {first} confirms it, the {kindWord(share)} opens here. <PlaceholderTag />
          </p>
          <p className="proto-a-rp-code">{state.safetyCode}</p>
        </>
      )}
    </div>
  );
}

function InviteScreen({ state, dispatch }: RecipientVariantProps) {
  const share = state.shares.find((s) => s.id === state.focusShareId);
  if (!share) return null;
  const start = () => dispatch({ type: 'startSignUp' });
  return (
    <div className="login-container" data-testid="proto-invite">
      <div className="login-panel invite-panel">
        <h1>CIPHERBOX</h1>
        <p className="tagline">shared with you</p>
        <p className="login-description">
          {share.ownerName} ({share.ownerEmail}) shared a {kindWord(share)} with you.
        </p>
        <div className="invite-header proto-a-rp-invite-card">
          <span className="invite-headline">
            <span className="invite-kind">{kindTag(share)}</span> {share.itemName}
          </span>
          <span
            className={
              share.role === 'editor' ? 'invite-badge invite-badge--write' : 'invite-badge'
            }
          >
            {ROLE_LABEL[share.role]}
          </span>
        </div>
        <p className="invite-dim">
          You get access after you sign up. The {kindWord(share)} stays encrypted until then.
        </p>
        <button type="button" className="terminal-btn terminal-btn--filled" onClick={start}>
          sign up to open
        </button>
        <button type="button" className="proto-a-rp-link" onClick={start}>
          already have an account? sign in
        </button>
      </div>
    </div>
  );
}

function SignUpScreen({ state, onSubmit }: { state: RecipientMockState; onSubmit: () => void }) {
  const share = state.shares.find((s) => s.id === state.focusShareId);
  return (
    <div className="login-container" data-testid="proto-signup">
      <div className="login-panel">
        <h1>CIPHERBOX</h1>
        <p className="tagline">create your vault</p>
        {share && (
          <p className="login-description">
            to open {share.itemName} from {share.ownerName}
          </p>
        )}
        <div className="login-methods">
          <button type="button" className="terminal-btn" onClick={onSubmit}>
            continue with google
          </button>
          <div className="login-divider">or</div>
          <form
            className="email-login-form"
            onSubmit={(event) => {
              event.preventDefault();
              onSubmit();
            }}
          >
            <input
              className="email-login-input"
              type="email"
              defaultValue={state.recipientEmail}
              aria-label="email"
            />
            <button
              type="submit"
              className="terminal-btn terminal-btn--filled"
              data-testid="proto-signup-submit"
            >
              sign up
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function MyFilesPage({ state }: { state: RecipientMockState }) {
  const fresh = state.scenario === 'no-account';
  return (
    <section className="route-page">
      <h2 className="route-heading">my files</h2>
      {fresh ? (
        <p className="sharing-note">{'// your vault is empty. upload a file or make a folder.'}</p>
      ) : (
        <table className="proto-a-rp-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Size</th>
              <th>Modified</th>
            </tr>
          </thead>
          <tbody>
            {OWN_FILES.map((f) => (
              <tr key={f.name}>
                <td>
                  <span className="proto-a-rp-kind">{f.kind}</span> {f.name}
                </td>
                <td className="proto-a-rp-dim">{f.size}</td>
                <td className="proto-a-rp-dim">{f.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

interface SharedPageProps extends RecipientVariantProps {
  expandedId: string | null;
  onToggle: (share: IncomingShare) => void;
}

function SharedPage({ state, dispatch, expandedId, onToggle }: SharedPageProps) {
  return (
    <section className="route-page proto-a-rp-wide">
      <h2 className="route-heading">shared with me</h2>
      {state.shares.length === 0 ? (
        <p className="sharing-note">{'// nothing is shared with you yet'}</p>
      ) : (
        <table className="proto-a-rp-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Shared by</th>
              <th>Shared</th>
              <th>Role</th>
              <th aria-label="status" />
            </tr>
          </thead>
          <tbody>
            {state.shares.map((s) => {
              const waiting = s.status === 'waiting';
              const expanded = waiting && expandedId === s.id;
              const cls = [
                'proto-a-rp-row',
                waiting ? 'proto-a-rp-row--waiting' : 'proto-a-rp-row--open',
                s.isNew ? 'proto-a-rp-row--new' : '',
              ].join(' ');
              return [
                <tr
                  key={s.id}
                  className={cls}
                  data-testid={`proto-share-${s.id}`}
                  tabIndex={waiting ? undefined : 0}
                  onClick={waiting ? undefined : () => dispatch({ type: 'open', shareId: s.id })}
                  onKeyDown={(event) => {
                    if (!waiting && event.key === 'Enter')
                      dispatch({ type: 'open', shareId: s.id });
                  }}
                >
                  <td>
                    <span className="proto-a-rp-dot" aria-hidden={!s.isNew}>
                      {s.isNew ? '●' : ''}
                    </span>
                    <span className="proto-a-rp-kind">{kindTag(s)}</span> {s.itemName}
                  </td>
                  <td>
                    {s.ownerName}
                    <span className="proto-a-rp-email">{s.ownerEmail}</span>
                  </td>
                  <td className="proto-a-rp-dim">{s.sharedAt}</td>
                  <td>{ROLE_LABEL[s.role]}</td>
                  <td>
                    {waiting && (
                      <button
                        type="button"
                        className="proto-a-rp-expand"
                        aria-expanded={expanded}
                        onClick={() => onToggle(s)}
                      >
                        Waiting {expanded ? '▾' : '▸'}
                      </button>
                    )}
                  </td>
                </tr>,
                expanded && (
                  <tr key={`${s.id}-detail`} className="proto-a-rp-detail">
                    <td colSpan={5}>
                      <WaitMessage share={s} state={state} />
                      <div className="proto-a-rp-actions">
                        <button
                          type="button"
                          className="dialog-button dialog-button--danger"
                          onClick={() => dispatch({ type: 'remove', shareId: s.id })}
                        >
                          remove
                        </button>
                      </div>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

function ItemPage({
  share,
  dispatch,
  note,
  onDismissNote,
}: {
  share: IncomingShare;
  dispatch: RecipientVariantProps['dispatch'];
  note: boolean;
  onDismissNote: () => void;
}) {
  const editor = share.role === 'editor';
  return (
    <section className="route-page proto-a-rp-wide" data-testid="proto-item">
      {note && (
        <div className="proto-a-rp-note">
          <span>
            {share.ownerName} shared this {kindWord(share)} with you
          </span>
          <button
            type="button"
            className="proto-a-rp-x"
            aria-label="dismiss"
            onClick={onDismissNote}
          >
            ×
          </button>
        </div>
      )}
      <nav className="proto-a-rp-crumbs">
        <button
          type="button"
          className="proto-a-rp-link"
          onClick={() => dispatch({ type: 'go', view: 'shared' })}
        >
          Shared with me
        </button>
        <span className="proto-a-rp-dim"> / </span>
        <span>{share.itemName}</span>
      </nav>
      <p className="sharing-note">
        Shared by {share.ownerName} ({share.ownerEmail}) · {ROLE_LABEL[share.role]}
      </p>
      {share.target === 'folder' ? (
        <>
          {editor && (
            <div className="proto-a-rp-actions">
              <button type="button" className="dialog-button">
                upload
              </button>
            </div>
          )}
          <table className="proto-a-rp-table">
            <thead>
              <tr>
                <th>Name</th>
              </tr>
            </thead>
            <tbody>
              {share.contents.map((name) => (
                <tr key={name} className="proto-a-rp-row proto-a-rp-row--open">
                  <td>
                    <span className="proto-a-rp-kind">
                      {name.includes('.') ? '[FILE]' : '[DIR]'}
                    </span>{' '}
                    {name}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <div className="proto-a-rp-file">
          <div className="proto-a-rp-filehead">
            <span>
              <span className="proto-a-rp-kind">[FILE]</span> {share.itemName}
            </span>
            <span className="proto-a-rp-dim">{share.sizeLabel}</span>
          </div>
          <div className="proto-a-rp-preview">[ preview ]</div>
          <div className="proto-a-rp-actions">
            <button type="button" className="dialog-button dialog-button--primary">
              download
            </button>
            {editor && (
              <button type="button" className="dialog-button">
                replace
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function VariantA({ state, dispatch }: RecipientVariantProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [note, setNote] = useState(false);

  if (state.stage === 'invite') return <InviteScreen state={state} dispatch={dispatch} />;

  if (state.stage === 'signup') {
    const submit = () => {
      const focus = state.shares.find((s) => s.id === state.focusShareId);
      const waits = focus?.status === 'waiting';
      dispatch({ type: 'signUp', land: waits ? 'shared' : 'item' });
      if (!waits) dispatch({ type: 'markSeen', shareId: state.focusShareId });
      setNote(!waits);
      setExpandedId(waits ? state.focusShareId : null);
    };
    return <SignUpScreen state={state} onSubmit={submit} />;
  }

  const newCount = state.shares.filter((s) => s.isNew).length;
  const active: NavKey = state.view === 'files' ? 'files' : 'shared';
  const openShare = state.shares.find((s) => s.id === state.openShareId);

  const onToggle = (s: IncomingShare) => {
    if (expandedId === s.id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(s.id);
    if (s.isNew) dispatch({ type: 'markSeen', shareId: s.id });
  };

  return (
    <MockShell
      active={active}
      account={state.recipientEmail}
      onNav={(key) => {
        if (key === 'files' || key === 'shared') dispatch({ type: 'go', view: key });
      }}
      navBadge={{
        shared:
          newCount > 0 ? (
            <span className="proto-a-rp-badge" data-testid="proto-new-signal">
              {newCount}
            </span>
          ) : undefined,
      }}
    >
      {state.view === 'files' && <MyFilesPage state={state} />}
      {state.view === 'shared' && (
        <SharedPage state={state} dispatch={dispatch} expandedId={expandedId} onToggle={onToggle} />
      )}
      {state.view === 'item' && openShare && (
        <ItemPage
          share={openShare}
          dispatch={dispatch}
          note={note && openShare.id === state.focusShareId}
          onDismissNote={() => setNote(false)}
        />
      )}
    </MockShell>
  );
}
