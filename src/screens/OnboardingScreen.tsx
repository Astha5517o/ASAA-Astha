import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BedDouble,
  BookOpen,
  CalendarClock,
  Check,
  Compass,
  Ear,
  GraduationCap,
  LampDesk,
  Leaf,
  Plus,
  Rocket,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { StudyEnvironment, UserPreferences } from '../types';
import { ALL_ACADEMIC_SUBJECTS, ASAA_MASCOT_IMG } from '../data/initialState';
import { AsaaLogo } from '../components/AsaaLogo';
import { ImageWithFallback } from '../components/ImageWithFallback';

interface OnboardingScreenProps {
  preferences: UserPreferences;
  authUser?: { displayName: string | null; email: string | null } | null;
  onSignIn?: () => void;
  onComplete: (updated: UserPreferences) => void;
  onSkipToHome?: () => void;
}

const GRADE_OPTIONS = [
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'College / Uni',
  'Self-learner',
];

const GOAL_OPTIONS = [
  { id: 'exams', label: 'Exams & Study', desc: 'Notes, tests & revision plans', icon: BookOpen },
  { id: 'productivity', label: 'Daily Planning', desc: 'Calm schedules & focus blocks', icon: CalendarClock },
  { id: 'projects', label: 'Projects & Skills', desc: 'Builds, coding & portfolios', icon: Rocket },
  { id: 'scholarships', label: 'Scholarships', desc: 'Target dates & certificates', icon: GraduationCap },
];

