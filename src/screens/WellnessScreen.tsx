import { useEffect, useState } from 'react';
import {
  Cloud,
  Coffee,
  Leaf,
  ArrowRight,
  SlidersHorizontal,
  Clock,
  Download,
  Upload,
  LogIn,
  LogOut,
  Film,
  Tv,
  Smartphone,
  Plus,
  CheckCircle2,
  Circle,
  Loader2,
  MessageCircle,
  Wind,
} from 'lucide-react';
import {
  EnergyLevel,
  EntertainmentWorkspace,
  FocusSessionRecord,
  PriorityTask,
  ScreenId,
  StudyEnvironment,
  UserPreferences,
  SocialInboxState,
} from '../types';
import { ASAA_MASCOT_IMG } from '../data/initialState';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { BottomSheet } from '../components/BottomSheet';
import { PasteActions } from '../components/PasteActions';
import { PageHeader } from '../components/PageHeader';
import { PWAInstallButton } from '../components/PWAInstallButton';

interface WellnessScreenProps {
  preferences: UserPreferences;
  tasks: PriorityTask[];
  focusHistory: FocusSessionRecord[];
  entertainment: EntertainmentWorkspace;
  socialInbox: SocialInboxState;
  authUser: { displayName: string | null; email: string | null } | null;
  cloudStatus: 'local' | 'syncing' | 'synced' | 'error';
  onSignIn: () => void;
  onSignOut: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onSaveBrainDump: (
    text: string,
    urgentItems: string[],
    laterItems: string[],
    suggestedStep: string
  ) => void;
  onUpdatePreferences: (partial: Partial<UserPreferences>) => void;
  onUpdateEntertainment: (next: EntertainmentWorkspace) => void;
  onOpenPreferences: () => void;
  onNavigate: (screen: ScreenId) => void;
}

const ENV_LABELS: Record<StudyEnvironment, string> = {
  desk: 'Quiet desk',
  bed: 'Bed / shared room',
  noisy: 'Noisy home',
};

const MOODS = ['Calm', 'Focused', 'Tired', 'Scattered', 'Anxious'];

