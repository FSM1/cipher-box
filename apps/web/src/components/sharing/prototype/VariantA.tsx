// PROTOTYPE variant A — a close copy of the Google Drive share dialog, one pane.
import { useEffect, useState, type KeyboardEvent } from 'react';
import { Modal } from '../../ui/Modal';
import {
  isEmail,
  LINK_LIFETIMES,
  type GeneralAccess,
  type LinkLifetime,
  type Person,
  type Role,
  type ShareMockState,
  type VariantProps,
} from './mockShare';
import './VariantA.css';

export const variantAName = 'Drive single pane';

function initial(text: string | null): string {
  return (text ?? '?').charAt(0).toUpperCase();
}

function roleHelp(role: Role, target: ShareMockState['target']): string {
  if (role === 'viewer')
    return `Viewer: can open ${target === 'folder' ? 'this folder' : 'this file'}`;
  return target === 'folder'
    ? 'Editor: can add, edit, and delete'
    : 'Editor: can edit and replace this file';
}

function copyText(url: string, message: string, report: (text: string) => void) {
  navigator.clipboard.writeText(url).then(
    () => report(message),
    () => report('Could not copy. Select the link and copy it.')
  );
}

function viaText(person: Person): string | null {
  if (person.via === 'link') return 'Joined with a link';
  if (person.via === 'contactCode') return 'Contact code';
  return null;
}

function RoleSelect({
  value,
  onChange,
  label,
  testId,
}: {
  value: Role;
  onChange: (role: Role) => void;
  label: string;
  testId?: string;
}) {
  return (
    <select
      className="proto-a-select"
      aria-label={label}
      data-testid={testId}
      value={value}
      onChange={(e) => onChange(e.target.value as Role)}
    >
      <option value="viewer">Viewer</option>
      <option value="editor">Editor</option>
    </select>
  );
}

