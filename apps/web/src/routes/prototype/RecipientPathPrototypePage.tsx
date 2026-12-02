// PROTOTYPE route /prototype/recipient-path — throwaway, DEV only.
// Three variants of the recipient side of a share, switchable with
// ?variant=A|B|C, ?scenario=no-account|has-account, ?wait=none|owner-finish|safety-check,
// ?target=folder|file. Every wait text is placeholder: the mechanism is not chosen.
import { useEffect, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PrototypeSwitcher } from '../../components/sharing/prototype/PrototypeSwitcher';
import {
  initialState,
  reduce,
  SCENARIOS,
  WAITS,
  type Scenario,
  type Target,
  type WaitCause,
} from '../../components/sharing/prototype/recipient/mockRecipient';
import { VariantA, variantAName } from '../../components/sharing/prototype/recipient/VariantA';
import { VariantB, variantBName } from '../../components/sharing/prototype/recipient/VariantB';
import { VariantC, variantCName } from '../../components/sharing/prototype/recipient/VariantC';

const VARIANTS = [
  { key: 'A', name: variantAName, Component: VariantA },
  { key: 'B', name: variantBName, Component: VariantB },
  { key: 'C', name: variantCName, Component: VariantC },
] as const;

function pick<K extends string>(value: string | null, table: Record<K, string>, fallback: K): K {
  return value !== null && value in table ? (value as K) : fallback;
}

const sim: React.CSSProperties = {
  position: 'fixed',
  bottom: 72,
  right: 8,
  zIndex: 10000,
  display: 'flex',
  flexDirection: 'column',
  gap: 4,
  padding: '6px 8px',
  borderRadius: 8,
  background: '#fde047',
  color: '#111',
  fontFamily: 'system-ui, sans-serif',
  fontSize: 12,
  boxShadow: '0 6px 24px rgba(0,0,0,.5)',
};
const simBtn: React.CSSProperties = {
  border: '1px solid #111',
  background: '#fff',
  color: '#111',
  borderRadius: 6,
  padding: '2px 8px',
  cursor: 'pointer',
  fontSize: 12,
  textAlign: 'left',
};

export function RecipientPathPrototypePage() {
  const [params, setParams] = useSearchParams();
  const variantKey = params.get('variant') ?? 'A';
  const scenario = pick<Scenario>(params.get('scenario'), SCENARIOS, 'no-account');
  const wait = pick<WaitCause>(params.get('wait'), WAITS, 'none');
  const target: Target = params.get('target') === 'file' ? 'file' : 'folder';
  const [state, dispatch] = useReducer(reduce, undefined, () =>
    initialState(scenario, target, wait)
  );
  const [showState, setShowState] = useState(false);

  // A new axis value or variant starts the journey again.
  useEffect(() => {
    dispatch({ type: 'reset', state: initialState(scenario, target, wait) });
  }, [scenario, target, wait, variantKey]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const active = VARIANTS.find((v) => v.key === variantKey) ?? VARIANTS[0];
  const Variant = active.Component;
  const focus = state.shares.find((s) => s.id === state.focusShareId);

  return (
    <>
      <Variant
        key={`${variantKey}-${scenario}-${target}-${wait}`}
        state={state}
        dispatch={dispatch}
      />

      <div style={sim} data-testid="prototype-sim">
        <strong>SIMULATE (not UI)</strong>
        <button
          type="button"
          style={simBtn}
          disabled={state.stage !== 'app' || focus?.status !== 'waiting'}
          onClick={() => dispatch({ type: 'simulateOwnerCompletes', shareId: state.focusShareId })}
        >
          owner side completes the wait
        </button>
        <button
          type="button"
          style={simBtn}
          disabled={state.stage !== 'app'}
          onClick={() => dispatch({ type: 'simulateArrival' })}
        >
          another share arrives
        </button>
        <button
          type="button"
          style={simBtn}
          onClick={() => dispatch({ type: 'reset', state: initialState(scenario, target, wait) })}
        >
          restart journey
        </button>
      </div>

      {showState && (
        <pre
          data-testid="prototype-state"
          style={{
            position: 'fixed',
            top: 8,
            right: 8,
            zIndex: 10001,
            maxWidth: 360,
            maxHeight: '70vh',
            overflow: 'auto',
            background: '#111',
            color: '#fde047',
            fontSize: 11,
            padding: 8,
            border: '1px solid #fde047',
          }}
        >
          {JSON.stringify(state, null, 2)}
        </pre>
      )}

      <PrototypeSwitcher
        variants={VARIANTS.map(({ key, name }) => ({ key, name }))}
        current={active.key}
        onVariant={(key) => set('variant', key)}
        showState={showState}
        onToggleState={() => setShowState((s) => !s)}
        axes={[
          {
            key: 'scenario',
            label: 'scenario',
            current: scenario,
            onChange: (value) => set('scenario', value),
            options: Object.entries(SCENARIOS).map(([value, label]) => ({ value, label })),
          },
          {
            key: 'wait',
            label: 'wait',
            current: wait,
            onChange: (value) => set('wait', value),
            options: Object.entries(WAITS).map(([value, label]) => ({ value, label })),
          },
          {
            key: 'target',
            label: 'target',
            current: target,
            onChange: (value) => set('target', value),
            options: [
              { value: 'folder', label: 'folder' },
              { value: 'file', label: 'file' },
            ],
          },
        ]}
      />
    </>
  );
}
