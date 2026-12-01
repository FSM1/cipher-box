// PROTOTYPE switcher bar. Throwaway; mounted only under import.meta.env.DEV.
import { useEffect } from 'react';

interface Axis {
  key: string;
  label: string;
  options: readonly { value: string; label: string }[];
  current: string;
  onChange: (value: string) => void;
}

interface PrototypeSwitcherProps {
  variants: readonly { key: string; name: string }[];
  current: string;
  onVariant: (key: string) => void;
  axes: readonly Axis[];
  showState: boolean;
  onToggleState: () => void;
}

const bar: React.CSSProperties = {
  position: 'fixed',
  bottom: 16,
  left: '50%',
  transform: 'translateX(-50%)',
  zIndex: 10000,
  display: 'flex',
  gap: 10,
  alignItems: 'center',
  flexWrap: 'wrap',
  justifyContent: 'center',
  maxWidth: 'calc(100vw - 32px)',
  padding: '8px 14px',
  borderRadius: 999,
  background: '#fde047',
  color: '#111',
  fontFamily: 'system-ui, sans-serif',
  fontSize: 13,
  boxShadow: '0 6px 24px rgba(0,0,0,.5)',
};
const btn: React.CSSProperties = {
  border: '1px solid #111',
  background: '#fff',
  color: '#111',
  borderRadius: 999,
  padding: '2px 10px',
  cursor: 'pointer',
  fontSize: 13,
};

export function PrototypeSwitcher({
  variants,
  current,
  onVariant,
  axes,
  showState,
  onToggleState,
}: PrototypeSwitcherProps) {
  const index = Math.max(
    0,
    variants.findIndex((v) => v.key === current)
  );
  const step = (delta: number) =>
    onVariant(variants[(index + delta + variants.length) % variants.length].key);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const el = event.target as HTMLElement | null;
      if (el && el.closest('input, textarea, select, [contenteditable]') !== null) return;
      if (event.key === 'ArrowLeft') step(-1);
      if (event.key === 'ArrowRight') step(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const v = variants[index];
  return (
    <div style={bar} data-testid="prototype-switcher">
      <strong>PROTOTYPE</strong>
      <button type="button" style={btn} onClick={() => step(-1)} aria-label="previous variant">
        ←
      </button>
      <span data-testid="prototype-variant">{`${v.key} (${v.name})`}</span>
      <button type="button" style={btn} onClick={() => step(1)} aria-label="next variant">
        →
      </button>
      {axes.map((axis) => (
        <label key={axis.key} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          {axis.label}
          <select
            value={axis.current}
            onChange={(event) => axis.onChange(event.target.value)}
            style={{ ...btn, borderRadius: 6 }}
            data-testid={`prototype-axis-${axis.key}`}
          >
            {axis.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      ))}
      <button type="button" style={btn} onClick={onToggleState}>
        {showState ? 'hide state' : 'show state'}
      </button>
    </div>
  );
}
