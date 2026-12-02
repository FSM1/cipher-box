// PROTOTYPE variant C — "Item-first, sidebar entries". Throwaway; in-memory only.
import { MockShell, type NavKey } from './MockShell';
import {
  ROLE_LABEL,
  type IncomingShare,
  type RecipientAction,
  type RecipientMockState,
  type RecipientVariantProps,
} from './mockRecipient';
import './VariantC.css';

export const variantCName = 'Item-first, sidebar entries';

type Dispatch = (action: RecipientAction) => void;

const tag = (s: IncomingShare) => (s.target === 'folder' ? '[DIR]' : '[FILE]');

function Placeholder() {
  return <span className="proto-c2-placeholder">placeholder text</span>;
}

/** Title bar of the item page: the same in every stage, so the unlock reads as one page. */
function TitleBar({ share }: { share: IncomingShare }) {
  return (
    <div className="proto-c2-titlebar">
      <div className="proto-c2-title">
        <span className="proto-c2-kind">{tag(share)}</span>
        <h2 className="route-heading proto-c2-name">{share.itemName}</h2>
      </div>
      <div className="proto-c2-meta">
        <span>{share.target === 'folder' ? 'Folder' : 'File'}</span>
        <span>
          Shared by {share.ownerName} &lt;{share.ownerEmail}&gt;
        </span>
        <span className="proto-c2-role">{ROLE_LABEL[share.role]}</span>
      </div>
    </div>
  );
}

/** Generic bars: a signed-out visitor does not know the real names. */
function Skeleton({ share }: { share: IncomingShare }) {
  if (share.target === 'file') {
    return (
      <div className="proto-c2-skeleton" aria-hidden>
        <div className="proto-c2-preview proto-c2-preview--ghost" />
        <div className="proto-c2-bar" style={{ width: '30%' }} />
      </div>
    );
  }
  return (
    <div className="proto-c2-skeleton" aria-hidden>
      {[62, 48, 70, 40, 55].map((w, i) => (
        <div key={i} className="proto-c2-skel-row">
          <div className="proto-c2-bar" style={{ width: 40 }} />
          <div className="proto-c2-bar" style={{ width: `${w}%` }} />
        </div>
      ))}
    </div>
  );
}

function InviteOverlay({ share, dispatch }: { share: IncomingShare; dispatch: Dispatch }) {
  const kind = share.target;
  return (
    <div className="proto-c2-overlay">
      <p className="proto-c2-overlay-head">Sign up to open this {kind}.</p>
      <p className="proto-c2-text">
        {share.ownerName} ({share.ownerEmail}) shared it with you as {ROLE_LABEL[share.role]}. You
        get access after you sign up.
      </p>
      <button
        type="button"
        className="terminal-btn terminal-btn--filled"
        onClick={() => dispatch({ type: 'startSignUp' })}
      >
        sign up
      </button>
    </div>
  );
}

function SignUpOverlay({ share, dispatch }: { share: IncomingShare; dispatch: Dispatch }) {
  const finish = () => {
    dispatch({ type: 'signUp', land: 'item' });
    dispatch({ type: 'markSeen', shareId: share.id });
  };
  return (
    <form
      className="proto-c2-overlay"
      onSubmit={(event) => {
        event.preventDefault();
        finish();
      }}
    >
      <p className="proto-c2-overlay-head">Create your account</p>
      <p className="proto-c2-text">Then {share.itemName} opens on this page.</p>
      <button type="button" className="terminal-btn" onClick={finish}>
        continue with Google
      </button>
      <div className="login-divider">or</div>
      <input className="email-login-input" type="email" placeholder="email" />
      <button
        type="submit"
        className="terminal-btn terminal-btn--filled"
        data-testid="proto-signup-submit"
      >
        sign up
      </button>
    </form>
  );
}

