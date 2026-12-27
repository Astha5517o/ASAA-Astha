import { useState } from 'react';
import {
  ArrowRight,
  Compass,
  Ear,
  Leaf,
  CalendarClock,
  Rocket,
  LampDesk,
  BedDouble,
  Volume2,
  Pencil,
  Check,
} from 'lucide-react';
import { UserPreferences, StudyEnvironment } from '../types';
import { ALL_ACADEMIC_SUBJECTS, ASAA_MASCOT_IMG } from '../data/initialState';
import { AsaaLogo } from '../components/AsaaLogo';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { BottomSheet } from '../components/BottomSheet';

interface OnboardingScreenProps {
  preferences: UserPreferences;
  onComplete: (updated: UserPreferences) => void;
  onSkipToHome?: () => void;
}

const ENV_OPTIONS: {
  id: StudyEnvironment;
  label: string;
  icon: typeof LampDesk;
}[] = [
  { id: 'desk', label: 'Quiet desk', icon: LampDesk },
  { id: 'bed', label: 'Bed / shared room', icon: BedDouble },
  { id: 'noisy', label: 'Noisy home', icon: Volume2 },
];

export function OnboardingScreen({
  preferences,
  onComplete,
  onSkipToHome,
}: OnboardingScreenProps) {
  const [draft, setDraft] = useState<UserPreferences>({ ...preferences });
  const [editingField, setEditingField] = useState<'exam' | 'timings' | 'name' | null>(null);

  const toggleSubject = (subject: string) => {
    setDraft((prev) => {
      const exists = prev.selectedSubjects.includes(subject);
      const next = exists
        ? prev.selectedSubjects.filter((s) => s !== subject)
        : [...prev.selectedSubjects, subject];
      return {
        ...prev,
        selectedSubjects: next.length > 0 ? next : [subject],
      };
    });
  };

  return (
    <div className="min-h-screen bg-background text-on-background">
      <div className="max-w-md md:max-w-5xl mx-auto px-page-margin md:px-10 py-gutter-xl md:py-10 flex flex-col gap-section">
        {/* Top Brand Header */}
        <header className="flex items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <AsaaLogo size={40} />
            <div className="flex flex-col">
              <span className="font-title text-[18px] leading-none font-bold text-on-surface">
                ASAA
              </span>
              <span className="font-body text-[12px] text-secondary-text mt-1">
                Calm Companion
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {onSkipToHome && preferences.onboardingComplete && (
              <button
                type="button"
                onClick={onSkipToHome}
                className="font-label text-[12px] font-bold text-primary hover:underline px-gutter-sm py-gutter-xs"
              >
                Back to Home
              </button>
            )}
            <span className="font-label text-[12px] font-bold px-gutter-md py-gutter-xs rounded-full bg-surface text-secondary-text border border-outline whitespace-nowrap">
              {preferences.onboardingComplete ? 'Your setup' : 'Step 1 of 2'}
            </span>
          </div>
        </header>

        {/* Responsive 2-column split on desktop, single column matching Stitch on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-section md:gap-8 items-start">
          {/* Left / Top Column: Mascot Hero & How ASAA Helps */}
          <div className="md:col-span-6 flex flex-col gap-section">
            <section className="flex flex-col items-center md:items-start text-center md:text-left gap-gutter-lg">
              <div className="relative flex flex-col items-center md:items-start gap-gutter-md">
                <div className="w-28 h-28 md:w-32 md:h-32 rounded-2xl bg-surface-lavender border border-outline-strong clay-card overflow-hidden">
                  <ImageWithFallback
                    src={ASAA_MASCOT_IMG}
                    alt="ASAA app logo mascot"
                    className="w-full h-full object-cover scale-[1.18]"
                    fallbackLabel="ASAA"
                    fallbackTone="lavender"
                  />
                </div>
                <div className="bg-surface-lavender text-on-surface-lavender px-gutter-lg py-gutter-sm rounded-full border border-outline-strong">
                  <p className="font-body text-[12px] md:text-[13px] text-on-surface-lavender">
                    &ldquo;Hi {draft.name.trim() || 'friend'}, I&rsquo;m ASAA. Let&rsquo;s take things one calm step at a time.&rdquo;
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm">
                <h1 className="font-display text-[28px] leading-[34px] md:text-[40px] md:leading-[46px] tracking-[-0.25px] md:tracking-[-0.5px] font-bold text-on-surface text-balance">
                  Let&rsquo;s make room for what matters.
                </h1>
                <p className="font-body text-[14px] md:text-[16px] leading-[20px] md:leading-[24px] text-secondary-text text-pretty max-w-prose">
                  Your studies, ideas, projects and personal growth — organised in one peaceful place.
                </p>
                <p className="font-label text-[12px] md:text-[13px] font-bold text-primary">
                  Grow at your own pace. Build beyond limits.
                </p>
              </div>
            </section>

            {/* How ASAA Reduces Daily Confusion */}
            <section
              aria-label="How ASAA helps"
              className="bg-surface-cream rounded-xl p-gutter-lg md:p-gutter-xl border border-outline clay-card grid grid-cols-1 gap-gutter-md"
            >
              <div className="flex items-start gap-gutter-md">
                <span className="w-9 h-9 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="flex flex-col">
                  <h2 className="font-title text-[16px] leading-[22px] font-bold text-on-surface">
                    One clear next step
                  </h2>
                  <p className="font-body text-[13px] leading-[18px] text-secondary-text">
                    No endless to-do lists. ASAA picks what fits your current time and energy.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-gutter-md">
                <span className="w-9 h-9 rounded-full bg-surface-academic text-on-surface-academic flex items-center justify-center shrink-0">
                  <Ear className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="flex flex-col">
                  <h2 className="font-title text-[16px] leading-[22px] font-bold text-on-surface">
                    Built for real home environments
                  </h2>
                  <p className="font-body text-[13px] leading-[18px] text-secondary-text">
                    Adapts when your home is noisy or when you are studying on your bed.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-gutter-md">
                <span className="w-9 h-9 rounded-full bg-surface-sage text-on-surface-sage flex items-center justify-center shrink-0">
                  <Leaf className="w-4 h-4" aria-hidden="true" />
                </span>
                <div className="flex flex-col">
                  <h2 className="font-title text-[16px] leading-[22px] font-bold text-on-surface">
                    Encouragement without pressure
                  </h2>
                  <p className="font-body text-[13px] leading-[18px] text-secondary-text">
                    No harsh streaks or guilt—restart your day anytime you need a fresh start.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right / Bottom Column: Personalisation Setup Card + CTA */}
          <div className="md:col-span-6 flex flex-col gap-gutter-lg">
            <section
              aria-label="Personalise your workspace"
              className="bg-surface rounded-xl p-gutter-xl border border-outline clay-card flex flex-col gap-gutter-lg"
            >
              <div className="flex items-center justify-between gap-gutter-sm">
                <h2 className="font-title text-[18px] leading-[24px] font-bold text-on-surface">
                  Your gentle setup
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingField('name')}
                  className="font-body text-[12px] text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Pencil className="w-3 h-3" aria-hidden="true" />
                  <span>Edit name</span>
                </button>
              </div>

              {/* Academic Subjects */}
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-[12px] font-bold text-on-surface">
                  Academic subjects
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {ALL_ACADEMIC_SUBJECTS.map((subject) => {
                    const selected = draft.selectedSubjects.includes(subject);
                    return (
                      <button
                        key={subject}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSubject(subject)}
                        className={`min-h-[36px] px-gutter-md py-gutter-xs rounded-full font-label text-[12px] font-bold border transition-colors inline-flex items-center gap-1 ${
                          selected
                            ? 'bg-surface-academic text-on-surface-academic border-outline-strong'
                            : 'bg-surface text-secondary-text border-outline hover:border-outline-strong'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 shrink-0" aria-hidden="true" />}
                        <span>{subject}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* School & Sleep Timings */}
              <div className="grid grid-cols-2 gap-gutter-md">
                <button
                  type="button"
                  onClick={() => setEditingField('timings')}
                  className="text-left bg-background rounded-md p-gutter-md border border-outline hover:border-outline-strong transition-colors flex flex-col gap-gutter-xs"
                >
                  <span className="font-label text-[12px] font-bold text-secondary-text">
                    School timings
                  </span>
                  <span className="font-mono text-[14px] font-medium text-on-surface tabular-nums">
                    {draft.schoolTimings}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditingField('timings')}
                  className="text-left bg-background rounded-md p-gutter-md border border-outline hover:border-outline-strong transition-colors flex flex-col gap-gutter-xs"
                >
                  <span className="font-label text-[12px] font-bold text-secondary-text">
                    Wake &amp; sleep
                  </span>
                  <span className="font-mono text-[14px] font-medium text-on-surface tabular-nums">
                    {draft.wakeTime} / {draft.sleepTime}
                  </span>
                </button>
              </div>

              {/* Upcoming Exams & Projects */}
              <div className="grid grid-cols-1 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setEditingField('exam')}
                  className="w-full text-left bg-surface-lavender rounded-md p-gutter-md border border-outline hover:border-outline-strong transition-colors flex items-center justify-between gap-gutter-md"
                >
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-[12px] font-bold text-secondary-text">
                      Upcoming examinations
                    </span>
                    <span className="font-body text-[14px] text-on-surface-lavender truncate">
                      {draft.examLabel} ({draft.examDate})
                    </span>
                  </div>
                  <CalendarClock className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                </button>

                <div className="bg-surface-cream rounded-md p-gutter-md border border-outline flex items-center justify-between gap-gutter-md">
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-[12px] font-bold text-secondary-text">
                      Important projects &amp; goals
                    </span>
                    <span className="font-body text-[14px] text-on-surface truncate">
                      {draft.projectsSummary}
                    </span>
                  </div>
                  <Rocket className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
                </div>
              </div>

              {/* Preferred Study Environment */}
              <div className="flex flex-col gap-gutter-sm">
                <span className="font-label text-[12px] font-bold text-on-surface">
                  Preferred study environment
                </span>
                <div className="flex flex-wrap gap-gutter-sm">
                  {ENV_OPTIONS.map((env) => {
                    const Icon = env.icon;
                    const active = draft.preferredEnv === env.id;
                    return (
                      <button
                        key={env.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setDraft((prev) => ({ ...prev, preferredEnv: env.id }))}
                        className={`min-h-[38px] inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full border font-label text-[12px] font-bold transition-colors ${
                          active
                            ? 'bg-surface-peach text-on-surface-peach border-outline-strong'
                            : 'bg-surface text-on-surface border-outline hover:border-outline-strong'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>{env.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Primary CTA */}
            <footer className="flex flex-col items-center gap-gutter-sm pb-gutter-md">
              <button
                type="button"
                onClick={() =>
                  onComplete({
                    ...draft,
                    name: draft.name.trim() || 'Astha',
                    onboardingComplete: true,
                  })
                }
                className="w-full min-h-[56px] inline-flex items-center justify-center gap-gutter-sm px-gutter-xl py-gutter-lg rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn hover:opacity-95 active:scale-[0.98] transition-transform"
              >
                <span>
                  {preferences.onboardingComplete ? 'Save & return home' : 'Start my journey'}
                </span>
                <ArrowRight className="w-5 h-5" aria-hidden="true" />
              </button>
              <p className="font-body text-[12px] text-secondary-text text-center">
                You can adjust all preferences anytime in Profile.
              </p>
            </footer>
          </div>
        </div>
      </div>

      {/* Edit Name Sheet */}
      <BottomSheet
        open={editingField === 'name'}
        onClose={() => setEditingField(null)}
        title="Your name"
        maxWidthClass="max-w-md"
      >
        <input
          type="text"
          value={draft.name}
          onChange={(e) => setDraft((prev) => ({ ...prev, name: e.target.value }))}
          placeholder="e.g., Astha"
          className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[15px] text-on-surface"
          autoFocus
        />
        <button
          type="button"
          onClick={() => setEditingField(null)}
          className="w-full py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn"
        >
          Done
        </button>
      </BottomSheet>

      {/* Edit Timings Sheet */}
      <BottomSheet
        open={editingField === 'timings'}
        onClose={() => setEditingField(null)}
        title="Daily timings"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              School timings
            </span>
            <input
              type="text"
              value={draft.schoolTimings}
              onChange={(e) => setDraft((prev) => ({ ...prev, schoolTimings: e.target.value }))}
              className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-mono text-[14px] text-on-surface tabular-nums"
            />
          </label>
          <div className="grid grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Wake time
              </span>
              <input
                type="time"
                value={draft.wakeTime}
                onChange={(e) => setDraft((prev) => ({ ...prev, wakeTime: e.target.value }))}
                className="w-full rounded-xl border border-outline bg-background px-gutter-md py-gutter-md font-mono text-[14px] text-on-surface tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Sleep time
              </span>
              <input
                type="time"
                value={draft.sleepTime}
                onChange={(e) => setDraft((prev) => ({ ...prev, sleepTime: e.target.value }))}
                className="w-full rounded-xl border border-outline bg-background px-gutter-md py-gutter-md font-mono text-[14px] text-on-surface tabular-nums"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => setEditingField(null)}
            className="w-full py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn"
          >
            Save timings
          </button>
        </div>
      </BottomSheet>

      {/* Edit Exam Sheet */}
      <BottomSheet
        open={editingField === 'exam'}
        onClose={() => setEditingField(null)}
        title="Upcoming examination"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              Exam name
            </span>
            <input
              type="text"
              value={draft.examLabel}
              onChange={(e) => setDraft((prev) => ({ ...prev, examLabel: e.target.value }))}
              className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[14px] text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              Date
            </span>
            <input
              type="text"
              value={draft.examDate}
              onChange={(e) => setDraft((prev) => ({ ...prev, examDate: e.target.value }))}
              placeholder="e.g., Jan 15"
              className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[14px] text-on-surface"
            />
          </label>
          <button
            type="button"
            onClick={() => setEditingField(null)}
            className="w-full py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn"
          >
            Save exam
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