const SUBJECT_SUGGESTIONS = [
  ...ALL_ACADEMIC_SUBJECTS,
  'Biology',
  'Economics',
  'History',
  'Geography',
  'Accountancy',
  'Psychology',
];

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
  authUser,
  onSignIn,
  onComplete,
  onSkipToHome,
}: OnboardingScreenProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [customSubject, setCustomSubject] = useState('');
  const [draft, setDraft] = useState<UserPreferences>(() => ({
    ...preferences,
    name: preferences.name || authUser?.displayName || '',
    focusGoals: preferences.focusGoals?.length
      ? preferences.focusGoals
      : ['exams', 'productivity'],
    hasFixedSchoolHours: preferences.hasFixedSchoolHours !== false,
  }));

  useEffect(() => {
    setDraft((prev) => ({
      ...prev,
      name: prev.name || authUser?.displayName || preferences.name || '',
    }));
  }, [authUser?.displayName, preferences.name]);

  const toggleGoal = (goalId: string) => {
    setDraft((prev) => {
      const current = prev.focusGoals ?? [];
      const exists = current.includes(goalId);
      const next = exists ? current.filter((g) => g !== goalId) : [...current, goalId];
      return {
        ...prev,
        focusGoals: next.length > 0 ? next : [goalId],
      };
    });
  };

  const toggleSubject = (subject: string) => {
    setDraft((prev) => {
      const exists = prev.selectedSubjects.some(
        (s) => s.toLowerCase() === subject.toLowerCase()
      );
      const next = exists
        ? prev.selectedSubjects.filter((s) => s.toLowerCase() !== subject.toLowerCase())
        : [...prev.selectedSubjects, subject];
      return { ...prev, selectedSubjects: next };
    });
  };

  const handleAddCustomSubject = () => {
    const clean = customSubject.trim();
    if (!clean) return;
    setDraft((prev) => {
      if (prev.selectedSubjects.some((s) => s.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return { ...prev, selectedSubjects: [...prev.selectedSubjects, clean] };
    });
    setCustomSubject('');
  };

  const canProceedStep1 = draft.name.trim().length > 0;
  const finish = () => {
    const hasSchool = draft.hasFixedSchoolHours !== false;
    onComplete({
      ...draft,
      name: draft.name.trim() || 'Student',
      hasFixedSchoolHours: hasSchool,
      schoolTimings: hasSchool
        ? `${draft.schoolStart || '08:00'} – ${draft.schoolEnd || '14:30'}`
        : 'Flexible / Self-paced',
      onboardingComplete: true,
    });
  };

  const allSubjectChoices = Array.from(
    new Set([...SUBJECT_SUGGESTIONS, ...draft.selectedSubjects])
  );

  return (
    <div className="min-h-screen bg-background text-on-background">
      <div className="max-w-md md:max-w-5xl mx-auto px-4 sm:px-6 md:px-10 py-6 md:py-10 flex flex-col gap-6">
        {/* Top Brand Header */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <AsaaLogo size={38} />
            <div className="min-w-0">
              <span className="block font-title text-[17px] leading-none font-bold text-on-surface">
                ASAA
              </span>
              <span className="block font-body text-[12px] text-secondary-text mt-1 truncate">
                Personal Study Companion
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onSkipToHome && preferences.onboardingComplete && (
              <button
                type="button"
                onClick={onSkipToHome}
                className="min-h-[40px] px-3 font-label text-[12px] font-bold text-primary hover:underline cursor-pointer"
              >
                Back to Home
              </button>
            )}
            {onSignIn && !authUser && (
              <button
                type="button"
                onClick={onSignIn}
                className="min-h-[40px] px-4 rounded-full bg-primary text-on-primary clay-btn font-label text-[12px] font-bold whitespace-nowrap cursor-pointer"
              >
                Sign in
              </button>
            )}
            {authUser?.email && (
              <span className="hidden sm:inline-block font-body text-[12px] text-secondary-text truncate max-w-[200px]">
                {authUser.email}
              </span>
            )}
          </div>
        </header>

        {/* Responsive 2-column split on desktop, single clean column on mobile */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-start">
          {/* Left Hero Column */}
          <div className="md:col-span-5 flex flex-col gap-5">
            <section className="flex flex-col items-center md:items-start text-center md:text-left gap-4">
              <div className="w-24 h-24 md:w-28 md:h-28 rounded-3xl bg-surface-lavender border border-outline-strong clay-card overflow-hidden">
                <ImageWithFallback
                  src={ASAA_MASCOT_IMG}
                  alt="ASAA companion mascot"
                  className="w-full h-full object-cover scale-[1.18]"
                  fallbackLabel="ASAA"
                  fallbackTone="lavender"
                />
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="font-display text-[26px] leading-[32px] md:text-[36px] md:leading-[42px] tracking-[-0.3px] font-bold text-on-surface text-balance">
                  Make ASAA yours in 60 seconds.
                </h1>
                <p className="font-body text-[14px] md:text-[15px] leading-relaxed text-secondary-text max-w-prose">
                  Your private workspace adapts to your own subjects, daily clock, and goals—never anyone else&rsquo;s.
                </p>
              </div>
            </section>

            {/* Reassuring Value Points (hidden on tiny mobile during step 2/3 so form stays focused) */}
            <section
              aria-label="How ASAA helps"
              className={`${step > 1 ? 'hidden md:grid' : 'grid'} bg-surface-cream rounded-2xl p-5 border border-outline clay-card grid-cols-1 gap-4`}
            >
              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-title text-[14.5px] font-bold text-on-surface">
                    Aware of your real clock
                  </h2>
                  <p className="font-body text-[12.5px] text-secondary-text">
                    Plans from right now, respects school hours, and protects late-night rest.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-full bg-surface-academic text-on-surface-academic flex items-center justify-center shrink-0">
                  <Ear className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-title text-[14.5px] font-bold text-on-surface">
                    Private per Google account
                  </h2>
                  <p className="font-body text-[12.5px] text-secondary-text">
                    Your tests, notes, certificates, and AI memory stay isolated to your email.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <span className="w-9 h-9 rounded-full bg-surface-sage text-on-surface-sage flex items-center justify-center shrink-0">
                  <Leaf className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="font-title text-[14.5px] font-bold text-on-surface">
                    Calm, zero-clutter focus
                  </h2>
                  <p className="font-body text-[12.5px] text-secondary-text">
                    Adapts smoothly when energy is low or home is noisy.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Clean 3-Step Personalization Wizard */}
          <div className="md:col-span-7">
            <section
              aria-label="Personalization setup wizard"
              className="bg-surface rounded-3xl p-5 sm:p-6 md:p-7 border border-outline clay-card flex flex-col gap-5"
            >
              {/* Progress Bar Header */}
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[12px] font-bold text-primary tabular-nums">
                    Step {step} of 3
                  </span>
                  <span className="font-body text-[12px] text-secondary-text">
                    {step === 1
                      ? 'About you'
                      : step === 2
                        ? 'Subjects & routine'
                        : 'Goals & target dates'}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className={`h-1.5 rounded-full transition-colors ${
                        n <= step ? 'bg-primary' : 'bg-background'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* STEP 1: About You & Goals */}
              {step === 1 && (
                <div className="flex flex-col gap-4 fade-enter">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="onboard-name"
                      className="font-label text-[13px] font-bold text-on-surface"
                    >
                      What should ASAA call you?
                    </label>
                    <input
                      id="onboard-name"
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      placeholder="Your name"
                      className="w-full min-h-[48px] rounded-2xl border border-outline-strong/70 bg-background px-4 font-body text-[15px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[13px] font-bold text-on-surface">
                      Grade, class, or stage
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {GRADE_OPTIONS.map((g) => {
                        const active = draft.currentClass === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setDraft({ ...draft, currentClass: g })}
                            className={`min-h-[40px] px-3.5 rounded-full font-label text-[12.5px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-background text-on-surface border-outline hover:border-outline-strong'
                            }`}
                          >
                            {g}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      value={draft.currentClass || ''}
                      onChange={(e) => setDraft({ ...draft, currentClass: e.target.value })}
                      placeholder="Or type custom (e.g. Class 11 PCB, B.Tech Year 1)"
                      className="w-full min-h-[44px] rounded-2xl border border-outline bg-background px-3.5 font-body text-[14px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="onboard-school"
                      className="font-label text-[13px] font-bold text-on-surface"
                    >
                      School or college <span className="text-secondary-text font-normal">(optional)</span>
                    </label>
                    <input
                      id="onboard-school"
                      type="text"
                      value={draft.schoolName || ''}
                      onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                      placeholder="e.g. City Public School or University name"
                      className="w-full min-h-[46px] rounded-2xl border border-outline bg-background px-3.5 font-body text-[14.5px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                    />
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[13px] font-bold text-on-surface">
                      What do you want help with?
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {GOAL_OPTIONS.map((g) => {
                        const Icon = g.icon;
                        const active = (draft.focusGoals ?? []).includes(g.id);
                        return (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => toggleGoal(g.id)}
                            className={`text-left min-h-[60px] rounded-2xl p-3 border transition-colors flex items-center gap-3 cursor-pointer ${
                              active
                                ? 'bg-surface-lavender border-primary text-on-surface'
                                : 'bg-background border-outline text-secondary-text hover:text-on-surface'
                            }`}
                          >
                            <span
                              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                                active ? 'bg-primary text-on-primary' : 'bg-surface text-primary'
                              }`}
                            >
                              <Icon className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <span className="block font-title text-[13.5px] font-bold text-on-surface truncate">
                                {g.label}
                              </span>
                              <span className="block font-body text-[11.5px] text-secondary-text truncate">
                                {g.desc}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Subjects & Daily Routine */}
              {step === 2 && (
                <div className="flex flex-col gap-5 fade-enter">
                  <div className="flex flex-col gap-2.5">
                    <span className="font-label text-[13px] font-bold text-on-surface">
                      Pick your subjects ({draft.selectedSubjects.length} selected)
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {allSubjectChoices.map((sub) => {
                        const active = draft.selectedSubjects.some(
                          (s) => s.toLowerCase() === sub.toLowerCase()
                        );
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => toggleSubject(sub)}
                            className={`min-h-[40px] px-3.5 rounded-full font-label text-[12.5px] font-bold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              active
                                ? 'bg-primary text-on-primary border-primary'
                                : 'bg-background text-on-surface border-outline hover:border-outline-strong'
                            }`}
                          >
                            {active && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                            <span>{sub}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2 mt-1">
                      <input
                        type="text"
                        value={customSubject}
                        onChange={(e) => setCustomSubject(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCustomSubject();
                          }
                        }}
                        placeholder="Add custom subject (e.g. Hindi, Biology, Coding)"
                        className="flex-1 min-h-[44px] rounded-2xl border border-outline bg-background px-3.5 font-body text-[14px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomSubject}
                        disabled={!customSubject.trim()}
                        className="min-h-[44px] px-4 rounded-2xl bg-surface-lavender text-primary font-label text-[13px] font-bold inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                        <span>Add</span>
                      </button>
                    </div>
                  </div>

                  {/* Daily Schedule Times */}
                  <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-label text-[13px] font-bold text-on-surface">
                        Your daily routine
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            hasFixedSchoolHours: prev.hasFixedSchoolHours === false ? true : false,
                          }))
                        }
                        className={`min-h-[34px] px-3 rounded-full font-label text-[11.5px] font-bold border transition-colors cursor-pointer ${
                          draft.hasFixedSchoolHours === false
                            ? 'bg-surface-sage text-on-surface-sage border-outline-strong'
                            : 'bg-background text-secondary-text border-outline'
                        }`}
                      >
                        {draft.hasFixedSchoolHours === false
                          ? 'Flexible / no fixed hours ✓'
                          : 'I have flexible hours'}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-[11.5px] font-bold text-secondary-text">
                          Wake time
                        </span>
                        <input
                          type="time"
                          value={draft.wakeTime || '06:30'}
                          onChange={(e) => setDraft({ ...draft, wakeTime: e.target.value })}
                          className="w-full min-h-[44px] rounded-2xl border border-outline bg-background px-3 font-mono text-[14px] text-on-surface"
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="font-label text-[11.5px] font-bold text-secondary-text">
                          Sleep time
                        </span>
                        <input
                          type="time"
                          value={draft.sleepTime || '22:30'}
                          onChange={(e) => setDraft({ ...draft, sleepTime: e.target.value })}
                          className="w-full min-h-[44px] rounded-2xl border border-outline bg-background px-3 font-mono text-[14px] text-on-surface"
                        />
                      </label>
                    </div>

                    {draft.hasFixedSchoolHours !== false && (
                      <div className="grid grid-cols-2 gap-3">
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-[11.5px] font-bold text-secondary-text">
                            School / college starts
                          </span>
                          <input
                            type="time"
                            value={draft.schoolStart || '08:00'}
                            onChange={(e) => setDraft({ ...draft, schoolStart: e.target.value })}
                            className="w-full min-h-[44px] rounded-2xl border border-outline bg-background px-3 font-mono text-[14px] text-on-surface"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="font-label text-[11.5px] font-bold text-secondary-text">
                            School / college ends
                          </span>
                          <input
                            type="time"
                            value={draft.schoolEnd || '14:30'}
                            onChange={(e) => setDraft({ ...draft, schoolEnd: e.target.value })}
                            className="w-full min-h-[44px] rounded-2xl border border-outline bg-background px-3 font-mono text-[14px] text-on-surface"
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Study Environment */}
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[13px] font-bold text-on-surface">
                      Where do you usually study?
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {ENV_OPTIONS.map((env) => {
                        const Icon = env.icon;
                        const active = draft.preferredEnv === env.id;
                        return (
                          <button
                            key={env.id}
                            type="button"
                            onClick={() => setDraft({ ...draft, preferredEnv: env.id })}
                            className={`min-h-[64px] p-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 text-center transition-colors cursor-pointer ${
                              active
                                ? 'bg-surface-lavender border-primary text-primary'
                                : 'bg-background border-outline text-secondary-text hover:text-on-surface'
                            }`}
                          >
                            <Icon className="w-4 h-4" aria-hidden="true" />
                            <span className="font-label text-[11.5px] font-bold leading-tight">
                              {env.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: Optional Exam & Scholarship Goals */}
              {step === 3 && (
                <div className="flex flex-col gap-4 fade-enter">
                  <div className="rounded-2xl bg-surface-lavender/45 p-3.5 flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                    <p className="font-body text-[12.5px] text-on-surface leading-snug">
                      Everything here is optional—you can edit or skip now and add syllabus dates anytime inside Study.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[12.5px] font-bold text-on-surface">
                        Next exam name
                      </span>
                      <input
                        type="text"
                        value={draft.examLabel || ''}
                        onChange={(e) => setDraft({ ...draft, examLabel: e.target.value })}
                        placeholder="e.g. Midterm, Boards, Unit Test"
                        className="w-full min-h-[46px] rounded-2xl border border-outline bg-background px-3.5 font-body text-[14.5px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-[12.5px] font-bold text-on-surface">
                        Target exam date
                      </span>
                      <input
                        type="date"
                        value={/^\d{4}-\d{2}-\d{2}$/.test(draft.examDate || '') ? draft.examDate : ''}
                        onChange={(e) => setDraft({ ...draft, examDate: e.target.value })}
                        className="w-full min-h-[46px] rounded-2xl border border-outline bg-background px-3.5 font-mono text-[14px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12.5px] font-bold text-on-surface">
                      Scholarship or long-term goal
                    </span>
                    <input
                      type="text"
                      value={draft.scholarshipTargets || ''}
                      onChange={(e) =>
                        setDraft({ ...draft, scholarshipTargets: e.target.value })
                      }
                      placeholder="e.g. Merit scholarship 2028, JEE, SAT, design portfolio..."
                      className="w-full min-h-[46px] rounded-2xl border border-outline bg-background px-3.5 font-body text-[14.5px] text-on-surface focus:border-primary focus:bg-surface outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[12.5px] font-bold text-on-surface">
                      Personal study goal
                    </span>
                    <textarea
                      rows={3}
                      value={draft.academicGoals || ''}
                      onChange={(e) => setDraft({ ...draft, academicGoals: e.target.value })}
                      placeholder="e.g. Score 90%+, stay consistent without burnout, finish weekly mock papers..."
                      className="w-full min-h-[92px] shrink-0 rounded-2xl border border-outline bg-background p-3.5 font-body text-[14.5px] leading-relaxed text-on-surface focus:border-primary focus:bg-surface outline-none resize-y"
                    />
                  </label>
                </div>
              )}

              {/* Navigation Footer */}
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-outline/70">
                {step > 1 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
                    className="min-h-[48px] px-4 rounded-2xl bg-background border border-outline font-label text-[13.5px] font-bold text-on-surface inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>Back</span>
                  </button>
                ) : (
                  <div />
                )}

                <div className="flex items-center gap-2">
                  {step === 3 && (
                    <button
                      type="button"
                      onClick={finish}
                      className="min-h-[48px] px-4 rounded-2xl bg-background text-secondary-text hover:text-on-surface font-label text-[13px] font-bold cursor-pointer"
                    >
                      Skip for now
                    </button>
                  )}

                  {step < 3 ? (
                    <button
                      type="button"
                      disabled={step === 1 && !canProceedStep1}
                      onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                      className="min-h-[48px] px-6 rounded-2xl bg-primary text-on-primary clay-btn font-label text-[14px] font-bold inline-flex items-center gap-2 disabled:opacity-45 cursor-pointer"
                    >
                      <span>Continue</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={finish}
                      className="min-h-[48px] px-6 rounded-2xl bg-primary text-on-primary clay-btn font-label text-[14px] font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Start my workspace</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
