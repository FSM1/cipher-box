// PROTOTYPE variant B — "Activity inbox". Throwaway; in-memory only.
import { useState } from 'react';
import { MockShell, type NavKey } from './MockShell';
import {
  ROLE_LABEL,
  type IncomingShare,
  type RecipientMockState,
  type RecipientVariantProps,
} from './mockRecipient';
import './VariantB.css';

export const variantBName = 'Activity inbox';

type Dispatch = RecipientVariantProps['dispatch'];

const first = (s: IncomingShare) => s.ownerName.split(' ')[0];
const kindTag = (s: IncomingShare) => (s.target === 'folder' ? '[DIR]' : '[FILE]');

function Avatar({ share, small }: { share: IncomingShare; small?: boolean }) {
  return (
    <span className={small ? 'proto-b2-avatar proto-b2-avatar--small' : 'proto-b2-avatar'}>
      {share.ownerName[0]}
    </span>
  );
}

function Steps({ waits, current }: { waits: boolean; current: number }) {
  const steps = waits ? ['sign up', 'wait for the owner', 'open'] : ['sign up', 'open'];
  return (
    <ol className="proto-b2-steps">
      {steps.map((label, i) => (
        <li
          key={label}
          className={i === current ? 'proto-b2-step proto-b2-step--now' : 'proto-b2-step'}
        >
          <span className="proto-b2-step-num">{i + 1}</span> {label}
        </li>
      ))}
    </ol>
  );
}

function PlaceholderTag() {
  return <span className="proto-b2-placeholder">placeholder text</span>;
}

/** What a waiting share says, and what the recipient can do while it waits. */
function WaitPanel({
  share,
  safetyCode,
  dispatch,
  compact,
}: {
  share: IncomingShare;
  safetyCode: string;
  dispatch: Dispatch;
  compact?: boolean;
}) {
  const [showCode, setShowCode] = useState(!compact);
  const safety = share.waitCause === 'safety-check';
  return (
    <div className="proto-b2-wait" data-testid="proto-wait">
      <div className="proto-b2-wait-head">
        <span className="proto-b2-wait-title">
          {safety ? `Needs ${first(share)}'s confirmation` : `Waits for ${first(share)}'s app`}
        </span>
        <PlaceholderTag />
      </div>
      {safety ? (
        <p className="proto-b2-wait-text">
          {share.ownerName} must confirm this share. Read your safety code to {first(share)} by
          phone or chat. When {first(share)} confirms it, the share opens here.
        </p>
      ) : (
        <p className="proto-b2-wait-text">
          {share.ownerName}&apos;s app finishes this share the next time {first(share)} opens
          CipherBox. You get access then. You do not need to do anything.
        </p>
      )}
      {safety && showCode && <div className="proto-b2-code">{safetyCode}</div>}
      <div className="proto-b2-actions">
        {safety && compact && (
          <button type="button" className="proto-b2-btn" onClick={() => setShowCode((v) => !v)}>
            {showCode ? 'hide safety code' : 'show safety code'}
          </button>
        )}
        <button
          type="button"
          className="proto-b2-btn proto-b2-btn--quiet"
          onClick={() => dispatch({ type: 'remove', shareId: share.id })}
        >
          remove
        </button>
      </div>
    </div>
  );
}

function InviteScreen({ share, dispatch }: { share: IncomingShare; dispatch: Dispatch }) {
  const waits = share.status === 'waiting';
  return (
    <div className="proto-b2-page" data-testid="proto-invite">
      <div className="proto-b2-card">
        <span className="proto-b2-brand">&gt; CIPHERBOX</span>
        <Avatar share={share} />
        <p className="proto-b2-card-line">
          {share.ownerName} ({share.ownerEmail}) shared a {share.target} with you
        </p>
        <h1 className="proto-b2-item-name">
          <span className="proto-b2-kind">{kindTag(share)}</span> {share.itemName}
        </h1>
        <span className="proto-b2-chip">{ROLE_LABEL[share.role]}</span>
        <Steps waits={waits} current={0} />
        <button
          type="button"
          className="proto-b2-btn proto-b2-btn--filled proto-b2-btn--wide"
          onClick={() => dispatch({ type: 'startSignUp' })}
        >
          sign up
        </button>
        <p className="proto-b2-fine">
          End-to-end encrypted. CipherBox cannot read this {share.target}.
        </p>
      </div>
    </div>
  );
}

