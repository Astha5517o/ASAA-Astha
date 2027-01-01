import { useEffect, useRef, useState } from 'react';
import { X, Pause, Play, Check, RotateCcw, Pencil, Bell, BellOff } from 'lucide-react';
import { FocusConfig, FocusSessionRecord } from '../types';
import {
  areAlertsEnabled,
  getNotificationPermission,
  requestNotificationPermission,
  sendAppNotification,
  setAlertsEnabled,
  unlockAlertAudio,
} from '../services/notificationService';

interface FocusScreenProps {
  config: FocusConfig;
  focusHistory: FocusSessionRecord[];
  onExit: () => void;
  onComplete: (minutesSpent: number, config: FocusConfig, finishedNote: string) => void;
}

const PRESETS = [
  { label: '25m', focus: 25, rest: 5 },
  { label: '40m', focus: 40, rest: 8 },
  { label: '50m', focus: 50, rest: 10 },
  { label: '60m', focus: 60, rest: 10 },
  { label: '75m', focus: 75, rest: 15 },
  { label: '90m', focus: 90, rest: 15 },
];

function computeRecommendedBreak(focusMins: number): number {
  if (focusMins <= 30) return 5;
  if (focusMins <= 45) return 8;
  if (focusMins <= 60) return 10;
  return 15;
}

