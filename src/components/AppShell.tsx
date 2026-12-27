import React from 'react';
import {
  Home,
  BookOpen,
  Cpu,
  Compass,
  User,
  CalendarClock,
  Play,
  MessageCircle,
} from 'lucide-react';
import { ScreenId } from '../types';
import { AsaaLogo } from './AsaaLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onQuickFocus: () => void;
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
  { id: 'wellness', label: 'Profile', icon: User, activeMatch: ['wellness'] },
];

export function AppShell({
  currentScreen,
  onNavigate,
  onQuickFocus,
  userName,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col md:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col bg-surface border-r border-outline px-gutter-lg py-gutter-xl justify-between sticky top-0 h-screen">
        <div className="flex flex-col gap-section">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-gutter-sm text-left px-gutter-sm rounded-xl hover:opacity-90 transition-opacity"
          >
            <AsaaLogo size={40} />
            <div className="flex flex-col">
              <span className="font-title text-[18px] leading-none font-bold text-on-surface">
                ASAA
              </span>
              <span className="font-body text-[12px] text-secondary-text mt-1">
                Calm Companion
              </span>
            </div>
          </button>

          <nav aria-label="Primary navigation" className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = item.activeMatch.includes(currentScreen);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-gutter-md px-gutter-lg py-gutter-md rounded-xl font-label text-[14px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-surface-lavender text-primary'
                      : 'text-secondary-text hover:bg-background hover:text-on-surface'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" strokeWidth={active ? 2.4 : 2} />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => onNavigate('my-day')}
              aria-current={currentScreen === 'my-day' ? 'page' : undefined}
              className={`w-full flex items-center gap-gutter-md px-gutter-lg py-gutter-md rounded-xl font-label text-[14px] font-bold transition-colors whitespace-nowrap shrink-0 mt-gutter-xs ${
                currentScreen === 'my-day'
                  ? 'bg-surface-cream text-primary border border-outline-strong'
                  : 'text-secondary-text hover:bg-background hover:text-on-surface'
              }`}
            >
              <CalendarClock className="w-5 h-5 shrink-0" strokeWidth={2} />
              <span>My day</span>
            </button>

            <div className="pt-gutter-sm mt-gutter-xs border-t border-outline">
              <button
                type="button"
                onClick={() => onNavigate('social-inbox')}
                aria-current={currentScreen === 'social-inbox' ? 'page' : undefined}
                className="w-full flex items-center gap-gutter-md px-gutter-lg py-gutter-md rounded-xl font-label text-[14px] font-bold transition-colors whitespace-nowrap shrink-0 text-secondary-text hover:bg-surface-lavender/60 hover:text-primary"
              >
                <MessageCircle className="w-5 h-5 shrink-0" strokeWidth={2} />
                <span>Social Inbox</span>
              </button>
            </div>
          </nav>
        </div>

        <div className="flex flex-col gap-gutter-md">
          <button
            type="button"
            onClick={onQuickFocus}
            className="w-full py-gutter-md px-gutter-lg rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn flex items-center justify-center gap-gutter-sm hover:opacity-95 active:scale-[0.98] transition-transform"
          >
            <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span>Start focus</span>
          </button>

          <PWAInstallButton variant="sidebar" />

          <button
            type="button"
            onClick={() => onNavigate('onboarding')}
            className="w-full px-gutter-md py-gutter-sm rounded-xl bg-surface-cream border border-outline text-left flex items-center justify-between hover:bg-surface-lavender transition-colors"
          >
            <div className="min-w-0">
              <p className="font-title text-[14px] font-bold text-on-surface truncate">
                {userName}
              </p>
              <p className="font-body text-[12px] text-secondary-text">
                Setup &amp; preferences
              </p>
            </div>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="w-full max-w-md md:max-w-5xl mx-auto flex-1 flex flex-col pb-24 md:pb-10">
          {children}
        </div>
      </div>

      {/* Mobile 5-Icon Bottom Navigation (Matches Stitch HTML Verbatim) */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-outline px-gutter-sm pt-gutter-sm pb-safe"
      >
        <div className="max-w-md mx-auto flex items-center justify-around">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.activeMatch.includes(currentScreen);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-w-[56px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-gutter-md py-gutter-xs rounded-full transition-colors ${
                  active
                    ? 'bg-surface-lavender text-primary'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="font-label text-[11px] leading-[14px] font-bold whitespace-nowrap">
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
