// PROTOTYPE mock of AppShell. Same class names as the real shell, no engine
// hooks, no routing: navigation goes through `onNav`. Throwaway.
import type { ReactNode } from 'react';

export type NavKey = 'files' | 'shared' | 'bin' | 'settings';

const NAV: { key: NavKey; label: string }[] = [
  { key: 'files', label: 'My files' },
  { key: 'shared', label: 'Shared with me' },
  { key: 'bin', label: 'Bin' },
  { key: 'settings', label: 'Settings' },
];

interface MockShellProps {
  active: NavKey | null;
  onNav: (key: NavKey) => void;
  account: string;
  /** Rendered after a nav label, e.g. a count badge. */
  navBadge?: Partial<Record<NavKey, ReactNode>>;
  /** Rendered under the nav list, inside the sidebar. */
  sidebarBelow?: ReactNode;
  /** Rendered left of the account label in the header. */
  headerRight?: ReactNode;
  /** Rendered above the main content, full width of main. */
  mainTop?: ReactNode;
  children: ReactNode;
}

export function MockShell({
  active,
  onNav,
  account,
  navBadge,
  sidebarBelow,
  headerRight,
  mainTop,
  children,
}: MockShellProps) {
  return (
    <div className="app-frame">
      <div className="app-shell" data-testid="app-shell">
        <header className="app-header">
          <div className="header-left">
            <span className="header-prompt">&gt;</span>
            <span className="header-logo">CIPHERBOX</span>
          </div>
          <div className="header-right" style={{ gap: 16 }}>
            {headerRight}
            <span className="sharing-note">[{account}]</span>
          </div>
        </header>
        <aside className="app-sidebar">
          <nav className="sidebar-nav">
            {NAV.map((n) => (
              <a
                key={n.key}
                href="#"
                className={active === n.key ? 'nav-item nav-item--active' : 'nav-item'}
                onClick={(event) => {
                  event.preventDefault();
                  onNav(n.key);
                }}
                data-testid={`mock-nav-${n.key}`}
              >
                <span className="nav-item-label">{n.label}</span>
                {navBadge?.[n.key]}
              </a>
            ))}
          </nav>
          {sidebarBelow}
        </aside>
        <main className="app-main">
          {mainTop}
          {children}
        </main>
        <footer className="app-footer">
          <span className="sharing-note">// prototype shell</span>
        </footer>
      </div>
    </div>
  );
}
