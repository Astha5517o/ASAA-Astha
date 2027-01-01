import React from 'react';
import {
  Home,
  BookOpen,
  Cpu,
  Compass,
  Leaf,
  CalendarClock,
  Play,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import { ScreenId } from '../types';
import { AsaaLogo } from './AsaaLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onQuickFocus: () => void;
  onOpenAssistant: () => void;
  onOpenPreferences: () => void;
  userName: string;
  children: React.ReactNode;
}

interface NavItem {
  id: ScreenId;
  label: string;
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  activeMatch: ScreenId[];
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: Home, activeMatch: ['home', 'my-day'] },
  { id: 'study', label: 'Study', icon: BookOpen, activeMatch: ['study'] },
  { id: 'projects', label: 'Projects', icon: Cpu, activeMatch: ['projects'] },
  { id: 'explore', label: 'Explore', icon: Compass, activeMatch: ['explore'] },
  { id: 'wellness', label: 'Reset', icon: Leaf, activeMatch: ['wellness'] },
];

export function AppShell({
  currentScreen,
  onNavigate,
  onQuickFocus,
  onOpenAssistant,
  onOpenPreferences,
  userName,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen text-on-background flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col bg-surface/85 backdrop-blur-xl border-r border-outline/80 px-4 py-6 justify-between sticky top-0 h-screen">
        <div className="flex flex-col gap-6">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-3 text-left px-2 py-1.5 rounded-2xl hover:bg-surface-lavender/45 transition-colors cursor-pointer"
          >
            <AsaaLogo size={40} />
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[19px] leading-none font-extrabold tracking-tight text-on-surface">
                ASAA
              </span>
              <span className="font-body text-[11px] text-secondary-text mt-1">
                Personal companion
              </span>
            </div>
          </button>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.activeMatch.includes(currentScreen);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`group w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-label text-[14px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-primary text-on-primary clay-btn'
                      : 'text-secondary-text hover:bg-surface-lavender/65 hover:text-on-surface'
                  }`}
                >
                  <Icon
                    className={`w-[18px] h-[18px] shrink-0 transition-transform duration-150 ${
                      active ? 'scale-105' : 'group-hover:scale-110'
                    }`}
                    strokeWidth={active ? 2.4 : 2}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="my-2 border-t border-outline/80" />

            <button
              type="button"
              onClick={() => onNavigate('my-day')}
              aria-current={currentScreen === 'my-day' ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-label text-[13.5px] font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                currentScreen === 'my-day'
                  ? 'bg-surface-cream text-primary border border-outline-strong'
                  : 'text-secondary-text hover:bg-surface-lavender/50 hover:text-on-surface'
              }`}
            >
              <CalendarClock className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
              <span>My day</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('social-inbox')}
              aria-current={currentScreen === 'social-inbox' ? 'page' : undefined}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-2xl font-label text-[13.5px] font-bold transition-all whitespace-nowrap shrink-0 text-secondary-text hover:bg-surface-lavender/50 hover:text-on-surface cursor-pointer"
            >
              <MessageCircle className="w-[18px] h-[18px] shrink-0" strokeWidth={2} />
              <span>Social inbox</span>
            </button>
          </nav>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onQuickFocus}
            className="w-full h-11 px-4 rounded-2xl bg-primary text-on-primary font-label text-[13.5px] font-bold clay-btn flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span>Start focus</span>
          </button>

          <button
            type="button"
            onClick={onOpenAssistant}
            className="w-full h-10 px-4 rounded-2xl bg-surface-lavender text-primary font-label text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-surface-lavender/80 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ask ASAA</span>
          </button>

          <PWAInstallButton variant="sidebar" />

          <button
            type="button"
            onClick={onOpenPreferences}
            className="w-full px-3 py-2.5 rounded-2xl bg-surface-cream/90 border border-outline text-left flex items-center gap-2.5 hover:border-outline-strong transition-colors cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl bg-primary/12 text-primary font-headline text-[13px] font-extrabold flex items-center justify-center shrink-0">
              {(userName || 'A').slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-title text-[13px] font-bold text-on-surface truncate leading-tight">
                {userName}
              </p>
              <p className="font-body text-[11px] text-secondary-text leading-tight">
                Preferences
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area with fluid page transition */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div
          key={currentScreen}
          className="page-enter w-full max-w-lg md:max-w-5xl mx-auto flex-1 flex flex-col pb-28 md:pb-12"
        >
          {children}
        </div>
      </div>

      {/* Floating Mobile Bottom Dock */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 px-3 pb-safe pointer-events-none"
      >
        <div className="pointer-events-auto max-w-md mx-auto mb-2 rounded-3xl bg-surface/92 backdrop-blur-xl border border-outline/90 asaa-card-lg px-1.5 py-1.5 flex items-center justify-around">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.activeMatch.includes(currentScreen);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-w-[58px] min-h-[46px] flex flex-col items-center justify-center gap-0.5 px-2.5 py-1 rounded-2xl transition-all duration-150 active:scale-95 cursor-pointer ${
                  active
                    ? 'bg-primary text-on-primary clay-btn'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" strokeWidth={active ? 2.4 : 2} />
                <span className="font-label text-[10.5px] leading-[13px] font-bold whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
