import { useState } from 'react';
import {
  Sun,
  Play,
  CheckCircle2,
  Circle,
  Plus,
  ArrowRight,
  Leaf,
  ChevronRight,
  Trash2,
  Compass,
  Loader2,
} from 'lucide-react';
import {
  PriorityLevel,
  PriorityTask,
  ScreenId,
  TimelineBlock,
} from '../types';
import { NextRecommendation } from '../services/recommendationEngine';
import { BottomSheet } from '../components/BottomSheet';
import { AsaaLogo } from '../components/AsaaLogo';

interface HomeScreenProps {
  userName: string;
  tasks: PriorityTask[];
  timeline: TimelineBlock[];
  focusMinutesToday: number;
  recommendation: NextRecommendation;
  assistantContext: Record<string, unknown>;
  onToggleTask: (taskId: string) => void;
  onAddTask: (task: {
    title: string;
    subject: string;
    priority: PriorityLevel;
    durationMinutes: number;
    deadline?: string;
  }) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocus: (opts?: { task?: PriorityTask; rec?: NextRecommendation }) => void;
  onNavigate: (screen: ScreenId) => void;
}

const SUBJECT_CHOICES = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Computer Science',
  'AI',
  'English',
  'Farmer Buddy',
  'Robotics',
  'QUANTARA',
  'Personal',
];

function formatFriendlyDate(): string {
  try {
    const now = new Date();
    const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });
    const monthDay = now.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    return `${weekday} · ${monthDay}`;
  } catch {
    return 'Saturday · Dec 26';
  }
}

