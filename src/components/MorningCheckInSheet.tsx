import { useState } from 'react';
import {
  ShieldCheck,
  CalendarClock,
  Sparkles,
  Leaf,
  Loader2,
  Check,
  Award,
  BookOpen,
} from 'lucide-react';
import { AppState, TimelineBlock } from '../types';
import {
  MorningCoachPlan,
  buildMorningCoachSchedule,
  getCoachStatus,
} from '../services/coachService';
import { formatFriendlyISTDate, getISTDayOfWeek } from '../services/taskParser';
import { buildLiveTimeContext } from '../services/timeContext';
import { BottomSheet } from './BottomSheet';

interface MorningCheckInSheetProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  onApplySchedule: (
    blocks: TimelineBlock[],
    homework: string,
    energyScore: number,
    dayOfWeek: number
  ) => void;
}

function formatTime12(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function MorningCheckInSheet({
  open,
  onClose,
  state,
  onApplySchedule,
}: MorningCheckInSheetProps) {
  const existing = state.preferences.lastMorningCheckIn;
  const [homework, setHomework] = useState(existing?.homework ?? '');
  const [energyScore, setEnergyScore] = useState(existing?.energyScore ?? 7);
  const [plan, setPlan] = useState<MorningCoachPlan | null>(null);
  const [coachNote, setCoachNote] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const todayDow = getISTDayOfWeek();
  const isOwner = state.preferences.workspaceMode === 'owner';
  const status = getCoachStatus(undefined, state.preferences.dayType ?? 'school', state.preferences);

  const handleGenerate = async () => {
    const generated = buildMorningCoachSchedule(state, homework, energyScore, todayDow);
    setPlan(generated);
    setCoachNote('');
    setAiError(null);
    setLoadingAi(true);

    try {
      const prompt = [
        `Morning Check-In (${formatFriendlyISTDate()}):`,
        `Homework / priorities due today: ${homework.trim() || 'None reported'}.`,
        `Energy level: ${energyScore}/10.`,
        `Active rule phase: ${generated.status.windowLabel} (${generated.status.studySplitLabel}).`,
        generated.status.nextScholarship
          ? `Next goal/scholarship milestone: ${generated.status.nextScholarship.label}${generated.status.daysToNextScholarship !== null ? ` (~${generated.status.daysToNextScholarship} days)` : ''}.`
          : `Goal/scholarship target: ${state.preferences.scholarshipTargets || 'None set — focus on daily study & calm productivity.'}`,
        `Pre-built schedule slots: ${generated.blocks.map((b) => `${b.time} ${b.title} (${b.durationMinutes}m)`).join('; ')}.`,
        `Output strictly using the Daily Check-In Format: brief coach check-in note, Top 3 Priorities, 1 Optional 25-min Goal/Scholarship Micro-Step (only if applicable & outside exam weeks), and Scheduled 45-min Offline Rest Block.`,
      ].join('\n');

      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'coach',
          stream: true,
          message: prompt,
          context: {
            workspaceMode: state.preferences.workspaceMode ?? 'general',
            currentTimeContext: buildLiveTimeContext(state.preferences),
            longTermMemories: (state.preferences.longTermMemories ?? []).slice(0, 20),
            profile: {
              workspaceMode: state.preferences.workspaceMode ?? 'general',
              name: state.preferences.name,
              currentClass: state.preferences.currentClass,
              selectedSubjects: state.preferences.selectedSubjects,
              scholarshipTargets: state.preferences.scholarshipTargets || '',
              examLabel: state.preferences.examLabel,
              examDate: state.preferences.examDate || 'Not set',
              hasFixedSchoolHours: state.preferences.hasFixedSchoolHours !== false,
              schoolTimings:
                state.preferences.hasFixedSchoolHours === false
                  ? 'Flexible / Self-paced'
                  : `${state.preferences.schoolStart || '08:00'}–${state.preferences.schoolEnd || '14:30'}`,
              wakeTime: state.preferences.wakeTime || '06:30',
              sleepTime: state.preferences.sleepTime || '22:30',
              dayType: state.preferences.dayType ?? 'school',
            },
            coachStatus: generated.status,
          },
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Coach briefing unavailable.' }));
        setAiError(err.error || 'Coach briefing unavailable.');
        return;
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let acc = '';
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';
          for (const ev of events) {
            const line = ev.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            try {
              const payload = JSON.parse(line.slice(5).trim());
              if (payload.type === 'delta' && payload.text) {
                acc += payload.text;
                setCoachNote(acc);
              }
            } catch {
              // skip malformed frame
            }
          }
        }
      } else {
        const data = await res.json();
        setCoachNote(data.reply || '');
      }
    } catch {
      setAiError('Could not load AI coach note right now — your structured plan above is ready.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Morning Coach Check-In"
      maxWidthClass="max-w-xl"
      tall
    >
      <div className="flex flex-col gap-gutter-md">
        {/* Coach Phase & Deadline Strip */}
        <div
          className={`rounded-2xl p-3 border flex flex-col gap-1.5 ${
            status.inExamWindow
              ? 'bg-surface-peach border-outline-strong text-on-surface-peach'
              : 'bg-surface-lavender border-outline-strong text-primary'
          }`}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-label text-[12px] font-bold">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              {status.windowLabel}
            </span>
            {status.nextScholarship && status.daysToNextScholarship !== null && (
              <span className="font-mono text-[11px] font-bold tabular-nums">
                {status.nextScholarship.label}: {status.daysToNextScholarship}d
              </span>
            )}
          </div>
          <span className="font-body text-[12px] opacity-90">{status.studySplitLabel}</span>
        </div>

        {/* Inputs */}
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="font-label text-[12px] font-bold text-on-surface">
              1. What school homework is due today?
            </span>
            <textarea
              value={homework}
              onChange={(e) => setHomework(e.target.value)}
              rows={3}
              placeholder={
                isOwner
                  ? 'e.g., Physics numericals Q1–Q6, CS Python file handling record'
                  : 'e.g., Today’s homework, revision chapters, or assignments'
              }
              className="w-full min-h-[88px] shrink-0 rounded-2xl border border-outline-strong/70 bg-background px-3.5 py-3 font-body text-[14.5px] leading-relaxed text-on-surface focus:border-primary focus:bg-surface outline-none resize-y"
            />
          </label>

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="font-label text-[12px] font-bold text-on-surface">
                2. Energy level right now (1–10)
              </span>
              <span className="font-mono text-[13px] font-bold text-primary tabular-nums">
                {energyScore} / 10
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              {Array.from({ length: 10 }, (_, idx) => idx + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setEnergyScore(n)}
                  aria-pressed={energyScore === n}
                  className={`h-9 rounded-lg font-mono text-[12px] font-bold border transition-colors ${
                    energyScore === n
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-background text-on-surface border-outline hover:bg-surface-lavender'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            className="w-full min-h-[48px] rounded-xl bg-primary text-on-primary font-label text-[14px] font-bold clay-btn flex items-center justify-center gap-2 hover:opacity-95"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{plan ? 'Rebuild today’s plan' : 'Generate strict daily schedule'}</span>
          </button>
        </div>

        {/* Structured Daily Schedule Output */}
        {plan && (
          <div className="flex flex-col gap-3 pt-1">
            {/* Top 3 School/Exam Priorities */}
            <div className="rounded-2xl bg-surface border border-outline p-3.5 flex flex-col gap-2">
              <span className="inline-flex items-center gap-1.5 font-label text-[12px] font-bold text-secondary-text">
                <BookOpen className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                TOP 3 SCHOOL / EXAM PRIORITIES
              </span>
              {plan.topThreePriorities.map((p, idx) => (
                <div
                  key={idx}
                  className="flex items-start justify-between gap-2 bg-background rounded-xl px-3 py-2 border border-outline"
                >
                  <div className="min-w-0">
                    <p className="font-title text-[13px] font-bold text-on-surface">
                      {idx + 1}. {p.title}
                    </p>
                    <p className="font-body text-[11px] text-secondary-text">{p.reason}</p>
                  </div>
                  <span className="font-mono text-[12px] font-bold text-primary shrink-0 tabular-nums">
                    {p.durationMinutes}m
                  </span>
                </div>
              ))}
            </div>

            {/* 1 Scholarship Micro-Step (25 mins) */}
            <div className="rounded-2xl bg-surface-lavender/60 border border-outline-strong p-3.5 flex items-start gap-2.5">
              <Award className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div className="min-w-0">
                <p className="font-label text-[11px] font-bold text-primary uppercase tracking-wider">
                  1 Scholarship Micro-Step (25 mins)
                </p>
                <p className="font-body text-[13px] text-on-surface mt-0.5">
                  {plan.scholarshipMicroStep
                    ? plan.scholarshipMicroStep.title
                    : isOwner
                      ? 'Paused today for Exam Protection (85%+ Class 11 PCM + CS). Zero new coding builds.'
                      : state.preferences.scholarshipTargets
                        ? 'Paused today for Exam Protection — focus on your upcoming exam subjects.'
                        : 'Set a scholarship or long-term goal in Profile anytime to add a daily 25-min step.'}
                </p>
              </div>
            </div>

            {/* Mandatory 45-min Offline Rest Block */}
            <div className="rounded-2xl bg-surface-sage border border-outline p-3.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Leaf className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-label text-[11px] font-bold text-on-surface-sage uppercase tracking-wider">
                    Mandatory Rest Block (No Screens)
                  </p>
                  <p className="font-body text-[13px] text-on-surface-sage">
                    {formatTime12(plan.offlineRestBlock.time)} · 45 min offline recovery
                  </p>
                </div>
              </div>
              <CalendarClock className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
            </div>

            {/* Strict AI Coach Note */}
            {(loadingAi || coachNote || aiError) && (
              <div className="rounded-2xl bg-surface-cream border border-outline p-3.5 flex flex-col gap-1.5">
                <span className="font-label text-[11px] font-bold text-secondary-text uppercase tracking-wider flex items-center gap-1.5">
                  {loadingAi && <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />}
                  Coach Briefing
                </span>
                {coachNote ? (
                  <p className="font-body text-[13px] leading-[19px] text-on-surface whitespace-pre-wrap">
                    {coachNote}
                  </p>
                ) : aiError ? (
                  <p className="font-body text-[12px] text-on-surface-peach">{aiError}</p>
                ) : (
                  <p className="font-body text-[12px] text-secondary-text">
                    Checking your exam window and scholarship timeline...
                  </p>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                onApplySchedule(plan.blocks, homework.trim(), energyScore, todayDow);
                onClose();
              }}
              className="w-full min-h-[48px] rounded-xl bg-success text-surface font-label text-[14px] font-bold flex items-center justify-center gap-2 hover:opacity-95"
            >
              <Check className="w-4 h-4" aria-hidden="true" />
              <span>Apply time-blocked schedule to My Day</span>
            </button>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