/** Signed-out frame: the item page with a locked body. */
function LockedItemPage({ state, dispatch }: RecipientVariantProps) {
  const share = state.shares.find((s) => s.id === state.focusShareId);
  if (!share) return null;
  const invite = state.stage === 'invite';
  return (
    <div className="proto-c2-signedout" data-testid={invite ? 'proto-invite' : 'proto-signup'}>
      <header className="proto-c2-signedout-header">
        <span className="header-prompt">&gt;</span>
        <span className="header-logo">CIPHERBOX</span>
      </header>
      <div className="proto-c2-page">
        <TitleBar share={share} />
        <div className="proto-c2-locked">
          <Skeleton share={share} />
          {invite ? (
            <InviteOverlay share={share} dispatch={dispatch} />
          ) : (
            <SignUpOverlay share={share} dispatch={dispatch} />
          )}
        </div>
      </div>
    </div>
  );
}

function WaitState({
  share,
  state,
  dispatch,
}: {
  share: IncomingShare;
  state: RecipientMockState;
  dispatch: Dispatch;
}) {
  const owner = share.ownerName.split(' ')[0];
  return (
    <div className="proto-c2-wait" data-testid="proto-wait">
      <p className="proto-c2-wait-head">
        <span className="proto-c2-hourglass">⧗</span> NOT OPEN YET <Placeholder />
      </p>
      {share.waitCause === 'owner-finish' ? (
        <p className="proto-c2-text">
          {share.ownerName} shared this {share.target} with you. {owner}&apos;s app finishes the
          share the next time {owner} opens CipherBox. Then it opens on this page. You do not need
          to do anything.
        </p>
      ) : (
        <>
          <p className="proto-c2-text">
            Read this safety code to {share.ownerName} by phone or chat. In CipherBox, {owner} sees
            this share as &quot;Needs your confirmation&quot; and confirms the code. Then the share
            opens on this page.
          </p>
          <div className="proto-c2-code">{state.safetyCode}</div>
          <button
            type="button"
            className="terminal-btn"
            onClick={() => void navigator.clipboard.writeText(state.safetyCode)}
          >
            copy code
          </button>
        </>
      )}
      <div className="proto-c2-actions">
        <button
          type="button"
          className="terminal-btn"
          onClick={() => dispatch({ type: 'remove', shareId: share.id })}
        >
          remove
        </button>
      </div>
    </div>
  );
}

function FileBody({ share, dispatch }: { share: IncomingShare; dispatch: Dispatch }) {
  return (
    <div className="proto-c2-file">
      <div className="proto-c2-preview">
        <span>preview of {share.itemName}</span>
      </div>
      <p className="proto-c2-text">
        {share.itemName} · {share.sizeLabel}
      </p>
      <div className="proto-c2-actions">
        <button type="button" className="terminal-btn terminal-btn--filled">
          download
        </button>
        {share.role === 'editor' && (
          <button type="button" className="terminal-btn">
            replace
          </button>
        )}
        <button
          type="button"
          className="terminal-btn"
          onClick={() => dispatch({ type: 'remove', shareId: share.id })}
        >
          remove
        </button>
      </div>
    </div>
  );
}

