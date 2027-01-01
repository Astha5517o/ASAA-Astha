import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Check,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  Plus,
  Sparkles,
  Upload,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { PasteActions } from './PasteActions';
import { SelectDropdown } from './SelectDropdown';
import { PriorityTask, StudySubject } from '../types';

export interface StudyPlanDay {
  dayNumber: number;
  dateLabel: string;
  focusTitle: string;
  topics: string[];
  durationMinutes: number;
  goal: string;
  practiceQuestions: string[];
  khanAcademyQuery: string;
  khanAcademyUrl: string;
}

export interface StudyPlanResult {
  examLabel: string;
  daysLeft: number;
  overview: string;
  days: StudyPlanDay[];
}

interface TopicPlanSheetProps {
  open: boolean;
  onClose: () => void;
  subjects: StudySubject[];
  defaultSubject?: string;
  defaultExamDate?: string;
  onAddTasks: (tasks: PriorityTask[]) => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const s = typeof reader.result === 'string' ? reader.result : '';
      const idx = s.indexOf(',');
      resolve(idx >= 0 ? s.slice(idx + 1) : s);
    };
    reader.onerror = () => reject(reader.error || new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

function getDefaultDatePlusDays(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

export const TopicPlanSheet: React.FC<TopicPlanSheetProps> = ({
  open,
  onClose,
  subjects,
  defaultSubject = '',
  defaultExamDate = '',
  onAddTasks,
}) => {
  const [subjectName, setSubjectName] = useState<string>(defaultSubject || subjects[0]?.name || 'Physics');
  const [examDate, setExamDate] = useState<string>(
    /^\d{4}-\d{2}-\d{2}$/.test(defaultExamDate) ? defaultExamDate : getDefaultDatePlusDays(10)
  );
  const [topicsText, setTopicsText] = useState('');
  const [attachedFile, setAttachedFile] = useState<{
    name: string;
    mimeType: string;
    base64: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<StudyPlanResult | null>(null);
  const [expandedDay, setExpandedDay] = useState<number>(1);
  const [addedDays, setAddedDays] = useState<Record<number, boolean>>({});
  const fileRef = useRef<HTMLInputElement | null>(null);

  const todayIST = useMemo(
    () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
    []
  );

  const handleAttach = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      setError('Please pick a file under 6 MB.');
      return;
    }
    setError(null);
    const base64 = await fileToBase64(file);
    setAttachedFile({
      name: file.name,
      mimeType: file.type || 'image/jpeg',
      base64,
    });
  };

  const handleGenerate = async () => {
    if (!topicsText.trim() && !attachedFile) {
      setError('Paste important topics or attach a photo/PDF first.');
      return;
    }
    setLoading(true);
    setError(null);
    setPlan(null);
    setAddedDays({});
    try {
      const resp = await fetch('/api/study-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicsText: topicsText.trim(),
          examDate,
          subjectName,
          imageBase64: attachedFile?.base64,
          imageMimeType: attachedFile?.mimeType,
          todayDate: todayIST,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data?.error || 'Could not build study plan.');
      setPlan(data as StudyPlanResult);
      setExpandedDay(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build study plan.');
    } finally {
      setLoading(false);
    }
  };

  const dayToTask = (day: StudyPlanDay): PriorityTask => {
    const targetDate = new Date(`${todayIST}T00:00:00Z`);
    targetDate.setUTCDate(targetDate.getUTCDate() + (day.dayNumber - 1));
    const workingDate = targetDate.toISOString().slice(0, 10);
    return {
      id: `plan-${Date.now()}-d${day.dayNumber}`,
      title: `${subjectName}: ${day.focusTitle}`,
      subject: subjectName,
      category: 'Study',
      priority: day.dayNumber <= 2 ? 'high' : 'medium',
      done: false,
      durationMinutes: day.durationMinutes,
      workingDate,
      deadline: examDate || undefined,
      isDeadlineExplicit: Boolean(examDate),
      objective: `${day.goal} Practice: ${day.practiceQuestions[0] || ''}`.trim(),
    };
  };

  const handleAddSingleDay = (day: StudyPlanDay) => {
    onAddTasks([dayToTask(day)]);
    setAddedDays((prev) => ({ ...prev, [day.dayNumber]: true }));
  };

  const handleAddAllDays = () => {
    if (!plan) return;
    const missing = plan.days.filter((d) => !addedDays[d.dayNumber]);
    if (!missing.length) return;
    onAddTasks(missing.map(dayToTask));
    const mark: Record<number, boolean> = {};
    plan.days.forEach((d) => {
      mark[d.dayNumber] = true;
    });
    setAddedDays(mark);
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="AI Topic Mastery Plan"
      subtitle="Turn important topics into a calm countdown roadmap"
      maxWidthClass="max-w-2xl"
      tall
    >
      <div className="space-y-4">
        {!plan ? (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-label text-[11px] font-bold text-on-surface-variant mb-1">
                  Subject
                </label>
                <SelectDropdown
                  ariaLabel="Subject"
                  value={subjectName}
                  onChange={(v) => setSubjectName(v)}
                  options={[
                    ...subjects.map((s) => ({ value: s.name, label: s.name })),
                    { value: 'All Subjects', label: 'All Subjects' },
                  ]}
                  className="bg-surface-container-low"
                />
              </div>
              <div>
                <label className="block font-label text-[11px] font-bold text-on-surface-variant mb-1">
                  Exam Date
                </label>
                <input
                  type="date"
                  value={examDate}
                  min={todayIST}
                  onChange={(e) => setExamDate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-surface-container-low border border-outline-variant/25 font-label text-[13px] font-semibold text-on-surface outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label
                  htmlFor="topic-plan-textarea"
                  className="font-label text-[12.5px] font-bold text-on-surface"
                >
                  Important topics (teacher or syllabus)
                </label>
                <PasteActions value={topicsText} onChange={setTopicsText} />
              </div>
              <textarea
                id="topic-plan-textarea"
                rows={5}
                value={topicsText}
                onChange={(e) => setTopicsText(e.target.value)}
                placeholder="e.g. Pascal's law & applications, Stokes' theorem, Terminal velocity, Bernoulli's principle..."
                className="w-full min-h-[128px] shrink-0 p-3.5 rounded-2xl bg-background border border-outline-strong/70 font-body text-[15px] leading-relaxed text-on-surface placeholder:text-secondary-text/75 outline-none focus:border-primary focus:bg-surface resize-y transition-colors"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*,application/pdf"
                onChange={handleAttach}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-surface-container-low text-on-surface font-label text-[12px] font-bold hover:bg-surface-container cursor-pointer transition-colors"
              >
                <Upload className="w-4 h-4 text-primary" />
                {attachedFile ? attachedFile.name.slice(0, 26) : 'Attach photo / PDF'}
              </button>
              {attachedFile && (
                <button
                  type="button"
                  onClick={() => setAttachedFile(null)}
                  className="font-label text-[11px] font-bold text-on-surface-variant hover:text-error cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            {error && (
              <div className="rounded-xl bg-error/10 text-error px-3 py-2 font-label text-[12px] font-semibold">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGenerate}
              disabled={loading}
              className="w-full h-12 rounded-2xl bg-primary text-on-primary font-label text-[14px] font-extrabold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 cursor-pointer transition-opacity"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building your countdown plan...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Build My Study Plan
                </>
              )}
            </button>
          </>
        ) : (
          <div className="space-y-3">
            {/* Compact visual header */}
            <div className="rounded-2xl bg-primary/8 p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-headline text-[16px] font-extrabold text-on-surface truncate">
                  {plan.examLabel}
                </p>
                <p className="font-body text-[12px] text-on-surface-variant mt-0.5 line-clamp-2">
                  {plan.overview}
                </p>
              </div>
              <div className="shrink-0 text-center bg-surface rounded-xl px-3 py-2">
                <p className="font-headline text-[20px] font-extrabold text-primary leading-none tabular-nums">
                  {plan.daysLeft}
                </p>
                <p className="font-label text-[9px] font-bold uppercase tracking-wider text-on-surface-variant mt-0.5">
                  Days
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPlan(null)}
                className="font-label text-[12px] font-bold text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Edit topics
              </button>
              <button
                type="button"
                onClick={handleAddAllDays}
                className="h-9 px-3.5 rounded-xl bg-primary text-on-primary font-label text-[12px] font-bold inline-flex items-center gap-1.5 hover:opacity-95 cursor-pointer"
              >
                <CalendarClock className="w-3.5 h-3.5" />
                Add All to Planner
              </button>
            </div>

            {/* Day-by-day visual cards */}
            <div className="space-y-2.5">
              {plan.days.map((day) => {
                const isOpen = expandedDay === day.dayNumber;
                const isAdded = Boolean(addedDays[day.dayNumber]);
                return (
                  <div
                    key={day.dayNumber}
                    className="rounded-2xl bg-surface-container-low border border-outline-variant/20 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedDay(isOpen ? 0 : day.dayNumber)}
                      className="w-full p-3.5 flex items-center gap-3 text-left cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-xl bg-primary/12 text-primary font-headline text-[14px] font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                        D{day.dayNumber}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-label text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                          {day.dateLabel} · {day.durationMinutes}m
                        </p>
                        <p className="font-headline text-[14px] font-bold text-on-surface truncate">
                          {day.focusTitle}
                        </p>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-on-surface-variant shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-on-surface-variant shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-outline-variant/15">
                        <p className="font-body text-[12px] text-on-surface leading-snug">
                          {day.goal}
                        </p>

                        {day.topics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {day.topics.map((t, i) => (
                              <span
                                key={i}
                                className="px-2.5 py-1 rounded-lg bg-surface text-on-surface font-label text-[11px] font-semibold"
                              >
                                {t}
                              </span>
                            ))}
                          </div>
                        )}

                        {day.practiceQuestions.length > 0 && (
                          <div className="rounded-xl bg-surface p-3 space-y-1.5">
                            <p className="font-label text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">
                              Practice questions
                            </p>
                            {day.practiceQuestions.map((q, i) => (
                              <p
                                key={i}
                                className="font-body text-[12px] text-on-surface leading-snug flex gap-2"
                              >
                                <span className="font-bold text-primary shrink-0">{i + 1}.</span>
                                <span>{q}</span>
                              </p>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          <a
                            href={day.khanAcademyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-9 px-3 rounded-xl bg-success/12 text-success font-label text-[12px] font-bold inline-flex items-center gap-1.5 hover:bg-success/18 transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Khan Academy
                          </a>
                          <button
                            type="button"
                            onClick={() => handleAddSingleDay(day)}
                            disabled={isAdded}
                            className={`h-9 px-3 rounded-xl font-label text-[12px] font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                              isAdded
                                ? 'bg-surface text-on-surface-variant'
                                : 'bg-primary text-on-primary hover:opacity-95'
                            }`}
                          >
                            {isAdded ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                Added
                              </>
                            ) : (
                              <>
                                <Plus className="w-3.5 h-3.5" />
                                Add Day
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
