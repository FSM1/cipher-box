// PROTOTYPE (wayfinder ticket "a share dialog in the Google Drive style").
// Throwaway: in-memory placeholder states only. No engine, no API. The
// mechanism behind "waiting" and "no account" is NOT chosen yet, so nothing
// here models how a share completes.

export type Target = 'folder' | 'file';
export type Role = 'viewer' | 'editor';
export type GeneralAccess = 'restricted' | 'link';
export type LinkLifetime = '1 hour' | '1 day' | '7 days' | '30 days';
export const LINK_LIFETIMES: readonly LinkLifetime[] = ['1 hour', '1 day', '7 days', '30 days'];

/**
 * - `active`: the person can open the item now.
 * - `waitingForRecipient`: the share waits for a key from the recipient (for
 *   example, the email has no account yet).
 * - `waitingForOwner`: the share waits for a step by the owner (a labelled
 *   scenario only, `?state=owner-confirm`).
 */
export type PersonState = 'active' | 'waitingForRecipient' | 'waitingForOwner';
/** How the person got access. Shown as secondary text only. */
export type Via = 'email' | 'link' | 'contactCode';

export interface Person {
  id: string;
  email: string | null;
  name: string | null;
  role: Role;
  state: PersonState;
  via: Via;
}

export interface LinkSettings {
  role: Role;
  lifetime: LinkLifetime;
  admissionCap: number;
  /** Placeholder URL, present once a link exists. */
  url: string | null;
  /** How many people joined through the link. */
  joined: number;
}

/** The result of an email lookup in the placeholder directory. */
export type LookupResult = 'account' | 'noAccount';

export interface ShareMockState {
  target: Target;
  itemName: string;
  ownerEmail: string;
  people: Person[];
  generalAccess: GeneralAccess;
  link: LinkSettings;
  /** The email(s) typed into "Add people", not yet sent. */
  draftEmails: string[];
  draftRole: Role;
  /** Emails that the last "Send" found with no account: the dialog hands over the invite link. */
  handoff: string[] | null;
  /** Contact codes the owner imported (advanced path). */
  contacts: { id: string; name: string; fingerprint: string }[];
}

/**
 * The placeholder directory. Any address with "new" in its local part has no
 * account. Every other address has one.
 */
export function lookupEmail(email: string): LookupResult {
  const local = email.split('@')[0] ?? '';
  return local.includes('new') ? 'noAccount' : 'account';
}

export function isEmail(text: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text.trim());
}

const PLACEHOLDER_LINK = `${typeof window === 'undefined' ? '' : window.location.origin}/invite#p7Kq2…placeholder`;

export type ScenarioKey = 'empty' | 'people' | 'waiting' | 'no-account' | 'link' | 'owner-confirm';

export const SCENARIOS: Record<ScenarioKey, string> = {
  empty: 'Owner only, restricted',
  people: 'Viewer + Editor present',
  waiting: 'A share waits for the recipient',
  'no-account': 'Typed email has no account (hand-off)',
  link: 'Anyone with the link',
  'owner-confirm': 'A share waits for the owner (labelled)',
};

const ALICE: Person = {
  id: 'p-alice',
  email: 'alice@example.com',
  name: 'Alice Park',
  role: 'editor',
  state: 'active',
  via: 'email',
};
const BOB: Person = {
  id: 'p-bob',
  email: 'bob@example.com',
  name: 'Bob Ito',
  role: 'viewer',
  state: 'active',
  via: 'email',
};
const LINK_JOINER: Person = {
  id: 'p-link',
  email: null,
  name: 'Kim (joined with a link)',
  role: 'viewer',
  state: 'active',
  via: 'link',
};
const SAM_WAITING: Person = {
  id: 'p-sam',
  email: 'sam.new@example.org',
  name: null,
  role: 'viewer',
  state: 'waitingForRecipient',
  via: 'email',
};
const RIA_OWNER_STEP: Person = {
  id: 'p-ria',
  email: 'ria@example.com',
  name: 'Ria Shah',
  role: 'editor',
  state: 'waitingForOwner',
  via: 'email',
};

