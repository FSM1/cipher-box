// PROTOTYPE (wayfinder ticket "the recipient path from invite to open share").
// Throwaway: in-memory placeholder states only. No engine, no API. The
// mechanism behind a wait is NOT chosen yet: every wait text is placeholder,
// and the `wait` axis is independent of the layout variant.

export type Target = 'folder' | 'file';
export type Role = 'viewer' | 'editor';

/** Who the recipient is when the journey starts. */
export type Scenario = 'no-account' | 'has-account';

/**
 * Why a share is not open yet. Independent axis, so a layout choice does not
 * also choose a mechanism.
 * - `none`: the share opens at once.
 * - `owner-finish`: the owner's app must finish the share the next time the
 *   owner opens CipherBox (no always-on owner device).
 * - `safety-check`: the owner must compare a safety code with the recipient
 *   (by phone or chat) before the share completes.
 */
export type WaitCause = 'none' | 'owner-finish' | 'safety-check';

export type ShareStatus = 'open' | 'waiting';

export interface IncomingShare {
  id: string;
  itemName: string;
  target: Target;
  ownerName: string;
  ownerEmail: string;
  role: Role;
  /** Human label, e.g. "2 min ago". */
  sharedAt: string;
  status: ShareStatus;
  /** Set only while status is "waiting". */
  waitCause: Exclude<WaitCause, 'none'> | null;
  /** The recipient has not seen this share yet. */
  isNew: boolean;
  /** Arrived through an invite link, not an email share. */
  viaLink: boolean;
  /** A few child names (folder) or a size label (file), for previews. */
  contents: string[];
  sizeLabel: string;
}

/** Where the recipient is in the journey. */
export type Stage =
  /** Signed out, on the invite link the owner sent out-of-band. */
  | 'invite'
  /** Signed out, on the sign-up step the invite led to. */
  | 'signup'
  /** Signed in, inside the app. */
  | 'app';

/** Which page of the app the recipient looks at. */
export type View = 'files' | 'shared' | 'item';

export interface RecipientMockState {
  scenario: Scenario;
  target: Target;
  wait: WaitCause;
  stage: Stage;
  view: View;
  /** The share the "item" view shows. */
  openShareId: string | null;
  recipientEmail: string;
  /** The recipient's own safety code (for the `safety-check` wait). */
  safetyCode: string;
  shares: IncomingShare[];
  /** The share this scenario is about (the invite, or the new arrival). */
  focusShareId: string;
  /** Prototype-only log of what the last action did, shown in the state panel. */
  lastEvent: string;
}

export const SCENARIOS: Record<Scenario, string> = {
  'no-account': 'No account: invite link → sign up',
  'has-account': 'Has an account: a share arrives',
};

export const WAITS: Record<WaitCause, string> = {
  none: 'Opens at once',
  'owner-finish': 'Waits: owner app must finish (placeholder)',
  'safety-check': 'Waits: safety-code check (placeholder)',
};

const FOCUS_ID = 's-focus';

function focusShare(target: Target, wait: WaitCause, viaLink: boolean): IncomingShare {
  return {
    id: FOCUS_ID,
    itemName: target === 'folder' ? 'Q3 reports' : 'budget-2027.xlsx',
    target,
    ownerName: 'Alice Park',
    ownerEmail: 'alice@example.com',
    role: 'editor',
    sharedAt: 'just now',
    status: wait === 'none' ? 'open' : 'waiting',
    waitCause: wait === 'none' ? null : wait,
    isNew: true,
    viaLink,
    contents:
      target === 'folder' ? ['summary.pdf', 'revenue.xlsx', 'board-deck.key', 'notes.md'] : [],
    sizeLabel: target === 'folder' ? '4 items' : '84 KB',
  };
}

const OLDER: IncomingShare[] = [
  {
    id: 's-trip',
    itemName: 'Lisbon trip',
    target: 'folder',
    ownerName: 'Bob Ito',
    ownerEmail: 'bob@example.com',
    role: 'viewer',
    sharedAt: 'Nov 12',
    status: 'open',
    waitCause: null,
    isNew: false,
    viaLink: false,
    contents: ['flights.pdf', 'hotel.pdf', 'photos'],
    sizeLabel: '3 items',
  },
  {
    id: 's-lease',
    itemName: 'lease-signed.pdf',
    target: 'file',
    ownerName: 'Ria Shah',
    ownerEmail: 'ria@example.com',
    role: 'viewer',
    sharedAt: 'Oct 30',
    status: 'open',
    waitCause: null,
    isNew: false,
    viaLink: false,
    contents: [],
    sizeLabel: '1.2 MB',
  },
];

