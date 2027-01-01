import {
  Play,
  CheckCircle2,
  Circle,
  Plus,
  Leaf,
  ChevronRight,
  Trash2,
  Sparkles,
  BookOpen,
  ShieldCheck,
  Award,
  Pencil,
  Compass,
  FolderKanban,
  Clock,
  Flame,
  BatteryLow,
  BatteryMedium,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { BottomSheet } from '../components/BottomSheet';
import { PageHeader } from '../components/PageHeader';
import { SelectDropdown } from '../components/SelectDropdown';
import {
  DayType,
  EnergyLevel,
  PlanningMode,
  PriorityLevel,
  PriorityTask,
  ProjectItem,
  ScreenId,
  StudySubject,
  TimelineBlock,
  UserPreferences,
} from '../types';
import { NextRecommendation } from '../services/recommendationEngine';
import { getCoachStatus } from '../services/coachService';
import {
  formatFriendlyISTDate,
  formatShortDate,
  getISTDateString,
  getISTDayOfWeek,
} from '../services/taskParser';
import { AsaaLogo } from '../components/AsaaLogo';
import homeHeroImg from '../assets/images/home_study_hero_1798718939692.jpg';

interface HomeScreenProps {
  userName: string;
  planningMode: PlanningMode;
  energyLevel?: EnergyLevel;
  topThreeTasks: PriorityTask[];
  totalTasksCount: number;
  doneTasksCount: number;
  subjects: StudySubject[];
  projects: ProjectItem[];
  timeline: TimelineBlock[];
  focusMinutesToday: number;
  recommendation: NextRecommendation;
  onToggleTask: (taskId: string) => void;
  onUpdateTask: (task: PriorityTask) => void;
  onDeleteTask: (taskId: string) => void;
  onStartFocus: (opts?: { task?: PriorityTask; rec?: NextRecommendation }) => void;
  onOpenQuickAdd: () => void;
  onOpenAssistant: (projectId?: string | null) => void;
  onOpenMorningCheckIn: () => void;
  onUpdateEnergy?: (energy: EnergyLevel, mode: PlanningMode) => void;
  lastCheckInDate?: string;
  dayType?: DayType;
  preferences?: Partial<UserPreferences>;
  weeklyProgressLabel?: string;
  onNavigate: (screen: ScreenId) => void;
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

const ENERGY_OPTIONS: {
  id: EnergyLevel;
  label: string;
  mode: PlanningMode;
  tip: string;
  icon: typeof Zap;
  activeClass: string;
}[] = [
  {
    id: 'high',
    label: 'Energized',
    mode: 'normal',
    tip: 'Great window for tough numericals or a full mock test.',
    icon: Zap,
    activeClass: 'bg-primary text-on-primary clay-btn',
  },
  {
    id: 'medium',
    label: 'Steady',
    mode: 'normal',
    tip: 'Balanced pace — 45m focus followed by a calm 10m break.',
    icon: BatteryMedium,
    activeClass: 'bg-surface-lavender text-primary border-outline-strong',
  },
  {
    id: 'low',
    label: 'Low energy',
    mode: 'low-energy',
    tip: 'Go gentle — one short revision or flashcard review counts.',
    icon: BatteryLow,
    activeClass: 'bg-surface-peach text-on-surface-peach border-outline-strong',
  },
];

export function HomeScreen({
  userName,
  planningMode,
  energyLevel,
  topThreeTasks,
  totalTasksCount,
  doneTasksCount,
  subjects,
  projects,
  timeline,
  focusMinutesToday,
  recommendation,
  onToggleTask,
  onUpdateTask,
  onDeleteTask,
  onStartFocus,
  onOpenQuickAdd,
  onOpenAssistant,
  onOpenMorningCheckIn,
  onUpdateEnergy,
  lastCheckInDate,
  dayType,
  preferences,
  onNavigate,
}: HomeScreenProps) {
  const [taskFilter, setTaskFilter] = useState<'all' | 'todo' | 'done'>('all');
  const [justCheckedId, setJustCheckedId] = useState<string | null>(null);
  const [editingTask, setEditingTask] = useState<PriorityTask | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubject, setEditSubject] = useState('');
  const [editDuration, setEditDuration] = useState('45');
  const [editPriority, setEditPriority] = useState<PriorityLevel>('medium');
  const [editWorkingDate, setEditWorkingDate] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editObjective, setEditObjective] = useState('');

  const activeEnergy: EnergyLevel =
    energyLevel ?? (planningMode === 'low-energy' ? 'low' : 'medium');
  const currentEnergyMeta =
    ENERGY_OPTIONS.find((e) => e.id === activeEnergy) ?? ENERGY_OPTIONS[1];

  const handleToggleWithBounce = (taskId: string) => {
    setJustCheckedId(taskId);
    window.setTimeout(() => setJustCheckedId((curr) => (curr === taskId ? null : curr)), 320);
    onToggleTask(taskId);
  };

  const openTaskEditor = (task: PriorityTask) => {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditSubject(task.subject || '');
    setEditDuration(String(task.durationMinutes || 45));
    setEditPriority(task.priority);
    setEditWorkingDate(task.workingDate || '');
    setEditDeadline(task.isDeadlineExplicit && task.deadline ? task.deadline : '');
    setEditObjective(task.objective || '');
  };

  const handleSaveEditedTask = () => {
    if (!editingTask || !editTitle.trim()) return;
    const dur = Number(editDuration);
    const cleanDeadline = editDeadline.trim();
    onUpdateTask({
      ...editingTask,
      title: editTitle.trim(),
      subject: editSubject.trim() || undefined,
      durationMinutes: Number.isFinite(dur) ? Math.max(5, Math.min(240, Math.round(dur))) : 45,
      priority: editPriority,
      workingDate: editWorkingDate.trim() || undefined,
      deadline: cleanDeadline || undefined,
      isDeadlineExplicit: Boolean(cleanDeadline),
      objective: editObjective.trim() || undefined,
    });
    setEditingTask(null);
  };

  const todayDow = getISTDayOfWeek();
  const coachStatus = getCoachStatus(getISTDateString(), dayType ?? 'school', preferences);
  const checkedInToday = lastCheckInDate === coachStatus.todayYMD;

  const pendingBlocks = timeline
    .filter((b) => !b.done && !b.movedToTomorrow && b.category !== 'break' && b.category !== 'meal')
    .sort((a, b) => a.time.localeCompare(b.time));
  const nextTimeline = pendingBlocks.find((b) => b.dayOfWeek === todayDow) ?? pendingBlocks[0];

  const filteredTasks = topThreeTasks
    .filter((t) => (taskFilter === 'todo' ? !t.done : taskFilter === 'done' ? t.done : true))
    .slice(0, 5);

  const progressPct = totalTasksCount > 0 ? Math.round((doneTasksCount / totalTasksCount) * 100) : 0;
  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (progressPct / 100) * ringC;
  const savedPapersCount = subjects.reduce((sum, s) => sum + (s.testPapers?.length ?? 0), 0);

  return (
    <div className="flex flex-col">
      <PageHeader
        title={`Hi, ${userName}`}
        subtitle={formatFriendlyISTDate()}
        leading={
          <div className="md:hidden shrink-0">
            <AsaaLogo size={38} />
          </div>
        }
        actions={
          <button
            type="button"
            onClick={() => onOpenAssistant(null)}
            aria-label="Open ASAA AI"
            className="h-10 px-3.5 rounded-2xl bg-surface text-primary border border-outline asaa-card asaa-interactive inline-flex items-center gap-1.5 font-label text-[13px] font-bold cursor-pointer"
          >
            <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Ask AI</span>
          </button>
        }
      />

      <main className="px-5 md:px-10 flex flex-col gap-5">
        {/* Visual Hero Banner with Single Dominant Action */}
        <section className="relative overflow-hidden rounded-3xl border border-outline asaa-card-lg bg-surface min-h-[196px] md:min-h-[214px] flex items-end">
          <img
            src={homeHeroImg}
            alt="Calm sunlit study desk"
            className="absolute inset-0 w-full h-full object-cover object-center"
            referrerPolicy="no-referrer"
          />
          <div
            className="absolute inset-0 bg-gradient-to-t from-[#1E1C36]/82 via-[#1E1C36]/38 to-transparent md:bg-gradient-to-r md:from-[#1E1C36]/84 md:via-[#1E1C36]/42 md:to-transparent"
            aria-hidden="true"
          />

          <div className="relative z-10 w-full p-5 md:p-7 flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-lg text-white">
              <p className="font-label text-[12px] font-bold text-white/80">
                Up next · {recommendation.durationMinutes} min · {recommendation.subject}
              </p>
              <h2 className="font-headline text-[22px] leading-[28px] md:text-[26px] md:leading-[32px] font-extrabold mt-1">
                {recommendation.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => onStartFocus({ rec: recommendation })}
              className="self-start md:self-auto h-12 px-5 rounded-2xl bg-white text-[#1F1F38] font-label text-[14px] font-extrabold inline-flex items-center gap-2 shadow-lg hover:bg-[#F6F3FB] active:scale-[0.97] transition-all cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current text-primary" aria-hidden="true" />
              <span>Start focus</span>
            </button>
          </div>
        </section>

        {/* Interactive Energy Switcher */}
        <section className="rounded-3xl bg-surface border border-outline asaa-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-title text-[14px] font-bold text-on-surface">
              How is your energy right now?
            </p>
            <p className="font-body text-[12px] text-secondary-text mt-0.5">
              {currentEnergyMeta.tip}
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto no-scrollbar">
            {ENERGY_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = activeEnergy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateEnergy?.(opt.id, opt.mode)}
                  aria-pressed={isSelected}
                  className={`h-9 px-3 rounded-xl font-label text-[12px] font-bold inline-flex items-center gap-1.5 border transition-all whitespace-nowrap shrink-0 active:scale-95 cursor-pointer ${
                    isSelected
                      ? `${opt.activeClass} border-transparent`
                      : 'bg-background text-secondary-text border-outline hover:text-on-surface hover:border-outline-strong'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Balanced 2-Column Workspace */}
        <div className="flex flex-col md:grid md:grid-cols-12 gap-5 items-start">
          {/* Left: Interactive Today Tasks */}
          <section
            aria-label="Today's priorities"
            className="w-full md:col-span-7 bg-surface rounded-3xl p-4 sm:p-5 border border-outline asaa-card flex flex-col gap-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="font-title text-[16px] font-extrabold text-on-surface">
                  Today
                </h2>
                <div className="flex items-center gap-0.5 p-0.5 rounded-xl bg-background border border-outline">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'todo', label: 'To do' },
                      { id: 'done', label: 'Done' },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setTaskFilter(f.id)}
                      className={`px-2.5 py-1 rounded-lg font-label text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        taskFilter === f.id
                          ? 'bg-surface text-primary shadow-sm'
                          : 'text-secondary-text hover:text-on-surface'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('my-day')}
                className="font-label text-[12px] font-bold text-primary hover:underline cursor-pointer"
              >
                Full planner
              </button>
            </div>

            {filteredTasks.length === 0 ? (
              <div className="rounded-2xl bg-background/70 p-6 text-center">
                <p className="font-body text-[13px] text-secondary-text">
                  {taskFilter === 'done'
                    ? 'Complete one small task to see it here.'
                    : 'All clear. Add a task below whenever you are ready.'}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredTasks.map((task) => {
                  const isPopping = justCheckedId === task.id;
                  return (
                    <div
                      key={task.id}
                      className={`group flex items-center gap-1 rounded-2xl border transition-all duration-150 ${
                        task.done
                          ? 'bg-surface-sage/70 border-transparent text-on-surface-sage'
                          : 'bg-background/75 border-outline hover:border-outline-strong hover:bg-surface text-on-surface'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleWithBounce(task.id)}
                        aria-pressed={task.done}
                        className="flex-1 min-w-0 min-h-[54px] text-left flex items-center gap-3 px-3.5 py-2.5 cursor-pointer"
                      >
                        <span className={isPopping ? 'check-pop' : ''}>
                          {task.done ? (
                            <CheckCircle2 className="w-5 h-5 text-success shrink-0" aria-hidden="true" />
                          ) : (
                            <Circle className="w-5 h-5 text-secondary-text/70 shrink-0" aria-hidden="true" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span
                            className={`block font-title text-[14.5px] leading-[19px] font-bold truncate ${
                              task.done ? 'line-through opacity-75' : ''
                            }`}
                          >
                            {task.title}
                          </span>
                          <span className="block font-body text-[11.5px] text-secondary-text truncate tabular-nums mt-0.5">
                            {task.durationMinutes}m
                            {task.subject ? ` · ${task.subject}` : ''}
                            {task.deadline && task.isDeadlineExplicit
                              ? ` · Due ${formatShortDate(task.deadline)}`
                              : ''}
                          </span>
                        </div>
                      </button>

                      {!task.done && (
                        <button
                          type="button"
                          onClick={() => onStartFocus({ task })}
                          aria-label={`Focus on ${task.title}`}
                          className="w-8 h-8 rounded-xl flex items-center justify-center text-primary hover:bg-surface-lavender transition-colors shrink-0 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => openTaskEditor(task)}
                        aria-label={`Edit ${task.title}`}
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-secondary-text/70 hover:text-primary hover:bg-surface-lavender/50 shrink-0 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        aria-label={`Remove ${task.title}`}
                        className="w-8 h-8 rounded-xl flex items-center justify-center text-secondary-text/60 hover:text-error mr-1 opacity-75 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="w-full h-11 rounded-2xl bg-surface-lavender/65 text-primary border border-outline flex items-center justify-center gap-1.5 hover:bg-surface-lavender active:scale-[0.985] transition-all cursor-pointer font-label text-[13px] font-bold"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add task</span>
            </button>
          </section>

          {/* Right: Progress Ring + Check-In + Uniform 2x2 Spaces */}
          <div className="w-full md:col-span-5 flex flex-col gap-4">
            {/* Live Progress Ring Card */}
            <div className="rounded-3xl bg-surface border border-outline asaa-card p-4 sm:p-5 flex items-center gap-4">
              <div className="relative w-[68px] h-[68px] flex items-center justify-center shrink-0">
                <svg width={68} height={68} className="-rotate-90" aria-hidden="true">
                  <circle
                    cx={34}
                    cy={34}
                    r={ringR}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={6}
                    className="text-outline"
                  />
                  <circle
                    cx={34}
                    cy={34}
                    r={ringR}
                    fill="none"
                    stroke="#5750A3"
                    strokeWidth={6}
                    strokeLinecap="round"
                    strokeDasharray={ringC}
                    strokeDashoffset={ringOffset}
                    className="transition-all duration-500 ease-out"
                  />
                </svg>
                <span className="absolute font-mono text-[14px] font-bold text-on-surface tabular-nums">
                  {progressPct}%
                </span>
              </div>

              <div className="flex-1 min-w-0 grid grid-cols-2 gap-2.5">
                <div>
                  <span className="block font-headline text-[20px] leading-none font-extrabold text-on-surface tabular-nums">
                    {doneTasksCount}/{totalTasksCount}
                  </span>
                  <span className="block font-body text-[11px] text-secondary-text mt-1">
                    Tasks done
                  </span>
                </div>
                <div>
                  <span className="inline-flex items-center gap-1 font-headline text-[20px] leading-none font-extrabold text-primary tabular-nums">
                    <Flame className="w-4 h-4 text-warning" aria-hidden="true" />
                    {focusMinutesToday}m
                  </span>
                  <span className="block font-body text-[11px] text-secondary-text mt-1">
                    Focused today
                  </span>
                </div>
              </div>
            </div>

            {/* Next Schedule Block */}
            <button
              type="button"
              onClick={() => onNavigate('my-day')}
              className="w-full text-left bg-surface-cream text-on-surface rounded-3xl p-4 border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-surface text-primary flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <span className="block font-body text-[11px] font-bold text-secondary-text">
                    Next block
                  </span>
                  <span className="block font-title text-[14.5px] font-bold text-on-surface truncate">
                    {nextTimeline
                      ? `${formatNextTime(nextTimeline.time)} · ${nextTimeline.title}`
                      : 'Open My day'}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
            </button>

            {/* Morning Check-In Strip */}
            <button
              type="button"
              onClick={onOpenMorningCheckIn}
              className={`w-full text-left rounded-3xl p-4 border asaa-card asaa-interactive flex items-center justify-between gap-3 cursor-pointer ${
                coachStatus.inExamWindow
                  ? 'bg-surface-peach border-outline text-on-surface-peach'
                  : checkedInToday
                    ? 'bg-surface-sage border-outline text-on-surface-sage'
                    : 'bg-surface border-outline text-on-surface'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-2xl bg-surface flex items-center justify-center shrink-0">
                  {coachStatus.inExamWindow ? (
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Award className="w-5 h-5 text-primary" aria-hidden="true" />
                  )}
                </span>
                <div className="min-w-0">
                  <span className="block font-title text-[14px] font-bold truncate">
                    {checkedInToday ? 'Check-in complete' : 'Morning check-in'}
                  </span>
                  <span className="block font-body text-[11.5px] opacity-80 truncate">
                    {coachStatus.nextScholarship && coachStatus.daysToNextScholarship !== null
                      ? `${coachStatus.nextScholarship.label} · ${coachStatus.daysToNextScholarship}d away`
                      : coachStatus.studySplitLabel}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 shrink-0 opacity-75" aria-hidden="true" />
            </button>

            {/* Uniform 2x2 Interactive Space Cards */}
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('study')}
                className="bg-surface-academic text-on-surface-academic rounded-3xl p-4 border border-outline asaa-card asaa-interactive text-left flex flex-col gap-3 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-surface text-primary flex items-center justify-center">
                  <BookOpen className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-title text-[15px] font-bold leading-tight">Study</span>
                  <span className="block font-body text-[11.5px] opacity-75 mt-0.5 tabular-nums">
                    {savedPapersCount > 0 ? `${savedPapersCount} papers` : `${subjects.length} subjects`}
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('projects')}
                className="bg-surface-lavender text-on-surface-lavender rounded-3xl p-4 border border-outline asaa-card asaa-interactive text-left flex flex-col gap-3 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-surface text-primary flex items-center justify-center">
                  <FolderKanban className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-title text-[15px] font-bold leading-tight">Projects</span>
                  <span className="block font-body text-[11.5px] opacity-75 mt-0.5 tabular-nums">
                    {projects.length} active
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('explore')}
                className="bg-surface-sage text-on-surface-sage rounded-3xl p-4 border border-outline asaa-card asaa-interactive text-left flex flex-col gap-3 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-surface text-success flex items-center justify-center">
                  <Compass className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-title text-[15px] font-bold leading-tight">Explore</span>
                  <span className="block font-body text-[11.5px] opacity-75 mt-0.5">
                    Profile &amp; Drive
                  </span>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('wellness')}
                className="bg-surface-peach text-on-surface-peach rounded-3xl p-4 border border-outline asaa-card asaa-interactive text-left flex flex-col gap-3 cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-surface text-warning flex items-center justify-center">
                  <Leaf className="w-4 h-4" aria-hidden="true" />
                </span>
                <div>
                  <span className="block font-title text-[15px] font-bold leading-tight">Reset</span>
                  <span className="block font-body text-[11.5px] opacity-75 mt-0.5">
                    Calm &amp; rest
                  </span>
                </div>
              </button>
            </div>
          </div>
        </div>
      </main>

      <BottomSheet
        open={Boolean(editingTask)}
        onClose={() => setEditingTask(null)}
        title="Edit task"
        maxWidthClass="max-w-lg"
      >
        <div className="flex flex-col gap-gutter-md">
          <div>
            <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
              Task title
            </label>
            <input
              type="text"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              className="w-full rounded-xl border border-outline bg-background px-3 py-2.5 font-body text-[14px] text-on-surface"
            />
          </div>

          <div className="grid grid-cols-2 gap-gutter-sm">
            <div>
              <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
                Subject / area
              </label>
              <input
                type="text"
                value={editSubject}
                onChange={(e) => setEditSubject(e.target.value)}
                placeholder="Physics, Personal, etc."
                className="w-full rounded-xl border border-outline bg-background px-3 py-2.5 font-body text-[13px] text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
                Duration (min)
              </label>
              <input
                type="number"
                min={5}
                max={240}
                value={editDuration}
                onChange={(e) => setEditDuration(e.target.value)}
                className="w-full rounded-xl border border-outline bg-background px-3 py-2.5 font-mono text-[13px] text-on-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-gutter-sm">
            <div>
              <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
                Priority
              </label>
              <SelectDropdown
                size="sm"
                ariaLabel="Priority"
                value={editPriority}
                onChange={(v) => setEditPriority(v as PriorityLevel)}
                options={[
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />
            </div>
            <div>
              <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
                Work date
              </label>
              <input
                type="date"
                value={editWorkingDate}
                onChange={(e) => setEditWorkingDate(e.target.value)}
                className="w-full rounded-xl border border-outline bg-background px-2.5 py-2 font-mono text-[12px] text-on-surface"
              />
            </div>
            <div>
              <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
                Deadline
              </label>
              <div className="flex items-center gap-1">
                <input
                  type="date"
                  value={editDeadline}
                  onChange={(e) => setEditDeadline(e.target.value)}
                  className="w-full min-w-0 rounded-xl border border-outline bg-background px-2 py-2 font-mono text-[12px] text-on-surface"
                />
                {editDeadline && (
                  <button
                    type="button"
                    onClick={() => setEditDeadline('')}
                    className="text-[11px] font-label font-bold text-secondary-text hover:text-error px-1"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block font-label text-[11px] font-bold text-secondary-text mb-1">
              Objective / notes
            </label>
            <textarea
              rows={2}
              value={editObjective}
              onChange={(e) => setEditObjective(e.target.value)}
              placeholder="Optional note or exact goal..."
              className="w-full rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px] text-on-surface"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEditingTask(null)}
              className="px-4 py-2.5 rounded-2xl bg-surface border border-outline font-label text-[13px] font-bold text-secondary-text cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveEditedTask}
              disabled={!editTitle.trim()}
              className="px-5 py-2.5 rounded-2xl bg-primary text-on-primary clay-btn font-label text-[13px] font-bold disabled:opacity-40 cursor-pointer"
            >
              Save changes
            </button>
          </div>
        </div>
      </BottomSheet>
    </div>
  );
}