function FolderBody({ share }: { share: IncomingShare }) {
  return (
    <div>
      {share.role === 'editor' && (
        <div className="proto-c2-actions">
          <button type="button" className="terminal-btn">
            upload
          </button>
        </div>
      )}
      <ul className="proto-c2-list">
        {share.contents.map((name) => (
          <li key={name} className="proto-c2-row">
            <span className="proto-c2-kind">{name.includes('.') ? '[FILE]' : '[DIR]'}</span>
            {name}
          </li>
        ))}
      </ul>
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
  let body;
  if (share.status === 'waiting')
    body = <WaitState share={share} state={state} dispatch={dispatch} />;
  else if (share.target === 'file') body = <FileBody share={share} dispatch={dispatch} />;
  else body = <FolderBody share={share} />;
  return (
    <div className="proto-c2-page" data-testid="proto-item">
      <TitleBar share={share} />
      {body}
    </div>
  );
}

function SidebarShares({ state, dispatch }: RecipientVariantProps) {
  return (
    <div className="proto-c2-side">
      <p className="proto-c2-side-head">SHARED WITH ME</p>
      {state.shares.length === 0 && <p className="proto-c2-side-empty">nothing shared yet</p>}
      {state.shares.map((s) => {
        const active = state.view === 'item' && state.openShareId === s.id;
        return (
          <a
            key={s.id}
            href="#"
            className={active ? 'proto-c2-entry proto-c2-entry--active' : 'proto-c2-entry'}
            data-testid={`proto-share-${s.id}`}
            title={`Shared by ${s.ownerName}`}
            onClick={(event) => {
              event.preventDefault();
              dispatch({ type: 'open', shareId: s.id });
            }}
          >
            <span className="proto-c2-kind">{tag(s)}</span>
            <span className="proto-c2-entry-name">{s.itemName}</span>
            {s.status === 'waiting' && <span className="proto-c2-hourglass">⧗</span>}
            {s.isNew && <span className="proto-c2-dot" aria-label="new" />}
          </a>
        );
      })}
    </div>
  );
}

function NewStrip({ state, dispatch }: RecipientVariantProps) {
  const fresh = state.shares.find((s) => s.isNew);
  if (!fresh) return null;
  return (
    <div className="proto-c2-strip" data-testid="proto-new-signal">
      <span className="proto-c2-dot" />
      <span>
        New: {fresh.ownerName} shared <strong>{fresh.itemName}</strong> with you
        {fresh.status === 'waiting' && ' · not open yet'}
      </span>
      <a
        href="#"
        className="proto-c2-link"
        onClick={(event) => {
          event.preventDefault();
          dispatch({ type: 'open', shareId: fresh.id });
        }}
      >
        open
      </a>
      <button
        type="button"
        className="proto-c2-x"
        aria-label="dismiss"
        onClick={() => dispatch({ type: 'markSeen', shareId: fresh.id })}
      >
        x
      </button>
    </div>
  );
}

const MY_FILES = ['[DIR] Documents', '[DIR] Photos', '[FILE] taxes-2026.pdf', '[FILE] notes.md'];

function FilesPage({ state }: { state: RecipientMockState }) {
  return (
    <div className="proto-c2-page">
      <h2 className="route-heading">MY FILES</h2>
      {state.scenario === 'no-account' ? (
        <p className="proto-c2-text proto-c2-dim">No files yet. Upload a file to start.</p>
      ) : (
        <ul className="proto-c2-list">
          {MY_FILES.map((f) => (
            <li key={f} className="proto-c2-row">
              {f}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SharedPage({ state, dispatch }: RecipientVariantProps) {
  return (
    <div className="proto-c2-page">
      <h2 className="route-heading">SHARED WITH ME</h2>
      {state.shares.length === 0 && (
        <p className="proto-c2-text proto-c2-dim">Nothing shared with you yet.</p>
      )}
      <ul className="proto-c2-list">
        {state.shares.map((s) => (
          <li
            key={s.id}
            className="proto-c2-row proto-c2-row--click"
            onClick={() => dispatch({ type: 'open', shareId: s.id })}
          >
            <span className="proto-c2-kind">{tag(s)}</span>
            <span className="proto-c2-entry-name">{s.itemName}</span>
            <span className="proto-c2-dim">Shared by {s.ownerName}</span>
            <span className="proto-c2-dim">
              {s.status === 'waiting' ? '⧗ not open yet' : ROLE_LABEL[s.role]}
            </span>
            <span className="proto-c2-dim">{s.sharedAt}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function VariantC({ state, dispatch }: RecipientVariantProps) {
  if (state.stage !== 'app') return <LockedItemPage state={state} dispatch={dispatch} />;

  const open =
    state.view === 'item' ? state.shares.find((s) => s.id === state.openShareId) : undefined;
  const onNav = (key: NavKey) => {
    if (key === 'files' || key === 'shared') dispatch({ type: 'go', view: key });
  };
  const active: NavKey | null = state.view === 'item' ? null : state.view;

  let page;
  if (open) page = <ItemPage share={open} state={state} dispatch={dispatch} />;
  else if (state.view === 'shared') page = <SharedPage state={state} dispatch={dispatch} />;
  else page = <FilesPage state={state} />;

  return (
    <MockShell
      active={active}
      onNav={onNav}
      account={state.recipientEmail}
      sidebarBelow={<SidebarShares state={state} dispatch={dispatch} />}
      mainTop={<NewStrip state={state} dispatch={dispatch} />}
    >
      {page}
    </MockShell>
  );
}
