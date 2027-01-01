import { useMemo, useState } from 'react';
import { Calendar, Clock, Sparkles, SlidersHorizontal, AlertCircle } from 'lucide-react';
import { PriorityLevel, PriorityTask, UserPreferences } from '../types';
import {
  buildTasksFromPreview,
  formatShortDate,
  ParsedTaskPreview,
  parseNaturalTask,
} from '../services/taskParser';
import { BottomSheet } from './BottomSheet';
import { SelectDropdown } from './SelectDropdown';

interface QuickAddTaskSheetProps {
  open: boolean;
  onClose: () => void;
  preferences: UserPreferences;
  subjectNames?: string[];
  projectNames?: string[];
  existingTodayTimes: string[];
  onSaveTasks: (newTasks: PriorityTask[]) => void;
}

const DURATION_CHIPS = [25, 40, 50, 60, 75, 90];

const OWNER_SUBJECT_CHOICES = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Computer Science',
  'Artificial Intelligence',
  'English',
  'Farmer Buddy',
  'Robotics',
  'QUANTARA',
  'Scholarships',
  'Personal',
];

const OWNER_QUICK_EXAMPLES = [
  'Revise Physics tomorrow for 50 minutes',
  'Complete Chemistry notes by Friday',
  'Work on robot CAD for 75 minutes',
  'Practise Maths for 1 hour',
];

const GENERAL_QUICK_EXAMPLES = [
  'Revise chapter notes tomorrow for 45 minutes',
  'Finish assignment by Friday',
  'Practice mock questions for 1 hour',
  'Review weak topics for 30 minutes',
];

