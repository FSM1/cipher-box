// PROTOTYPE variant B — "Stepped add flow". Throwaway; in-memory only.
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Modal } from '../../ui/Modal';
import {
  isEmail,
  LINK_LIFETIMES,
  lookupEmail,
  type LinkLifetime,
  type Person,
  type Role,
  type ShareMockState,
  type VariantProps,
} from './mockShare';
import './VariantB.css';

export const variantBName = 'Stepped add flow';

type Step = 'overview' | 'add' | 'handoff' | 'people' | 'link' | 'advanced';

const TITLES: Record<Exclude<Step, 'overview'>, string> = {
  add: 'Add people',
  handoff: 'Send the invite link',
  people: 'People with access',
  link: 'General access',
  advanced: 'Advanced',
};

const ROLE_LABEL: Record<Role, string> = { viewer: 'Viewer', editor: 'Editor' };

function thisItem(state: ShareMockState): string {
  return state.target === 'folder' ? 'this folder' : 'this file';
}

function roleHelp(state: ShareMockState, role: Role): string {
  if (role === 'viewer') return `Viewer: can open ${thisItem(state)}`;
  return state.target === 'folder'
    ? 'Editor: can add, edit, and delete'
    : 'Editor: can edit and replace this file';
}

function displayName(person: Person): string {
  return person.name ?? person.email ?? 'Unknown';
}

function Avatar({ label }: { label: string }) {
  return (
    <span className="proto-b-avatar" aria-hidden="true">
      {label.charAt(0).toUpperCase()}
    </span>
  );
}

function RoleSelect({
  value,
  onChange,
  label,
}: {
  value: Role;
  onChange: (role: Role) => void;
  label: string;
}) {
  return (
    <select
      className="dialog-input proto-b-select"
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as Role)}
    >
      <option value="viewer">Viewer</option>
      <option value="editor">Editor</option>
    </select>
  );
}

/** Splits typed text on commas and spaces; valid emails commit, other text stays typed. */
function splitEmails(text: string): { emails: string[]; rest: string } {
  const parts = text.split(/[,\s]+/);
  const tail = /[,\s]$/.test(text) ? '' : (parts.pop() ?? '');
  const emails = parts.filter(isEmail);
  const rest = [...parts.filter((p) => p !== '' && !isEmail(p)), tail].filter(Boolean).join(' ');
  return { emails, rest };
}

