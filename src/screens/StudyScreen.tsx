import { useState } from 'react';
import {
  FileUp,
  Play,
  FlaskConical,
  Atom,
  Calculator,
  Code2,
  Brain,
  PenTool,
  CloudUpload,
  Plus,
  FileText,
  Trash2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  CalendarPlus,
  AlertCircle,
} from 'lucide-react';
import {
  ChapterStatus,
  ExtractedSyllabusDraft,
  StudyChapter,
  StudySubject,
  SyllabusFile,
} from '../types';
import { getRevisionRecommendations } from '../services/recommendationEngine';
import { BottomSheet } from '../components/BottomSheet';

interface StudyScreenProps {
  subjects: StudySubject[];
  syllabusFiles: SyllabusFile[];
  examBadge: string;
  onUpdateChapter: (subjectId: string, chapter: StudyChapter) => void;
  onAddChapter: (subjectId: string, title: string) => void;
  onDeleteChapter: (subjectId: string, chapterId: string) => void;
  onConfirmExtractedSyllabus: (draft: ExtractedSyllabusDraft, fileMeta: SyllabusFile) => void;
  onDeleteSyllabus: (fileId: string) => void;
  onGenerateStudyTimetable: () => void;
  onStartStudying: (subject?: StudySubject, chapter?: StudyChapter) => void;
}

const SUBJECT_ICONS = {
  physics: FlaskConical,
  chemistry: Atom,
  maths: Calculator,
  cs: Code2,
  ai: Brain,
  english: PenTool,
};

const TONE_CLASSES: Record<
  StudySubject['tone'],
  { card: string; iconWrap: string; track: string }
> = {
  academic: {
    card: 'bg-surface-academic text-on-surface-academic',
    iconWrap: 'bg-surface text-primary',
    track: 'bg-surface',
  },
  peach: {
    card: 'bg-surface-peach text-on-surface-peach',
    iconWrap: 'bg-surface text-warning',
    track: 'bg-surface',
  },
  lavender: {
    card: 'bg-surface-lavender text-on-surface-lavender',
    iconWrap: 'bg-surface text-primary',
    track: 'bg-surface',
  },
  sage: {
    card: 'bg-surface-sage text-on-surface-sage',
    iconWrap: 'bg-surface text-success',
    track: 'bg-surface',
  },
  cream: {
    card: 'bg-surface-cream text-on-surface',
    iconWrap: 'bg-surface-lavender text-primary',
    track: 'bg-background',
  },
  surface: {
    card: 'bg-surface text-on-surface',
    iconWrap: 'bg-surface-peach text-on-surface-peach',
    track: 'bg-background',
  },
};

const STATUS_META: Record<
  ChapterStatus,
  { label: string; rowClass: string; badgeClass: string }
> = {
  'not-started': {
    label: 'Not started',
    rowClass: 'bg-background text-on-surface border border-outline',
    badgeClass: 'text-secondary-text',
  },
  learning: {
    label: 'Learning',
    rowClass: 'bg-surface-academic text-on-surface-academic',
    badgeClass: 'text-primary',
  },
  practising: {
    label: 'Practising',
    rowClass: 'bg-surface-lavender text-on-surface-lavender',
    badgeClass: 'text-primary',
  },
  'needs-revision': {
    label: 'Needs revision',
    rowClass: 'bg-surface-peach text-on-surface-peach',
    badgeClass: 'text-warning',
  },
  completed: {
    label: 'Completed',
    rowClass: 'bg-surface-sage text-on-surface-sage',
    badgeClass: 'text-success',
  },
};