export function initialState(scenario: ScenarioKey, target: Target): ShareMockState {
  const base: ShareMockState = {
    target,
    itemName: target === 'folder' ? 'Q3 reports' : 'budget-2027.xlsx',
    ownerEmail: 'you@example.com',
    people: [],
    generalAccess: 'restricted',
    link: { role: 'viewer', lifetime: '7 days', admissionCap: 25, url: null, joined: 0 },
    draftEmails: [],
    draftRole: 'viewer',
    handoff: null,
    contacts: [{ id: 'c-dana', name: 'Dana (contact code)', fingerprint: '3F9A 12C0 77E1 0B4D' }],
  };
  switch (scenario) {
    case 'empty':
      return base;
    case 'people':
      return { ...base, people: [ALICE, BOB] };
    case 'waiting':
      return { ...base, people: [ALICE, BOB, SAM_WAITING] };
    case 'no-account':
      return {
        ...base,
        people: [ALICE, { ...SAM_WAITING, id: 'p-jo', email: 'jo.new@example.net' }],
        draftEmails: ['jo.new@example.net'],
        handoff: ['jo.new@example.net'],
        link: { ...base.link, url: PLACEHOLDER_LINK },
      };
    case 'link':
      return {
        ...base,
        people: [ALICE, LINK_JOINER],
        generalAccess: 'link',
        link: { ...base.link, url: PLACEHOLDER_LINK, joined: 1 },
      };
    case 'owner-confirm':
      return { ...base, people: [ALICE, RIA_OWNER_STEP] };
  }
}

export type ShareAction =
  | { type: 'setDraft'; emails: string[] }
  | { type: 'setDraftRole'; role: Role }
  /** Share with every draft email. A "noAccount" email becomes a waiting person and opens the hand-off. */
  | { type: 'send' }
  | { type: 'dismissHandoff' }
  | { type: 'setRole'; personId: string; role: Role }
  | { type: 'remove'; personId: string }
  /** The owner does the owner step (owner-confirm scenario only). */
  | { type: 'confirm'; personId: string }
  | { type: 'setGeneralAccess'; access: GeneralAccess }
  | { type: 'setLink'; patch: Partial<Pick<LinkSettings, 'role' | 'lifetime' | 'admissionCap'>> }
  | { type: 'createLink' }
  | { type: 'revokeLink' }
  | { type: 'grantContact'; contactId: string; role: Role }
  | { type: 'reset'; state: ShareMockState };

export function reduce(state: ShareMockState, action: ShareAction): ShareMockState {
  switch (action.type) {
    case 'setDraft':
      return { ...state, draftEmails: action.emails };
    case 'setDraftRole':
      return { ...state, draftRole: action.role };
    case 'send': {
      const known = new Set(state.people.map((p) => p.email));
      const fresh = state.draftEmails.filter((e) => isEmail(e) && !known.has(e));
      const added: Person[] = fresh.map((email) => ({
        id: `p-${email}`,
        email,
        name: null,
        role: state.draftRole,
        state: lookupEmail(email) === 'account' ? 'active' : 'waitingForRecipient',
        via: 'email',
      }));
      const noAccount = fresh.filter((e) => lookupEmail(e) === 'noAccount');
      return {
        ...state,
        people: [...state.people, ...added],
        draftEmails: [],
        handoff: noAccount.length > 0 ? noAccount : null,
        link:
          noAccount.length > 0 && state.link.url === null
            ? { ...state.link, url: PLACEHOLDER_LINK }
            : state.link,
      };
    }
    case 'dismissHandoff':
      return { ...state, handoff: null };
    case 'setRole':
      return {
        ...state,
        people: state.people.map((p) =>
          p.id === action.personId ? { ...p, role: action.role } : p
        ),
      };
    case 'remove':
      return { ...state, people: state.people.filter((p) => p.id !== action.personId) };
    case 'confirm':
      return {
        ...state,
        people: state.people.map((p) => (p.id === action.personId ? { ...p, state: 'active' } : p)),
      };
    case 'setGeneralAccess':
      return {
        ...state,
        generalAccess: action.access,
        link:
          action.access === 'link' && state.link.url === null
            ? { ...state.link, url: PLACEHOLDER_LINK }
            : state.link,
      };
    case 'setLink':
      return { ...state, link: { ...state.link, ...action.patch } };
    case 'createLink':
      return { ...state, link: { ...state.link, url: PLACEHOLDER_LINK } };
    case 'revokeLink':
      return {
        ...state,
        generalAccess: 'restricted',
        link: { ...state.link, url: null, joined: 0 },
      };
    case 'grantContact': {
      const contact = state.contacts.find((c) => c.id === action.contactId);
      if (!contact) return state;
      return {
        ...state,
        contacts: state.contacts.filter((c) => c.id !== contact.id),
        people: [
          ...state.people,
          {
            id: `p-${contact.id}`,
            email: null,
            name: contact.name,
            role: action.role,
            state: 'active',
            via: 'contactCode',
          },
        ],
      };
    }
    case 'reset':
      return action.state;
  }
}

/** Props every variant gets. A variant owns its whole shell (modal, drawer, steps). */
export interface VariantProps {
  state: ShareMockState;
  dispatch: (action: ShareAction) => void;
  onClose: () => void;
}