export function VariantA({ state, dispatch, onClose }: VariantProps) {
  const [text, setText] = useState('');
  const [copyWanted, setCopyWanted] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [contactRoles, setContactRoles] = useState<Record<string, Role>>({});
  const [importNote, setImportNote] = useState(false);

  const thing = state.target === 'folder' ? 'this folder' : 'this file';
  const drafting = state.draftEmails.length > 0;
  const linkUrl = state.link.url;

  const copy = (url: string, message: string) => copyText(url, message, setNotice);

  // "Copy link" with no link yet: create it, then copy once the URL exists.
  useEffect(() => {
    if (copyWanted && linkUrl !== null) {
      setCopyWanted(false);
      copyText(linkUrl, 'Link copied', setNotice);
    }
  }, [copyWanted, linkUrl]);

  const copyLink = () => {
    if (linkUrl === null) {
      dispatch({ type: 'createLink' });
      setCopyWanted(true);
    } else {
      copy(linkUrl, 'Link copied');
    }
  };

  const commitText = (): string[] => {
    const value = text.trim().replace(/,$/, '');
    if (!isEmail(value) || state.draftEmails.includes(value)) return state.draftEmails;
    const next = [...state.draftEmails, value];
    dispatch({ type: 'setDraft', emails: next });
    setText('');
    return next;
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ') {
      if (text.trim() !== '') {
        e.preventDefault();
        commitText();
      }
    } else if (e.key === 'Backspace' && text === '' && drafting) {
      dispatch({ type: 'setDraft', emails: state.draftEmails.slice(0, -1) });
    }
  };

  const send = () => {
    commitText();
    dispatch({ type: 'send' });
  };

  const cancel = () => {
    setText('');
    dispatch({ type: 'setDraft', emails: [] });
  };

  const onPersonRole = (person: Person, value: string) => {
    if (value === 'remove') dispatch({ type: 'remove', personId: person.id });
    else dispatch({ type: 'setRole', personId: person.id, role: value as Role });
  };

  return (
    <Modal onClose={onClose} title={`Share "${state.itemName}"`}>
      <div className="dialog-content proto-a">
        {state.handoff !== null && (
          <div className="proto-a-handoff" data-testid="proto-handoff" role="status">
            <p className="proto-a-text">
              {state.handoff.join(', ')} {state.handoff.length === 1 ? 'has' : 'have'} no CipherBox
              account yet. Send them this link yourself. They get access after they sign up.
            </p>
            <div className="proto-a-linkrow">
              <code className="proto-a-url">{linkUrl ?? ''}</code>
              <button
                type="button"
                className="dialog-button dialog-button--primary"
                disabled={linkUrl === null}
                onClick={() => linkUrl !== null && copy(linkUrl, 'Invite link copied')}
              >
                Copy
              </button>
            </div>
            <button
              type="button"
              className="dialog-button proto-a-dismiss"
              onClick={() => dispatch({ type: 'dismissHandoff' })}
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="proto-a-chipbox">
          {state.draftEmails.map((email) => (
            <span key={email} className="proto-a-chip">
              <span className="proto-a-chip-text">{email}</span>
              <button
                type="button"
                className="proto-a-chip-x"
                aria-label={`Remove ${email}`}
                onClick={() =>
                  dispatch({
                    type: 'setDraft',
                    emails: state.draftEmails.filter((d) => d !== email),
                  })
                }
              >
                &times;
              </button>
            </span>
          ))}
          <input
            className="proto-a-chip-input"
            data-testid="proto-add-input"
            aria-label="Add people"
            placeholder={drafting ? '' : 'Add people'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => {
              if (isEmail(text.trim())) commitText();
            }}
          />
        </div>

        {drafting ? (
          <>
            <div className="proto-a-draftrow">
              <RoleSelect
                label="Role for new people"
                value={state.draftRole}
                onChange={(role) => dispatch({ type: 'setDraftRole', role })}
              />
              <span className="sharing-note">{roleHelp(state.draftRole, state.target)}</span>
            </div>
            <div className="dialog-actions">
              <button type="button" className="dialog-button" onClick={cancel}>
                Cancel
              </button>
              <button
                type="button"
                className="dialog-button dialog-button--primary"
                data-testid="proto-send"
                onClick={send}
              >
                Send
              </button>
            </div>
          </>
        ) : (
          <>
            <section>
              <h3 className="proto-a-heading">People with access</h3>
              <ul className="proto-a-people">
                <li className="proto-a-person" data-testid="proto-person-row">
                  <span className="proto-a-avatar">{initial(state.ownerEmail)}</span>
                  <span className="proto-a-who">
                    <span className="proto-a-name">{state.ownerEmail} (you)</span>
                  </span>
                  <span className="proto-a-owner">Owner</span>
                </li>
                {state.people.map((person) => {
                  const via = viaText(person);
                  return (
                    <li key={person.id} className="proto-a-person" data-testid="proto-person-row">
                      <span className="proto-a-avatar">{initial(person.name ?? person.email)}</span>
                      <span className="proto-a-who">
                        <span className="proto-a-name">{person.name ?? person.email}</span>
                        {person.name !== null && person.email !== null && (
                          <span className="proto-a-sub">{person.email}</span>
                        )}
                        {via !== null && <span className="proto-a-sub">{via}</span>}
                        {person.state === 'waitingForRecipient' && (
                          <span className="proto-a-status">
                            Pending · gets access after they sign up{' '}
                            <button type="button" className="proto-a-linkbtn" onClick={copyLink}>
                              Copy invite link
                            </button>
                          </span>
                        )}
                        {person.state === 'waitingForOwner' && (
                          <span className="proto-a-status">
                            Needs your confirmation{' '}
                            <button
                              type="button"
                              className="dialog-button dialog-button--primary proto-a-small"
                              onClick={() => dispatch({ type: 'confirm', personId: person.id })}
                            >
                              Confirm
                            </button>
                          </span>
                        )}
                      </span>
                      <select
                        className="proto-a-select"
                        aria-label={`Role for ${person.name ?? person.email ?? 'person'}`}
                        value={person.role}
                        onChange={(e) => onPersonRole(person, e.target.value)}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="editor">Editor</option>
                        <option disabled>──────</option>
                        <option value="remove">Remove access</option>
                      </select>
                    </li>
                  );
                })}
              </ul>
            </section>

            <section className="proto-a-general" data-testid="proto-general-access">
              <h3 className="proto-a-heading">General access</h3>
              <div className="proto-a-general-row">
                <span className="proto-a-avatar" aria-hidden="true">
                  {state.generalAccess === 'restricted' ? '#' : '@'}
                </span>
                <div className="proto-a-who">
                  <select
                    className="proto-a-select proto-a-select--plain"
                    aria-label="General access"
                    value={state.generalAccess}
                    onChange={(e) =>
                      dispatch({
                        type: 'setGeneralAccess',
                        access: e.target.value as GeneralAccess,
                      })
                    }
                  >
                    <option value="restricted">Restricted</option>
                    <option value="link">Anyone with the link</option>
                  </select>
                  <span className="proto-a-sub">
                    {state.generalAccess === 'restricted'
                      ? 'Only people with access can open with the link'
                      : 'Anyone on the internet with the link can open'}
                  </span>
                </div>
                {state.generalAccess === 'link' && (
                  <RoleSelect
                    label="Link role"
                    value={state.link.role}
                    onChange={(role) => dispatch({ type: 'setLink', patch: { role } })}
                  />
                )}
              </div>
              {state.generalAccess === 'link' && (
                <div className="proto-a-linkopts">
                  <label className="proto-a-field">
                    <span className="sharing-note">Expires</span>
                    <select
                      className="proto-a-select"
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
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="proto-a-field">
                    <span className="sharing-note">Up to</span>
                    <input
                      type="number"
                      min={1}
                      className="dialog-input proto-a-number"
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
                  <span className="details-badge">
                    {state.link.joined} of {state.link.admissionCap} joined
                  </span>
                  <button
                    type="button"
                    className="dialog-button dialog-button--danger proto-a-small"
                    onClick={() => dispatch({ type: 'revokeLink' })}
                  >
                    Stop sharing link
                  </button>
                </div>
              )}
            </section>

            <div className="proto-a-footer">
              <button type="button" className="dialog-button" onClick={copyLink}>
                Copy link
              </button>
              {notice !== null && <span className="sharing-note">{notice}</span>}
              <button
                type="button"
                className="dialog-button dialog-button--primary proto-a-done"
                onClick={onClose}
              >
                Done
              </button>
            </div>

            <details className="proto-a-advanced" data-testid="proto-advanced">
              <summary className="sharing-note">Advanced: share with a contact code</summary>
              <ul className="proto-a-people">
                {state.contacts.length === 0 && (
                  <li className="sharing-note">No contact codes yet.</li>
                )}
                {state.contacts.map((contact) => {
                  const role = contactRoles[contact.id] ?? 'viewer';
                  return (
                    <li key={contact.id} className="proto-a-person">
                      <span className="proto-a-avatar">{initial(contact.name)}</span>
                      <span className="proto-a-who">
                        <span className="proto-a-name">{contact.name}</span>
                      </span>
                      <RoleSelect
                        label={`Role for ${contact.name}`}
                        value={role}
                        onChange={(r) => setContactRoles((prev) => ({ ...prev, [contact.id]: r }))}
                      />
                      <button
                        type="button"
                        className="dialog-button proto-a-small"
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
              <button
                type="button"
                className="dialog-button proto-a-small"
                onClick={() => setImportNote(true)}
              >
                Import contact code…
              </button>
              {importNote && <p className="sharing-note">placeholder</p>}
              <p className="sharing-note">People you share with get access to {thing}.</p>
            </details>
          </>
        )}
      </div>
    </Modal>
  );
}