function SignUpScreen({
  state,
  share,
  onSubmit,
}: {
  state: RecipientMockState;
  share: IncomingShare;
  onSubmit: () => void;
}) {
  return (
    <div className="login-container" data-testid="proto-signup">
      <div className="proto-b2-strip">
        <Avatar share={share} small />
        <span className="proto-b2-strip-text">
          {share.ownerName} shared <strong>{share.itemName}</strong> with you
        </span>
        <span className="proto-b2-chip">{ROLE_LABEL[share.role]}</span>
        <Steps waits={share.status === 'waiting'} current={0} />
      </div>
      <div className="login-panel">
        <h1>CIPHERBOX</h1>
        <p className="tagline">create your account</p>
        <p className="login-description">
          Sign up to open {share.itemName}. It is in your Shared with me after sign-up.
        </p>
        <div className="login-methods">
          <button type="button" className="proto-b2-btn proto-b2-btn--wide" onClick={onSubmit}>
            continue with Google
          </button>
          <div className="login-divider">or</div>
          <input
            className="email-login-input"
            defaultValue={state.recipientEmail}
            aria-label="email"
          />
          <button
            type="button"
            className="proto-b2-btn proto-b2-btn--filled proto-b2-btn--wide"
            data-testid="proto-signup-submit"
            onClick={onSubmit}
          >
            sign up
          </button>
        </div>
      </div>
    </div>
  );
}