function formatNextTime(time24: string): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function HomeScreen({
  userName,
  tasks,
  timeline,
  focusMinutesToday,
  recommendation,
  assistantContext,
  onToggleTask,
  onAddTask,
  onDeleteTask,
  onStartFocus,
  onNavigate,
}: HomeScreenProps) {
  const [sheetOpen, setSheetOpen] = useState(false);
  const [decideOpen, setDecideOpen] = useState(false);
  const [aiReply, setAiReply] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskSubject, setNewTaskSubject] = useState('Mathematics');
  const [newTaskPriority, setNewTaskPriority] = useState<PriorityLevel>('medium');
  const [newTaskDuration, setNewTaskDuration] = useState(25);
  const [newTaskDeadline, setNewTaskDeadline] = useState('');

  const doneCount = tasks.filter((t) => t.done).length;
  const totalCount = tasks.length;
  const nextTimeline =
    timeline.find((b) => !b.done && !b.movedToTomorrow && b.id === 'tl-robotics') ||
    timeline.find((b) => !b.done && !b.movedToTomorrow && b.category !== 'break' && b.category !== 'meal');

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    onAddTask({
      title: trimmed,
      subject: newTaskSubject,
      priority: newTaskPriority,
      durationMinutes: Math.max(5, Math.min(180, newTaskDuration)),
      deadline: newTaskDeadline.trim() || undefined,
    });
    setNewTaskTitle('');
    setNewTaskDeadline('');
    setSheetOpen(false);
  };

  const askAiToDecide = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiReply(null);
    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'decide',
          message: 'Looking at my current tasks, schedule, and energy level, what is the ONE most useful next step I should take right now?',
          context: assistantContext,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAiError(data.error || 'Could not reach assistant right now.');
      } else {
        setAiReply(data.reply || 'Start with your top priority for 25 calm minutes.');
      }
    } catch {
      setAiError('Network error while asking ASAA assistant.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Compact Header */}
      <header className="px-page-margin md:px-10 pt-gutter-xl md:pt-10 pb-gutter-md flex items-center justify-between gap-gutter-md">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <div className="md:hidden shrink-0">
            <AsaaLogo size={40} />
          </div>
          <div className="flex flex-col min-w-0">
            <div className="flex items-center gap-gutter-xs">
              <h1 className="font-headline text-[24px] leading-[30px] md:text-[30px] md:leading-[36px] tracking-[-0.2px] font-bold text-on-surface truncate">
                Hey, {userName}
              </h1>
              <Sun className="w-5 h-5 md:w-6 md:h-6 text-warning fill-warning/20 shrink-0" aria-hidden="true" />
            </div>
            <span className="font-body text-[12px] md:text-[13px] text-secondary-text">
              {formatFriendlyDate()}
            </span>
          </div>
        </div>

        {/* Daily Progress Indicator */}
        <div
          aria-label={`${doneCount} of ${totalCount} priority tasks completed`}
          className="flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded-full bg-surface border border-outline clay-card shrink-0"
        >
          <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
          <span className="font-label text-[12px] font-bold text-on-surface tabular-nums">
            {doneCount} / {totalCount}
          </span>
        </div>
      </header>

      {/* Main Action-First Viewport */}
      <main className="px-page-margin md:px-10 flex flex-col md:grid md:grid-cols-12 gap-gutter-lg md:gap-6 items-start">
        {/* Primary Action Column */}
        <div className="w-full md:col-span-7 flex flex-col gap-gutter-lg">
          {/* Prominent START FOCUS CTA (launches the single recommended next task!) */}
          <button
            type="button"
            onClick={() => onStartFocus({ rec: recommendation })}
            className="w-full py-gutter-lg px-gutter-xl rounded-full bg-primary text-on-primary clay-btn flex items-center justify-between hover:opacity-95 active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-gutter-md min-w-0">
              <span className="w-10 h-10 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                <Play className="w-5 h-5 fill-current ml-0.5" aria-hidden="true" />
              </span>
              <span className="font-title text-[18px] leading-[24px] font-bold tracking-wide truncate">
                START FOCUS
              </span>
            </div>
            <span className="font-mono text-[14px] font-medium tabular-nums shrink-0">
              {String(recommendation.durationMinutes).padStart(2, '0')}:00
            </span>
          </button>

          {/* TODAY: Priority Tasks */}
          <section
            aria-label="Today's priorities"
            className="bg-surface rounded-2xl p-gutter-lg md:p-gutter-xl border border-outline clay-card flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center justify-between pb-gutter-xs gap-2">
              <span className="font-label text-[12px] font-bold text-secondary-text tracking-wider">
                TODAY
              </span>
              <div className="flex items-center gap-gutter-md">
                <button
                  type="button"
                  onClick={() => {
                    setAiReply(null);
                    setAiError(null);
                    setDecideOpen(true);
                  }}
                  className="font-label text-[12px] font-bold text-primary hover:underline inline-flex items-center gap-1"
                >
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Help me decide</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('my-day')}
                  className="font-label text-[12px] font-bold text-secondary-text hover:text-primary hover:underline"
                >
                  My day
                </button>
              </div>
            </div>

            {tasks.length === 0 ? (
              <p className="font-body text-[14px] text-secondary-text py-gutter-md text-center">
                All clear for today. Add one small task when you are ready.
              </p>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {tasks.map((task) => (
                  <div
                    key={task.id}
                    className={`group flex items-center gap-gutter-sm rounded-xl transition-colors ${
                      task.done
                        ? 'bg-surface-sage text-on-surface-sage'
                        : 'bg-background text-on-surface border border-outline'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleTask(task.id)}
                      aria-pressed={task.done}
                      className="flex-1 min-w-0 min-h-[48px] text-left flex items-center gap-gutter-md px-gutter-md py-gutter-md"
                    >
                      {task.done ? (
                        <CheckCircle2
                          className="w-5 h-5 text-success shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle
                          className="w-5 h-5 text-secondary-text shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <span
                          className={`block font-title text-[16px] leading-[22px] font-bold truncate ${
                            task.done ? 'line-through opacity-85' : ''
                          }`}
                        >
                          {task.title}
                        </span>
                        {(task.deadline || task.durationMinutes !== 25) && (
                          <span className="block font-body text-[12px] text-secondary-text tabular-nums">
                            {task.durationMinutes}m
                            {task.deadline ? ` · Due ${task.deadline}` : ''}
                          </span>
                        )}
                      </div>
                    </button>

                    {!task.done && (
                      <button
                        type="button"
                        onClick={() => onStartFocus({ task })}
                        aria-label={`Focus on ${task.title}`}
                        className="hidden md:flex items-center justify-center w-9 h-9 rounded-full text-primary hover:bg-surface-lavender transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100 mr-1"
                      >
                        <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      </button>
                    )}

                    {tasks.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Remove ${task.title}`}
                        className="w-9 h-9 rounded-full flex items-center justify-center text-secondary-text/60 hover:text-error hover:bg-surface/80 transition-colors mr-2 opacity-60 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="mt-gutter-xs w-full min-h-[48px] py-gutter-md rounded-xl bg-surface-cream text-on-surface border border-outline flex items-center justify-center gap-gutter-xs hover:bg-surface-lavender transition-colors"
            >
              <Plus className="w-4 h-4 text-primary" aria-hidden="true" />
              <span className="font-label text-[14px] font-bold text-primary">
                Add task
              </span>
            </button>
          </section>
        </div>

        {/* Secondary Quiet Cards Column */}
        <div className="w-full md:col-span-5 flex flex-col gap-gutter-md">
          {/* Single Clear Recommendation Card */}
          <button
            type="button"
            onClick={() => onStartFocus({ rec: recommendation })}
            className="w-full text-left bg-surface-lavender text-on-surface-lavender rounded-2xl p-gutter-lg border border-outline-strong clay-card flex items-center justify-between gap-gutter-md hover:opacity-95 transition-opacity"
          >
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <span className="font-label text-[12px] font-bold text-primary tracking-wider">
                DO NEXT
              </span>
              <span className="font-title text-[16px] leading-[22px] font-bold text-on-surface truncate">
                {recommendation.title}
              </span>
              <span className="font-body text-[12px] text-secondary-text truncate">
                {recommendation.durationMinutes}m · {recommendation.reason}
              </span>
            </div>
            <span className="w-10 h-10 rounded-full bg-surface text-primary flex items-center justify-center shrink-0">
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </span>
          </button>

          {/* Compact NEXT Scheduled Activity Card */}
          <button
            type="button"
            onClick={() => onNavigate('my-day')}
            className="w-full text-left bg-surface-cream text-on-surface rounded-2xl p-gutter-lg border border-outline clay-card flex items-center justify-between gap-gutter-md hover:bg-surface-lavender/50 transition-colors"
          >
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <span className="font-label text-[12px] font-bold text-secondary-text tracking-wider">
                NEXT
              </span>
              <span className="font-title text-[16px] leading-[22px] font-bold text-on-surface truncate">
                {nextTimeline
                  ? `${formatNextTime(nextTimeline.time)} · ${
                      nextTimeline.id === 'tl-robotics' ? 'Project time' : nextTimeline.title
                    }`
                  : 'Open schedule'}
              </span>
            </div>
            <ChevronRight className="w-5 h-5 text-secondary-text shrink-0" aria-hidden="true" />
          </button>

          {/* Quick Wellness Calm Entry */}
          <button
            type="button"
            onClick={() => onNavigate('wellness')}
            className="w-full text-left bg-surface-peach text-on-surface-peach rounded-2xl p-gutter-md md:p-gutter-lg border border-outline flex items-center justify-between hover:opacity-95 transition-opacity"
          >
            <div className="flex items-center gap-gutter-md">
              <Leaf className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span className="font-label text-[14px] font-bold">
                Need a calm reset?
              </span>
            </div>
            <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
          </button>

          {/* Subtle Desktop Calm Summary */}
          <div className="hidden md:flex bg-surface rounded-2xl p-gutter-lg border border-outline flex-col gap-gutter-sm">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              Quiet progress
            </span>
            <div className="grid grid-cols-2 gap-gutter-md">
              <div>
                <p className="font-mono text-[22px] font-semibold text-on-surface tabular-nums">
                  {focusMinutesToday}m
                </p>
                <p className="font-body text-[12px] text-secondary-text">Focused today</p>
              </div>
              <div>
                <p className="font-mono text-[22px] font-semibold text-success tabular-nums">
                  {doneCount}/{totalCount}
                </p>
                <p className="font-body text-[12px] text-secondary-text">Priorities done</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Sheet: Help Me Decide */}
      <BottomSheet
        open={decideOpen}
        onClose={() => setDecideOpen(false)}
        title="One clear next step"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="bg-surface-lavender rounded-2xl p-gutter-lg border border-outline-strong flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-primary">
              Recommended right now
            </span>
            <p className="font-title text-[18px] font-bold text-on-surface">
              {recommendation.title}
            </p>
            <p className="font-body text-[13px] text-secondary-text">
              {recommendation.durationMinutes} min · {recommendation.reason}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setDecideOpen(false);
              onStartFocus({ rec: recommendation });
            }}
            className="w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn flex items-center justify-center gap-2"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            <span>Start this for {recommendation.durationMinutes}m</span>
          </button>

          <button
            type="button"
            disabled={aiLoading}
            onClick={askAiToDecide}
            className="w-full min-h-[44px] py-gutter-sm rounded-full bg-surface-cream text-on-surface border border-outline font-label text-[13px] font-bold hover:bg-surface-lavender transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {aiLoading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{aiLoading ? 'Thinking gently...' : 'Ask ASAA assistant for advice'}</span>
          </button>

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

      {/* Bottom Sheet: Add Task */}
      <BottomSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Add task"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveTask} className="flex flex-col gap-gutter-md">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            placeholder="e.g., Maths integrals"
            className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[14px] text-on-surface focus:border-primary"
            autoFocus
          />

          <div className="grid grid-cols-3 gap-gutter-sm">
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">Priority</span>
              <select
                value={newTaskPriority}
                onChange={(e) => setNewTaskPriority(e.target.value as PriorityLevel)}
                className="rounded-xl border border-outline bg-background px-gutter-sm py-gutter-sm font-body text-[13px] text-on-surface"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">Minutes</span>
              <input
                type="number"
                min={5}
                max={180}
                value={newTaskDuration}
                onChange={(e) => setNewTaskDuration(Number(e.target.value) || 25)}
                className="rounded-xl border border-outline bg-background px-gutter-sm py-gutter-sm font-mono text-[13px] text-on-surface tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">Due</span>
              <input
                type="text"
                value={newTaskDeadline}
                onChange={(e) => setNewTaskDeadline(e.target.value)}
                placeholder="Jan 10"
                className="rounded-xl border border-outline bg-background px-gutter-sm py-gutter-sm font-body text-[13px] text-on-surface"
              />
            </label>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              Subject or area
            </span>
            <div className="flex flex-wrap gap-gutter-xs">
              {SUBJECT_CHOICES.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setNewTaskSubject(subj)}
                  className={`px-gutter-md py-gutter-xs rounded-full font-label text-[12px] font-bold border transition-colors ${
                    newTaskSubject === subj
                      ? 'bg-surface-lavender text-primary border-outline-strong'
                      : 'bg-surface text-secondary-text border-outline hover:border-outline-strong'
                  }`}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={!newTaskTitle.trim()}
            className="w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn disabled:opacity-50"
          >
            Save task
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
