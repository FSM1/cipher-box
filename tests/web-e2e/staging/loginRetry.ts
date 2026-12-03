import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Refusals that the devnet nodes or a CipherBox API call that times out raise.
 * A fault window outlasts one attempt, so a match waits and tries again; any
 * other refusal is a real failure and ends the sign-in at once.
 */
export type DevnetFault =
  | 'nonce'
  | 'rss-round'
  | 'poly-commits'
  | 'node-quorum'
  | 'node-5xx'
  | 'node-busy'
  | 'key-assign'
  | 'key-broadcast'
  | 'params-cast'
  | 'node-index'
  | 'rss-envelope'
  | 'key-timeout'
  | 'node-fetch'
  | 'api-timeout';

const DEVNET_FAULTS: ReadonlyArray<readonly [DevnetFault, RegExp]> = [
  ['nonce', /could not retrieve nonce|failed to get nonce/i],
  ['rss-round', /cannot perform rss round/i],
  ['poly-commits', /master poly commits inconsistent/i],
  ['node-quorum', /unable to resolve enough promises/i],
  ['node-5xx', /request to \S*web3auth\.io failed with status 5\d\d/i],
  ['node-busy', /all auth network nodes are currently busy/i],
  ['key-assign', /failed to fetch key assign result/i],
  ['key-broadcast', /unable to assign key\b.*could not broadcast/i],
  ['params-cast', /could not cast in castOrUnmarshal/i],
  ['node-index', /error occurred while getting node index/i],
  // The Torus SDK decrypt helper got no share envelope: from rss-client round 1 or
  // recover, or @tkey/tss getTSSShare.
  ['rss-envelope', /reading 'ciphertext'/i],
  // The app's own bound on a key assignment that the nodes never answer.
  ['key-timeout', /did not assign your key in time/i],
  ['api-timeout', /api transport error: seam error: signal timed out/i],
];

// A refused request reads `<host>/<path> <status or network error>`.
const DEVNET_REQUEST = /^[^/\s]+\.dev-node\.web3auth\.io\//i;

/**
 * The fault class of `refusal`. A browser network error names no host, so
 * `Failed to fetch` is a devnet fault only when a refused request of the same
 * attempt went to a devnet node.
 */
export function devnetFault(refusal: string, refused: readonly string[] = []): DevnetFault | null {
  const fault = DEVNET_FAULTS.find(([, pattern]) => pattern.test(refusal))?.[0];
  if (fault !== undefined) return fault;
  if (
    /^failed to fetch$/i.test(refusal.trim()) &&
    refused.some((request) => DEVNET_REQUEST.test(request))
  ) {
    return 'node-fetch';
  }
  return null;
}

/**
 * The time one sign-in may spend on its retries. An attempt can wait minutes
 * for a refusal, so the backoff alone does not bound a sign-in.
 */
export const SIGN_IN_RETRY_BUDGET_MS = 480_000;

/**
 * The default run window. A Playwright project overrides it under
 * {@link RUN_RETRY_BUDGET_KEY}; each project's window stays below the hard
 * limit of the step that runs it.
 */
export const RUN_SIGN_IN_RETRY_BUDGET_MS = 3_600_000;

/** The project metadata key that carries a project's run window. */
export const RUN_RETRY_BUDGET_KEY = 'runSignInRetryBudgetMs';

/** The run window `metadata` names, or the default. */
export function runRetryBudget(metadata: Readonly<Record<string, unknown>>): number {
  const budget = metadata[RUN_RETRY_BUDGET_KEY];
  if (budget === undefined) return RUN_SIGN_IN_RETRY_BUDGET_MS;
  if (typeof budget !== 'number' || !Number.isSafeInteger(budget) || budget <= 0) {
    throw new Error(`the project metadata ${RUN_RETRY_BUDGET_KEY} is invalid`);
  }
  return budget;
}

export type RetryStop = 'sign-in-budget' | 'run-budget';

/** What a sign-in does after a refused attempt. */
export type NextStep =
  | { action: 'retry'; fault: DevnetFault; waitMs: number }
  | { action: 'fail'; fault: DevnetFault | null; result: 'refused' | RetryStop };

/**
 * Decides the step after refused `attempt` (0-based), `elapsedMs` into the
 * sign-in, with a jitter sample in [0, 1]. `refused` holds the refused requests
 * of that attempt. A wait must leave time for another attempt inside both
 * deadlines.
 */
export function nextStep(
  attempt: number,
  refusal: string,
  runRemainingMs: number,
  elapsedMs: number,
  jitter: number,
  refused: readonly string[] = []
): NextStep {
  const fault = devnetFault(refusal, refused);
  if (fault === null) return { action: 'fail', fault, result: 'refused' };
  // Keep trying throughout the fault window without synchronizing callers.
  const waitMs = (attempt === 0 ? 15_000 : 25_000) + Math.floor(jitter * 5_000);
  if (elapsedMs + waitMs >= SIGN_IN_RETRY_BUDGET_MS) {
    return { action: 'fail', fault, result: 'sign-in-budget' };
  }
  if (waitMs >= runRemainingMs) return { action: 'fail', fault, result: 'run-budget' };
  return { action: 'retry', fault, waitMs };
}

// A file, not module state: Playwright starts a new worker after a failed
// test, and the output directory is emptied at the start of each run.
export const DEADLINE_FILE = 'devnet-retry-deadline';

/** The first login starts the window; later logins and replacement workers keep that deadline. */
export function runRetryDeadline(
  outputDir: string,
  now: number,
  budgetMs = RUN_SIGN_IN_RETRY_BUDGET_MS
): number {
  mkdirSync(outputDir, { recursive: true });
  const file = join(outputDir, DEADLINE_FILE);
  try {
    writeFileSync(file, String(now + budgetMs), { flag: 'wx' });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
  }
  const deadline = Number(readFileSync(file, 'utf8'));
  if (!Number.isSafeInteger(deadline) || deadline <= 0) {
    throw new Error('the sign-in retry deadline is invalid');
  }
  return deadline;
}

/** A devnet fault observed on a 1-based attempt, including a terminal refusal. */
export interface SignInFault {
  fault: DevnetFault;
  attempt: number;
}

/**
 * One sign-in, as the stats see it: the faults it observed, by attempt, and how
 * it ended. It holds no identity, path or token.
 */
export interface SignInRecord {
  faults: readonly SignInFault[];
  result: 'signed-in' | 'recovered' | RetryStop | 'refused';
}

/** The annotation type a sign-in record travels under to the reporter. */
export const SIGN_IN_ANNOTATION = 'devnet-sign-in';

/** The one summary line a staging run prints. */
export function summarize(records: readonly SignInRecord[]): string {
  const byFault = new Map<DevnetFault, number>();
  for (const { faults } of records) {
    for (const { fault } of faults) byFault.set(fault, (byFault.get(fault) ?? 0) + 1);
  }
  const observed = [...byFault].map(([fault, count]) => `${fault}=${count}`).join(' ') || 'none';
  const count = (result: SignInRecord['result']) =>
    records.filter((record) => record.result === result).length;
  return (
    `sign-ins: ${records.length}, recovered: ${count('recovered')}, ` +
    `observed faults: ${observed}, ` +
    `sign-in budget exhausted: ${count('sign-in-budget')}, ` +
    `retries suppressed by run budget: ${count('run-budget')}, ` +
    `refused: ${count('refused')}`
  );
}