function Welcome({
  share,
  state,
  dispatch,
  onClose,
}: {
  share: IncomingShare;
  state: RecipientMockState;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  const waits = share.status === 'waiting';
  return (
    <section className="proto-b2-welcome">
      <span className="proto-b2-eyebrow">welcome to CipherBox</span>
      <div className="proto-b2-welcome-row">
        <Avatar share={share} />
        <div>
          <h2 className="proto-b2-welcome-title">
            {waits
              ? `${share.itemName} is almost ready`
              : `You now have access to ${share.itemName}`}
          </h2>
          <p className="sharing-note">
            Shared by {share.ownerName} ({share.ownerEmail}) · {ROLE_LABEL[share.role]} ·{' '}
            {share.target}
          </p>
        </div>
      </div>
      <Steps waits={state.wait !== 'none'} current={waits ? 1 : state.wait !== 'none' ? 2 : 1} />
      {waits ? (
        <WaitPanel share={share} safetyCode={state.safetyCode} dispatch={dispatch} />
      ) : (
        <div className="proto-b2-actions">
          <button
            type="button"
            className="proto-b2-btn proto-b2-btn--filled"
            onClick={() => {
              onClose();
              dispatch({ type: 'open', shareId: share.id });
            }}
          >
            open
          </button>
          <button type="button" className="proto-b2-btn proto-b2-btn--quiet" onClick={onClose}>
            later
          </button>
        </div>
      )}
      {waits && (
        <button type="button" className="proto-b2-link" onClick={onClose}>
          continue to My files
        </button>
      )}
    </section>
  );
}

function ActivityPanel({
  state,
  dispatch,
  onClose,
}: {
  state: RecipientMockState;
  dispatch: Dispatch;
  onClose: () => void;
}) {
  return (
    <div className="proto-b2-activity" role="dialog" aria-label="Activity">
      <div className="proto-b2-activity-head">
        <span className="proto-b2-eyebrow">ACTIVITY</span>
        <button
          type="button"
          className="proto-b2-link"
          onClick={() => dispatch({ type: 'markAllSeen' })}
        >
          mark all as seen
        </button>
      </div>
      {state.shares.length === 0 && <p className="sharing-note">No activity yet.</p>}
      <ul className="proto-b2-activity-list">
        {state.shares.map((s) => (
          <li
            key={s.id}
            className={s.isNew ? 'proto-b2-event proto-b2-event--new' : 'proto-b2-event'}
            data-testid={`proto-activity-${s.id}`}
          >
            <Avatar share={s} small />
            <div className="proto-b2-event-body">
              <p className="proto-b2-event-text">
                <strong>{s.ownerName}</strong> shared <strong>{s.itemName}</strong> with you ·{' '}
                {ROLE_LABEL[s.role]} · {s.sharedAt}
              </p>
              {s.status === 'waiting' ? (
                <WaitPanel share={s} safetyCode={state.safetyCode} dispatch={dispatch} compact />
              ) : (
                <button
                  type="button"
                  className="proto-b2-btn"
                  onClick={() => {
                    onClose();
                    dispatch({ type: 'open', shareId: s.id });
                  }}
                >
                  open
                </button>
              )}
            </div>
            {s.isNew && <span className="proto-b2-new">new</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ShareRow({ share, dispatch }: { share: IncomingShare; dispatch: Dispatch }) {
  return (
    <li className="sharing-row proto-b2-row" data-testid={`proto-share-${share.id}`}>
      <span className="proto-b2-kind">{kindTag(share)}</span>
      <button
        type="button"
        className="proto-b2-row-name"
        onClick={() => dispatch({ type: 'open', shareId: share.id })}
      >
        {share.itemName}
      </button>
      {share.isNew && <span className="proto-b2-new">new</span>}
      <span className="details-badge">{ROLE_LABEL[share.role]}</span>
      <span className="details-badge proto-b2-when">{share.sharedAt}</span>
    </li>
  );
}

function SharedPage({ state, dispatch }: { state: RecipientMockState; dispatch: Dispatch }) {
  const waiting = state.shares.filter((s) => s.status === 'waiting');
  const open = state.shares.filter((s) => s.status === 'open');
  const owners = [...new Set(open.map((s) => s.ownerEmail))];
  return (
    <div className="route-page">
      <h2 className="route-heading">Shared with me</h2>
      {waiting.length > 0 && (
        <section className="proto-b2-group proto-b2-group--waiting">
          <h3 className="proto-b2-group-head">Waiting</h3>
          {waiting.map((s) => (
            <div key={s.id} className="proto-b2-waiting-entry" data-testid={`proto-share-${s.id}`}>
              <p className="proto-b2-event-text">
                <span className="proto-b2-kind">{kindTag(s)}</span> <strong>{s.itemName}</strong> ·{' '}
                {ROLE_LABEL[s.role]} · from {s.ownerName} ({s.ownerEmail}) · {s.sharedAt}
              </p>
              <WaitPanel share={s} safetyCode={state.safetyCode} dispatch={dispatch} compact />
            </div>
          ))}
        </section>
      )}
      {owners.map((email) => {
        const items = open.filter((s) => s.ownerEmail === email);
        return (
          <section key={email} className="proto-b2-group">
            <h3 className="proto-b2-group-head">
              <Avatar share={items[0]} small /> From {items[0].ownerName} · {email}
            </h3>
            <ul className="sharing-list">
              {items.map((s) => (
                <ShareRow key={s.id} share={s} dispatch={dispatch} />
              ))}
            </ul>
          </section>
        );
      })}
      {state.shares.length === 0 && <p className="sharing-note">Nothing is shared with you yet.</p>}
    </div>
  );
}

function ItemPage({
  share,
  state,
  dispatch,
}: {
  share: IncomingShare;
  state: RecipientMockState;
  dispatch: Dispatch;
}) {
  const editor = share.role === 'editor';
  return (
    <div className="proto-b2-item" data-testid="proto-item">
      <div className="proto-b2-item-main">
        <button
          type="button"
          className="proto-b2-link"
          onClick={() => dispatch({ type: 'go', view: 'shared' })}
        >
          ← Shared with me
        </button>
        <h2 className="route-heading">
          <span className="proto-b2-kind">{kindTag(share)}</span>{' '}
          <span className="proto-b2-as-typed">{share.itemName}</span>
        </h2>
        {share.status === 'waiting' ? (
          <WaitPanel share={share} safetyCode={state.safetyCode} dispatch={dispatch} />
        ) : share.target === 'folder' ? (
          <>
            {editor && (
              <div className="proto-b2-actions">
                <button type="button" className="proto-b2-btn">
                  upload
                </button>
              </div>
            )}
            <ul className="sharing-list">
              {share.contents.map((c) => (
                <li key={c} className="sharing-row proto-b2-row">
                  <span className="proto-b2-kind">{c.includes('.') ? '[FILE]' : '[DIR]'}</span>
                  <span className="proto-b2-row-name">{c}</span>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <>
            <div className="proto-b2-preview">preview · {share.itemName}</div>
            <div className="proto-b2-actions">
              <button type="button" className="proto-b2-btn proto-b2-btn--filled">
                download
              </button>
              {editor && (
                <button type="button" className="proto-b2-btn">
                  replace
                </button>
              )}
              <span className="sharing-note">{share.sizeLabel}</span>
            </div>
          </>
        )}
      </div>
      <aside className="proto-b2-details">
        <span className="proto-b2-eyebrow">DETAILS</span>
        <dl className="proto-b2-dl">
          <dt>Shared by</dt>
          <dd>
            {share.ownerName}
            <br />
            <span className="sharing-note">{share.ownerEmail}</span>
          </dd>
          <dt>Shared</dt>
          <dd>{share.sharedAt}</dd>
          <dt>Your role</dt>
          <dd>{ROLE_LABEL[share.role]}</dd>
          <dt>Type</dt>
          <dd>
            {share.target} · {share.sizeLabel}
          </dd>
        </dl>
        <button
          type="button"
          className="proto-b2-btn proto-b2-btn--quiet"
          onClick={() => dispatch({ type: 'remove', shareId: share.id })}
        >
          remove from Shared with me
        </button>
      </aside>
    </div>
  );
}

const MY_FILES = ['[DIR] Documents', '[DIR] Photos', '[FILE] taxes-2025.pdf', '[FILE] notes.md'];

function MyFilesPage({ empty }: { empty: boolean }) {
  return (
    <div className="route-page">
      <h2 className="route-heading">My files</h2>
      {empty ? (
        <p className="sharing-note">Your vault is empty. Upload a file, or open Shared with me.</p>
      ) : (
        <ul className="sharing-list">
          {MY_FILES.map((f) => (
            <li key={f} className="sharing-row proto-b2-row">
              <span className="proto-b2-row-name">{f}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function VariantB({ state, dispatch }: RecipientVariantProps) {
  const [welcome, setWelcome] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const focus = state.shares.find((s) => s.id === state.focusShareId);

  if (state.stage === 'invite' && focus) return <InviteScreen share={focus} dispatch={dispatch} />;
  if (state.stage === 'signup' && focus)
    return (
      <SignUpScreen
        state={state}
        share={focus}
        onSubmit={() => {
          setWelcome(true);
          dispatch({ type: 'signUp', land: 'files' });
        }}
      />
    );

  const newCount = state.shares.filter((s) => s.isNew).length;
  const item = state.shares.find((s) => s.id === state.openShareId);
  const nav = (key: NavKey) => {
    setWelcome(false);
    setBellOpen(false);
    if (key === 'files' || key === 'shared') dispatch({ type: 'go', view: key });
  };

  const bell = (
    <div className="proto-b2-bell-wrap">
      <button
        type="button"
        className={newCount > 0 ? 'proto-b2-bell proto-b2-bell--hot' : 'proto-b2-bell'}
        data-testid="proto-new-signal"
        aria-label={`Activity, ${newCount} new`}
        onClick={() => setBellOpen((v) => !v)}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {newCount > 0 && <span className="proto-b2-bell-count">{newCount}</span>}
      </button>
      {bellOpen && (
        <ActivityPanel state={state} dispatch={dispatch} onClose={() => setBellOpen(false)} />
      )}
    </div>
  );

  let page;
  if (welcome && focus) {
    page = (
      <Welcome share={focus} state={state} dispatch={dispatch} onClose={() => setWelcome(false)} />
    );
  } else if (state.view === 'item' && item) {
    page = <ItemPage share={item} state={state} dispatch={dispatch} />;
  } else if (state.view === 'shared') {
    page = <SharedPage state={state} dispatch={dispatch} />;
  } else {
    page = <MyFilesPage empty={state.scenario === 'no-account'} />;
  }

  return (
    <MockShell
      active={state.view === 'item' ? 'shared' : state.view}
      onNav={nav}
      account={state.recipientEmail}
      headerRight={bell}
    >
      {page}
    </MockShell>
  );
}