export function QuickAddTaskSheet({
  open,
  onClose,
  preferences,
  subjectNames = [],
  projectNames = [],
  existingTodayTimes,
  onSaveTasks,
}: QuickAddTaskSheetProps) {
  const isOwner = preferences.workspaceMode === 'owner';
  const subjectChoices = useMemo(() => {
    if (isOwner) return OWNER_SUBJECT_CHOICES;
    const dynamic = [
      ...subjectNames,
      ...(preferences.selectedSubjects ?? []),
      ...projectNames,
      ...(preferences.scholarshipTargets ? ['Scholarships'] : []),
      'Study',
      'Personal',
    ];
    return Array.from(new Set(dynamic.filter(Boolean)));
  }, [isOwner, subjectNames, projectNames, preferences.selectedSubjects, preferences.scholarshipTargets]);
  const quickExamples = isOwner ? OWNER_QUICK_EXAMPLES : GENERAL_QUICK_EXAMPLES;
  const [rawInput, setRawInput] = useState('');
  const [showEditor, setShowEditor] = useState(false);

  // User overrides when editing the parsed preview
  const [overrideTitle, setOverrideTitle] = useState<string | null>(null);
  const [overrideSubject, setOverrideSubject] = useState<string | null>(null);
  const [overrideDuration, setOverrideDuration] = useState<number | null>(null);
  const [overrideWorkingDate, setOverrideWorkingDate] = useState<string | null>(null);
  const [overrideDeadline, setOverrideDeadline] = useState<string | null>(null);
  const [overridePriority, setOverridePriority] = useState<PriorityLevel | null>(null);
  const [customDurInput, setCustomDurInput] = useState('');

  const parsed = useMemo(() => {
    if (!rawInput.trim()) return null;
    return parseNaturalTask(rawInput, preferences, existingTodayTimes);
  }, [rawInput, preferences, existingTodayTimes]);

  const effective: ParsedTaskPreview | null = useMemo(() => {
    if (!parsed) return null;
    const dur = overrideDuration ?? parsed.durationMinutes;
    const deadlineVal =
      overrideDeadline !== null ? overrideDeadline.trim() || undefined : parsed.deadline;
    return {
      ...parsed,
      title: overrideTitle !== null ? overrideTitle : parsed.title,
      subject: overrideSubject ?? parsed.subject,
      durationMinutes: dur,
      workingDate: overrideWorkingDate ?? parsed.workingDate,
      deadline: deadlineVal,
      isDeadlineExplicit: overrideDeadline !== null ? Boolean(deadlineVal) : parsed.isDeadlineExplicit,
      priority: overridePriority ?? parsed.priority,
      splitNeeded: dur > 90,
    };
  }, [
    parsed,
    overrideTitle,
    overrideSubject,
    overrideDuration,
    overrideWorkingDate,
    overrideDeadline,
    overridePriority,
  ]);

  const resetAll = () => {
    setRawInput('');
    setShowEditor(false);
    setOverrideTitle(null);
    setOverrideSubject(null);
    setOverrideDuration(null);
    setOverrideWorkingDate(null);
    setOverrideDeadline(null);
    setOverridePriority(null);
    setCustomDurInput('');
  };

  const handleClose = () => {
    resetAll();
    onClose();
  };

  const handleInputChange = (val: string) => {
    setRawInput(val);
    setOverrideTitle(null);
    setOverrideSubject(null);
    setOverrideDuration(null);
    setOverrideWorkingDate(null);
    setOverrideDeadline(null);
    setOverridePriority(null);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effective || !effective.title.trim()) return;
    const tasks = buildTasksFromPreview({
      ...effective,
      title: effective.title.trim(),
    });
    onSaveTasks(tasks);
    handleClose();
  };

  const priorityBadgeClass = (p: PriorityLevel) =>
    p === 'high'
      ? 'bg-surface-peach text-on-surface-peach border-outline-strong'
      : p === 'medium'
        ? 'bg-surface-lavender text-primary border-outline-strong'
        : 'bg-surface-sage text-on-surface-sage border-outline';

  return (
    <BottomSheet open={open} onClose={handleClose} title="Quick Add" maxWidthClass="max-w-lg">
      <form onSubmit={handleSave} className="flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <input
            type="text"
            value={rawInput}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="e.g., Revise Physics tomorrow for 50 minutes"
            className="w-full rounded-2xl border border-outline-strong bg-background px-gutter-lg py-gutter-md font-body text-[15px] text-on-surface focus:border-primary"
            autoFocus
          />
          {!rawInput.trim() && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {quickExamples.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  onClick={() => handleInputChange(ex)}
                  className="px-2.5 py-1 rounded-full bg-surface-cream border border-outline font-body text-[11px] text-secondary-text hover:border-outline-strong hover:text-primary transition-colors text-left"
                >
                  {ex}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Live Parsed Preview */}
        {effective && (
          <div className="bg-surface-cream rounded-2xl p-gutter-md border border-outline flex flex-col gap-gutter-sm fade-enter">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 font-label text-[11px] font-bold text-primary">
                  <Sparkles className="w-3 h-3" aria-hidden="true" />
                  Detected task
                </span>
                <p className="font-title text-[16px] font-bold text-on-surface mt-0.5 break-words">
                  {effective.title}
                </p>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold border capitalize shrink-0 ${priorityBadgeClass(
                  effective.priority
                )}`}
              >
                {effective.priority}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[12px] font-body text-secondary-text">
              <span className="px-2.5 py-0.5 rounded-full bg-surface border border-outline font-label font-bold text-on-surface">
                {effective.subject}
              </span>
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Clock className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                {effective.durationMinutes} min · {effective.suggestedTime}
              </span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                Work: {formatShortDate(effective.workingDate)}
              </span>
              {effective.deadline && (
                <span className="px-2 py-0.5 rounded-full bg-surface-peach text-on-surface-peach font-label font-bold text-[11px]">
                  Due {formatShortDate(effective.deadline)}
                </span>
              )}
              {!effective.deadline && (
                <span className="text-[11px] text-secondary-text/80">
                  No explicit deadline set
                </span>
              )}
            </div>

            {effective.splitNeeded && (
              <div className="bg-surface-lavender text-primary rounded-xl px-3 py-2 flex items-center gap-2 text-[12px] font-body">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  Split automatically into {Math.ceil(effective.durationMinutes / 60)} calm sessions
                  totalling {effective.durationMinutes} min.
                </span>
              </div>
            )}

            <div className="flex items-center justify-between pt-0.5">
              <span className="font-body text-[11px] text-secondary-text">
                {effective.priorityReason}
              </span>
              <button
                type="button"
                onClick={() => setShowEditor((s) => !s)}
                className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-primary hover:underline"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{showEditor ? 'Hide editor' : 'Edit details'}</span>
              </button>
            </div>

            {/* Optional Calendar & Duration Editor */}
            {showEditor && (
              <div className="pt-gutter-sm border-t border-outline flex flex-col gap-gutter-sm">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Title
                  </span>
                  <input
                    type="text"
                    value={effective.title}
                    onChange={(e) => setOverrideTitle(e.target.value)}
                    className="rounded-xl border border-outline bg-surface px-3 py-2 font-body text-[13px] text-on-surface"
                  />
                </label>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Suggested working date
                    </span>
                    <input
                      type="date"
                      value={effective.workingDate}
                      onChange={(e) => setOverrideWorkingDate(e.target.value)}
                      className="rounded-xl border border-outline bg-surface px-3 py-1.5 font-mono text-[12px] text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Explicit deadline (optional)
                    </span>
                    <input
                      type="date"
                      value={effective.deadline || ''}
                      onChange={(e) => setOverrideDeadline(e.target.value)}
                      className="rounded-xl border border-outline bg-surface px-3 py-1.5 font-mono text-[12px] text-on-surface"
                    />
                  </label>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Duration (minutes)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {DURATION_CHIPS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => {
                          setOverrideDuration(mins);
                          setCustomDurInput('');
                        }}
                        className={`px-2.5 py-1 rounded-full font-mono text-[12px] font-medium border tabular-nums ${
                          effective.durationMinutes === mins
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-secondary-text border-outline'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                    <input
                      type="number"
                      min={10}
                      max={240}
                      value={customDurInput}
                      onChange={(e) => {
                        setCustomDurInput(e.target.value);
                        const num = Number(e.target.value);
                        if (num >= 10 && num <= 240) setOverrideDuration(num);
                      }}
                      placeholder="Custom"
                      aria-label="Custom minutes"
                      className="w-20 rounded-full border border-outline bg-surface px-2.5 py-1 font-mono text-[12px] text-center tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Subject / Project
                    </span>
                    <SelectDropdown
                      size="sm"
                      ariaLabel="Subject or project"
                      value={effective.subject}
                      onChange={(v) => setOverrideSubject(v)}
                      options={subjectChoices.map((subj) => ({ value: subj, label: subj }))}
                      className="bg-surface"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Priority
                    </span>
                    <SelectDropdown
                      size="sm"
                      ariaLabel="Priority"
                      value={effective.priority}
                      onChange={(v) => setOverridePriority(v as PriorityLevel)}
                      options={[
                        { value: 'high', label: 'High' },
                        { value: 'medium', label: 'Medium' },
                        { value: 'low', label: 'Low' },
                      ]}
                      className="bg-surface"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <button
          type="submit"
          disabled={!effective || !effective.title.trim()}
          className="w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn disabled:opacity-50"
        >
          {effective?.splitNeeded
            ? `Save ${Math.ceil(effective.durationMinutes / 60)} split sessions`
            : 'Save task'}
        </button>
      </form>
    </BottomSheet>
  );
}