export function VariantB({ state, dispatch, onClose }: VariantProps) {
  const [step, setStep] = useState<Step>(state.draftEmails.length > 0 ? 'add' : 'overview');
  const [emails, setEmails] = useState<string[]>(state.draftEmails);
  const [typed, setTyped] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [copyPending, setCopyPending] = useState<string | null>(null);
  const [contactRoles, setContactRoles] = useState<Record<string, Role>>({});
  const [importNote, setImportNote] = useState(false);

  const shown: Step = state.handoff !== null ? 'handoff' : step;
  const url = state.link.url;

  // The hand-off step needs a link; a scenario can open on it before one exists.
  useEffect(() => {
    if (state.handoff !== null && state.link.url === null) dispatch({ type: 'createLink' });
  }, [state.handoff, state.link.url, dispatch]);

  useEffect(() => {
    if (copyPending === null || url === null) return;
    void navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(copyPending);
    setCopyPending(null);
  }, [copyPending, url]);

  const copyLink = (tag: string) => {
    if (url === null) {
      dispatch({ type: 'createLink' });
      setCopyPending(tag);
      return;
    }
    void navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopied(tag);
  };

  const go = (next: Step) => {
    setCopied(null);
    setImportNote(false);
    setStep(next);
  };

  const addEmails = (more: string[]) => {
    if (more.length === 0) return;
    setEmails((prev) => [...prev, ...more.filter((e) => !prev.includes(e))]);
    go('add');
  };

  const onTypedChange = (value: string) => {
    if (/[,\s]/.test(value)) {
      const { emails: committed, rest } = splitEmails(value);
      setTyped(rest);
      addEmails(committed);
      return;
    }
    setTyped(value);
  };

  const onTypedKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const value = typed.trim();
    if (isEmail(value)) {
      setTyped('');
      addEmails([value]);
    }
  };

  const send = () => {
    const pending = isEmail(typed.trim()) ? [...emails, typed.trim()] : emails;
    dispatch({ type: 'setDraft', emails: pending });
    dispatch({ type: 'send' });
    setEmails([]);
    setTyped('');
    go('overview');
  };

  const finishHandoff = () => {
    dispatch({ type: 'dismissHandoff' });
    dispatch({ type: 'setDraft', emails: [] });
    setEmails([]);
    go('overview');
  };

  const title = shown === 'overview' ? `Share "${state.itemName}"` : TITLES[shown];
  const emailInput = (autoFocus: boolean) => (
    <input
      className="dialog-input"
      data-testid="proto-add-input"
      type="text"
      autoFocus={autoFocus}
      placeholder="Add people by email"
      aria-label="Add people"
      value={typed}
      onChange={(e) => onTypedChange(e.target.value)}
      onKeyDown={onTypedKey}
    />
  );
  const backButton = (
    <button type="button" className="dialog-button" onClick={() => go('overview')}>
      Back
    </button>
  );
  const copiedNote = (tag: string) =>
    copied === tag ? (
      <p className="sharing-note" role="status">
        Link copied
      </p>
    ) : null;

  const pendingCount = state.people.filter((p) => p.state !== 'active').length;
  const withAccess = state.people.filter((p) => p.state === 'active');
  const waiting = state.people.filter((p) => p.state !== 'active');

  const generalSummary =
    state.generalAccess === 'restricted'
      ? 'Restricted'
      : `Anyone with the link · ${ROLE_LABEL[state.link.role]} · expires in ${state.link.lifetime}`;

  const personRow = (person: Person) => {
    const secondary: string[] = [];
    if (person.name !== null && person.email !== null) secondary.push(person.email);
    if (person.via === 'link') secondary.push('Joined with a link');
    if (person.via === 'contactCode') secondary.push('Contact code');
    if (person.state === 'waitingForRecipient')
      secondary.push('Pending · gets access after they sign up');
    if (person.state === 'waitingForOwner') secondary.push('Needs your confirmation');
    return (
      <li key={person.id} className="proto-b-row" data-testid="proto-person-row">
        <Avatar label={displayName(person)} />
        <div className="proto-b-who">
          <span className="proto-b-name">{displayName(person)}</span>
          {secondary.map((s) => (
            <span key={s} className="sharing-note proto-b-wrap">
              {s}
            </span>
          ))}
        </div>
        <div className="proto-b-row-actions">
          {person.state === 'waitingForOwner' && (
            <button
              type="button"
              className="dialog-button dialog-button--primary"
              onClick={() => dispatch({ type: 'confirm', personId: person.id })}
            >
              Confirm
            </button>
          )}
          {person.state === 'waitingForRecipient' && (
            <button type="button" className="dialog-button" onClick={() => copyLink(person.id)}>
              Copy invite link
            </button>
          )}
          <RoleSelect
            label={`Role for ${displayName(person)}`}
            value={person.role}
            onChange={(role) => dispatch({ type: 'setRole', personId: person.id, role })}
          />
          <button
            type="button"
            className="dialog-button"
            onClick={() => dispatch({ type: 'remove', personId: person.id })}
          >
            Remove
          </button>
        </div>
        {copiedNote(person.id)}
      </li>
    );
  };

  let body;
  switch (shown) {
    case 'overview':
      body = (
        <>
          {emailInput(false)}
          <div className="proto-b-summary">
            <p className="dialog-label">People with access</p>
            <div className="proto-b-line">
              <span className="proto-b-stack">
                <Avatar label={state.ownerEmail} />
                {state.people.slice(0, 4).map((p) => (
                  <Avatar key={p.id} label={displayName(p)} />
                ))}
              </span>
              <span className="sharing-note">
                {state.people.length + 1} {state.people.length === 0 ? 'person' : 'people'}
              </span>
              {pendingCount > 0 && (
                <span className="details-badge proto-b-badge">{pendingCount} pending</span>
              )}
              <button
                type="button"
                className="dialog-button proto-b-push"
                onClick={() => go('people')}
              >
                Manage
              </button>
            </div>
          </div>
          <div className="proto-b-summary" data-testid="proto-general-access">
            <p className="dialog-label">General access</p>
            <div className="proto-b-line">
              <span className="proto-b-wrap">{generalSummary}</span>
              <button
                type="button"
                className="dialog-button proto-b-push"
                onClick={() => go('link')}
              >
                Change
              </button>
            </div>
          </div>
          {copiedNote('footer')}
          <div className="dialog-actions">
            <button type="button" className="dialog-button" onClick={() => copyLink('footer')}>
              Copy link
            </button>
            <button
              type="button"
              className="dialog-button dialog-button--primary"
              onClick={onClose}
            >
              Done
            </button>
          </div>
          <button
            type="button"
            className="proto-b-text-button"
            data-testid="proto-advanced"
            onClick={() => go('advanced')}
          >
            Advanced: share with a contact code
          </button>
        </>
      );
      break;

    case 'add':
      body = (
        <>
          {emailInput(true)}
          <ul className="proto-b-list">
            {emails.map((email) => {
              const hasAccount = lookupEmail(email) === 'account';
              return (
                <li key={email} className="proto-b-row proto-b-card">
                  <Avatar label={email} />
                  <div className="proto-b-who">
                    <span className="proto-b-name">{email}</span>
                    <span className="sharing-note proto-b-wrap">
                      {hasAccount
                        ? 'Has a CipherBox account · gets access now'
                        : 'No CipherBox account yet · gets access after they sign up; you send them a link'}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="dialog-button"
                    aria-label={`Remove ${email}`}
                    onClick={() => setEmails((prev) => prev.filter((e) => e !== email))}
                  >
                    ×
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="proto-b-line">
            <RoleSelect
              label="Role"
              value={state.draftRole}
              onChange={(role) => dispatch({ type: 'setDraftRole', role })}
            />
            <span className="sharing-note proto-b-wrap">{roleHelp(state, state.draftRole)}</span>
          </div>
          <div className="dialog-actions">
            {backButton}
            <button
              type="button"
              className="dialog-button dialog-button--primary"
              data-testid="proto-send"
              disabled={emails.length === 0 && !isEmail(typed.trim())}
              onClick={send}
            >
              Send
            </button>
          </div>
        </>
      );
      break;

    case 'handoff': {
      const who = state.handoff ?? [];
      body = (
        <div className="dialog-content" data-testid="proto-handoff">
          <p className="dialog-message proto-b-wrap">
            {who.join(', ')} {who.length > 1 ? 'have' : 'has'} no CipherBox account yet. Send them
            this link yourself.
          </p>
          <code className="proto-b-url">{url ?? 'Creating link…'}</code>
          <button
            type="button"
            className="dialog-button dialog-button--primary proto-b-big"
            disabled={url === null}
            onClick={() => copyLink('handoff')}
          >
            Copy link
          </button>
          {copiedNote('handoff')}
          <div className="dialog-actions">
            <button type="button" className="dialog-button" onClick={finishHandoff}>
              Done
            </button>
          </div>
        </div>
      );
      break;
    }

    case 'people':
      body = (
        <>
          <ul className="proto-b-list">
            <li className="proto-b-row">
              <Avatar label={state.ownerEmail} />
              <div className="proto-b-who">
                <span className="proto-b-name">{state.ownerEmail} (you)</span>
              </div>
              <span className="sharing-note proto-b-push">Owner</span>
            </li>
            {withAccess.map(personRow)}
          </ul>
          {waiting.length > 0 && (
            <>
              <p className="dialog-label">Pending</p>
              <ul className="proto-b-list">{waiting.map(personRow)}</ul>
            </>
          )}
          <div className="dialog-actions">{backButton}</div>
        </>
      );
      break;

    case 'link': {
      const isLink = state.generalAccess === 'link';
      body = (
        <>
          <div className="proto-b-radios" role="radiogroup" data-testid="proto-general-access">
            <label className="proto-b-radio">
              <input
                type="radio"
                name="proto-b-access"
                checked={!isLink}
                onChange={() => dispatch({ type: 'setGeneralAccess', access: 'restricted' })}
              />
              <span>
                <span className="proto-b-name">Restricted</span>
                <span className="sharing-note proto-b-block">
                  Only people with access can open {thisItem(state)}
                </span>
              </span>
            </label>
            <label className="proto-b-radio">
              <input
                type="radio"
                name="proto-b-access"
                checked={isLink}
                onChange={() => dispatch({ type: 'setGeneralAccess', access: 'link' })}
              />
              <span>
                <span className="proto-b-name">Anyone with the link</span>
                <span className="sharing-note proto-b-block">
                  Anyone who has the link can open {thisItem(state)}
                </span>
              </span>
            </label>
          </div>
          {isLink && (
            <div className="proto-b-summary">
              <label className="proto-b-field">
                <span className="sharing-note">Role</span>
                <RoleSelect
                  label="Link role"
                  value={state.link.role}
                  onChange={(role) => dispatch({ type: 'setLink', patch: { role } })}
                />
              </label>
              <p className="sharing-note">{roleHelp(state, state.link.role)}</p>
              <label className="proto-b-field">
                <span className="sharing-note">Expires</span>
                <select
                  className="dialog-input proto-b-select"
                  value={state.link.lifetime}
                  onChange={(e) =>
                    dispatch({
                      type: 'setLink',
                      patch: { lifetime: e.target.value as LinkLifetime },
                    })
                  }
                >
                  {LINK_LIFETIMES.map((l) => (
                    <option key={l} value={l}>
                      in {l}
                    </option>
                  ))}
                </select>
              </label>
              <label className="proto-b-field">
                <span className="sharing-note">Up to</span>
                <input
                  className="dialog-input proto-b-number"
                  type="number"
                  min={1}
                  value={state.link.admissionCap}
                  onChange={(e) =>
                    dispatch({
                      type: 'setLink',
                      patch: { admissionCap: Math.max(1, Number(e.target.value) || 1) },
                    })
                  }
                />
                <span className="sharing-note">people</span>
              </label>
              <p className="sharing-note">
                {state.link.joined} of {state.link.admissionCap} joined
              </p>
              {url !== null && <code className="proto-b-url">{url}</code>}
              {copiedNote('link')}
              <div className="proto-b-line">
                <button type="button" className="dialog-button" onClick={() => copyLink('link')}>
                  Copy link
                </button>
                <button
                  type="button"
                  className="dialog-button dialog-button--danger"
                  onClick={() => dispatch({ type: 'revokeLink' })}
                >
                  Stop sharing link
                </button>
              </div>
            </div>
          )}
          <div className="dialog-actions">{backButton}</div>
        </>
      );
      break;
    }

    case 'advanced':
      body = (
        <>
          <p className="sharing-note">
            Share {thisItem(state)} with a person who gave you a contact code.
          </p>
          {state.contacts.length === 0 ? (
            <p className="sharing-note">No contact codes yet.</p>
          ) : (
            <ul className="proto-b-list">
              {state.contacts.map((c) => {
                const role = contactRoles[c.id] ?? 'viewer';
                return (
                  <li key={c.id} className="proto-b-row">
                    <Avatar label={c.name} />
                    <div className="proto-b-who">
                      <span className="proto-b-name">{c.name}</span>
                      <span className="sharing-note proto-b-wrap">{c.fingerprint}</span>
                    </div>
                    <div className="proto-b-row-actions">
                      <RoleSelect
                        label={`Role for ${c.name}`}
                        value={role}
                        onChange={(r) => setContactRoles((prev) => ({ ...prev, [c.id]: r }))}
                      />
                      <button
                        type="button"
                        className="dialog-button dialog-button--primary"
                        onClick={() => dispatch({ type: 'grantContact', contactId: c.id, role })}
                      >
                        Share
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <button type="button" className="dialog-button" onClick={() => setImportNote(true)}>
            Import contact code…
          </button>
          {importNote && <p className="sharing-note">placeholder</p>}
          <div className="dialog-actions">{backButton}</div>
        </>
      );
      break;
  }

  return (
    <Modal onClose={onClose} title={title} className="proto-b-modal">
      <div className="dialog-content proto-b">{body}</div>
    </Modal>
  );
}
