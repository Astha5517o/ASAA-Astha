import { useState } from 'react';
import {
  ArrowLeft,
  CalendarSync,
  Sunrise,
  FlaskConical,
  Coffee,
  Atom,
  Bot,
  Footprints,
  BookOpen,
  Utensils,
  Users,
  Film,
  CheckCircle2,
  Circle,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  Pencil,
  Bell,
  BellOff,
} from 'lucide-react';
import {
  areAlertsEnabled,
  getNotificationPermission,
  requestNotificationPermission,
  setAlertsEnabled,
  unlockAlertAudio,
} from '../services/notificationService';
import { PageHeader } from '../components/PageHeader';
import {
  DayType,
  PlanningMode,
  PriorityLevel,
  ScreenId,
  TimelineBlock,
  TimelineCategory,
} from '../types';
import { getTodayDayIndex } from '../data/initialState';
import { BottomSheet } from '../components/BottomSheet';
import { SelectDropdown } from '../components/SelectDropdown';

interface MyDayScreenProps {
  timeline: TimelineBlock[];
  planningMode: PlanningMode;
  dayType: DayType;
  schoolTimings: string;
  wakeTime: string;
  sleepTime: string;
  onSetPlanningMode: (mode: PlanningMode) => void;
  onSetDayType: (dayType: DayType) => void;
  onGenerateSmartDay: (dayOfWeek: number, dayType: DayType) => void;
  onGenerateWeeklyExamPlan?: () => void;
  onToggleBlock: (blockId: string) => void;
  onRescheduleMissed: (blockId: string) => { movedToDay: number; newTime: string };
  onShiftRemaining: (minutes: number, dayOfWeek: number) => void;
  onSwitchOffline: (dayOfWeek: number) => void;
  onMoveNonUrgentTomorrow: (dayOfWeek: number) => void;
  onRestoreTomorrow: () => void;
  onAddBlock: (block: Omit<TimelineBlock, 'id' | 'done'>) => void;
  onUpdateBlock: (block: TimelineBlock) => void;
  onDeleteBlock: (blockId: string) => void;
  onStartFocusFromBlock: (block: TimelineBlock) => void;
  onNavigate: (screen: ScreenId) => void;
}