function getSubjectStats(subject: StudySubject) {
  const real = subject.chapters.filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'));
  if (real.length === 0) return { left: 0, percent: 0, hasReal: false };
  const completed = real.filter((c) => c.status === 'completed').length;
  const partial = real.filter(
    (c) => c.status === 'learning' || c.status === 'practising' || c.status === 'needs-revision'
  ).length;
  const left = real.length - completed;
  const percent = Math.round(((completed + partial * 0.45) / real.length) * 100);
  return { left, percent: Math.min(100, Math.max(0, percent)), hasReal: true };
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export function StudyScreen({
  subjects,
  syllabusFiles,
  examBadge,
  onUpdateChapter,
  onAddChapter,
  onDeleteChapter,
  onConfirmExtractedSyllabus,
  onDeleteSyllabus,
  onGenerateStudyTimetable,
  onStartStudying,
}: StudyScreenProps) {
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [editingChapter, setEditingChapter] = useState<StudyChapter | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [newChapterTitle, setNewChapterTitle] = useState('');

  // OCR Upload & Review state
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<ExtractedSyllabusDraft | null>(null);
  const [pendingFileMeta, setPendingFileMeta] = useState<SyllabusFile | null>(null);
  const [pastedSyllabus, setPastedSyllabus] = useState('');

  const activeSubject = subjects.find((s) => s.id === activeSubjectId) ?? null;
  const revisionQueue = getRevisionRecommendations(subjects);

  const runExtraction = async (payload: {
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    dataBase64?: string;
    rawText?: string;
  }) => {
    setExtracting(true);
    setExtractError(null);
    setPendingDraft(null);
    try {
      const res = await fetch('/api/extract-syllabus', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: payload.fileName,
          mimeType: payload.mimeType,
          dataBase64: payload.dataBase64,
          rawText: payload.rawText,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExtractError(data.error || 'Could not extract syllabus.');
      } else {
        setPendingDraft({
          fileName: payload.fileName,
          examLabel: data.extracted?.examLabel || '',
          overallExamDate: data.extracted?.overallExamDate || '',
          extractedTextSummary: data.extracted?.extractedTextSummary || '',
          subjects: Array.isArray(data.extracted?.subjects) ? data.extracted.subjects : [],
        });
        setPendingFileMeta({
          id: `syl-${Date.now()}`,
          name: payload.fileName,
          sizeLabel: payload.sizeLabel,
          mimeType: payload.mimeType,
          uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          verified: false,
          extractedSummary: data.extracted?.extractedTextSummary || '',
        });
      }
    } catch {
      setExtractError('Network error while extracting syllabus.');
    } finally {
      setExtracting(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.type === 'text/plain') {
      const text = await file.text();
      await runExtraction({
        fileName: file.name,
        mimeType: file.type,
        sizeLabel: formatFileSize(file.size),
        rawText: text,
      });
      return;
    }
    try {
      const base64 = await readFileAsBase64(file);
      await runExtraction({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeLabel: formatFileSize(file.size),
        dataBase64: base64,
      });
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : 'Failed to read file.');
    }
  };

  const handleExtractFromPaste = async () => {
    if (!pastedSyllabus.trim()) return;
    await runExtraction({
      fileName: 'Pasted_PT2_Syllabus.txt',
      mimeType: 'text/plain',
      sizeLabel: `${pastedSyllabus.length} chars`,
      rawText: pastedSyllabus,
    });
  };

  const handleConfirmDraft = () => {
    if (!pendingDraft || !pendingFileMeta) return;
    onConfirmExtractedSyllabus(pendingDraft, { ...pendingFileMeta, verified: true });
    setPendingDraft(null);
    setPendingFileMeta(null);
    setPastedSyllabus('');
    setUploadOpen(false);
  };

  const handleAddChapterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const trimmed = newChapterTitle.trim();
    if (!trimmed) return;
    onAddChapter(activeSubject.id, trimmed);
    setNewChapterTitle('');
  };

  return (
    <div className="flex flex-col">
      {/* Header */}
      <header className="px-page-margin md:px-10 pt-gutter-xl md:pt-10 pb-gutter-md flex items-center justify-between gap-gutter-md">
        <h1 className="font-headline text-[24px] leading-[30px] md:text-[30px] tracking-[-0.2px] font-bold text-on-surface">
          Study
        </h1>
        <span className="font-label text-[12px] font-bold px-gutter-md py-gutter-xs rounded-full bg-surface-academic text-on-surface-academic whitespace-nowrap">
          {examBadge}
        </span>
      </header>

      <main className="px-page-margin md:px-10 flex flex-col gap-gutter-lg md:gap-6">
        {/* Two Prominent Action Buttons */}
        <div className="grid grid-cols-2 gap-gutter-md md:max-w-lg">
          <button
            type="button"
            onClick={() => {
              setExtractError(null);
              setUploadOpen(true);
            }}
            className="min-h-[52px] py-gutter-md px-gutter-md rounded-2xl bg-surface text-on-surface border border-outline clay-card flex items-center justify-center gap-gutter-xs hover:bg-surface-lavender transition-colors font-label text-[14px] font-bold"
          >
            <FileUp className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">Upload syllabus</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const suggested = revisionQueue[0];
              if (suggested) {
                const sub = subjects.find((s) => s.id === suggested.subjectId);
                onStartStudying(sub, suggested.chapter);
              } else {
                onStartStudying(subjects[0], subjects[0]?.chapters[0]);
              }
            }}
            className="min-h-[52px] py-gutter-md px-gutter-md rounded-2xl bg-primary text-on-primary clay-btn flex items-center justify-center gap-gutter-xs hover:opacity-95 transition-opacity font-label text-[14px] font-bold"
          >
            <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">Start studying</span>
          </button>
        </div>

        {/* 2x3 Subject Tiles */}
        <section
          aria-label="Subjects"
          className="grid grid-cols-2 md:grid-cols-3 gap-gutter-md md:gap-5"
        >
          {subjects.map((subject) => {
            const Icon = SUBJECT_ICONS[subject.iconKey];
            const tone = TONE_CLASSES[subject.tone];
            const stats = getSubjectStats(subject);
            return (
              <button
                key={subject.id}
                type="button"
                onClick={() => {
                  setEditingChapter(null);
                  setActiveSubjectId(subject.id);
                }}
                className={`text-left rounded-2xl p-gutter-lg md:p-gutter-xl border border-outline clay-card flex flex-col gap-gutter-md hover:border-outline-strong active:scale-[0.98] transition-transform ${tone.card}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${tone.iconWrap}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="font-label text-[12px] font-bold text-secondary-text tabular-nums whitespace-nowrap">
                    {!stats.hasReal
                      ? 'Add syllabus'
                      : stats.left === 0
                        ? 'All done'
                        : `${stats.left} left`}
                  </span>
                </div>

                <div>
                  <span className="block font-title text-[16px] leading-[22px] font-bold">
                    {subject.shortName}
                  </span>
                  {subject.examDate && (
                    <span className="block font-body text-[11px] text-secondary-text mt-0.5">
                      Exam: {subject.examDate}
                    </span>
                  )}
                </div>

                <div className={`w-full h-1.5 rounded-full overflow-hidden ${tone.track}`}>
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      subject.barTone === 'success' ? 'bg-success' : 'bg-primary'
                    }`}
                    style={{ width: `${stats.percent}%` }}
                  />
                </div>
              </button>
            );
          })}
        </section>

        {/* Revision Engine Queue (only shown when real chapters exist) */}
        {revisionQueue.length > 0 && (
          <section className="bg-surface-cream rounded-2xl p-gutter-lg border border-outline flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-title text-[16px] font-bold text-on-surface">
                Recommended revision queue
              </h2>
              <button
                type="button"
                onClick={onGenerateStudyTimetable}
                className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-primary hover:underline"
              >
                <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add to planner</span>
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
              {revisionQueue.map((item) => (
                <button
                  key={`${item.subjectId}-${item.chapter.id}`}
                  type="button"
                  onClick={() => {
                    const sub = subjects.find((s) => s.id === item.subjectId);
                    onStartStudying(sub, item.chapter);
                  }}
                  className="text-left bg-surface rounded-xl p-gutter-md border border-outline flex items-center justify-between gap-2 hover:border-outline-strong"
                >
                  <div className="min-w-0">
                    <p className="font-title text-[14px] font-bold text-on-surface truncate">
                      {item.subjectName} · {item.chapter.title}
                    </p>
                    <p className="font-body text-[12px] text-secondary-text truncate">
                      {item.reason}
                    </p>
                  </div>
                  <Play className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Subject Chapters Bottom Sheet */}
      <BottomSheet
        open={Boolean(activeSubject)}
        onClose={() => {
          setActiveSubjectId(null);
          setEditingChapter(null);
          setNewChapterTitle('');
        }}
        title={activeSubject?.name ?? 'Subject'}
        maxWidthClass="max-w-lg"
      >
        {activeSubject && !editingChapter && (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-[12px] text-secondary-text -mt-2">
              Tap a chapter to track status, weak topics, practice counts, or Khan Academy links.
            </p>
            <div className="flex flex-col gap-gutter-sm max-h-[50vh] overflow-y-auto">
              {activeSubject.chapters.map((chapter) => {
                const status = STATUS_META[chapter.status];
                return (
                  <button
                    key={chapter.id}
                    type="button"
                    onClick={() => setEditingChapter(chapter)}
                    className={`w-full text-left flex items-center justify-between gap-gutter-md p-gutter-md rounded-xl transition-colors ${status.rowClass}`}
                  >
                    <div className="min-w-0">
                      <span className="block font-title text-[15px] leading-[20px] font-bold truncate">
                        {chapter.title}
                      </span>
                      {(chapter.weakTopics || chapter.khanAcademyUrl || chapter.mistakesCount > 0) && (
                        <span className="block font-body text-[11px] opacity-75 truncate mt-0.5">
                          {chapter.practiceCount} practiced
                          {chapter.mistakesCount > 0 ? ` · ${chapter.mistakesCount} mistakes` : ''}
                          {chapter.khanAcademyUrl ? ' · Khan Academy linked' : ''}
                        </span>
                      )}
                    </div>
                    <span className={`font-label text-[12px] font-bold shrink-0 ${status.badgeClass}`}>
                      {status.label}
                    </span>
                  </button>
                );
              })}
            </div>

            <form onSubmit={handleAddChapterSubmit} className="flex items-center gap-gutter-sm">
              <input
                type="text"
                value={newChapterTitle}
                onChange={(e) => setNewChapterTitle(e.target.value)}
                placeholder="Add real syllabus chapter..."
                className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[14px] text-on-surface"
              />
              <button
                type="submit"
                disabled={!newChapterTitle.trim()}
                aria-label="Add chapter"
                className="w-10 h-10 rounded-xl bg-surface-lavender text-primary flex items-center justify-center shrink-0 disabled:opacity-40"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            </form>

            <button
              type="button"
              onClick={() => {
                const target =
                  activeSubject.chapters.find((c) => c.status !== 'completed') ||
                  activeSubject.chapters[0];
                setActiveSubjectId(null);
                onStartStudying(activeSubject, target);
              }}
              className="w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold text-center clay-btn hover:opacity-95 transition-opacity"
            >
              Start studying
            </button>
          </div>
        )}

        {/* Detailed Chapter Editor (5 statuses + NCERT/Khan Academy + Mistakes + Revision History) */}
        {activeSubject && editingChapter && (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setEditingChapter(null)}
                className="font-label text-[12px] font-bold text-primary hover:underline"
              >
                ← All {activeSubject.shortName} chapters
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteChapter(activeSubject.id, editingChapter.id);
                  setEditingChapter(null);
                }}
                aria-label="Delete chapter"
                className="text-secondary-text hover:text-error"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <input
              type="text"
              value={editingChapter.title}
              onChange={(e) => setEditingChapter({ ...editingChapter, title: e.target.value })}
              className="w-full rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-title text-[16px] font-bold text-on-surface"
            />

            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(STATUS_META) as ChapterStatus[]).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setEditingChapter({ ...editingChapter, status: st })}
                  className={`px-3 py-1.5 rounded-full font-label text-[12px] font-bold border transition-colors ${
                    editingChapter.status === st
                      ? 'bg-primary text-on-primary border-primary'
                      : 'bg-surface text-secondary-text border-outline'
                  }`}
                >
                  {STATUS_META[st].label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Difficulty</span>
                <select
                  value={editingChapter.difficulty}
                  onChange={(e) =>
                    setEditingChapter({
                      ...editingChapter,
                      difficulty: e.target.value as StudyChapter['difficulty'],
                    })
                  }
                  className="rounded-xl border border-outline bg-background px-2 py-1.5 font-body text-[12px]"
                >
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Practiced</span>
                <input
                  type="number"
                  min={0}
                  value={editingChapter.practiceCount}
                  onChange={(e) =>
                    setEditingChapter({
                      ...editingChapter,
                      practiceCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="rounded-xl border border-outline bg-background px-2 py-1.5 font-mono text-[12px] tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Mistakes</span>
                <input
                  type="number"
                  min={0}
                  value={editingChapter.mistakesCount}
                  onChange={(e) =>
                    setEditingChapter({
                      ...editingChapter,
                      mistakesCount: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="rounded-xl border border-outline bg-background px-2 py-1.5 font-mono text-[12px] tabular-nums"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Weak topics / test notes
              </span>
              <textarea
                rows={2}
                value={editingChapter.weakTopics || ''}
                onChange={(e) => setEditingChapter({ ...editingChapter, weakTopics: e.target.value })}
                placeholder="Note tricky NCERT derivations or test mistakes..."
                className="w-full rounded-xl border border-outline bg-background p-gutter-sm font-body text-[13px]"
              />
            </label>

            <div className="bg-surface-cream rounded-xl p-gutter-md border border-outline flex flex-col gap-2">
              <span className="font-label text-[12px] font-bold text-on-surface">
                Khan Academy / NCERT link
              </span>
              <input
                type="url"
                value={editingChapter.khanAcademyUrl || ''}
                onChange={(e) =>
                  setEditingChapter({ ...editingChapter, khanAcademyUrl: e.target.value })
                }
                placeholder="https://www.khanacademy.org/..."
                className="w-full rounded-lg border border-outline bg-surface px-gutter-sm py-1.5 font-body text-[12px]"
              />
              {editingChapter.khanAcademyUrl && (
                <a
                  href={editingChapter.khanAcademyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-label text-[12px] font-bold text-primary hover:underline"
                >
                  <span>Open Khan Academy lesson</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <div className="grid grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => {
                  const today = new Date().toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  });
                  const updated: StudyChapter = {
                    ...editingChapter,
                    lastRevisedAt: today,
                    revisionHistory: [today, ...(editingChapter.revisionHistory || [])].slice(0, 10),
                  };
                  onUpdateChapter(activeSubject.id, updated);
                  setEditingChapter(null);
                }}
                className="min-h-[44px] rounded-full bg-surface-sage text-on-surface-sage font-label text-[13px] font-bold"
              >
                Log revised today
              </button>
              <button
                type="button"
                onClick={() => {
                  onUpdateChapter(activeSubject.id, editingChapter);
                  setEditingChapter(null);
                }}
                className="min-h-[44px] rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn"
              >
                Save chapter
              </button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Upload PT2 Syllabus + Real Gemini OCR Confirmation Sheet */}
      <BottomSheet
        open={uploadOpen}
        onClose={() => {
          setUploadOpen(false);
          setExtractError(null);
        }}
        title="Upload PT2 syllabus"
        maxWidthClass="max-w-lg"
      >
        <div className="flex flex-col gap-gutter-md">
          {!pendingDraft ? (
            <>
              <label className="w-full py-gutter-xl px-gutter-lg rounded-2xl border-2 border-dashed border-outline-strong bg-background flex flex-col items-center gap-gutter-sm cursor-pointer hover:bg-surface-lavender/50 transition-colors">
                {extracting ? (
                  <Loader2 className="w-8 h-8 text-primary animate-spin" aria-hidden="true" />
                ) : (
                  <CloudUpload className="w-8 h-8 text-primary" aria-hidden="true" />
                )}
                <span className="font-label text-[14px] font-bold text-on-surface text-center">
                  {extracting
                    ? 'Reading syllabus with OCR...'
                    : 'Choose PDF, JPG, PNG, or TXT'}
                </span>
                <span className="font-body text-[12px] text-secondary-text text-center">
                  Extracted chapters are shown for your confirmation before saving.
                </span>
                <input
                  type="file"
                  accept=".pdf,image/jpeg,image/png,image/webp,.txt"
                  className="hidden"
                  disabled={extracting}
                  onChange={handleFileChange}
                />
              </label>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-[12px] font-bold text-secondary-text">
                  Or paste official syllabus text
                </span>
                <textarea
                  rows={3}
                  value={pastedSyllabus}
                  onChange={(e) => setPastedSyllabus(e.target.value)}
                  placeholder="Paste chapters & dates from your school circular..."
                  className="w-full rounded-xl border border-outline bg-background p-gutter-md font-body text-[13px]"
                />
                {pastedSyllabus.trim() && (
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={handleExtractFromPaste}
                    className="self-end px-gutter-lg py-gutter-xs rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold disabled:opacity-50"
                  >
                    Extract chapters
                  </button>
                )}
              </div>

              {extractError && (
                <div className="bg-surface-peach text-on-surface-peach rounded-xl p-gutter-md flex items-start gap-2 text-[13px]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{extractError}</span>
                </div>
              )}

              {syllabusFiles.length > 0 && (
                <div className="flex flex-col gap-gutter-xs">
                  <span className="font-label text-[12px] font-bold text-secondary-text">
                    Verified syllabi
                  </span>
                  {syllabusFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex items-center justify-between gap-gutter-sm p-gutter-md rounded-xl bg-surface-cream border border-outline"
                    >
                      <div className="flex items-center gap-gutter-sm min-w-0">
                        <FileText className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <p className="font-body text-[13px] font-bold text-on-surface truncate">
                            {file.name}
                          </p>
                          <p className="font-body text-[12px] text-secondary-text">
                            {file.sizeLabel} · {file.verified ? 'Verified' : 'Pending'} · {file.uploadedAt}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteSyllabus(file.id)}
                        aria-label={`Remove ${file.name}`}
                        className="w-8 h-8 rounded-full flex items-center justify-center text-secondary-text hover:text-error shrink-0"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* Confirmation Step (Never saves unverified chapters!) */
            <div className="flex flex-col gap-gutter-md">
              <div className="bg-surface-sage text-on-surface-sage rounded-xl p-gutter-md flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="font-label text-[13px] font-bold">
                  Review extracted syllabus before saving
                </span>
              </div>

              {pendingDraft.extractedTextSummary && (
                <p className="font-body text-[13px] text-secondary-text">
                  {pendingDraft.extractedTextSummary}
                </p>
              )}

              <div className="flex flex-col gap-gutter-sm max-h-[42vh] overflow-y-auto">
                {pendingDraft.subjects.length === 0 ? (
                  <p className="font-body text-[13px] text-secondary-text">
                    No chapters were clearly detected in this file. Try a clearer photo or paste the text directly.
                  </p>
                ) : (
                  pendingDraft.subjects.map((sub, i) => (
                    <div
                      key={`${sub.name}-${i}`}
                      className="bg-background rounded-xl p-gutter-md border border-outline flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-title text-[14px] font-bold text-on-surface">
                          {sub.name}
                        </span>
                        {sub.examDate && (
                          <span className="font-mono text-[11px] text-primary">
                            {sub.examDate}
                          </span>
                        )}
                      </div>
                      <p className="font-body text-[12px] text-secondary-text">
                        {sub.chapters.join(' · ')}
                      </p>
                    </div>
                  ))
                )}
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => {
                    setPendingDraft(null);
                    setPendingFileMeta(null);
                  }}
                  className="min-h-[46px] rounded-full bg-background text-on-surface border border-outline font-label text-[13px] font-bold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmDraft}
                  className="min-h-[46px] rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn"
                >
                  Confirm &amp; save syllabus
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>
    </div>
  );
}