function deriveCalmTriage(brainDump: string, tasks: PriorityTask[]) {
  const lines = brainDump
    .split(/[\n,;]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const urgentItems: string[] = [];
  const laterItems: string[] = [];

  for (const line of lines) {
    const lower = line.toLowerCase();
    if (
      lower.includes('exam') ||
      lower.includes('pt2') ||
      lower.includes('tomorrow') ||
      lower.includes('due') ||
      lower.includes('urgent') ||
      lower.includes('physics') ||
      lower.includes('chem') ||
      lower.includes('math')
    ) {
      urgentItems.push(line);
    } else {
      laterItems.push(line);
    }
  }

  const pending = tasks.find((t) => !t.done);
  const suggestedStep =
    urgentItems.length > 0
      ? `One small step: Give 10 calm minutes to "${urgentItems[0]}".`
      : pending
        ? `One small step: Spend 10 calm minutes on ${pending.title}.`
        : 'One small step: Drink water and read 2 easy pages of notes.';

  return { urgentItems, laterItems, suggestedStep };
}

export function WellnessScreen({
  preferences,
  tasks,
  focusHistory,
  entertainment,
  socialInbox,
  authUser,
  cloudStatus,
  onSignIn,
  onSignOut,
  onExportBackup,
  onImportBackup,
  onSaveBrainDump,
  onUpdatePreferences,
  onUpdateEntertainment,
  onOpenPreferences,
  onNavigate,
}: WellnessScreenProps) {
  const [overwhelmedOpen, setOverwhelmedOpen] = useState(false);
  const [brainDumpText, setBrainDumpText] = useState('');
  const [triageResult, setTriageResult] = useState<{
    urgentItems: string[];
    laterItems: string[];
    suggestedStep: string;
  } | null>(null);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const configuredBreakMins = Math.max(1, preferences.breakDurationMinutes || 10);
  const [showBreakPill, setShowBreakPill] = useState(false);
  const [breakSecondsLeft, setBreakSecondsLeft] = useState(configuredBreakMins * 60);
  const [breakRunning, setBreakRunning] = useState(false);

  // Entertainment inputs
  const [newAnimeTitle, setNewAnimeTitle] = useState('');
  const [newMovieTitle, setNewMovieTitle] = useState('');
  const [newMovieWhen, setNewMovieWhen] = useState('');

  // Interactive 4-4-6 Breathing Reset state
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathTick, setBreathTick] = useState(0); // 0..13 (4 inhale + 4 hold + 6 exhale)
  const [breathCycles, setBreathCycles] = useState(0);

  useEffect(() => {
    if (!breakRunning || breakSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setBreakSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [breakRunning, breakSecondsLeft]);

  useEffect(() => {
    if (!breathRunning) return;
    const id = window.setInterval(() => {
      setBreathTick((prev) => {
        if (prev >= 13) {
          setBreathCycles((c) => c + 1);
          return 0;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathRunning]);

  const breathPhase =
    breathTick < 4
      ? { label: 'Inhale', secsLeft: 4 - breathTick, scale: 'scale-115', bg: 'bg-surface-lavender text-primary' }
      : breathTick < 8
        ? { label: 'Hold', secsLeft: 8 - breathTick, scale: 'scale-115', bg: 'bg-surface-academic text-on-surface-academic' }
        : { label: 'Exhale', secsLeft: 14 - breathTick, scale: 'scale-95', bg: 'bg-surface-sage text-on-surface-sage' };

  const handleBreakClick = () => {
    setShowBreakPill(true);
    setBreakSecondsLeft(configuredBreakMins * 60);
    setBreakRunning(true);
  };

  const handleSuggestStep = () => {
    const res = deriveCalmTriage(brainDumpText, tasks);
    setTriageResult(res);
    if (brainDumpText.trim()) {
      onSaveBrainDump(brainDumpText.trim(), res.urgentItems, res.laterItems, res.suggestedStep);
    }
  };

  const handleAskCalmAi = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiReply(null);
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'overwhelmed',
          message: brainDumpText || 'I feel overwhelmed and do not know where to start.',
          context: { tasks: tasks.map((t) => ({ title: t.title, done: t.done, priority: t.priority })), mood: preferences.moodLabel, energy: preferences.energyLevel },
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Could not reach calm assistant.');
      } else {
        setAiReply(data.reply || '');
      }
    } catch {
      setAiError('Network error while asking calm assistant.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    onImportBackup(text);
    e.target.value = '';
  };

  const breakMins = Math.floor(breakSecondsLeft / 60);
  const breakSecs = breakSecondsLeft % 60;
  const totalMinutesToday = focusHistory.reduce((acc, r) => acc + r.minutes, 0);

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Reset"
        subtitle="Calm pacing, breaks & settings"
        actions={
          <div className="w-10 h-10 rounded-full overflow-hidden bg-surface-lavender border border-outline-strong asaa-card shrink-0">
            <ImageWithFallback
              src={ASAA_MASCOT_IMG}
              alt="ASAA app logo"
              className="w-full h-full object-cover scale-[1.22]"
              fallbackLabel="A"
              fallbackTone="lavender"
            />
          </div>
        }
      />

      <main className="px-5 md:px-10 grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-6 items-start">
        {/* Left Column: Three Calm Action Buttons + Mood/Energy + Break Timer */}
        <section className="md:col-span-7 flex flex-col gap-4 md:gap-5">
          <button
            type="button"
            onClick={() => {
              setTriageResult(null);
              setAiReply(null);
              setAiError(null);
              setOverwhelmedOpen(true);
            }}
            className="group w-full py-5 px-6 rounded-3xl bg-surface-peach text-on-surface-peach border border-outline asaa-card asaa-interactive flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <span className="w-10 h-10 rounded-2xl bg-white/65 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <Cloud className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="font-title text-[17px] leading-[22px] font-bold text-left">
                I&rsquo;m feeling overwhelmed
              </span>
            </div>
            <ArrowRight className="w-5 h-5 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={handleBreakClick}
            className="group w-full py-5 px-6 rounded-3xl bg-surface-lavender text-on-surface-lavender border border-outline asaa-card asaa-interactive flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <span className="w-10 h-10 rounded-2xl bg-white/65 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <Coffee className="w-5 h-5 text-primary" aria-hidden="true" />
              </span>
              <span className="font-title text-[17px] leading-[22px] font-bold text-left">
                I need a break
              </span>
            </div>
            <ArrowRight className="w-5 h-5 text-primary shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="group w-full py-5 px-6 rounded-3xl bg-surface-sage text-on-surface-sage border border-outline asaa-card asaa-interactive flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <span className="w-10 h-10 rounded-2xl bg-white/65 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <Leaf className="w-5 h-5 text-success" aria-hidden="true" />
              </span>
              <span className="font-title text-[17px] leading-[22px] font-bold text-left">
                I&rsquo;m ready to continue
              </span>
            </div>
            <ArrowRight className="w-5 h-5 text-success shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          {showBreakPill && (
            <div className="bg-surface rounded-3xl p-5 border border-outline asaa-card flex items-center justify-between gap-4 fade-enter">
              <div className="flex flex-col">
                <span className="font-title text-[16px] font-bold text-on-surface">
                  Take {configuredBreakMins} minutes. Water &amp; stretch.
                </span>
                <span className="font-body text-[12px] text-secondary-text">
                  {breakSecondsLeft === 0 ? 'Welcome back whenever you are ready.' : 'Tap timer to pause or resume'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBreakRunning((r) => !r)}
                className="font-mono text-[16px] font-semibold text-primary tabular-nums px-4 py-1.5 rounded-full bg-surface-lavender shrink-0 hover:bg-primary hover:text-white transition-colors"
              >
                {String(breakMins).padStart(2, '0')}:{String(breakSecs).padStart(2, '0')}
              </button>
            </div>
          )}

          {/* Interactive 4-4-6 Breathing Reset Orb */}
          <section
            aria-label="Guided breathing"
            className="bg-surface rounded-3xl p-5 border border-outline asaa-card flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-4 min-w-0">
              <button
                type="button"
                onClick={() => setBreathRunning((r) => !r)}
                aria-label={breathRunning ? 'Pause breathing exercise' : 'Start breathing exercise'}
                className={`relative w-16 h-16 rounded-full shrink-0 flex flex-col items-center justify-center transition-transform duration-1000 ease-in-out border border-outline cursor-pointer ${
                  breathRunning ? `${breathPhase.scale} ${breathPhase.bg}` : 'scale-100 bg-surface-lavender/60 text-primary hover:scale-105'
                }`}
              >
                {breathRunning ? (
                  <span className="font-mono text-[18px] font-bold tabular-nums leading-none">
                    {breathPhase.secsLeft}
                  </span>
                ) : (
                  <Wind className="w-6 h-6" aria-hidden="true" />
                )}
              </button>
              <div className="min-w-0">
                <h2 className="font-title text-[16px] font-bold text-on-surface">
                  {breathRunning ? `${breathPhase.label} slowly` : '1-minute breath reset'}
                </h2>
                <p className="font-body text-[12px] text-secondary-text mt-0.5 tabular-nums">
                  {breathRunning
                    ? `4-4-6 rhythm · ${breathCycles} cycle${breathCycles === 1 ? '' : 's'} done`
                    : 'Tap the orb to follow a calm 4-4-6 cycle'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (breathRunning) {
                  setBreathRunning(false);
                } else {
                  setBreathRunning(true);
                }
              }}
              className={`min-h-[40px] px-4 rounded-full font-label text-[12px] font-bold shrink-0 transition-all cursor-pointer ${
                breathRunning
                  ? 'bg-background text-secondary-text border border-outline hover:text-on-surface'
                  : 'bg-primary text-on-primary clay-btn'
              }`}
            >
              {breathRunning ? 'Pause' : 'Start'}
            </button>
          </section>

          {/* Entertainment & Screen-Time Planner */}
          <section
            aria-label="Entertainment and leisure"
            className="bg-surface rounded-3xl p-5 md:p-6 border border-outline asaa-card flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-[17px] font-bold text-on-surface">
                Leisure &amp; screen time
              </h2>
              <span className="inline-flex items-center gap-1 font-mono text-[12px] text-secondary-text tabular-nums">
                <Smartphone className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                {entertainment.instagramMinutesToday} / {entertainment.instagramLimitMinutes}m IG
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateEntertainment({
                    ...entertainment,
                    instagramMinutesToday: entertainment.instagramMinutesToday + 10,
                  })
                }
                className="px-gutter-md py-1.5 rounded-full bg-surface-peach text-on-surface-peach font-label text-[12px] font-bold"
              >
                +10m Instagram check-in
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateEntertainment({
                    ...entertainment,
                    instagramMinutesToday: 0,
                  })
                }
                className="px-gutter-md py-1.5 rounded-full bg-background text-secondary-text border border-outline font-label text-[12px] font-bold"
              >
                Reset today
              </button>
            </div>

            {/* Anime Tracker */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-secondary-text">
                <Tv className="w-3.5 h-3.5" aria-hidden="true" />
                Anime episode tracker
              </span>
              {entertainment.anime.map((a) => (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-2 p-gutter-sm rounded-xl bg-surface-cream border border-outline"
                >
                  <span className="font-body text-[13px] font-bold truncate">{a.title}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-[12px] tabular-nums">Ep {a.currentEp}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateEntertainment({
                          ...entertainment,
                          anime: entertainment.anime.map((x) =>
                            x.id === a.id ? { ...x, currentEp: x.currentEp + 1 } : x
                          ),
                        })
                      }
                      className="px-2.5 py-0.5 rounded-full bg-surface-lavender text-primary font-label text-[11px] font-bold"
                    >
                      +1
                    </button>
                  </div>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newAnimeTitle.trim()) return;
                  onUpdateEntertainment({
                    ...entertainment,
                    anime: [
                      ...entertainment.anime,
                      { id: `an-${Date.now()}`, title: newAnimeTitle.trim(), currentEp: 1 },
                    ],
                  });
                  setNewAnimeTitle('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newAnimeTitle}
                  onChange={(e) => setNewAnimeTitle(e.target.value)}
                  placeholder="Add anime to track..."
                  className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-1.5 font-body text-[13px]"
                />
                <button
                  type="submit"
                  aria-label="Add anime"
                  className="w-9 h-9 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </div>

            {/* Movie Schedule */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-secondary-text">
                <Film className="w-3.5 h-3.5" aria-hidden="true" />
                Planned movies
              </span>
              {entertainment.movies.map((mv) => (
                <button
                  key={mv.id}
                  type="button"
                  onClick={() =>
                    onUpdateEntertainment({
                      ...entertainment,
                      movies: entertainment.movies.map((x) =>
                        x.id === mv.id ? { ...x, watched: !x.watched } : x
                      ),
                    })
                  }
                  className={`flex items-center gap-2 p-gutter-sm rounded-xl text-left ${
                    mv.watched
                      ? 'bg-surface-sage text-on-surface-sage'
                      : 'bg-background border border-outline'
                  }`}
                >
                  {mv.watched ? (
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
                  )}
                  <span className={`font-body text-[13px] flex-1 truncate ${mv.watched ? 'line-through' : ''}`}>
                    {mv.title}
                  </span>
                  <span className="font-mono text-[11px] text-secondary-text shrink-0">
                    {mv.plannedFor}
                  </span>
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newMovieTitle.trim()) return;
                  onUpdateEntertainment({
                    ...entertainment,
                    movies: [
                      ...entertainment.movies,
                      {
                        id: `mv-${Date.now()}`,
                        title: newMovieTitle.trim(),
                        plannedFor: newMovieWhen.trim() || 'Weekend',
                        watched: false,
                      },
                    ],
                  });
                  setNewMovieTitle('');
                  setNewMovieWhen('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  type="text"
                  value={newMovieTitle}
                  onChange={(e) => setNewMovieTitle(e.target.value)}
                  placeholder="Movie title"
                  className="flex-1 min-w-0 rounded-xl border border-outline bg-background px-gutter-md py-1.5 font-body text-[13px]"
                />
                <input
                  type="text"
                  value={newMovieWhen}
                  onChange={(e) => setNewMovieWhen(e.target.value)}
                  placeholder="When?"
                  className="w-24 shrink-0 rounded-xl border border-outline bg-background px-gutter-sm py-1.5 font-body text-[13px]"
                />
                <button
                  type="submit"
                  aria-label="Add movie"
                  className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>
            </div>
          </section>
        </section>

        {/* Right Column: Profile, Mood/Energy Check-in, Cloud Sync & Backup */}
        <section className="md:col-span-5 flex flex-col gap-gutter-md">
          <div className="bg-surface rounded-3xl p-5 md:p-6 border border-outline asaa-card flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-[18px] font-bold text-on-surface">
                {preferences.name}
              </h2>
              <button
                type="button"
                onClick={onOpenPreferences}
                className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-primary hover:underline"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>My Profile &amp; Preferences</span>
              </button>
            </div>

            {/* Energy Check-In */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Energy right now
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['low', 'medium', 'high'] as EnergyLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onUpdatePreferences({ energyLevel: lvl })}
                    className={`py-1.5 rounded-full font-label text-[12px] font-bold capitalize border transition-colors ${
                      preferences.energyLevel === lvl
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-background text-secondary-text border-outline'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>

            {/* Mood Check-In */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Mood check-in
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MOODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdatePreferences({ moodLabel: m })}
                    className={`px-3 py-1 rounded-full font-label text-[12px] font-bold border ${
                      preferences.moodLabel === m
                        ? 'bg-surface-lavender text-primary border-outline-strong'
                        : 'bg-background text-secondary-text border-outline'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            {/* Environment */}
            <div className="flex flex-col gap-1.5">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Study environment
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(['desk', 'bed', 'noisy'] as StudyEnvironment[]).map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => onUpdatePreferences({ preferredEnv: env })}
                    className={`px-gutter-md py-1 rounded-full font-label text-[12px] font-bold border transition-colors ${
                      preferences.preferredEnv === env
                        ? 'bg-surface-peach text-on-surface-peach border-outline-strong'
                        : 'bg-background text-secondary-text border-outline'
                    }`}
                  >
                    {ENV_LABELS[env]}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-gutter-xs border-t border-outline">
              <span className="inline-flex items-center gap-1.5 font-body text-[13px] text-secondary-text">
                <Clock className="w-4 h-4 text-primary" aria-hidden="true" />
                Focus sessions
              </span>
              <span className="font-mono text-[13px] font-semibold text-on-surface tabular-nums">
                {focusHistory.length} · {totalMinutesToday}m
              </span>
            </div>
          </div>

          {/* Quiet Social Inbox Utility Entry (kept separate from Home dashboard) */}
          <button
            type="button"
            onClick={() => onNavigate('social-inbox')}
            className="group w-full text-left bg-surface-lavender rounded-3xl p-5 border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-gutter-md min-w-0">
              <span className="w-10 h-10 rounded-full bg-surface text-primary flex items-center justify-center shrink-0">
                <MessageCircle className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-title text-[16px] font-bold text-on-surface truncate">
                  Social Inbox
                </p>
                <p className="font-body text-[12px] text-secondary-text truncate tabular-nums">
                  DM-only · {socialInbox.window1} · {socialInbox.window2}
                  {socialInbox.reminders.filter((r) => !r.done).length > 0
                    ? ` · ${socialInbox.reminders.filter((r) => !r.done).length} to reply`
                    : ''}
                </p>
              </div>
            </div>
            <ArrowRight className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          </button>

          {/* Install ASAA on Phone */}
          <PWAInstallButton variant="card" />

          {/* Account Sync & JSON Backup */}
          <div className="bg-surface-cream rounded-3xl p-5 border border-outline asaa-card flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-title text-[15px] font-bold text-on-surface">
                Account &amp; backup
              </span>
              <span className="font-label text-[11px] font-bold text-secondary-text capitalize">
                {cloudStatus === 'local'
                  ? 'Local device'
                  : cloudStatus === 'syncing'
                    ? 'Syncing...'
                    : cloudStatus === 'synced'
                      ? 'Cloud synced'
                      : 'Sync retry'}
              </span>
            </div>

            {authUser ? (
              <div className="flex items-center justify-between gap-2 bg-surface rounded-xl p-gutter-sm border border-outline">
                <div className="min-w-0">
                  <p className="font-body text-[13px] font-bold text-on-surface truncate">
                    {authUser.displayName || 'Signed in'}
                  </p>
                  <p className="font-body text-[11px] text-secondary-text truncate">
                    {authUser.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex items-center gap-1 px-gutter-md py-1.5 rounded-full bg-background text-secondary-text border border-outline font-label text-[12px] font-bold shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={onSignIn}
                className="w-full min-h-[44px] rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn flex items-center justify-center gap-2"
              >
                <LogIn className="w-4 h-4" aria-hidden="true" />
                <span>Sign in with Google to sync</span>
              </button>
            )}

            <div className="grid grid-cols-2 gap-gutter-sm pt-1">
              <button
                type="button"
                onClick={onExportBackup}
                className="min-h-[40px] rounded-full bg-surface text-on-surface border border-outline font-label text-[12px] font-bold flex items-center justify-center gap-1.5 hover:bg-surface-lavender transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>Export JSON</span>
              </button>
              <label className="min-h-[40px] rounded-full bg-surface text-on-surface border border-outline font-label text-[12px] font-bold flex items-center justify-center gap-1.5 hover:bg-surface-lavender transition-colors cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                <span>Restore</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </label>
            </div>
          </div>
        </section>
      </main>

      {/* Overwhelmed Brain-Dump Bottom Sheet */}
      <BottomSheet
        open={overwhelmedOpen}
        onClose={() => setOverwhelmedOpen(false)}
        title="Clear your mind"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="flex items-center gap-gutter-md bg-surface-cream rounded-xl p-gutter-md border border-outline">
            <div className="w-9 h-9 rounded-full bg-surface-lavender flex items-center justify-center shrink-0 breathe-ring">
              <Leaf className="w-4 h-4 text-primary" aria-hidden="true" />
            </div>
            <p className="font-body text-[13px] text-secondary-text">
              Slow inhale for 4 seconds, exhale softly. Put everything on your mind below.
            </p>
          </div>

          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="wellness-brain-dump"
                className="font-label text-[12.5px] font-bold text-on-surface"
              >
                What is on your mind?
              </label>
              <PasteActions value={brainDumpText} onChange={setBrainDumpText} />
            </div>
            <textarea
              id="wellness-brain-dump"
              rows={4}
              value={brainDumpText}
              onChange={(e) => setBrainDumpText(e.target.value)}
              placeholder="Separate items with commas or new lines..."
              className="w-full min-h-[116px] shrink-0 rounded-2xl border border-outline-strong/70 bg-background p-3.5 font-body text-[15px] leading-relaxed text-on-surface focus:border-primary focus:bg-surface outline-none resize-y"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <button
              type="button"
              onClick={handleSuggestStep}
              className="min-h-[46px] rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn"
            >
              Sort &amp; pick one step
            </button>
            <button
              type="button"
              disabled={aiLoading}
              onClick={handleAskCalmAi}
              className="min-h-[46px] rounded-full bg-surface-lavender text-primary border border-outline-strong font-label text-[13px] font-bold flex items-center justify-center gap-1.5 disabled:opacity-50"
            >
              {aiLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              <span>Ask calm AI</span>
            </button>
          </div>

          {triageResult && (
            <div className="flex flex-col gap-gutter-xs fade-enter">
              {triageResult.urgentItems.length > 0 && (
                <div className="bg-surface-peach text-on-surface-peach rounded-xl p-gutter-sm text-[13px]">
                  <span className="font-label font-bold block">Urgent now</span>
                  {triageResult.urgentItems.join(' · ')}
                </div>
              )}
              {triageResult.laterItems.length > 0 && (
                <div className="bg-surface-cream text-on-surface rounded-xl p-gutter-sm border border-outline text-[13px]">
                  <span className="font-label font-bold block text-secondary-text">Can wait</span>
                  {triageResult.laterItems.join(' · ')}
                </div>
              )}
              <div className="bg-surface-sage text-on-surface-sage rounded-xl p-gutter-md font-title text-[15px] font-bold">
                {triageResult.suggestedStep}
              </div>
            </div>
          )}

          {aiReply && (
            <div className="bg-surface-sage text-on-surface-sage rounded-xl p-gutter-md font-body text-[14px] leading-[20px] fade-enter">
              {aiReply}
            </div>
          )}

          {aiError && (
            <div className="bg-surface-peach text-on-surface-peach rounded-xl p-gutter-md font-body text-[13px] fade-enter">
              {aiError}
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
