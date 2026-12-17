import { useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Map,
  BookOpen,
  Timer,
  FolderOpen,
  FolderKanban,
  Library,
  Settings as SettingsIcon,
  Menu,
  X,
  Sun,
  Moon,
  Code2,
} from 'lucide-react';
import { useTheme } from '@/contexts/ThemeContext';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/roadmap', label: 'Roadmap', icon: Map },
  { to: '/diario', label: 'Diário', icon: BookOpen },
  { to: '/sessoes', label: 'Sessões', icon: Timer },
  { to: '/arquivos', label: 'Arquivos', icon: FolderOpen },
  { to: '/projetos', label: 'Projetos', icon: FolderKanban },
  { to: '/biblioteca', label: 'Biblioteca', icon: Library },
  { to: '/configuracoes', label: 'Configurações', icon: SettingsIcon },
];

export function Layout({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, toggleTheme, settings } = useTheme();
  const location = useLocation();

  const userName = settings.userName || 'Estudante';

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">
          <Code2 size={17} />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight">DevTrack</p>
          <p className="truncate text-[11px] text-muted">Full Stack Learning Hub</p>
        </div>
        <button
          className="ml-auto text-muted lg:hidden"
          onClick={() => setMobileOpen(false)}
          aria-label="Fechar menu"
        >
          <X size={18} />
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 px-3 py-2">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? 'bg-brand/10 font-medium text-brand'
                    : 'text-muted hover:bg-elevated hover:text-text'
                }`
              }
            >
              <Icon size={16} />
              {item.label}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <button
          onClick={toggleTheme}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted transition-colors hover:bg-elevated hover:text-text"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
          Tema {theme === 'dark' ? 'escuro' : 'claro'}
        </button>
        <div className="mt-2 flex items-center gap-3 rounded-lg px-3 py-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-elevated text-xs font-semibold text-muted">
            {userName.slice(0, 2).toUpperCase()}
          </div>
          <p className="truncate text-xs text-muted">{userName}</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-full">
      {/* Sidebar desktop */}
      <aside className="hidden w-60 shrink-0 border-r border-border bg-surface lg:block">{sidebar}</aside>

      {/* Sidebar mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="fade-in absolute inset-y-0 left-0 w-64 border-r border-border bg-surface">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-border bg-surface/80 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setMobileOpen(true)} className="text-muted hover:text-text" aria-label="Abrir menu">
            <Menu size={18} />
          </button>
          <span className="text-sm font-semibold">DevTrack</span>
        </header>
        <main key={location.pathname} className="fade-in flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