export function FocusScreen({
  config,
  focusHistory,
  onExit,
  onComplete,
}: FocusScreenProps) {
  const initialFocus = config.durationMinutes && config.durationMinutes > 0 ? config.durationMinutes : 50;
  const initialBreak = config.breakMinutes && config.breakMinutes > 0 ? config.breakMinutes : computeRecommendedBreak(initialFocus);
  const [durationMinutes, setDurationMinutes] = useState(initialFocus);
  const [breakMinutes, setBreakMinutes] = useState(initialBreak);
  const [phase, setPhase] = useState<'focus' | 'break' | 'journal'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(initialFocus * 60);
  const [paused, setPaused] = useState(false);
  const [objective, setObjective] = useState(config.objective || 'Focus calmly on one small goal');
  const [editingObjective, setEditingObjective] = useState(false);
  const [customMinutesInput, setCustomMinutesInput] = useState('');
  const [finishedNote, setFinishedNote] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [capturedFocusMins, setCapturedFocusMins] = useState<number | null>(null);
  const [alertsOn, setAlertsOn] = useState<boolean>(() => areAlertsEnabled());
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );

  const endTimeRef = useRef<number | null>(null);
  const notifiedPhaseRef = useRef<string | null>(null);
  const origTitleRef = useRef<string>(typeof document !== 'undefined' ? document.title : 'ASAA');

  const totalSeconds = (phase === 'break' ? breakMinutes : durationMinutes) * 60;
  const elapsedSeconds = Math.max(0, totalSeconds - secondsLeft);
  const progress = totalSeconds > 0 ? secondsLeft / totalSeconds : 0;

  // Accurate wall-clock timer (keeps ticking even when phone locks or tab sleeps!)
  useEffect(() => {
    if (paused || phase === 'journal' || secondsLeft <= 0) {
      endTimeRef.current = null;
      return;
    }
    if (endTimeRef.current === null) {
      endTimeRef.current = Date.now() + secondsLeft * 1000;
    }
    const tick = () => {
      if (endTimeRef.current === null) return;
      const remaining = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000));
      setSecondsLeft(remaining);
    };
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [paused, phase, secondsLeft > 0]);

  // Fire chime + vibration + PWA/browser notification when Focus or Break hits 0
  useEffect(() => {
    if (phase === 'journal') return;
    if (secondsLeft === 0 && totalSeconds > 0) {
      const marker = `${phase}-${totalSeconds}`;
      if (notifiedPhaseRef.current === marker) return;
      notifiedPhaseRef.current = marker;
      if (phase === 'focus') {
        sendAppNotification(
          'ASAA · Focus session complete!',
          `Finished ${durationMinutes}m of ${config.title}. Take a calm ${breakMinutes}m break.`,
          'timer-done'
        );
      } else {
        sendAppNotification(
          'ASAA · Break finished',
          `Ready when you are to start your next block.`,
          'break-done'
        );
      }
    } else if (secondsLeft > 0) {
      notifiedPhaseRef.current = null;
    }
  }, [secondsLeft, phase, totalSeconds, durationMinutes, breakMinutes, config.title]);

  // Keep live countdown visible in browser tab title
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const saved = origTitleRef.current;
    if (phase === 'journal') {
      document.title = saved;
    } else {
      const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
      const ss = String(secondsLeft % 60).padStart(2, '0');
      document.title = `${mm}:${ss} · ${phase === 'break' ? 'Break' : config.subject} · ASAA`;
    }
    return () => {
      document.title = saved;
    };
  }, [secondsLeft, phase, config.subject]);

  const handleToggleAlerts = async () => {
    unlockAlertAudio();
    if (!alertsOn) {
      setAlertsOn(true);
      setAlertsEnabled(true);
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
    } else if (notifPerm === 'default') {
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
    } else {
      setAlertsOn(false);
      setAlertsEnabled(false);
    }
  };

  const minutes = Math.floor(secondsLeft / 60);
  const seconds = secondsLeft % 60;
  const displayTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const handleSelectPreset = (focus: number, rest: number) => {
    setPhase('focus');
    setDurationMinutes(focus);
    setBreakMinutes(rest);
    setSecondsLeft(focus * 60);
    setPaused(false);
  };

  const handleApplyCustom = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(customMinutesInput);
    if (!val || val < 1 || val > 240) return;
    setPhase('focus');
    setDurationMinutes(val);
    setBreakMinutes(computeRecommendedBreak(val));
    setSecondsLeft(val * 60);
    setCustomMinutesInput('');
    setPaused(false);
  };

  const handleSaveJournal = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackMins =
      phase === 'focus'
        ? Math.max(1, Math.round(elapsedSeconds / 60) || durationMinutes)
        : durationMinutes;
    const loggedMinutes = capturedFocusMins ?? fallbackMins;
    onComplete(loggedMinutes, { ...config, objective, durationMinutes, breakMinutes }, finishedNote.trim());
  };

  // SVG progress circle math
  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  if (phase === 'journal') {
    return (
      <div className="min-h-screen bg-background text-on-background flex items-center justify-center px-page-margin">
        <form
          onSubmit={handleSaveJournal}
          className="w-full max-w-md bg-surface rounded-2xl p-gutter-xl border border-outline clay-card-lg flex flex-col gap-gutter-lg text-center"
        >
          <span className="font-label text-[12px] font-bold text-success">
            Session saved · {config.subject}
          </span>
          <h1 className="font-headline text-[26px] leading-[32px] font-bold text-on-surface">
            What did you finish?
          </h1>
          <input
            type="text"
            value={finishedNote}
            onChange={(e) => setFinishedNote(e.target.value)}
            placeholder="One short line..."
            className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[15px] text-on-surface text-center focus:border-primary"
            autoFocus
          />
          <div className="grid grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                setPhase('break');
                setSecondsLeft(breakMinutes * 60);
                setPaused(false);
              }}
              className="min-h-[48px] py-gutter-md rounded-full bg-surface-lavender text-primary font-label text-[14px] font-bold"
            >
              Take {breakMinutes}m break
            </button>
            <button
              type="submit"
              className="min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn"
            >
              Save to journal
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col justify-between">
      <div className="w-full max-w-md md:max-w-2xl mx-auto px-page-margin py-gutter-xl md:py-10 flex-1 flex flex-col justify-between">
        {/* Minimal Top Bar */}
        <header className="flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={onExit}
            aria-label="Exit focus"
            className="w-11 h-11 rounded-full bg-surface border border-outline flex items-center justify-center text-on-surface clay-card hover:bg-surface-lavender transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleToggleAlerts}
              title={
                alertsOn
                  ? notifPerm === 'granted'
                    ? 'Timer sound & notifications ON'
                    : 'Sound ON · tap to enable phone notifications'
                  : 'Timer alerts muted'
              }
              aria-label={alertsOn ? 'Timer alerts enabled' : 'Enable timer alerts'}
              className={`w-9 h-9 rounded-full border flex items-center justify-center transition-colors ${
                alertsOn
                  ? 'bg-surface-lavender text-primary border-outline-strong'
                  : 'bg-surface text-secondary-text border-outline'
              }`}
            >
              {alertsOn ? (
                <Bell className="w-4 h-4" aria-hidden="true" />
              ) : (
                <BellOff className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((h) => !h)}
              className="font-label text-[12px] font-bold text-secondary-text hover:text-primary px-2 py-1"
            >
              History ({focusHistory.length})
            </button>
            <span className="font-label text-[12px] font-bold px-gutter-md py-gutter-xs rounded-full bg-surface-academic text-on-surface-academic">
              {config.subject}
            </span>
          </div>
        </header>

        {showHistory ? (
          <main className="my-auto py-gutter-lg flex flex-col gap-gutter-md">
            <h1 className="font-headline text-[22px] font-bold text-on-surface text-center">
              Study journal
            </h1>
            {focusHistory.length === 0 ? (
              <p className="font-body text-[14px] text-secondary-text text-center">
                Your completed sessions will appear here.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm max-h-[55vh] overflow-y-auto">
                {focusHistory.map((rec) => (
                  <div
                    key={rec.id}
                    className="bg-surface rounded-2xl p-gutter-md border border-outline flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[15px] font-bold text-on-surface truncate">
                        {rec.title}
                      </span>
                      <span className="font-mono text-[12px] text-primary tabular-nums shrink-0">
                        {rec.minutes}m · {rec.completedAt}
                      </span>
                    </div>
                    {rec.finishedNote && (
                      <p className="font-body text-[13px] text-secondary-text">
                        {rec.finishedNote}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="mx-auto px-gutter-xl py-gutter-sm rounded-full bg-surface-lavender text-primary font-label text-[13px] font-bold"
            >
              Back to timer
            </button>
          </main>
        ) : (
          /* Center Distraction-Free Focus Area */
          <main className="flex flex-col items-center text-center gap-section my-auto py-gutter-lg">
            <div className="flex flex-col gap-gutter-sm items-center">
              <h1 className="font-headline text-[24px] leading-[30px] md:text-[32px] md:leading-[38px] tracking-[-0.2px] font-bold text-on-surface text-balance">
                {phase === 'break' ? 'Gentle Break' : config.title}
              </h1>

              {/* 25/5, 50/10, and Custom Timer Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2">
                <div className="inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-outline">
                  {PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => handleSelectPreset(p.focus, p.rest)}
                      className={`px-3 py-1 rounded-full font-mono text-[12px] font-medium tabular-nums transition-colors ${
                        phase === 'focus' && durationMinutes === p.focus && breakMinutes === p.rest
                          ? 'bg-surface-lavender text-primary font-semibold'
                          : 'text-secondary-text hover:text-on-surface'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
                <form onSubmit={handleApplyCustom} className="inline-flex items-center gap-1">
                  <input
                    type="number"
                    min={1}
                    max={240}
                    value={customMinutesInput}
                    onChange={(e) => setCustomMinutesInput(e.target.value)}
                    placeholder="Custom"
                    aria-label="Custom focus minutes"
                    className="w-20 rounded-full border border-outline bg-surface px-3 py-1 font-mono text-[12px] text-on-surface tabular-nums text-center"
                  />
                  {customMinutesInput && (
                    <button
                      type="submit"
                      className="px-2.5 py-1 rounded-full bg-primary text-on-primary font-label text-[11px] font-bold"
                    >
                      Set
                    </button>
                  )}
                </form>
              </div>
            </div>

            {/* Large Timer Circle */}
            <div className="relative flex items-center justify-center">
              {!paused && secondsLeft > 0 && (
                <div
                  aria-hidden="true"
                  className={`absolute -inset-3 rounded-full breathe-ring pointer-events-none ${
                    phase === 'break' ? 'bg-surface-sage/55' : 'bg-surface-lavender/55'
                  }`}
                />
              )}
              <div className="relative w-60 h-60 md:w-64 md:h-64 rounded-full bg-surface clay-card flex items-center justify-center">
              <svg
                className="absolute inset-0 w-full h-full -rotate-90"
                viewBox="0 0 228 228"
                aria-hidden="true"
              >
                <circle
                  cx="114"
                  cy="114"
                  r={radius}
                  fill="none"
                  stroke="#E8E2F8"
                  strokeWidth="8"
                />
                <circle
                  cx="114"
                  cy="114"
                  r={radius}
                  fill="none"
                  stroke={
                    phase === 'break'
                      ? '#2E6B42'
                      : secondsLeft === 0
                        ? '#2E6B42'
                        : paused
                          ? '#9A6310'
                          : '#5C569B'
                  }
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-700 ease-linear"
                />
              </svg>
              <div className="relative z-10 flex flex-col items-center justify-center gap-gutter-xs">
                <span className="font-mono text-[38px] md:text-[42px] leading-[44px] font-semibold text-on-surface tabular-nums">
                  {displayTime}
                </span>
                <span className="font-label text-[12px] font-bold text-secondary-text">
                  {phase === 'break'
                    ? 'Rest'
                    : secondsLeft === 0
                      ? 'Done'
                      : paused
                        ? 'Paused'
                        : 'Focus'}
                </span>
              </div>
              </div>
            </div>

            {/* One Objective */}
            <div className="w-full max-w-sm bg-surface-cream rounded-2xl p-gutter-lg border border-outline clay-card">
              {editingObjective ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setEditingObjective(false);
                  }}
                  className="flex items-center gap-gutter-sm"
                >
                  <input
                    type="text"
                    value={objective}
                    onChange={(e) => setObjective(e.target.value)}
                    className="flex-1 bg-surface rounded-lg border border-outline px-gutter-md py-gutter-xs font-title text-[15px] font-bold text-on-surface text-center"
                    autoFocus
                  />
                  <button
                    type="submit"
                    aria-label="Save objective"
                    className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingObjective(true)}
                  className="w-full flex items-center justify-center gap-gutter-sm text-on-surface group"
                >
                  <span className="font-title text-[16px] leading-[22px] font-bold">
                    {phase === 'break' ? 'Water, stretch & look away from screens' : objective}
                  </span>
                  {phase === 'focus' && (
                    <Pencil
                      className="w-3.5 h-3.5 text-secondary-text opacity-60 group-hover:opacity-100 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                </button>
              )}
            </div>

            {paused && elapsedSeconds > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSecondsLeft((phase === 'break' ? breakMinutes : durationMinutes) * 60)
                }
                className="inline-flex items-center gap-gutter-xs font-label text-[12px] font-bold text-secondary-text hover:text-primary transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset timer</span>
              </button>
            )}
          </main>
        )}

        {/* Large Bottom Controls */}
        {!showHistory && (
          <footer className="grid grid-cols-2 gap-gutter-md pb-gutter-md max-w-md w-full mx-auto">
            <button
              type="button"
              onClick={() => {
                unlockAlertAudio();
                endTimeRef.current = null;
                setPaused((p) => !p);
              }}
              className="min-h-[54px] py-gutter-lg px-gutter-lg rounded-full bg-surface text-on-surface border border-outline clay-card flex items-center justify-center gap-gutter-sm active:scale-[0.97] transition-transform font-label text-[14px] font-bold"
            >
              {paused ? (
                <Play className="w-5 h-5 fill-current" aria-hidden="true" />
              ) : (
                <Pause className="w-5 h-5" aria-hidden="true" />
              )}
              <span>{paused ? 'Resume' : 'Pause'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (phase === 'focus') {
                  const mins = Math.max(1, Math.round(elapsedSeconds / 60) || durationMinutes);
                  setCapturedFocusMins(mins);
                }
                setPaused(true);
                setPhase('journal');
              }}
              className="min-h-[54px] py-gutter-lg px-gutter-lg rounded-full bg-primary text-on-primary clay-btn flex items-center justify-center gap-gutter-sm active:scale-[0.97] transition-transform font-label text-[14px] font-bold"
            >
              <Check className="w-5 h-5" aria-hidden="true" />
              <span>Complete</span>
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
