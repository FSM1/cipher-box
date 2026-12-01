// PROTOTYPE variant C — a right-side panel with People / Link / Advanced tabs.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Portal } from '../../ui/Portal';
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
import './VariantC.css';

export const variantCName = 'Side panel tabs';

type Tab = 'people' | 'link' | 'advanced';

const FOCUSABLE = 'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled)';

function roleHelp(role: Role, target: ShareMockState['target']): string {
  if (role === 'viewer') return 'Viewer: can open and download';
  return target === 'file'
    ? 'Editor: can edit and replace this file'
    : 'Editor: can add, edit, and delete';
}

function personLabel(person: Person): string {
  return person.name ?? person.email ?? 'Unknown';
}

function personSecondary(person: Person): string | null {
  if (person.via === 'link') return 'Joined with a link';
  if (person.via === 'contactCode') return 'Contact code';
  return person.name !== null ? person.email : null;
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
      className="dialog-input proto-c-select"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value as Role)}
    >
      <option value="viewer">Viewer</option>
      <option value="editor">Editor</option>
    </select>
  );
}

function Avatar({ text }: { text: string }) {
  return (
    <span className="proto-c-avatar" aria-hidden="true">
      {text.charAt(0).toUpperCase()}
    </span>
  );
}

export function VariantC({ state, dispatch, onClose }: VariantProps) {
  const [tab, setTab] = useState<Tab>(() => (state.generalAccess === 'link' ? 'link' : 'people'));
  const [prevAccess, setPrevAccess] = useState(state.generalAccess);
  if (prevAccess !== state.generalAccess) {
    setPrevAccess(state.generalAccess);
    if (state.generalAccess === 'link') setTab('link');
  }

  const [text, setText] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [importNote, setImportNote] = useState(false);
  const [contactRoles, setContactRoles] = useState<Record<string, Role>>({});
  const panelRef = useRef<HTMLDivElement>(null);
  const pendingCopy = useRef(false);
  const statusTimer = useRef<number | undefined>(undefined);

  const targetWord = state.target === 'folder' ? 'this folder' : 'this file';

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    return () => {
      window.clearTimeout(statusTimer.current);
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const flash = (message: string) => {
    setStatus(message);
    window.clearTimeout(statusTimer.current);
    statusTimer.current = window.setTimeout(() => setStatus(null), 2000);
  };

  const writeClipboard = (url: string) => {
    navigator.clipboard
      .writeText(url)
      .then(() => flash('Link copied'))
      .catch(() => flash('Could not copy. Select the link and copy it.'));
  };

  // A copy asked for before a link exists waits for the link to appear.
  useEffect(() => {
    if (pendingCopy.current && state.link.url !== null) {
      pendingCopy.current = false;
      writeClipboard(state.link.url);
    }
  });

  const copyLink = () => {
    if (state.link.url !== null) {
      writeClipboard(state.link.url);
      return;
    }
    pendingCopy.current = true;
    dispatch({ type: 'createLink' });
  };

  const commitText = (): string[] => {
    const value = text.trim().replace(/,$/, '');
    if (!isEmail(value) || state.draftEmails.includes(value)) return state.draftEmails;
    const next = [...state.draftEmails, value];
    dispatch({ type: 'setDraft', emails: next });
    setText('');
    return next;
  };

  const onAddKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' || event.key === ',' || event.key === ' ') {
      if (text.trim() === '') {
        if (event.key !== 'Enter') event.preventDefault();
        return;
      }
      event.preventDefault();
      commitText();
    } else if (event.key === 'Backspace' && text === '' && state.draftEmails.length > 0) {
      dispatch({ type: 'setDraft', emails: state.draftEmails.slice(0, -1) });
    }
  };

  const removeChip = (email: string) =>
    dispatch({ type: 'setDraft', emails: state.draftEmails.filter((e) => e !== email) });

  const send = () => {
    const emails = commitText();
    if (emails.length === 0) return;
    dispatch({ type: 'send' });
  };

  const typedIsEmail = isEmail(text) && !state.draftEmails.includes(text.trim());
  const lookupLines = [...state.draftEmails, ...(typedIsEmail ? [text.trim()] : [])];
  const active = state.people.filter((p) => p.state === 'active');
  const waiting = state.people.filter((p) => p.state !== 'active');
  const linkOn = state.generalAccess === 'link';
  const canSend = state.draftEmails.length > 0 || typedIsEmail;

  const tabs: { key: Tab; label: string }[] = [
    { key: 'people', label: `People · ${state.people.length + 1}` },
    { key: 'link', label: `Link · ${linkOn ? 'on' : 'off'}` },
    { key: 'advanced', label: 'Advanced' },
  ];

  return (
    <Portal>
      <div
        className="proto-c-backdrop"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
      >
        <aside
          ref={panelRef}
          className="proto-c-panel"
          role="dialog"
          aria-modal="true"
          aria-labelledby="proto-c-title"
        >
          <header className="proto-c-header">
            <div className="proto-c-title-row">
              <span className="details-badge proto-c-kind">
                {state.target === 'folder' ? '[DIR] folder' : '[FILE] file'}
              </span>
              <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
                &times;
              </button>
            </div>
            <h2 id="proto-c-title" className="proto-c-title">
              Share &quot;{state.itemName}&quot;
            </h2>
            <div className="proto-c-tabs" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.key}
                  data-testid={`proto-tab-${t.key}`}
                  className={`proto-c-tab${tab === t.key ? ' proto-c-tab--active' : ''}`}
                  onClick={() => setTab(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </header>

          <div className="proto-c-body">
            {state.handoff !== null && (
              <div className="proto-c-handoff" data-testid="proto-handoff" role="status">
                <p className="proto-c-text">
                  {state.handoff.join(', ')}{' '}
                  {state.handoff.length === 1
                    ? 'has no CipherBox account yet.'
                    : 'have no CipherBox account yet.'}{' '}
                  Send them this link yourself. They get access after they sign up.
                </p>
                {state.link.url !== null && (
                  <input
                    className="dialog-input proto-c-link-field"
                    readOnly
                    aria-label="Invite link"
                    value={state.link.url}
                    onFocus={(event) => event.target.select()}
                  />
                )}
                <div className="proto-c-row-actions">
                  <button
                    type="button"
                    className="dialog-button dialog-button--primary proto-c-button"
                    onClick={copyLink}
                  >
                    Copy link
                  </button>
                  <button
                    type="button"
                    className="dialog-button proto-c-button"
                    onClick={() => dispatch({ type: 'dismissHandoff' })}
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {tab === 'people' && (
              <section className="proto-c-section" role="tabpanel" aria-label="People">
                <label className="dialog-label" htmlFor="proto-c-add">
                  Add people
                </label>
                <div className="proto-c-chips">
                  {state.draftEmails.map((email) => (
                    <span key={email} className="proto-c-chip">
                      {email}
                      <button
                        type="button"
                        className="proto-c-chip-remove"
                        aria-label={`Remove ${email}`}
                        onClick={() => removeChip(email)}
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                  <input
                    id="proto-c-add"
                    data-testid="proto-add-input"
                    className="proto-c-chip-input"
                    type="text"
                    placeholder={state.draftEmails.length === 0 ? 'Add people by email' : ''}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={onAddKeyDown}
                    onBlur={() => {
                      if (isEmail(text)) commitText();
                    }}
                  />
                </div>
                {lookupLines.length > 0 && (
                  <ul className="proto-c-lookup">
                    {lookupLines.map((email) => (
                      <li key={email} className="sharing-note">
                        {email}:{' '}
                        {lookupEmail(email) === 'account' ? (
                          <span className="proto-c-ok">has an account</span>
                        ) : (
                          <span className="proto-c-warn">no account yet</span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                <div className="proto-c-send-row">
                  <RoleSelect
                    label="Role for new people"
                    value={state.draftRole}
                    onChange={(role) => dispatch({ type: 'setDraftRole', role })}
                  />
                  <button
                    type="button"
                    data-testid="proto-send"
                    className="dialog-button dialog-button--primary proto-c-button"
                    disabled={!canSend}
                    onClick={send}
                  >
                    Send
                  </button>
                </div>
                <p className="sharing-note">{roleHelp(state.draftRole, state.target)}</p>

                <h3 className="dialog-label proto-c-group">People with access</h3>
                <ul className="proto-c-list">
                  <li className="proto-c-person" data-testid="proto-person-row">
                    <Avatar text={state.ownerEmail} />
                    <div className="proto-c-who">
                      <span className="proto-c-name">{state.ownerEmail} (you)</span>
                    </div>
                    <span className="proto-c-owner">Owner</span>
                  </li>
                  {active.map((person) => {
                    const secondary = personSecondary(person);
                    return (
                      <li key={person.id} className="proto-c-person" data-testid="proto-person-row">
                        <Avatar text={personLabel(person)} />
                        <div className="proto-c-who">
                          <span className="proto-c-name">{personLabel(person)}</span>
                          {secondary !== null && <span className="sharing-note">{secondary}</span>}
                        </div>
                        <RoleSelect
                          label={`Role for ${personLabel(person)}`}
                          value={person.role}
                          onChange={(role) =>
                            dispatch({ type: 'setRole', personId: person.id, role })
                          }
                        />
                        <button
                          type="button"
                          className="proto-c-remove"
                          aria-label={`Remove ${personLabel(person)}`}
                          onClick={() => dispatch({ type: 'remove', personId: person.id })}
                        >
                          &times;
                        </button>
                      </li>
                    );
                  })}
                </ul>

                {waiting.length > 0 && (
                  <>
                    <h3 className="dialog-label proto-c-group">Waiting</h3>
                    <ul className="proto-c-list">
                      {waiting.map((person) => (
                        <li
                          key={person.id}
                          className="proto-c-person proto-c-person--waiting"
                          data-testid="proto-person-row"
                        >
                          <Avatar text={personLabel(person)} />
                          <div className="proto-c-who">
                            <span className="proto-c-name">
                              {personLabel(person)}{' '}
                              <span className="sharing-note">
                                · {person.role === 'editor' ? 'Editor' : 'Viewer'}
                              </span>
                            </span>
                            <span className="proto-c-warn proto-c-small">
                              {person.state === 'waitingForRecipient'
                                ? 'Gets access after they sign up'
                                : 'Needs your confirmation'}
                            </span>
                            <div className="proto-c-row-actions">
                              {person.state === 'waitingForRecipient' ? (
                                <button
                                  type="button"
                                  className="dialog-button proto-c-button"
                                  onClick={copyLink}
                                >
                                  Copy invite link
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="dialog-button dialog-button--primary proto-c-button"
                                  onClick={() => dispatch({ type: 'confirm', personId: person.id })}
                                >
                                  Confirm
                                </button>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            className="proto-c-remove"
                            aria-label={`Remove ${personLabel(person)}`}
                            onClick={() => dispatch({ type: 'remove', personId: person.id })}
                          >
                            &times;
                          </button>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
            )}

            {tab === 'link' && (
              <section className="proto-c-section" role="tabpanel" aria-label="Link">
                <h3 className="dialog-label">General access</h3>
                <div className="proto-c-cards" role="radiogroup" data-testid="proto-general-access">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!linkOn}
                    className={`proto-c-card${!linkOn ? ' proto-c-card--on' : ''}`}
                    onClick={() => dispatch({ type: 'setGeneralAccess', access: 'restricted' })}
                  >
                    <span className="proto-c-name">Restricted</span>
                    <span className="sharing-note">Only people added can open {targetWord}</span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={linkOn}
                    className={`proto-c-card${linkOn ? ' proto-c-card--on' : ''}`}
                    onClick={() => dispatch({ type: 'setGeneralAccess', access: 'link' })}
                  >
                    <span className="proto-c-name">Anyone with the link</span>
                    <span className="sharing-note">
                      Anyone on the internet with the link can open {targetWord}
                    </span>
                  </button>
                </div>

                {linkOn && (
                  <div className="proto-c-link-settings">
                    <label className="proto-c-field">
                      <span className="dialog-label">Role</span>
                      <RoleSelect
                        label="Link role"
                        value={state.link.role}
                        onChange={(role) => dispatch({ type: 'setLink', patch: { role } })}
                      />
                      <span className="sharing-note">
                        {roleHelp(state.link.role, state.target)}
                      </span>
                    </label>
                    <label className="proto-c-field">
                      <span className="dialog-label">Expires</span>
                      <select
                        className="dialog-input proto-c-select"
                        value={state.link.lifetime}
                        onChange={(event) =>
                          dispatch({
                            type: 'setLink',
                            patch: { lifetime: event.target.value as LinkLifetime },
                          })
                        }
                      >
                        {LINK_LIFETIMES.map((lifetime) => (
                          <option key={lifetime} value={lifetime}>
                            {lifetime}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="proto-c-field">
                      <span className="dialog-label">Who can join</span>
                      <label className="proto-c-inline">
                        <span className="proto-c-text">Up to</span>
                        <input
                          className="dialog-input proto-c-number"
                          type="number"
                          min={1}
                          value={state.link.admissionCap}
                          onChange={(event) => {
                            const cap = Number.parseInt(event.target.value, 10);
                            if (Number.isFinite(cap) && cap > 0)
                              dispatch({ type: 'setLink', patch: { admissionCap: cap } });
                          }}
                        />
                        <span className="proto-c-text">people</span>
                      </label>
                      <span className="sharing-note">
                        {state.link.joined} of {state.link.admissionCap} joined
                      </span>
                    </div>
                    {state.link.url !== null && (
                      <div className="proto-c-field">
                        <span className="dialog-label">Link</span>
                        <div className="proto-c-send-row">
                          <input
                            className="dialog-input proto-c-link-field"
                            readOnly
                            aria-label="Share link"
                            value={state.link.url}
                            onFocus={(event) => event.target.select()}
                          />
                          <button
                            type="button"
                            className="dialog-button dialog-button--primary proto-c-button"
                            onClick={copyLink}
                          >
                            Copy link
                          </button>
                        </div>
                      </div>
                    )}
                    <div>
                      <button
                        type="button"
                        className="dialog-button dialog-button--danger proto-c-button"
                        onClick={() => dispatch({ type: 'revokeLink' })}
                      >
                        Stop sharing link
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}

            {tab === 'advanced' && (
              <section
                className="proto-c-section"
                role="tabpanel"
                aria-label="Advanced"
                data-testid="proto-advanced"
              >
                <h3 className="dialog-label">Share with a contact code</h3>
                <p className="sharing-note">
                  A person can give you a contact code. Share {targetWord} with that code instead of
                  an email.
                </p>
                {state.contacts.length === 0 ? (
                  <p className="sharing-note">No contact codes yet.</p>
                ) : (
                  <ul className="proto-c-list">
                    {state.contacts.map((contact) => {
                      const role = contactRoles[contact.id] ?? 'viewer';
                      return (
                        <li key={contact.id} className="proto-c-person">
                          <Avatar text={contact.name} />
                          <div className="proto-c-who">
                            <span className="proto-c-name">{contact.name}</span>
                            <span className="sharing-note">{contact.fingerprint}</span>
                          </div>
                          <RoleSelect
                            label={`Role for ${contact.name}`}
                            value={role}
                            onChange={(next) =>
                              setContactRoles((roles) => ({ ...roles, [contact.id]: next }))
                            }
                          />
                          <button
                            type="button"
                            className="dialog-button dialog-button--primary proto-c-button"
                            onClick={() =>
                              dispatch({ type: 'grantContact', contactId: contact.id, role })
                            }
                          >
                            Share
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <div>
                  <button
                    type="button"
                    className="dialog-button proto-c-button"
                    onClick={() => setImportNote(true)}
                  >
                    Import contact code…
                  </button>
                </div>
                {importNote && <p className="sharing-note">placeholder</p>}
              </section>
            )}
          </div>

          <footer className="proto-c-footer">
            <span className="sharing-note proto-c-status" role="status">
              {status}
            </span>
            <button type="button" className="dialog-button proto-c-button" onClick={copyLink}>
              Copy link
            </button>
            <button
              type="button"
              className="dialog-button dialog-button--primary proto-c-button"
              onClick={onClose}
            >
              Done
            </button>
          </footer>
        </aside>
      </div>
    </Portal>
  );
}