export function initialState(
  scenario: Scenario,
  target: Target,
  wait: WaitCause
): RecipientMockState {
  const noAccount = scenario === 'no-account';
  return {
    scenario,
    target,
    wait,
    stage: noAccount ? 'invite' : 'app',
    view: 'files',
    openShareId: null,
    recipientEmail: noAccount ? 'sam.new@example.org' : 'sam@example.org',
    safetyCode: '3F9A 12C0 77E1 0B4D',
    // A new account has no older shares.
    shares: noAccount
      ? [focusShare(target, wait, true)]
      : [focusShare(target, wait, false), ...OLDER],
    focusShareId: FOCUS_ID,
    lastEvent: noAccount ? 'opened the invite link' : 'a share arrived while on My files',
  };
}

export type RecipientAction =
  /** Invite → sign-up step. */
  | { type: 'startSignUp' }
  /** Sign-up completes. The variant says where the recipient lands with `land`. */
  | { type: 'signUp'; land: View }
  | { type: 'go'; view: View }
  /** Open one share's item view. Marks it seen. */
  | { type: 'open'; shareId: string }
  | { type: 'markSeen'; shareId: string }
  | { type: 'markAllSeen' }
  /** Recipient removes a share from their list (waiting or open). */
  | { type: 'remove'; shareId: string }
  /** SIMULATE: the owner side completes the wait. The share becomes open and new. */
  | { type: 'simulateOwnerCompletes'; shareId: string }
  /** SIMULATE: one more share arrives (has-account path). */
  | { type: 'simulateArrival' }
  | { type: 'reset'; state: RecipientMockState };

let arrivals = 0;

export function reduce(state: RecipientMockState, action: RecipientAction): RecipientMockState {
  switch (action.type) {
    case 'startSignUp':
      return { ...state, stage: 'signup', lastEvent: 'went to sign up' };
    case 'signUp':
      return {
        ...state,
        stage: 'app',
        view: action.land,
        openShareId: action.land === 'item' ? state.focusShareId : null,
        lastEvent: `signed up, landed on ${action.land}`,
      };
    case 'go':
      return { ...state, view: action.view, lastEvent: `went to ${action.view}` };
    case 'open':
      return {
        ...state,
        view: 'item',
        openShareId: action.shareId,
        shares: state.shares.map((s) => (s.id === action.shareId ? { ...s, isNew: false } : s)),
        lastEvent: `opened ${action.shareId}`,
      };
    case 'markSeen':
      return {
        ...state,
        shares: state.shares.map((s) => (s.id === action.shareId ? { ...s, isNew: false } : s)),
      };
    case 'markAllSeen':
      return { ...state, shares: state.shares.map((s) => ({ ...s, isNew: false })) };
    case 'remove':
      return {
        ...state,
        view: state.openShareId === action.shareId ? 'shared' : state.view,
        openShareId: state.openShareId === action.shareId ? null : state.openShareId,
        shares: state.shares.filter((s) => s.id !== action.shareId),
        lastEvent: `removed ${action.shareId}`,
      };
    case 'simulateOwnerCompletes':
      return {
        ...state,
        shares: state.shares.map((s) =>
          s.id === action.shareId ? { ...s, status: 'open', waitCause: null, isNew: true } : s
        ),
        lastEvent: `SIM: owner completed ${action.shareId}`,
      };
    case 'simulateArrival': {
      arrivals += 1;
      const fresh: IncomingShare = {
        id: `s-arrival-${arrivals}`,
        itemName: arrivals % 2 === 1 ? 'Design assets' : 'invoice-1142.pdf',
        target: arrivals % 2 === 1 ? 'folder' : 'file',
        ownerName: 'Dana Wu',
        ownerEmail: 'dana@example.com',
        role: 'viewer',
        sharedAt: 'just now',
        status: 'open',
        waitCause: null,
        isNew: true,
        viaLink: false,
        contents: arrivals % 2 === 1 ? ['logo.svg', 'palette.png'] : [],
        sizeLabel: arrivals % 2 === 1 ? '2 items' : '220 KB',
      };
      return { ...state, shares: [fresh, ...state.shares], lastEvent: `SIM: ${fresh.id} arrived` };
    }
    case 'reset':
      return action.state;
  }
}

export const ROLE_LABEL: Record<Role, string> = { viewer: 'Viewer', editor: 'Editor' };

/** Props every variant gets. A variant owns every surface: invite, sign-up, and the app. */
export interface RecipientVariantProps {
  state: RecipientMockState;
  dispatch: (action: RecipientAction) => void;
}