const DAY_TYPES: { id: DayType; label: string }[] = [
  { id: 'school', label: 'School day' },
  { id: 'holiday', label: 'Holiday' },
  { id: 'exam', label: 'Exam prep' },
  { id: 'weekend', label: 'Weekend' },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const PLANNING_MODES: { id: PlanningMode; label: string }[] = [
  { id: 'normal', label: 'Normal day' },
  { id: 'low-energy', label: 'Low energy' },
  { id: 'busy-noisy', label: 'Busy / noisy' },
];

const CATEGORY_META: Record<
  TimelineCategory,
  {
    icon: typeof Sunrise;
    badgeClass: string;
    rowClass: string;
    timeClass: string;
  }
> = {
  morning: {
    icon: Sunrise,
    badgeClass: 'bg-surface text-success',
    rowClass: 'bg-surface border border-outline clay-card',
    timeClass: 'text-secondary-text',
  },
  science: {
    icon: FlaskConical,
    badgeClass: 'bg-surface-academic text-on-surface-academic',
    rowClass: 'bg-surface border border-outline-strong clay-card',
    timeClass: 'text-primary',
  },
  break: {
    icon: Coffee,
    badgeClass: 'bg-surface text-on-surface-peach',
    rowClass: 'bg-surface-peach text-on-surface-peach border border-outline',
    timeClass: 'text-on-surface-peach',
  },
  meal: {
    icon: Utensils,
    badgeClass: 'bg-surface text-warning',
    rowClass: 'bg-surface-cream border border-outline',
    timeClass: 'text-secondary-text',
  },
  family: {
    icon: Users,
    badgeClass: 'bg-surface text-primary',
    rowClass: 'bg-surface-lavender/60 border border-outline',
    timeClass: 'text-secondary-text',
  },
  leisure: {
    icon: Film,
    badgeClass: 'bg-surface text-primary',
    rowClass: 'bg-surface-cream border border-outline',
    timeClass: 'text-secondary-text',
  },
  chemistry: {
    icon: Atom,
    badgeClass: 'bg-surface-academic text-on-surface-academic',
    rowClass: 'bg-surface border border-outline clay-card',
    timeClass: 'text-secondary-text',
  },
  robotics: {
    icon: Bot,
    badgeClass: 'bg-surface-lavender text-primary',
    rowClass: 'bg-surface border border-outline clay-card',
    timeClass: 'text-secondary-text',
  },
  walk: {
    icon: Footprints,
    badgeClass: 'bg-surface text-secondary-text',
    rowClass: 'bg-surface-cream border border-outline',
    timeClass: 'text-secondary-text',
  },
  study: {
    icon: BookOpen,
    badgeClass: 'bg-surface-lavender text-primary',
    rowClass: 'bg-surface border border-outline clay-card',
    timeClass: 'text-secondary-text',
  },
  custom: {
    icon: BookOpen,
    badgeClass: 'bg-surface-academic text-on-surface-academic',
    rowClass: 'bg-surface border border-outline clay-card',
    timeClass: 'text-secondary-text',
  },
};

export function MyDayScreen({
  timeline,
  planningMode,
  dayType,
  schoolTimings,
  wakeTime: _wakeTime,
  sleepTime: _sleepTime,
  onSetPlanningMode,
  onSetDayType,
  onGenerateSmartDay,
  onGenerateWeeklyExamPlan,
  onToggleBlock,
  onRescheduleMissed,
  onShiftRemaining,
  onSwitchOffline,
  onMoveNonUrgentTomorrow,
  onRestoreTomorrow,
  onAddBlock,
  onUpdateBlock,
  onDeleteBlock,
  onStartFocusFromBlock,
  onNavigate,
}: MyDayScreenProps) {
  const todayIdx = getTodayDayIndex();
  const [viewMode, setViewMode] = useState<'daily' | 'weekly'>('daily');
  const [selectedDay, setSelectedDay] = useState<number>(todayIdx);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingBlock, setEditingBlock] = useState<TimelineBlock | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [formTime, setFormTime] = useState('17:15');
  const [formTitle, setFormTitle] = useState('');
  const [formCategory, setFormCategory] = useState<TimelineCategory>('study');
  const [formPriority, setFormPriority] = useState<PriorityLevel>('medium');
  const [formDuration, setFormDuration] = useState(30);
  const [formDeadline, setFormDeadline] = useState('');

  const dayBlocks = timeline
    .filter((b) => !b.movedToTomorrow && b.dayOfWeek === selectedDay)
    .sort((a, b) => a.time.localeCompare(b.time));
  const tomorrowBlocks = timeline.filter((b) => b.movedToTomorrow);

  const openAdd = (day = selectedDay) => {
    setEditingBlock(null);
    setSelectedDay(day);
    setFormTime('17:15');
    setFormTitle('');
    setFormCategory('study');
    setFormPriority('medium');
    setFormDuration(30);
    setFormDeadline('');
    setEditorOpen(true);
  };

  const openEdit = (block: TimelineBlock) => {
    setEditingBlock(block);
    setFormTime(block.time);
    setFormTitle(block.title);
    setFormCategory(block.category);
    setFormPriority(block.priority);
    setFormDuration(block.durationMinutes);
    setFormDeadline(block.deadline || '');
    setEditorOpen(true);
  };

  const handleSaveBlock = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = formTitle.trim();
    if (!trimmed) return;
    if (editingBlock) {
      onUpdateBlock({
        ...editingBlock,
        time: formTime,
        title: trimmed,
        category: formCategory,
        priority: formPriority,
        durationMinutes: Math.max(5, Math.min(240, formDuration)),
        deadline: formDeadline.trim() || undefined,
        urgent: formPriority === 'high' || formCategory === 'meal' || formCategory === 'break' || formCategory === 'family',
      });
    } else {
      onAddBlock({
        time: formTime,
        dayOfWeek: selectedDay,
        title: trimmed,
        category: formCategory,
        priority: formPriority,
        durationMinutes: Math.max(5, Math.min(240, formDuration)),
        deadline: formDeadline.trim() || undefined,
        urgent: formPriority === 'high',
      });
    }
    setEditorOpen(false);
  };

  const handleMissedSuggest = (block: TimelineBlock) => {
    const result = onRescheduleMissed(block.id);
    if (result.movedToDay === block.dayOfWeek) {
      setFeedback(`Moved "${block.title}" to an open slot at ${result.newTime} today — no duplicates created.`);
    } else {
      setFeedback(`Today is full — moved "${block.title}" calmly to ${DAYS[result.movedToDay]} at ${result.newTime} with zero duplicates.`);
    }
  };

  const [alertsOn, setAlertsOn] = useState<boolean>(() => areAlertsEnabled());
  const [notifPerm, setNotifPerm] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission()
  );

  const handleToggleAlerts = async () => {
    unlockAlertAudio();
    if (!alertsOn) {
      setAlertsOn(true);
      setAlertsEnabled(true);
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
      setFeedback(
        perm === 'granted'
          ? 'Schedule alerts & timer notifications enabled (5 min before & start time).'
          : 'Sound & in-app alerts ON (allow notifications in browser settings for lock-screen alerts).'
      );
    } else if (notifPerm === 'default') {
      const perm = await requestNotificationPermission();
      setNotifPerm(perm);
      setFeedback(
        perm === 'granted'
          ? 'Phone/browser notifications enabled for schedule alerts!'
          : 'Notifications blocked in browser — in-app sound alerts stay ON.'
      );
    } else {
      setAlertsOn(false);
      setAlertsEnabled(false);
      setFeedback('Schedule alerts muted.');
    }
  };

  return (
    <div className="flex flex-col">
      <PageHeader
        title="My day"
        subtitle={viewMode === 'daily' ? `${DAYS[selectedDay]} · ${dayType} schedule` : 'Weekly plan'}
        leading={
          <button
            type="button"
            onClick={() => onNavigate('home')}
            aria-label="Back to Home"
            className="w-10 h-10 rounded-full bg-surface border border-outline asaa-card asaa-interactive flex items-center justify-center text-on-surface shrink-0"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
        }
        actions={
          <>
            <button
              type="button"
              onClick={handleToggleAlerts}
              title={
                alertsOn
                  ? notifPerm === 'granted'
                    ? 'Schedule alerts & notifications ON'
                    : 'Tap to enable browser/phone alerts'
                  : 'Schedule alerts muted'
              }
              aria-label={alertsOn ? 'Toggle schedule alerts' : 'Enable schedule alerts'}
              className={`w-10 h-10 rounded-full border asaa-card asaa-interactive flex items-center justify-center shrink-0 ${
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
              onClick={() => openAdd(selectedDay)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-full bg-surface text-on-surface border border-outline asaa-card asaa-interactive font-label text-[12px] font-bold"
            >
              <Plus className="w-4 h-4 text-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Add block</span>
            </button>
            <button
              type="button"
              onClick={() => setRescheduleOpen(true)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-primary text-on-primary clay-btn font-label text-[12px] font-bold whitespace-nowrap"
            >
              <CalendarSync className="w-4 h-4" aria-hidden="true" />
              <span>Reschedule</span>
            </button>
          </>
        }
      />

      <main className="px-5 md:px-10 flex flex-col gap-4 md:gap-5">
        {/* Daily / Weekly Switch & Three Planning Modes */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm">
          <div className="inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-outline self-start">
            <button
              type="button"
              onClick={() => setViewMode('daily')}
              className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold transition-colors ${
                viewMode === 'daily'
                  ? 'bg-primary text-on-primary'
                  : 'text-secondary-text hover:text-on-surface'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setViewMode('weekly')}
              className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold transition-colors ${
                viewMode === 'weekly'
                  ? 'bg-primary text-on-primary'
                  : 'text-secondary-text hover:text-on-surface'
              }`}
            >
              Weekly
            </button>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {PLANNING_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onSetPlanningMode(m.id);
                  if (m.id === 'low-energy') {
                    setFeedback('Low-energy mode active — recommendations now prefer shorter, gentler blocks.');
                  } else if (m.id === 'busy-noisy') {
                    setFeedback('Busy/noisy home mode active — prioritize reading & offline tasks.');
                  } else {
                    setFeedback('Normal day mode active.');
                  }
                }}
                className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold border whitespace-nowrap shrink-0 transition-colors ${
                  planningMode === m.id
                    ? 'bg-surface-peach text-on-surface-peach border-outline-strong'
                    : 'bg-surface text-secondary-text border-outline hover:border-outline-strong'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Day Type & One-Tap Smart Timetable Generator */}
        <div className="bg-surface-cream rounded-3xl p-4 md:p-5 border border-outline asaa-card flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {DAY_TYPES.map((dt) => (
              <button
                key={dt.id}
                type="button"
                onClick={() => onSetDayType(dt.id)}
                className={`px-2.5 py-1 rounded-full font-label text-[11px] font-bold border transition-colors ${
                  dayType === dt.id
                    ? 'bg-surface-lavender text-primary border-outline-strong'
                    : 'bg-surface text-secondary-text border-outline'
                }`}
              >
                {dt.label}
              </button>
            ))}
            {dayType === 'school' && (
              <span className="font-mono text-[11px] text-secondary-text ml-1">
                School {schoolTimings}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              if (viewMode === 'weekly' && onGenerateWeeklyExamPlan) {
                onGenerateWeeklyExamPlan();
                setFeedback(
                  'Built a 7-day weekly timetable aligned to your exam dates, syllabus chapters, and uploaded test PDFs.'
                );
              } else {
                onGenerateSmartDay(selectedDay, dayType);
                setFeedback(
                  `Built a balanced ${dayType} timetable for ${DAYS[selectedDay]} keeping your exact subject durations, breaks & leisure.`
                );
              }
            }}
            className="min-h-[40px] px-gutter-md py-1.5 rounded-full bg-primary text-on-primary font-label text-[12px] font-bold clay-btn whitespace-nowrap"
          >
            {viewMode === 'weekly' && onGenerateWeeklyExamPlan
              ? 'Build 7-day exam plan'
              : `Build ${DAYS[selectedDay]} timetable`}
          </button>
        </div>

        {/* Day Selector Strip */}
        {viewMode === 'daily' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {DAYS.map((label, idx) => (
              <button
                key={label}
                type="button"
                onClick={() => setSelectedDay(idx)}
                className={`min-w-[46px] py-1.5 px-2.5 rounded-full font-label text-[12px] font-bold transition-colors shrink-0 ${
                  selectedDay === idx
                    ? 'bg-surface-lavender text-primary border border-outline-strong'
                    : 'bg-surface text-secondary-text border border-outline'
                }`}
              >
                {idx === todayIdx ? 'Today' : label}
              </button>
            ))}
          </div>
        )}

        {feedback && (
          <div className="bg-surface-sage text-on-surface-sage rounded-2xl px-gutter-lg py-gutter-md border border-outline flex items-center justify-between gap-gutter-md fade-enter">
            <span className="font-body text-[13px] font-bold">{feedback}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="font-label text-[12px] font-bold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Daily View */}
        {viewMode === 'daily' ? (
          <div className="flex flex-col gap-gutter-md">
            {dayBlocks.length === 0 ? (
              <div className="bg-surface rounded-2xl p-gutter-xl border border-outline text-center flex flex-col items-center gap-gutter-sm">
                <p className="font-body text-[14px] text-secondary-text">
                  No blocks planned for {DAYS[selectedDay]}. Keep it spacious or add one small block.
                </p>
                <button
                  type="button"
                  onClick={() => openAdd(selectedDay)}
                  className="px-gutter-lg py-gutter-sm rounded-full bg-surface-lavender text-primary font-label text-[13px] font-bold"
                >
                  Add block
                </button>
              </div>
            ) : (
              dayBlocks.map((block) => {
                const meta = CATEGORY_META[block.category] ?? CATEGORY_META.custom;
                const Icon = meta.icon;
                return (
                  <div
                    key={block.id}
                    className={`group flex items-center gap-gutter-md rounded-2xl p-gutter-md md:px-gutter-lg transition-colors ${
                      block.done
                        ? 'bg-surface-sage text-on-surface-sage border border-outline'
                        : meta.rowClass
                    }`}
                  >
                    <span
                      className={`font-mono text-[14px] font-medium w-14 shrink-0 tabular-nums ${
                        block.done ? 'text-on-surface-sage' : meta.timeClass
                      }`}
                    >
                      {block.time}
                    </span>

                    <span
                      className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                        block.done ? 'bg-surface text-success' : meta.badgeClass
                      }`}
                    >
                      <Icon className="w-4 h-4" aria-hidden="true" />
                    </span>

                    <button
                      type="button"
                      onClick={() => openEdit(block)}
                      className="flex-1 min-w-0 text-left"
                    >
                      <span
                        className={`block font-title text-[16px] leading-[22px] font-bold truncate ${
                          block.done ? 'line-through' : ''
                        }`}
                      >
                        {block.title}
                      </span>
                      <span className="block font-body text-[12px] text-secondary-text tabular-nums">
                        {block.durationMinutes}m · {block.priority}
                        {block.deadline ? ` · Due ${block.deadline}` : ''}
                      </span>
                    </button>

                    {!block.done && !['break', 'meal', 'family'].includes(block.category) && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleMissedSuggest(block)}
                          title="Missed? Suggest open slot"
                          className="hidden sm:inline-flex px-2.5 py-1 rounded-full bg-background text-secondary-text hover:text-primary border border-outline font-label text-[11px] font-bold shrink-0"
                        >
                          Missed?
                        </button>
                        <button
                          type="button"
                          onClick={() => onStartFocusFromBlock(block)}
                          aria-label={`Start focus for ${block.title}`}
                          className="hidden md:flex w-9 h-9 rounded-full items-center justify-center text-primary hover:bg-surface-lavender transition-colors shrink-0"
                        >
                          <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      onClick={() => openEdit(block)}
                      aria-label={`Edit ${block.title}`}
                      className="hidden md:flex w-8 h-8 rounded-full items-center justify-center text-secondary-text/70 hover:text-primary opacity-0 group-hover:opacity-100 focus:opacity-100 shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onToggleBlock(block.id)}
                      aria-label={`Toggle ${block.title}`}
                      aria-pressed={block.done}
                      className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                        block.done ? 'text-success' : 'text-secondary-text hover:text-primary'
                      }`}
                    >
                      {block.done ? (
                        <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                      ) : (
                        <Circle className="w-5 h-5" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          /* Weekly Calendar Grid */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            {DAYS.map((label, idx) => {
              const items = timeline
                .filter((b) => !b.movedToTomorrow && b.dayOfWeek === idx)
                .sort((a, b) => a.time.localeCompare(b.time));
              return (
                <div
                  key={label}
                  className={`rounded-2xl p-gutter-md border flex flex-col gap-gutter-xs ${
                    idx === todayIdx
                      ? 'bg-surface-lavender/50 border-outline-strong'
                      : 'bg-surface border-outline'
                  }`}
                >
                  <div className="flex items-center justify-between pb-1">
                    <span className="font-title text-[14px] font-bold text-on-surface">
                      {idx === todayIdx ? `${label} · Today` : label}
                    </span>
                    <button
                      type="button"
                      onClick={() => openAdd(idx)}
                      aria-label={`Add block on ${label}`}
                      className="w-7 h-7 rounded-full bg-background flex items-center justify-center text-primary hover:bg-surface-lavender"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  {items.length === 0 ? (
                    <p className="font-body text-[12px] text-secondary-text/70 py-2">
                      Open day
                    </p>
                  ) : (
                    items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => openEdit(item)}
                        className={`w-full text-left p-2 rounded-xl border text-[12px] flex flex-col ${
                          item.done
                            ? 'bg-surface-sage text-on-surface-sage border-outline line-through'
                            : 'bg-background text-on-surface border-outline'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-primary tabular-nums">
                          {item.time} · {item.durationMinutes}m
                        </span>
                        <span className="font-bold truncate">{item.title}</span>
                      </button>
                    ))
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Moved to tomorrow */}
        {tomorrowBlocks.length > 0 && (
          <section className="mt-gutter-sm bg-surface-cream rounded-2xl p-gutter-lg border border-outline flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Moved to tomorrow ({tomorrowBlocks.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  onRestoreTomorrow();
                  setFeedback('Moved tasks back to today.');
                }}
                className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-primary hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Restore</span>
              </button>
            </div>
            {tomorrowBlocks.map((block) => (
              <div
                key={block.id}
                className="flex items-center gap-gutter-md text-secondary-text text-[14px] font-body"
              >
                <span className="font-mono text-[13px] tabular-nums w-14">{block.time}</span>
                <span className="truncate">{block.title}</span>
              </div>
            ))}
          </section>
        )}
      </main>

      {/* Reschedule Bottom Sheet */}
      <BottomSheet
        open={rescheduleOpen}
        onClose={() => setRescheduleOpen(false)}
        title="Reschedule day"
        maxWidthClass="max-w-md"
      >
        <div className="grid grid-cols-1 gap-gutter-sm">
          <button
            type="button"
            onClick={() => {
              onShiftRemaining(30, selectedDay);
              setRescheduleOpen(false);
              setFeedback(`Shifted ${DAYS[selectedDay]}'s remaining study & project blocks +30 min (meals & family time preserved).`);
            }}
            className="w-full min-h-[52px] py-gutter-md px-gutter-lg rounded-xl bg-surface-lavender text-on-surface-lavender font-label text-[14px] font-bold text-left hover:opacity-90 transition-opacity"
          >
            Shift remaining tasks +30 min
          </button>
          <button
            type="button"
            onClick={() => {
              onSwitchOffline(selectedDay);
              setRescheduleOpen(false);
              setFeedback(`Adapted ${DAYS[selectedDay]}'s remaining blocks for offline / noisy-home study.`);
            }}
            className="w-full min-h-[52px] py-gutter-md px-gutter-lg rounded-xl bg-surface-peach text-on-surface-peach font-label text-[14px] font-bold text-left hover:opacity-90 transition-opacity"
          >
            Switch to offline / noisy-home tasks
          </button>
          <button
            type="button"
            onClick={() => {
              onMoveNonUrgentTomorrow(selectedDay);
              setRescheduleOpen(false);
              setFeedback(`Moved ${DAYS[selectedDay]}'s non-urgent tasks to tomorrow. Breathe easy.`);
            }}
            className="w-full min-h-[52px] py-gutter-md px-gutter-lg rounded-xl bg-surface-cream text-on-surface border border-outline font-label text-[14px] font-bold text-left hover:bg-surface-lavender transition-colors"
          >
            Move non-urgent tasks to tomorrow
          </button>
        </div>
      </BottomSheet>

      {/* Create / Edit Block Sheet */}
      <BottomSheet
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingBlock ? 'Edit time block' : 'Add time block'}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveBlock} className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">Time</span>
              <input
                type="time"
                value={formTime}
                onChange={(e) => setFormTime(e.target.value)}
                className="w-full rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-mono text-[14px] text-on-surface tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">Duration (min)</span>
              <input
                type="number"
                min={5}
                max={240}
                value={formDuration}
                onChange={(e) => setFormDuration(Number(e.target.value) || 30)}
                className="w-full rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-mono text-[14px] text-on-surface tabular-nums"
              />
            </label>
          </div>

          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">Activity</span>
            <input
              type="text"
              value={formTitle}
              onChange={(e) => setFormTitle(e.target.value)}
              placeholder="e.g., Maths revision"
              className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[14px] text-on-surface"
              autoFocus
            />
          </label>

          <div className="grid grid-cols-3 gap-gutter-sm">
            <div className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">Category</span>
              <SelectDropdown
                size="sm"
                ariaLabel="Category"
                value={formCategory}
                onChange={(v) => setFormCategory(v as TimelineCategory)}
                options={[
                  { value: 'study', label: 'Study' },
                  { value: 'science', label: 'Physics' },
                  { value: 'chemistry', label: 'Chemistry' },
                  { value: 'robotics', label: 'Project' },
                  { value: 'break', label: 'Break' },
                  { value: 'meal', label: 'Meal' },
                  { value: 'family', label: 'Family' },
                  { value: 'walk', label: 'Walk' },
                  { value: 'leisure', label: 'Leisure' },
                ]}
              />
            </div>
            <div className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">Priority</span>
              <SelectDropdown
                size="sm"
                ariaLabel="Priority"
                value={formPriority}
                onChange={(v) => setFormPriority(v as PriorityLevel)}
                options={[
                  { value: 'high', label: 'High' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'low', label: 'Low' },
                ]}
              />
            </div>
            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">Deadline</span>
              <input
                type="text"
                value={formDeadline}
                onChange={(e) => setFormDeadline(e.target.value)}
                placeholder="Optional"
                className="rounded-xl border border-outline bg-background px-gutter-sm py-gutter-sm font-body text-[12px] text-on-surface"
              />
            </label>
          </div>

          <div className="flex items-center gap-gutter-sm">
            {editingBlock && (
              <button
                type="button"
                onClick={() => {
                  onDeleteBlock(editingBlock.id);
                  setEditorOpen(false);
                }}
                className="w-12 h-12 rounded-full bg-surface-peach text-error flex items-center justify-center shrink-0"
                aria-label="Delete block"
              >
                <Trash2 className="w-5 h-5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              disabled={!formTitle.trim()}
              className="flex-1 min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn disabled:opacity-50"
            >
              {editingBlock ? 'Save changes' : 'Add to schedule'}
            </button>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
