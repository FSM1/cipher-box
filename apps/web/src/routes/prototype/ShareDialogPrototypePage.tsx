// PROTOTYPE route /prototype/share-dialog — throwaway, DEV only.
// Three variants of a share dialog in the Google Drive style, switchable with
// ?variant=A|B|C, ?state=<scenario>, ?target=folder|file. Placeholder states
// only: the mechanism behind "waiting" and "no account" is not chosen yet.
// Email rule in the mock: an address with "new" in its local part has no account.
import { useEffect, useReducer, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  initialState,
  reduce,
  SCENARIOS,
  type ScenarioKey,
  type Target,
} from '../../components/sharing/prototype/mockShare';
import { PrototypeSwitcher } from '../../components/sharing/prototype/PrototypeSwitcher';
import { VariantA, variantAName } from '../../components/sharing/prototype/VariantA';
import { VariantB, variantBName } from '../../components/sharing/prototype/VariantB';
import { VariantC, variantCName } from '../../components/sharing/prototype/VariantC';

const VARIANTS = [
  { key: 'A', name: variantAName, Component: VariantA },
  { key: 'B', name: variantBName, Component: VariantB },
  { key: 'C', name: variantCName, Component: VariantC },
] as const;

function asScenario(value: string | null): ScenarioKey {
  return value !== null && value in SCENARIOS ? (value as ScenarioKey) : 'people';
}

export function ShareDialogPrototypePage() {
  const [params, setParams] = useSearchParams();
  const variantKey = params.get('variant') ?? 'A';
  const scenario = asScenario(params.get('state'));
  const target: Target = params.get('target') === 'file' ? 'file' : 'folder';
  const [state, dispatch] = useReducer(reduce, undefined, () => initialState(scenario, target));
  const [open, setOpen] = useState(true);
  const [showState, setShowState] = useState(false);

  // A new scenario, target, or variant starts from a clean mock state.
  useEffect(() => {
    dispatch({ type: 'reset', state: initialState(scenario, target) });
    setOpen(true);
  }, [scenario, target, variantKey]);

  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const active = VARIANTS.find((v) => v.key === variantKey) ?? VARIANTS[0];
  const Variant = active.Component;

  return (
    <div className="file-browser" style={{ padding: 24, minHeight: '100vh' }}>
      <p className="dialog-label">{'// prototype backdrop: a mock file list'}</p>
      <ul className="sharing-list" style={{ listStyle: 'none', padding: 0 }}>
        <li className="sharing-row" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <span>{state.target === 'folder' ? '[DIR]' : '[FILE]'}</span>
          <span>{state.itemName}</span>
          <button type="button" className="dialog-button" onClick={() => setOpen(true)}>
            Share
          </button>
        </li>
      </ul>

      {open && (
        <Variant
          key={`${variantKey}-${scenario}-${target}`}
          state={state}
          dispatch={dispatch}
          onClose={() => setOpen(false)}
        />
      )}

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
            key: 'state',
            label: 'state',
            current: scenario,
            onChange: (value) => set('state', value),
            options: Object.entries(SCENARIOS).map(([value, label]) => ({ value, label })),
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
    </div>
  );
}
