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
  BarChart3,
  BookOpen,
  FolderOpen,
  Search,
  Sparkles,
  CloudCheck,
  CalendarClock,
  NotebookPen,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChapterStatus,
  ExtractedChapterDraft,
  ExtractedSyllabusDraft,
  PriorityTask,
  RevisionSheetRecord,
  StudyChapter,
  StudySubject,
  SyllabusFile,
  TestAttemptRecord,
  TestDocRole,
  TestPaperRecord,
  TestPaperType,
} from '../types';
import { getRevisionRecommendations } from '../services/recommendationEngine';
import { BottomSheet } from '../components/BottomSheet';
import { PageHeader } from '../components/PageHeader';
import { PasteActions } from '../components/PasteActions';
import { SelectDropdown } from '../components/SelectDropdown';
import { TestPracticeModal } from '../components/TestPracticeModal';
import { TopicPlanSheet } from '../components/TopicPlanSheet';
import {
  ExtractedPaperSourcePayload,
  RevisionNotesSheet,
} from '../components/RevisionNotesSheet';
import { SmartFileSorterModal } from '../components/SmartFileSorterModal';
import { TeacherTopicsModal } from '../components/TeacherTopicsModal';
import { deleteVaultFile, getVaultFile, saveVaultFile, syncLocalVaultFileToCloud } from '../services/testVaultDB';
import studyVaultImg from '../assets/images/study_vault_banner_1798718941106.jpg';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface StudyScreenProps {
  userId?: string | null;
  authEmail?: string | null;
  onSignIn?: () => void;
  subjects: StudySubject[];
  syllabusFiles: SyllabusFile[];
  examBadge: string;
  examDate?: string;
  onUpdateChapter: (subjectId: string, chapter: StudyChapter) => void;
  onAddChapter: (subjectId: string, title: string) => void;
  onDeleteChapter: (subjectId: string, chapterId: string) => void;
  onConfirmExtractedSyllabus: (draft: ExtractedSyllabusDraft, fileMeta: SyllabusFile) => void;
  onDeleteSyllabus: (fileId: string) => void;
  onGenerateStudyTimetable: () => void;
  onStartStudying: (subject?: StudySubject, chapter?: StudyChapter) => void;
  onAddTestPapers: (subjectId: string, papers: TestPaperRecord[]) => void;
  onAddSortedPapers: (batches: Array<{ subjectId: string; papers: TestPaperRecord[] }>) => void;
  onDeleteTestPaper: (subjectId: string, paperId: string) => void;
  onRecordTestAttempt: (subjectId: string, paperId: string, attempt: TestAttemptRecord) => void;
  onUpdateTestPaperMeta: (
    subjectId: string,
    paperId: string,
    partial: Partial<TestPaperRecord>
  ) => void;
  onSaveRevisionNote: (subjectId: string, note: RevisionSheetRecord) => void;
  onDeleteRevisionNote: (subjectId: string, noteId: string) => void;
  onAddPlanTasks?: (tasks: PriorityTask[]) => void;
}

const PAPER_TYPE_OPTIONS: { value: TestPaperType; label: string }[] = [
  { value: 'test', label: 'Test' },
  { value: 'pt1', label: 'PT1' },
  { value: 'pt2', label: 'PT2' },
  { value: 'half-yearly', label: 'Half-Yearly' },
  { value: 'final', label: 'Final Exam' },
  { value: 'previous-year', label: 'Prev Year' },
  { value: 'extra-class', label: 'Extra Class' },
  { value: 'other', label: 'Other' },
];

const PAPER_TYPE_LABEL_MAP: Record<TestPaperType, string> = {
  test: 'Test',
  pt1: 'PT1',
  pt2: 'PT2',
  'half-yearly': 'Half-Yearly',
  final: 'Final',
  'previous-year': 'Prev Year',
  'extra-class': 'Extra Class',
  other: 'Paper',
};

function cleanPaperTitle(fileName: string): string {
  return fileName
    .replace(/\.(pdf|jpe?g|png|webp)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function extractPaperPreviewForAI(
  file: Blob,
  fileName: string,
  mimeType: string
): Promise<{
  base64: string;
  mimeType: string;
  extractedText: string;
  pageCount: number;
} | null> {
  try {
    const lower = fileName.toLowerCase();
    const isPdf = mimeType === 'application/pdf' || lower.endsWith('.pdf');
    if (isPdf) {
      const buf = await file.arrayBuffer();
      const task = pdfjsLib.getDocument({ data: buf });
      const doc = await task.promise;
      const pageCount = doc.numPages || 1;
      const page = await doc.getPage(1);
      const baseVp = page.getViewport({ scale: 1 });
      const scale = Math.min(1.3, Math.max(0.5, 920 / baseVp.width));
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(vp.width);
      canvas.height = Math.floor(vp.height);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);

      // Extract readable text from up to the first 3 pages so AI distinguishes half vs full tests
      const textChunks: string[] = [];
      const pagesToRead = Math.min(3, pageCount);
      for (let p = 1; p <= pagesToRead; p += 1) {
        try {
          const textPage = p === 1 ? page : await doc.getPage(p);
          const content = await textPage.getTextContent();
          const joined = content.items
            .map((it) => ('str' in it ? it.str : ''))
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (joined) textChunks.push(`[Page ${p}] ${joined}`);
        } catch {
          // Ignore single-page text extraction errors
        }
      }

      doc.cleanup?.();
      task.destroy().catch(() => {});
      return {
        base64: dataUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        extractedText: textChunks.join('\n').slice(0, 2600),
        pageCount,
      };
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image load failed'));
        img.src = url;
      });
      const maxDim = 960;
      const ratio = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
      canvas.height = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      return {
        base64: dataUrl.split(',')[1] || '',
        mimeType: 'image/jpeg',
        extractedText: '',
        pageCount: 1,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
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
    label: 'Practice',
    rowClass: 'bg-surface-lavender text-on-surface-lavender',
    badgeClass: 'text-primary',
  },
  'needs-revision': {
    label: 'Revision due',
    rowClass: 'bg-surface-peach text-on-surface-peach',
    badgeClass: 'text-warning',
  },
  completed: {
    label: 'Confident',
    rowClass: 'bg-surface-sage text-on-surface-sage',
    badgeClass: 'text-success',
  },
};

export function canMarkChapterConfident(chapter: StudyChapter): boolean {
  return (
    chapter.practiceCount >= 1 ||
    Boolean(chapter.activeRecallDone) ||
    Boolean(chapter.testScoreNote && chapter.testScoreNote.trim().length > 0)
  );
}

function parseSpreadsheetToDraft(
  text: string,
  fileName: string
): ExtractedSyllabusDraft | null {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return null;
  const delim = lines[0].includes('\t') ? '\t' : ',';
  const splitRow = (row: string) =>
    row
      .split(delim)
      .map((cell) => cell.trim().replace(/^"|"$/g, ''));

  const header = splitRow(lines[0]).map((h) => h.toLowerCase());
  const looksLikeHeader = header.some((h) => /subject|chapter|topic|unit|date/.test(h));
  const dataLines = looksLikeHeader ? lines.slice(1) : lines;

  const subjectIdx = looksLikeHeader ? Math.max(0, header.findIndex((h) => /subject/.test(h))) : 0;
  const chapterIdx = looksLikeHeader
    ? header.findIndex((h) => /chapter|title|topic/.test(h))
    : 1;
  const unitIdx = looksLikeHeader ? header.findIndex((h) => /unit/.test(h)) : -1;
  const dateIdx = looksLikeHeader ? header.findIndex((h) => /date|exam|deadline/.test(h)) : -1;

  const items: ExtractedChapterDraft[] = [];
  let idx = 0;
  for (const line of dataLines) {
    const cols = splitRow(line);
    const subj = cols[subjectIdx] || 'Physics';
    const title = cols[chapterIdx >= 0 ? chapterIdx : 1] || cols[0] || '';
    if (!title.trim()) continue;
    items.push({
      id: `csv-${Date.now()}-${idx++}`,
      subjectName: subj,
      title: title.trim(),
      unit: unitIdx >= 0 ? cols[unitIdx] || undefined : undefined,
      examDate: dateIdx >= 0 ? cols[dateIdx] || undefined : undefined,
      include: true,
    });
  }
  if (items.length === 0) return null;

  const grouped = new Map<string, { name: string; chapters: string[]; items: ExtractedChapterDraft[] }>();
  for (const it of items) {
    const key = it.subjectName;
    const g = grouped.get(key) || { name: key, chapters: [], items: [] };
    g.chapters.push(it.title);
    g.items.push(it);
    grouped.set(key, g);
  }
  return {
    fileName,
    extractedTextSummary: `Imported ${items.length} rows directly from spreadsheet.`,
    rawTextPreview: text.slice(0, 6000),
    subjects: Array.from(grouped.values()),
    items,
  };
}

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
  userId,
  authEmail,
  onSignIn,
  subjects,
  syllabusFiles,
  examBadge,
  examDate,
  onUpdateChapter,
  onAddChapter,
  onDeleteChapter,
  onConfirmExtractedSyllabus,
  onDeleteSyllabus,
  onGenerateStudyTimetable,
  onStartStudying,
  onAddTestPapers,
  onAddSortedPapers,
  onDeleteTestPaper,
  onRecordTestAttempt,
  onUpdateTestPaperMeta,
  onSaveRevisionNote,
  onDeleteRevisionNote,
  onAddPlanTasks,
}: StudyScreenProps) {
  const [activeSubjectId, setActiveSubjectId] = useState<string | null>(null);
  const [subjectTab, setSubjectTab] = useState<'chapters' | 'tests' | 'notes'>('chapters');
  const [editingChapter, setEditingChapter] = useState<StudyChapter | null>(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [topicPlanOpen, setTopicPlanOpen] = useState(false);
  const [smartSortOpen, setSmartSortOpen] = useState(false);
  const [teacherTopicsOpen, setTeacherTopicsOpen] = useState(false);
  const [revisionSheetOpen, setRevisionSheetOpen] = useState(false);
  const [revisionInitialSubjectId, setRevisionInitialSubjectId] = useState<string | null>(null);
  const [revisionInitialNote, setRevisionInitialNote] = useState<RevisionSheetRecord | null>(null);
  const [newChapterTitle, setNewChapterTitle] = useState('');

  // Tests & Question Papers Vault state
  const [paperFilter, setPaperFilter] = useState<'all' | TestPaperType>('all');
  const [docRoleFilter, setDocRoleFilter] = useState<'all' | TestDocRole>('all');
  const [paperSearch, setPaperSearch] = useState('');
  const [stagedPaperFiles, setStagedPaperFiles] = useState<
    {
      id: string;
      file: File;
      title: string;
      chapterTag: string;
      paperType: TestPaperType;
      maxMarks: string;
      pageCount?: number;
      analyzing?: boolean;
      aiNamed?: boolean;
    }[]
  >([]);
  const [defaultPaperType, setDefaultPaperType] = useState<TestPaperType>('test');
  const [defaultChapterTag, setDefaultChapterTag] = useState('');
  const [defaultMaxMarks, setDefaultMaxMarks] = useState('');
  const [savingPapers, setSavingPapers] = useState(false);
  const [saveProgressText, setSaveProgressText] = useState<string | null>(null);
  const [renamingPaperId, setRenamingPaperId] = useState<string | null>(null);
  const [syncingPaperId, setSyncingPaperId] = useState<string | null>(null);
  const [paperUploadError, setPaperUploadError] = useState<string | null>(null);
  const [practicing, setPracticing] = useState<{ subjectId: string; paperId: string } | null>(null);

  // OCR Upload & Review state
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<ExtractedSyllabusDraft | null>(null);
  const [pendingFileMeta, setPendingFileMeta] = useState<SyllabusFile | null>(null);
  const [pastedSyllabus, setPastedSyllabus] = useState('');
  const [previewRawFile, setPreviewRawFile] = useState<SyllabusFile | null>(null);
  const [masteryWarning, setMasteryWarning] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [subjectFilter, setSubjectFilter] = useState<'all' | 'has-tests' | 'needs-work'>('all');

  const activeSubject = subjects.find((s) => s.id === activeSubjectId) ?? null;
  const revisionQueue = getRevisionRecommendations(subjects);
  const totalSavedPapers = subjects.reduce((sum, s) => sum + (s.testPapers?.length ?? 0), 0);
  const totalRealChapters = subjects.reduce(
    (sum, s) =>
      sum + s.chapters.filter((c) => !c.title.toLowerCase().includes('add pt2 chapters')).length,
    0
  );
  const totalDoneChapters = subjects.reduce(
    (sum, s) =>
      sum +
      s.chapters.filter(
        (c) => !c.title.toLowerCase().includes('add pt2 chapters') && c.status === 'completed'
      ).length,
    0
  );
  const filteredSubjects = subjects.filter((subject) => {
    if (subjectFilter === 'has-tests') return (subject.testPapers?.length ?? 0) > 0;
    if (subjectFilter === 'needs-work') {
      const stats = getSubjectStats(subject);
      return !stats.hasReal || stats.left > 0;
    }
    return true;
  });

  const practicingSubject = practicing
    ? subjects.find((s) => s.id === practicing.subjectId) ?? null
    : null;
  const practicingPapers = practicingSubject?.testPapers ?? [];
  const practicingIndex = practicing
    ? practicingPapers.findIndex((p) => p.id === practicing.paperId)
    : -1;
  const practicingPaper = practicingIndex >= 0 ? practicingPapers[practicingIndex] : null;
  const nextPracticingPaper =
    practicingIndex >= 0 && practicingPapers.length > 1
      ? practicingPapers[(practicingIndex + 1) % practicingPapers.length]
      : null;

  const weakChaptersReport = subjects
    .flatMap((s) =>
      s.chapters
        .filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'))
        .map((c) => {
          let risk = 0;
          if (c.status === 'needs-revision') risk += 4;
          if (c.status === 'not-started') risk += 2;
          if (c.difficulty === 'hard') risk += 3;
          risk += Math.min(5, c.mistakesCount);
          if (c.practiceCount === 0 && c.status !== 'not-started') risk += 2;
          return { subjectName: s.shortName, chapter: c, risk };
        })
    )
    .filter((entry) => entry.chapter.status !== 'completed')
    .sort((a, b) => b.risk - a.risk);

  const existingChapterTitles = new Set(
    subjects.flatMap((s) =>
      s.chapters
        .filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'))
        .map((c) => `${s.name.toLowerCase()}::${c.title.toLowerCase().trim()}`)
    )
  );

  const SUBJECT_OPTIONS = [
    'Physics',
    'Chemistry',
    'Mathematics',
    'Computer Science',
    'Artificial Intelligence',
    'English',
  ];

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
        const rawSubjects: Array<{
          name: string;
          examDate?: string;
          chapters: string[];
          detailedItems?: Array<{
            title: string;
            unit?: string;
            subtopics?: string[];
            isPractical?: boolean;
            uncertain?: boolean;
            uncertainNote?: string;
          }>;
        }> = Array.isArray(data.extracted?.subjects) ? data.extracted.subjects : [];

        const flatItems: ExtractedChapterDraft[] = [];
        let itemCounter = 0;
        for (const sub of rawSubjects) {
          const detailed: Array<{
            title: string;
            unit?: string;
            subtopics?: string[];
            isPractical?: boolean;
            uncertain?: boolean;
            uncertainNote?: string;
          }> =
            Array.isArray(sub.detailedItems) && sub.detailedItems.length > 0
              ? sub.detailedItems
              : (sub.chapters || []).map((title) => ({ title }));
          for (const d of detailed) {
            if (!d.title?.trim()) continue;
            flatItems.push({
              id: `draft-${Date.now()}-${itemCounter++}`,
              subjectName: sub.name,
              title: d.title.trim(),
              unit: d.unit,
              subtopics: d.subtopics,
              isPractical: d.isPractical,
              uncertain: d.uncertain,
              uncertainNote: d.uncertainNote,
              examDate: sub.examDate,
              include: true,
            });
          }
        }

        const rawPreview = data.rawTextPreview || payload.rawText?.slice(0, 6000) || '';
        setPendingDraft({
          fileName: payload.fileName,
          examLabel: data.extracted?.examLabel || '',
          overallExamDate: data.extracted?.overallExamDate || '',
          extractedTextSummary: data.extracted?.extractedTextSummary || '',
          rawTextPreview: rawPreview,
          deadlines: Array.isArray(data.extracted?.deadlines) ? data.extracted.deadlines : [],
          uncertainSections: Array.isArray(data.extracted?.uncertainSections)
            ? data.extracted.uncertainSections
            : [],
          subjects: rawSubjects,
          items: flatItems,
        });
        setPendingFileMeta({
          id: `syl-${Date.now()}`,
          name: payload.fileName,
          sizeLabel: payload.sizeLabel,
          mimeType: payload.mimeType,
          uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          verified: false,
          extractedSummary: data.extracted?.extractedTextSummary || '',
          rawTextPreview: rawPreview,
          chapterCount: flatItems.length,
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
    const lowerName = file.name.toLowerCase();
    const isSpreadsheet =
      file.type === 'text/csv' ||
      file.type === 'text/tab-separated-values' ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.tsv');
    if (isSpreadsheet) {
      const text = await file.text();
      const draft = parseSpreadsheetToDraft(text, file.name);
      if (draft) {
        setExtractError(null);
        setPendingDraft(draft);
        setPendingFileMeta({
          id: `syl-${Date.now()}`,
          name: file.name,
          sizeLabel: formatFileSize(file.size),
          mimeType: file.type || 'text/csv',
          uploadedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
          verified: false,
          extractedSummary: draft.extractedTextSummary,
          rawTextPreview: draft.rawTextPreview,
          chapterCount: draft.items?.length ?? 0,
        });
        return;
      }
      setExtractError('Could not detect columns. Use Subject, Chapter (optional Unit, Date).');
      return;
    }
    const isPlainText =
      file.type === 'text/plain' ||
      file.type === 'text/markdown' ||
      lowerName.endsWith('.txt') ||
      lowerName.endsWith('.md');
    if (isPlainText) {
      const text = await file.text();
      await runExtraction({
        fileName: file.name,
        mimeType: file.type || 'text/plain',
        sizeLabel: formatFileSize(file.size),
        rawText: text,
      });
      return;
    }
    const inferredMime =
      file.type ||
      (lowerName.endsWith('.docx')
        ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        : lowerName.endsWith('.pdf')
          ? 'application/pdf'
          : 'application/octet-stream');
    try {
      const base64 = await readFileAsBase64(file);
      await runExtraction({
        fileName: file.name,
        mimeType: inferredMime,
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
    const includedItems = (pendingDraft.items || []).filter((it) => it.include && it.title.trim());
    if (includedItems.length === 0) return;
    // Rebuild grouped subjects from the user-edited preview items
    const groupedMap = new Map<
      string,
      { name: string; examDate?: string; chapters: string[]; items: ExtractedChapterDraft[] }
    >();
    for (const item of includedItems) {
      const key = item.subjectName.trim();
      const existing = groupedMap.get(key) || {
        name: key,
        examDate: item.examDate,
        chapters: [],
        items: [],
      };
      if (!existing.chapters.some((c) => c.toLowerCase() === item.title.trim().toLowerCase())) {
        existing.chapters.push(item.title.trim());
        existing.items.push(item);
      }
      groupedMap.set(key, existing);
    }
    const finalDraft: ExtractedSyllabusDraft = {
      ...pendingDraft,
      subjects: Array.from(groupedMap.values()),
      items: includedItems,
    };
    onConfirmExtractedSyllabus(finalDraft, {
      ...pendingFileMeta,
      verified: true,
      chapterCount: includedItems.length,
    });
    setPendingDraft(null);
    setPendingFileMeta(null);
    setPastedSyllabus('');
    setUploadOpen(false);
  };

  const updateDraftItem = (id: string, partial: Partial<ExtractedChapterDraft>) => {
    setPendingDraft((prev) =>
      prev
        ? {
            ...prev,
            items: (prev.items || []).map((it) => (it.id === id ? { ...it, ...partial } : it)),
          }
        : null
    );
  };

  const handleAddChapterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSubject) return;
    const trimmed = newChapterTitle.trim();
    if (!trimmed) return;
    onAddChapter(activeSubject.id, trimmed);
    setNewChapterTitle('');
  };

  const callAnalyzePaperAPI = async (payload: {
    imageBase64: string;
    mimeType: string;
    fileName: string;
    currentSubject: string;
    extractedText: string;
    pageCount: number;
    existingTitles: string[];
  }) => {
    const attemptRequest = async () => {
      const resp = await fetch('/api/analyze-paper', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: payload.imageBase64,
          mimeType: payload.mimeType,
          fileName: payload.fileName,
          currentSubject: payload.currentSubject,
          availableSubjects: subjects.map((s) => s.name),
          extractedText: payload.extractedText,
          pageCount: payload.pageCount,
          existingTitles: payload.existingTitles,
        }),
      });
      if (!resp.ok) throw new Error(`HTTP_${resp.status}`);
      return (await resp.json()) as {
        title?: string;
        chapterTag?: string;
        paperType?: TestPaperType;
        docRole?: TestDocRole;
        maxMarks?: number;
      };
    };

    try {
      return await attemptRequest();
    } catch {
      await new Promise((r) => setTimeout(r, 650));
      return await attemptRequest();
    }
  };

  const runBatchAnalysis = async (
    itemsToAnalyze: Array<{ id: string; file: File }>,
    subjectLabel: string
  ) => {
    const analyzingIds = new Set(itemsToAnalyze.map((i) => i.id));
    const usedTitles = new Set<string>(
      (activeSubject?.testPapers || []).map((p) => p.title.trim()).filter(Boolean)
    );
    stagedPaperFiles.forEach((p) => {
      if (!analyzingIds.has(p.id) && p.aiNamed && p.title.trim()) {
        usedTitles.add(p.title.trim());
      }
    });

    const queue = [...itemsToAnalyze];
    const worker = async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (!next) break;
        try {
          const preview = await extractPaperPreviewForAI(
            next.file,
            next.file.name,
            next.file.type || ''
          );
          if (!preview?.base64) {
            setStagedPaperFiles((prev) =>
              prev.map((x) => (x.id === next.id ? { ...x, analyzing: false } : x))
            );
            continue;
          }
          const data = await callAnalyzePaperAPI({
            imageBase64: preview.base64,
            mimeType: preview.mimeType,
            fileName: next.file.name,
            currentSubject: subjectLabel,
            extractedText: preview.extractedText,
            pageCount: preview.pageCount,
            existingTitles: Array.from(usedTitles),
          });
          if (data.title?.trim()) {
            usedTitles.add(data.title.trim());
          }
          setStagedPaperFiles((prev) =>
            prev.map((x) =>
              x.id === next.id
                ? {
                    ...x,
                    title: data.title || x.title,
                    chapterTag: data.chapterTag || x.chapterTag,
                    paperType: data.paperType || x.paperType,
                    maxMarks: data.maxMarks ? String(data.maxMarks) : x.maxMarks,
                    pageCount: preview.pageCount,
                    analyzing: false,
                    aiNamed: true,
                  }
                : x
            )
          );
        } catch {
          setStagedPaperFiles((prev) =>
            prev.map((x) => (x.id === next.id ? { ...x, analyzing: false } : x))
          );
        }
      }
    };

    const concurrency = Math.min(2, Math.max(1, queue.length));
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  };

  const handleStageTestFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setPaperUploadError(null);

    const accepted = files.filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        f.type === 'image/jpeg' ||
        f.type === 'image/png' ||
        f.type === 'image/webp' ||
        lower.endsWith('.pdf') ||
        lower.endsWith('.jpg') ||
        lower.endsWith('.jpeg') ||
        lower.endsWith('.png') ||
        lower.endsWith('.webp')
      );
    });

    if (accepted.length === 0) {
      setPaperUploadError('Upload PDF or scanned image files (JPG, PNG, WebP).');
      return;
    }

    const mapped = accepted.map((file, i) => ({
      id: `paper-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      title: cleanPaperTitle(file.name),
      chapterTag: defaultChapterTag.trim(),
      paperType: defaultPaperType,
      maxMarks: defaultMaxMarks.trim(),
      analyzing: true,
      aiNamed: false,
    }));
    setStagedPaperFiles((prev) => [...prev, ...mapped]);

    // Queue AI content analysis (concurrency 2) with full text + existing batch titles
    const subjectLabel = activeSubject?.name || '';
    void runBatchAnalysis(
      mapped.map((m) => ({ id: m.id, file: m.file })),
      subjectLabel
    );
  };

  const handleReanalyzeStagedPapers = () => {
    if (stagedPaperFiles.length === 0) return;
    setStagedPaperFiles((prev) =>
      prev.map((x) => ({ ...x, analyzing: true, aiNamed: false }))
    );
    void runBatchAnalysis(
      stagedPaperFiles.map((m) => ({ id: m.id, file: m.file })),
      activeSubject?.name || ''
    );
  };

  const handleSaveStagedPapers = async () => {
    if (!activeSubject || stagedPaperFiles.length === 0) return;
    setSavingPapers(true);
    setSaveProgressText(null);
    setPaperUploadError(null);
    try {
      const uploadedAt = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const created: TestPaperRecord[] = [];
      let syncWarning = '';
      for (let i = 0; i < stagedPaperFiles.length; i += 1) {
        const item = stagedPaperFiles[i];
        setSaveProgressText(
          userId
            ? `Syncing ${i + 1} of ${stagedPaperFiles.length} to cloud...`
            : `Saving ${i + 1} of ${stagedPaperFiles.length}...`
        );
        const inferredMime =
          item.file.type ||
          (item.file.name.toLowerCase().endsWith('.pdf')
            ? 'application/pdf'
            : 'image/jpeg');
        const uploadRes = await saveVaultFile(
          item.id,
          item.file,
          inferredMime,
          item.file.name,
          userId
        );
        if (userId && !uploadRes.synced && uploadRes.error) {
          syncWarning = uploadRes.error;
        }
        const parsedMax = Number(item.maxMarks);
        created.push({
          id: item.id,
          subjectId: activeSubject.id,
          title: item.title.trim() || cleanPaperTitle(item.file.name),
          fileName: item.file.name,
          mimeType: inferredMime,
          sizeLabel: formatFileSize(item.file.size),
          pageCount: item.pageCount,
          chapterTag: item.chapterTag.trim() || undefined,
          paperType: item.paperType,
          maxMarks: Number.isFinite(parsedMax) && parsedMax > 0 ? Math.round(parsedMax) : undefined,
          uploadedAt,
          cloudSynced: uploadRes.synced,
          cloudChunkCount: uploadRes.chunkCount || undefined,
          attempts: [],
        });
      }
      onAddTestPapers(activeSubject.id, created);
      setStagedPaperFiles([]);
      setDefaultChapterTag('');
      setDefaultMaxMarks('');
      if (syncWarning) {
        setPaperUploadError(syncWarning);
      }
    } catch (err) {
      setPaperUploadError(
        err instanceof Error ? err.message : 'Could not save papers.'
      );
    } finally {
      setSavingPapers(false);
      setSaveProgressText(null);
    }
  };

  const handleRemovePaper = async (subjectId: string, paperId: string) => {
    await deleteVaultFile(paperId, userId);
    onDeleteTestPaper(subjectId, paperId);
  };

  const handleSmartRenameSavedPaper = async (subject: StudySubject, paper: TestPaperRecord) => {
    if (renamingPaperId) return;
    setRenamingPaperId(paper.id);
    setPaperUploadError(null);
    try {
      const stored = await getVaultFile(paper.id, userId);
      if (!stored?.blob) {
        setPaperUploadError('Open or re-attach this paper first so AI can read it.');
        return;
      }
      const preview = await extractPaperPreviewForAI(
        stored.blob,
        stored.fileName || paper.fileName,
        stored.mimeType || paper.mimeType
      );
      if (!preview?.base64) {
        setPaperUploadError('Could not read pages from this paper.');
        return;
      }
      const existingTitles = (subject.testPapers || [])
        .filter((p) => p.id !== paper.id)
        .map((p) => p.title);
      const data = await callAnalyzePaperAPI({
        imageBase64: preview.base64,
        mimeType: preview.mimeType,
        fileName: paper.fileName,
        currentSubject: subject.name,
        extractedText: preview.extractedText,
        pageCount: preview.pageCount,
        existingTitles,
      });
      onUpdateTestPaperMeta(subject.id, paper.id, {
        title: data.title || paper.title,
        chapterTag: data.chapterTag || paper.chapterTag,
        paperType: data.paperType || paper.paperType,
        docRole: data.docRole || paper.docRole,
        maxMarks: data.maxMarks || paper.maxMarks,
        pageCount: preview.pageCount,
      });
    } catch {
      setPaperUploadError('Could not auto-rename right now. Please try again.');
    } finally {
      setRenamingPaperId(null);
    }
  };

  const handleRetryCloudSyncPaper = async (subjectId: string, paperId: string) => {
    if (!userId || syncingPaperId) return;
    setSyncingPaperId(paperId);
    setPaperUploadError(null);
    try {
      const res = await syncLocalVaultFileToCloud(paperId, userId);
      if (res.synced) {
        onUpdateTestPaperMeta(subjectId, paperId, {
          cloudSynced: true,
          cloudChunkCount: res.chunkCount,
        });
      } else {
        setPaperUploadError('This file is only on the original device — open it there while signed in to sync.');
      }
    } finally {
      setSyncingPaperId(null);
    }
  };

  const handleExtractPaperSource = async (
    paper: TestPaperRecord
  ): Promise<ExtractedPaperSourcePayload> => {
    try {
      const stored = await getVaultFile(paper.id, userId);
      if (stored?.blob) {
        const preview = await extractPaperPreviewForAI(
          stored.blob,
          paper.fileName || paper.title,
          paper.mimeType || stored.mimeType || 'application/pdf'
        );
        if (preview) {
          return {
            title: paper.title,
            chapterTag: paper.chapterTag,
            paperType: paper.paperType,
            extractedText: preview.extractedText,
            previewImageBase64: preview.base64,
            previewImageMimeType: preview.mimeType,
          };
        }
      }
    } catch {
      // Fall back cleanly to paper metadata if binary is not cached locally
    }
    return {
      title: paper.title,
      chapterTag: paper.chapterTag,
      paperType: paper.paperType,
      extractedText: paper.notes || '',
    };
  };

  const openRevisionBuilder = (subjectId?: string | null, note?: RevisionSheetRecord | null) => {
    setRevisionInitialSubjectId(subjectId ?? activeSubject?.id ?? subjects[0]?.id ?? null);
    setRevisionInitialNote(note ?? null);
    setRevisionSheetOpen(true);
  };

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Study"
        subtitle={examBadge}
        actions={
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-surface text-primary border border-outline asaa-card asaa-interactive font-label text-[12px] font-bold"
          >
            <BarChart3 className="w-4 h-4" aria-hidden="true" />
            <span>Weekly report</span>
          </button>
        }
      />

      <main className="px-5 md:px-10 flex flex-col gap-5 md:gap-6">
        {/* Visual Editorial Study Banner */}
        <section
          aria-label="Study workspace overview"
          className="relative rounded-3xl overflow-hidden asaa-card-lg border border-outline/60 min-h-[196px] md:min-h-[212px] flex items-end"
        >
          <img
            src={studyVaultImg}
            alt="Calm study desk with notebooks, geometric shapes, and exam papers"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#1F1F38]/90 via-[#2E2A60]/58 to-[#5750A3]/25" />

          <div className="relative z-10 w-full p-5 md:p-7 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
              <div>
                <h2 className="font-headline text-[22px] leading-[28px] md:text-[26px] md:leading-[32px] font-extrabold text-white">
                  Your exam desk &amp; test vault
                </h2>
                <p className="font-body text-[13px] text-white/85 mt-1 tabular-nums">
                  {subjects.length} subjects · {totalSavedPapers} saved paper
                  {totalSavedPapers === 1 ? '' : 's'} · {totalDoneChapters}/{totalRealChapters} chapters confident
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:max-w-2xl">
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
                className="min-h-[46px] px-3 rounded-2xl bg-white text-on-surface shadow-md flex items-center justify-center gap-1.5 hover:bg-surface-lavender active:scale-[0.97] transition-all font-label text-[13px] font-bold"
              >
                <Play className="w-4 h-4 fill-primary text-primary shrink-0" aria-hidden="true" />
                <span className="truncate">Start study</span>
              </button>

              <button
                type="button"
                onClick={() => openRevisionBuilder(null, null)}
                className="min-h-[46px] px-3 rounded-2xl bg-white/18 text-white border border-white/30 backdrop-blur-md flex items-center justify-center gap-1.5 hover:bg-white/28 active:scale-[0.97] transition-all font-label text-[13px] font-bold"
              >
                <NotebookPen className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Notes &amp; formulas</span>
              </button>

              <button
                type="button"
                onClick={() => setTeacherTopicsOpen(true)}
                className="min-h-[46px] px-3 rounded-2xl bg-white/18 text-white border border-white/30 backdrop-blur-md flex items-center justify-center gap-1.5 hover:bg-white/28 active:scale-[0.97] transition-all font-label text-[13px] font-bold"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Imp topics</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setExtractError(null);
                  setUploadOpen(true);
                }}
                className="min-h-[46px] px-3 rounded-2xl bg-white/18 text-white border border-white/30 backdrop-blur-md flex items-center justify-center gap-1.5 hover:bg-white/28 active:scale-[0.97] transition-all font-label text-[13px] font-bold"
              >
                <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Syllabus</span>
              </button>
            </div>
          </div>
        </section>

        {/* Interactive Subject Filter Bar */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <h2 className="font-title text-[17px] font-bold text-on-surface">
            Subjects
          </h2>
          <div
            role="tablist"
            aria-label="Filter subjects"
            className="inline-flex items-center gap-1 p-1 rounded-full bg-surface border border-outline asaa-card"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'has-tests', label: 'Has tests' },
                { id: 'needs-work', label: 'Needs work' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={subjectFilter === tab.id}
                onClick={() => setSubjectFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-full font-label text-[12px] font-bold transition-all ${
                  subjectFilter === tab.id
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Subject Grid with Circular Mastery Rings */}
        {filteredSubjects.length === 0 ? (
          <div className="rounded-3xl bg-surface border border-outline asaa-card p-8 text-center flex flex-col items-center gap-2">
            <FolderOpen className="w-7 h-7 text-primary/70" aria-hidden="true" />
            <p className="font-title text-[15px] font-bold text-on-surface">
              {subjectFilter === 'has-tests'
                ? 'No test papers uploaded yet'
                : 'Every subject looks caught up!'}
            </p>
            <p className="font-body text-[13px] text-secondary-text">
              {subjectFilter === 'has-tests'
                ? 'Switch back to All and open a subject to add PDFs.'
                : 'Tap any subject in All to practice past papers.'}
            </p>
            <button
              type="button"
              onClick={() => setSubjectFilter('all')}
              className="mt-1 px-4 py-2 rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold hover:opacity-90"
            >
              Show all subjects
            </button>
          </div>
        ) : (
          <section
            aria-label="Subjects"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 md:gap-5"
          >
            {filteredSubjects.map((subject) => {
              const Icon = SUBJECT_ICONS[subject.iconKey];
              const tone = TONE_CLASSES[subject.tone];
              const stats = getSubjectStats(subject);
              const paperCount = subject.testPapers?.length ?? 0;
              const ringSize = 48;
              const strokeWidth = 4.5;
              const radius = (ringSize - strokeWidth) / 2;
              const circumference = 2 * Math.PI * radius;
              const dashOffset = circumference - (stats.percent / 100) * circumference;

              return (
                <div
                  key={subject.id}
                  onClick={() => {
                    setEditingChapter(null);
                    setSubjectTab('chapters');
                    setPaperFilter('all');
                    setPaperSearch('');
                    setStagedPaperFiles([]);
                    setPaperUploadError(null);
                    setActiveSubjectId(subject.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setEditingChapter(null);
                      setSubjectTab('chapters');
                      setPaperFilter('all');
                      setPaperSearch('');
                      setStagedPaperFiles([]);
                      setPaperUploadError(null);
                      setActiveSubjectId(subject.id);
                    }
                  }}
                  className={`group text-left rounded-3xl p-5 border border-outline asaa-card asaa-interactive flex flex-col gap-4 cursor-pointer ${tone.card}`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${tone.iconWrap}`}
                    >
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>

                    {/* Circular SVG Mastery Ring */}
                    <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                      <svg
                        width={ringSize}
                        height={ringSize}
                        className="-rotate-90"
                        aria-hidden="true"
                      >
                        <circle
                          cx={ringSize / 2}
                          cy={ringSize / 2}
                          r={radius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={strokeWidth}
                          className="text-black/10"
                        />
                        <circle
                          cx={ringSize / 2}
                          cy={ringSize / 2}
                          r={radius}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={strokeWidth}
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className={`transition-all duration-500 ease-out ${
                            subject.barTone === 'success' ? 'text-success' : 'text-primary'
                          }`}
                        />
                      </svg>
                      <span className="absolute font-mono text-[10px] font-bold text-on-surface tabular-nums">
                        {stats.percent}%
                      </span>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <span className="block font-title text-[17px] leading-[22px] font-bold text-on-surface truncate">
                      {subject.shortName}
                    </span>
                    <span className="block font-body text-[12px] text-secondary-text mt-1 truncate">
                      {!stats.hasReal
                        ? 'Add syllabus'
                        : stats.left === 0
                          ? 'All chapters done'
                          : `${stats.left} chapter${stats.left === 1 ? '' : 's'} left`}
                      {subject.examDate ? ` · ${subject.examDate}` : ''}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-black/6">
                    <span className="font-body text-[12px] font-semibold text-secondary-text tabular-nums">
                      {paperCount} saved paper{paperCount === 1 ? '' : 's'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingChapter(null);
                        setSubjectTab('tests');
                        setPaperFilter('all');
                        setPaperSearch('');
                        setStagedPaperFiles([]);
                        setPaperUploadError(null);
                        setActiveSubjectId(subject.id);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/80 text-primary font-label text-[11px] font-bold border border-outline hover:bg-white transition-colors"
                    >
                      <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tests</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Smart Auto-Sort Vault + Teacher Topics Quick Strip */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="bg-surface rounded-3xl p-4 sm:p-5 border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                <FolderOpen className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-title text-[15.5px] font-bold text-on-surface truncate">
                  Smart Sort Upload
                </h2>
                <p className="font-body text-[12px] text-secondary-text truncate">
                  Auto-sorts subjects · Q-Papers vs Keys
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSmartSortOpen(true)}
              className="min-h-[42px] px-4 rounded-full bg-primary text-on-primary clay-btn font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add PDFs</span>
            </button>
          </div>

          <div className="bg-surface rounded-3xl p-4 sm:p-5 border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-surface-cream text-warning flex items-center justify-center shrink-0">
                <CalendarClock className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h2 className="font-title text-[15.5px] font-bold text-on-surface truncate">
                  Exam Day Planner
                </h2>
                <p className="font-body text-[12px] text-secondary-text truncate">
                  Turn topics into daily roadmap
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTopicPlanOpen(true)}
              className="min-h-[42px] px-4 rounded-full bg-surface-lavender text-primary border border-outline font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Plan</span>
            </button>
          </div>
        </section>

        {/* Revision Engine Queue (only shown when real chapters exist) */}
        {revisionQueue.length > 0 && (
          <section className="bg-surface-cream rounded-3xl p-5 md:p-6 border border-outline asaa-card flex flex-col gap-3">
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {revisionQueue.map((item) => (
                <button
                  key={`${item.subjectId}-${item.chapter.id}`}
                  type="button"
                  onClick={() => {
                    const sub = subjects.find((s) => s.id === item.subjectId);
                    onStartStudying(sub, item.chapter);
                  }}
                  className="text-left bg-surface rounded-2xl p-4 border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-title text-[14px] font-bold text-on-surface truncate">
                      {item.subjectName} · {item.chapter.title}
                    </p>
                    <p className="font-body text-[12px] text-secondary-text truncate mt-0.5">
                      {item.reason}
                    </p>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                    <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
      </main>

      {/* Subject Chapters & Tests/Papers Bottom Sheet */}
      <BottomSheet
        open={Boolean(activeSubject)}
        onClose={() => {
          setActiveSubjectId(null);
          setEditingChapter(null);
          setNewChapterTitle('');
          setStagedPaperFiles([]);
          setPaperUploadError(null);
        }}
        title={activeSubject?.name ?? 'Subject'}
        maxWidthClass="max-w-xl"
        tall
      >
        {activeSubject && !editingChapter && (
          <div className="flex flex-col gap-gutter-md">
            {/* Segmented Tab Switch: Chapters | Tests & Papers | Notes & Formulas */}
            <div className="grid grid-cols-3 gap-1 p-1 rounded-full bg-background border border-outline -mt-1">
              <button
                type="button"
                onClick={() => setSubjectTab('chapters')}
                className={`min-h-[40px] rounded-full font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  subjectTab === 'chapters'
                    ? 'bg-surface text-primary shadow-sm border border-outline'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Chapters</span>
              </button>
              <button
                type="button"
                onClick={() => setSubjectTab('tests')}
                className={`min-h-[40px] rounded-full font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  subjectTab === 'tests'
                    ? 'bg-surface-lavender text-primary shadow-sm border border-outline'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Tests ({activeSubject.testPapers?.length ?? 0})
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSubjectTab('notes')}
                className={`min-h-[40px] rounded-full font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  subjectTab === 'notes'
                    ? 'bg-surface-lavender text-primary shadow-sm border border-outline'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <NotebookPen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Notes ({activeSubject.revisionNotes?.length ?? 0})
                </span>
              </button>
            </div>

            {subjectTab === 'chapters' ? (
              <>
                <p className="font-body text-[12px] text-secondary-text -mt-1">
                  Tap a chapter to track status, weak topics, practice counts, or Khan Academy links.
                </p>
                <div className="flex flex-col gap-gutter-sm">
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-title text-[15px] leading-[20px] font-bold truncate">
                              {chapter.title}
                            </span>
                            {chapter.isPractical && (
                              <span className="px-2 py-0.5 rounded-full bg-surface text-primary font-label text-[10px] font-bold border border-outline">
                                Practical
                              </span>
                            )}
                            {chapter.uncertain && (
                              <span className="px-2 py-0.5 rounded-full bg-surface-peach text-on-surface-peach font-label text-[10px] font-bold">
                                Review
                              </span>
                            )}
                          </div>
                          {(chapter.unit || chapter.subtopics?.length || chapter.weakTopics || chapter.khanAcademyUrl || chapter.mistakesCount > 0) && (
                            <span className="block font-body text-[11px] opacity-75 truncate mt-0.5">
                              {chapter.unit ? `${chapter.unit} · ` : ''}
                              {chapter.subtopics && chapter.subtopics.length > 0
                                ? `${chapter.subtopics.length} subtopics · `
                                : ''}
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
              </>
            ) : subjectTab === 'tests' ? (
              /* TESTS & QUESTION PAPERS VAULT TAB */
              <div className="flex flex-col gap-3">
                {/* Compact Visual Upload Tile */}
                <label className="w-full py-3.5 px-4 rounded-2xl border-2 border-dashed border-primary/35 bg-surface-lavender/35 hover:bg-surface-lavender/60 transition-colors flex items-center justify-center gap-2.5 cursor-pointer">
                  <span className="w-9 h-9 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                    <Plus className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="font-title text-[14px] font-bold text-primary">
                    Add test PDFs or photos
                  </span>
                  <input
                    type="file"
                    accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={handleStageTestFiles}
                  />
                </label>

                {/* Cross-device sync status strip */}
                {authEmail ? (
                  <div className="rounded-xl bg-surface-sage/50 border border-outline px-3 py-2 flex items-center gap-2">
                    <CloudCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                    <span className="font-body text-[11.5px] text-on-surface truncate">
                      Cloud sync on (<strong className="font-bold">{authEmail}</strong>) · opens on phone &amp; desktop
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-surface-peach/55 border border-outline px-3 py-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <CloudUpload className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
                      <span className="font-body text-[11.5px] text-on-surface truncate">
                        Sign in to sync papers between phone &amp; desktop
                      </span>
                    </div>
                    {onSignIn && (
                      <button
                        type="button"
                        onClick={onSignIn}
                        className="px-3 py-1 rounded-full bg-primary text-on-primary font-label text-[11px] font-bold shrink-0"
                      >
                        Sign in
                      </button>
                    )}
                  </div>
                )}

                {paperUploadError && (
                  <div className="rounded-xl bg-surface-peach text-on-surface-peach px-3 py-2 text-[12px] font-body flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{paperUploadError}</span>
                  </div>
                )}

                {/* Batch Staging Form before saving to IndexedDB + Cloud */}
                {stagedPaperFiles.length > 0 && (
                  <div className="rounded-2xl bg-surface-cream border border-outline p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-label text-[12px] font-bold text-on-surface inline-flex items-center gap-1.5">
                        {stagedPaperFiles.some((f) => f.analyzing) ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                            <span>
                              AI analyzing {stagedPaperFiles.filter((f) => f.aiNamed).length + 1} of{' '}
                              {stagedPaperFiles.length}...
                            </span>
                          </>
                        ) : (
                          <span>
                            Ready to save {stagedPaperFiles.length} file
                            {stagedPaperFiles.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-2.5">
                        {!stagedPaperFiles.some((f) => f.analyzing) && (
                          <button
                            type="button"
                            onClick={handleReanalyzeStagedPapers}
                            className="inline-flex items-center gap-1 font-label text-[11px] font-bold text-primary hover:underline"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Re-name with AI</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setStagedPaperFiles([])}
                          className="font-label text-[11px] font-bold text-secondary-text hover:text-error"
                        >
                          Clear all
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <SelectDropdown
                        size="sm"
                        ariaLabel="Apply paper type to all"
                        value={defaultPaperType}
                        onChange={(v) => {
                          const val = v as TestPaperType;
                          setDefaultPaperType(val);
                          setStagedPaperFiles((prev) =>
                            prev.map((item) => ({ ...item, paperType: val }))
                          );
                        }}
                        options={PAPER_TYPE_OPTIONS.map((opt) => ({
                          value: opt.value,
                          label: opt.label,
                        }))}
                        className="bg-surface"
                      />
                      <input
                        type="text"
                        list={`chapters-${activeSubject.id}`}
                        value={defaultChapterTag}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDefaultChapterTag(val);
                          setStagedPaperFiles((prev) =>
                            prev.map((item) => ({ ...item, chapterTag: val }))
                          );
                        }}
                        placeholder="Chapter (e.g. Probability)"
                        className="rounded-lg border border-outline bg-surface px-2 py-1.5 font-body text-[11px]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={200}
                        value={defaultMaxMarks}
                        onChange={(e) => {
                          const val = e.target.value;
                          setDefaultMaxMarks(val);
                          setStagedPaperFiles((prev) =>
                            prev.map((item) => ({ ...item, maxMarks: val }))
                          );
                        }}
                        placeholder="Marks (e.g. 20)"
                        className="rounded-lg border border-outline bg-surface px-2 py-1.5 font-mono text-[11px]"
                      />
                    </div>
                    <datalist id={`chapters-${activeSubject.id}`}>
                      {activeSubject.chapters
                        .filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'))
                        .map((c) => (
                          <option key={c.id} value={c.title} />
                        ))}
                    </datalist>

                    <div className="flex flex-col gap-1.5 max-h-40 overflow-y-auto">
                      {stagedPaperFiles.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center gap-2 rounded-lg bg-surface border border-outline px-2.5 py-1.5"
                        >
                          {item.analyzing ? (
                            <Loader2 className="w-3.5 h-3.5 text-primary shrink-0 animate-spin" />
                          ) : item.aiNamed ? (
                            <Sparkles className="w-3.5 h-3.5 text-primary shrink-0" />
                          ) : (
                            <FileText className="w-3.5 h-3.5 text-primary shrink-0" />
                          )}
                          <div className="flex-1 min-w-0">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) =>
                                setStagedPaperFiles((prev) =>
                                  prev.map((x) =>
                                    x.id === item.id ? { ...x, title: e.target.value } : x
                                  )
                                )
                              }
                              className="w-full min-w-0 font-body text-[12px] font-semibold text-on-surface bg-transparent focus:outline-none"
                            />
                            {(item.analyzing || item.chapterTag) && (
                              <span className="block font-label text-[10px] text-secondary-text truncate">
                                {item.analyzing
                                  ? 'AI naming paper...'
                                  : `Tag: ${item.chapterTag}${item.maxMarks ? ` · ${item.maxMarks}m` : ''}`}
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-[10px] text-secondary-text shrink-0">
                            {formatFileSize(item.file.size)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setStagedPaperFiles((prev) =>
                                prev.filter((x) => x.id !== item.id)
                              )
                            }
                            aria-label="Remove staged file"
                            className="text-secondary-text hover:text-error"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>

                    <button
                      type="button"
                      disabled={savingPapers}
                      onClick={handleSaveStagedPapers}
                      className="w-full min-h-[42px] rounded-full bg-primary text-on-primary font-label text-[12px] font-bold clay-btn disabled:opacity-50 inline-flex items-center justify-center gap-1.5"
                    >
                      {savingPapers ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{saveProgressText || 'Saving papers...'}</span>
                        </>
                      ) : (
                        <span>
                          Save {stagedPaperFiles.length} paper{stagedPaperFiles.length > 1 ? 's' : ''} to {activeSubject.shortName}
                        </span>
                      )}
                    </button>
                  </div>
                )}

                {/* Separate Question Papers vs Answer Keys vs Notes + exam type chips */}
                {(activeSubject.testPapers?.length ?? 0) > 0 && (
                  <>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-background border border-outline">
                      {(
                        [
                          { id: 'all', label: 'All' },
                          {
                            id: 'question-paper',
                            label: `Q-Papers (${(activeSubject.testPapers ?? []).filter((p) => (p.docRole || 'question-paper') === 'question-paper').length})`,
                          },
                          {
                            id: 'answer-key',
                            label: `Keys (${(activeSubject.testPapers ?? []).filter((p) => p.docRole === 'answer-key').length})`,
                          },
                        ] as const
                      ).map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setDocRoleFilter(r.id)}
                          className={`min-h-[34px] rounded-lg font-label text-[11px] font-bold transition-colors truncate px-1 ${
                            docRoleFilter === r.id
                              ? 'bg-primary text-on-primary shadow-sm'
                              : 'text-secondary-text hover:text-on-surface'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                      <button
                        type="button"
                        onClick={() => setPaperFilter('all')}
                        className={`px-3 py-1 rounded-full font-label text-[11px] font-bold border whitespace-nowrap ${
                          paperFilter === 'all'
                            ? 'bg-surface-lavender text-primary border-primary/40'
                            : 'bg-background text-secondary-text border-outline'
                        }`}
                      >
                        All types
                      </button>
                      {PAPER_TYPE_OPTIONS.filter((opt) =>
                        (activeSubject.testPapers || []).some((p) => p.paperType === opt.value)
                      ).map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setPaperFilter(opt.value)}
                          className={`px-3 py-1 rounded-full font-label text-[11px] font-bold border whitespace-nowrap ${
                            paperFilter === opt.value
                              ? 'bg-surface-lavender text-primary border-primary/40'
                              : 'bg-background text-secondary-text border-outline'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    {(activeSubject.testPapers?.length ?? 0) > 2 && (
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={paperSearch}
                          onChange={(e) => setPaperSearch(e.target.value)}
                          placeholder="Search by title or chapter (e.g. Probability)..."
                          className="w-full rounded-xl border border-outline bg-background pl-8 pr-3 py-2 font-body text-[12px]"
                        />
                      </div>
                    )}
                  </>
                )}

                {/* Saved Paper Cards */}
                {(() => {
                  const allPapers = activeSubject.testPapers ?? [];
                  const query = paperSearch.trim().toLowerCase();
                  const filtered = allPapers.filter((p) => {
                    const role = p.docRole || 'question-paper';
                    if (docRoleFilter !== 'all' && role !== docRoleFilter) return false;
                    if (paperFilter !== 'all' && p.paperType !== paperFilter) return false;
                    if (
                      query &&
                      !p.title.toLowerCase().includes(query) &&
                      !(p.chapterTag || '').toLowerCase().includes(query) &&
                      !p.fileName.toLowerCase().includes(query)
                    ) {
                      return false;
                    }
                    return true;
                  });

                  if (allPapers.length === 0) {
                    return (
                      <div className="rounded-2xl bg-background border border-outline p-6 text-center flex flex-col items-center gap-2">
                        <FolderOpen className="w-8 h-8 text-primary/50" />
                        <p className="font-title text-[14px] font-bold text-on-surface">
                          No papers yet
                        </p>
                      </div>
                    );
                  }

                  if (filtered.length === 0) {
                    return (
                      <p className="font-body text-[12px] text-secondary-text text-center py-4">
                        No matches
                      </p>
                    );
                  }

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {filtered.map((paper) => {
                        const latestAttempt = paper.attempts[0];
                        const pct = latestAttempt?.percentage ?? 0;
                        const ringR = 14;
                        const ringC = 2 * Math.PI * ringR;
                        const ringOffset = ringC - (Math.min(100, Math.max(0, pct)) / 100) * ringC;
                        return (
                          <div
                            key={paper.id}
                            className="rounded-2xl bg-background border border-outline p-3 flex flex-col gap-2.5 hover:border-primary/40 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setPracticing({ subjectId: activeSubject.id, paperId: paper.id })
                              }
                              className="w-full text-left flex items-start gap-2.5"
                            >
                              {latestAttempt ? (
                                <div className="relative w-9 h-9 shrink-0 flex items-center justify-center">
                                  <svg width={36} height={36} className="-rotate-90" aria-hidden="true">
                                    <circle
                                      cx={18}
                                      cy={18}
                                      r={ringR}
                                      fill="none"
                                      stroke="currentColor"
                                      strokeWidth={3.5}
                                      className="text-outline/50"
                                    />
                                    <circle
                                      cx={18}
                                      cy={18}
                                      r={ringR}
                                      fill="none"
                                      stroke={pct >= 75 ? '#3B8F63' : pct >= 45 ? '#C87B2F' : '#C24B4B'}
                                      strokeWidth={3.5}
                                      strokeLinecap="round"
                                      strokeDasharray={ringC}
                                      strokeDashoffset={ringOffset}
                                    />
                                  </svg>
                                  <span className="absolute font-mono text-[9px] font-bold text-on-surface tabular-nums">
                                    {pct}%
                                  </span>
                                </div>
                              ) : (
                                <span className="w-9 h-9 rounded-xl bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                                  <FileText className="w-4 h-4" />
                                </span>
                              )}
                              <div className="min-w-0 flex-1">
                                <span className="flex items-center gap-1 font-title text-[13.5px] font-bold text-on-surface leading-snug">
                                  <span className="truncate">{paper.title}</span>
                                  {paper.cloudSynced && (
                                    <CloudCheck
                                      className="w-3.5 h-3.5 text-success shrink-0"
                                      aria-label="Synced across devices"
                                    />
                                  )}
                                </span>
                                <span className="block font-body text-[11px] text-secondary-text truncate mt-0.5">
                                  {paper.docRole === 'answer-key'
                                    ? 'Answer Key'
                                    : paper.docRole === 'notes'
                                      ? 'Notes'
                                      : PAPER_TYPE_LABEL_MAP[paper.paperType]}
                                  {paper.chapterTag ? ` · ${paper.chapterTag}` : ''}
                                  {paper.pageCount ? ` · ${paper.pageCount}p` : ''}
                                </span>
                              </div>
                            </button>

                            <div className="flex items-center justify-between gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setPracticing({ subjectId: activeSubject.id, paperId: paper.id })
                                }
                                className="flex-1 h-9 rounded-full bg-primary text-on-primary font-label text-[12px] font-bold clay-btn inline-flex items-center justify-center gap-1.5"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Practice</span>
                              </button>
                              {userId && !paper.cloudSynced && (
                                <button
                                  type="button"
                                  disabled={syncingPaperId === paper.id}
                                  onClick={() => handleRetryCloudSyncPaper(activeSubject.id, paper.id)}
                                  title="Sync to cloud now"
                                  aria-label={`Sync ${paper.title} to cloud`}
                                  className="w-9 h-9 rounded-full bg-surface border border-outline flex items-center justify-center text-warning hover:text-primary shrink-0 disabled:opacity-50"
                                >
                                  {syncingPaperId === paper.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <CloudUpload className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}
                              <button
                                type="button"
                                disabled={renamingPaperId === paper.id}
                                onClick={() => handleSmartRenameSavedPaper(activeSubject, paper)}
                                title="Smart AI rename from content"
                                aria-label={`AI rename ${paper.title}`}
                                className="w-9 h-9 rounded-full bg-surface border border-outline flex items-center justify-center text-primary hover:bg-surface-lavender shrink-0 disabled:opacity-50"
                              >
                                {renamingPaperId === paper.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Sparkles className="w-3.5 h-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemovePaper(activeSubject.id, paper.id)}
                                aria-label={`Delete ${paper.title}`}
                                className="w-9 h-9 rounded-full bg-surface border border-outline flex items-center justify-center text-secondary-text hover:text-error shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            ) : null}

            {subjectTab === 'notes' && (
              <div className="flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => openRevisionBuilder(activeSubject.id, null)}
                  className="w-full min-h-[48px] px-4 rounded-full bg-primary text-on-primary clay-btn font-label text-[13px] font-bold inline-flex items-center justify-center gap-2"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Create revision notes &amp; formula sheet</span>
                </button>

                {(activeSubject.revisionNotes?.length ?? 0) === 0 ? (
                  <div className="rounded-2xl bg-background border border-outline p-5 text-center flex flex-col items-center gap-1.5">
                    <NotebookPen className="w-6 h-6 text-primary/70" aria-hidden="true" />
                    <p className="font-title text-[14px] font-bold text-on-surface">
                      No saved notes for {activeSubject.shortName} yet
                    </p>
                    <p className="font-body text-[12px] text-secondary-text max-w-sm">
                      AI reads your uploaded syllabus, chapters, and test papers to build concise formula cards &amp; notes.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2.5">
                    {(activeSubject.revisionNotes ?? []).map((note) => (
                      <div
                        key={note.id}
                        className="rounded-2xl bg-surface border border-outline p-3.5 asaa-card flex items-center justify-between gap-3"
                      >
                        <button
                          type="button"
                          onClick={() => openRevisionBuilder(activeSubject.id, note)}
                          className="flex-1 min-w-0 text-left flex flex-col gap-1"
                        >
                          <span className="font-title text-[14px] font-bold text-on-surface truncate">
                            {note.title}
                          </span>
                          <span className="font-body text-[11.5px] text-secondary-text truncate">
                            {note.formulas.length} formulas · {note.keyConcepts.length} topic notes ·{' '}
                            {note.createdAt}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteRevisionNote(activeSubject.id, note.id)}
                          aria-label={`Delete ${note.title}`}
                          className="min-h-[44px] min-w-[44px] rounded-full bg-background border border-outline flex items-center justify-center text-secondary-text hover:text-error shrink-0"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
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
                  onClick={() => {
                    if (st === 'completed' && !canMarkChapterConfident(editingChapter)) {
                      setMasteryWarning(
                        'Before marking Confident, add at least 1 practice session, check Active recall, or record a test score.'
                      );
                      return;
                    }
                    setMasteryWarning(null);
                    setEditingChapter({ ...editingChapter, status: st });
                  }}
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

            {masteryWarning && (
              <div className="bg-surface-peach text-on-surface-peach rounded-xl px-3 py-2 text-[12px] font-body flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{masteryWarning}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-gutter-sm">
              <div className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Difficulty</span>
                <SelectDropdown
                  size="sm"
                  ariaLabel="Difficulty"
                  value={editingChapter.difficulty}
                  onChange={(v) =>
                    setEditingChapter({
                      ...editingChapter,
                      difficulty: v as StudyChapter['difficulty'],
                    })
                  }
                  options={[
                    { value: 'easy', label: 'Easy' },
                    { value: 'medium', label: 'Medium' },
                    { value: 'hard', label: 'Hard' },
                  ]}
                />
              </div>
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm items-center">
              <label className="flex items-center gap-2 rounded-xl border border-outline bg-background px-3 py-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editingChapter.activeRecallDone)}
                  onChange={(e) => {
                    setMasteryWarning(null);
                    setEditingChapter({ ...editingChapter, activeRecallDone: e.target.checked });
                  }}
                  className="w-4 h-4 accent-primary"
                />
                <span className="font-label text-[12px] font-bold text-on-surface">
                  Active recall completed
                </span>
              </label>
              <input
                type="text"
                value={editingChapter.testScoreNote || ''}
                onChange={(e) => {
                  setMasteryWarning(null);
                  setEditingChapter({ ...editingChapter, testScoreNote: e.target.value });
                }}
                placeholder="Test / quiz score (e.g., 16/20)"
                className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[12px]"
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Weak topics / error tracking notes
              </span>
              <textarea
                rows={3}
                value={editingChapter.errorNotes ?? editingChapter.weakTopics ?? ''}
                onChange={(e) =>
                  setEditingChapter({
                    ...editingChapter,
                    errorNotes: e.target.value,
                    weakTopics: e.target.value,
                  })
                }
                placeholder="Note exact mistakes, missed derivations, or questions to redo..."
                className="w-full min-h-[92px] shrink-0 rounded-2xl border border-outline-strong/70 bg-background p-3.5 font-body text-[14.5px] leading-relaxed focus:border-primary focus:bg-surface outline-none resize-y"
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
        title="Import syllabus"
        maxWidthClass="max-w-2xl"
        tall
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
                    ? 'Reading entire syllabus carefully...'
                    : 'Choose PDF, DOCX, CSV/TSV, JPG, PNG, WebP, or TXT'}
                </span>
                <span className="font-body text-[12px] text-secondary-text text-center">
                  Original file info is kept. You review &amp; edit every chapter before saving.
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx,.csv,.tsv,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/csv,text/tab-separated-values,image/jpeg,image/png,image/webp,.txt,.md"
                  className="hidden"
                  disabled={extracting}
                  onChange={handleFileChange}
                />
              </label>

              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label
                    htmlFor="study-paste-syllabus"
                    className="font-label text-[12.5px] font-bold text-on-surface"
                  >
                    Or paste syllabus text
                  </label>
                  <PasteActions value={pastedSyllabus} onChange={setPastedSyllabus} />
                </div>
                <textarea
                  id="study-paste-syllabus"
                  rows={5}
                  value={pastedSyllabus}
                  onChange={(e) => setPastedSyllabus(e.target.value)}
                  placeholder="Paste subjects, chapters, units, practicals & exam dates..."
                  className="w-full min-h-[136px] shrink-0 rounded-2xl border border-outline-strong/70 bg-background p-3.5 font-body text-[15px] leading-relaxed focus:border-primary focus:bg-surface outline-none resize-y"
                />
                {pastedSyllabus.trim() && (
                  <button
                    type="button"
                    disabled={extracting}
                    onClick={handleExtractFromPaste}
                    className="self-end min-h-[42px] px-5 rounded-full bg-primary text-on-primary clay-btn font-label text-[13px] font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Extract &amp; preview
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
                    Saved syllabi
                  </span>
                  {syllabusFiles.map((file) => (
                    <div
                      key={file.id}
                      className="flex flex-col gap-2 p-gutter-md rounded-xl bg-surface-cream border border-outline"
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          <FileText className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <p className="font-body text-[13px] font-bold text-on-surface truncate">
                              {file.name}
                            </p>
                            <p className="font-body text-[12px] text-secondary-text">
                              {file.sizeLabel}
                              {file.chapterCount ? ` · ${file.chapterCount} items` : ''}
                              {` · ${file.verified ? 'Verified' : 'Pending'} · ${file.uploadedAt}`}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          {file.rawTextPreview && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewRawFile(previewRawFile?.id === file.id ? null : file)
                              }
                              className="px-2.5 py-1 rounded-full bg-surface text-primary border border-outline font-label text-[11px] font-bold"
                            >
                              {previewRawFile?.id === file.id ? 'Hide' : 'Original'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteSyllabus(file.id)}
                            aria-label={`Remove ${file.name}`}
                            className="w-8 h-8 rounded-full flex items-center justify-center text-secondary-text hover:text-error shrink-0"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                      {previewRawFile?.id === file.id && file.rawTextPreview && (
                        <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap rounded-lg bg-background p-2.5 border border-outline font-mono text-[11px] text-secondary-text">
                          {file.rawTextPreview}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            /* Interactive Preview Editor before saving — prevents duplicates & flags uncertain lines */
            <div className="flex flex-col gap-gutter-sm">
              <div className="bg-surface-sage text-on-surface-sage rounded-xl p-gutter-md flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="font-label text-[13px] font-bold">
                  Review &amp; edit {(pendingDraft.items || []).filter((i) => i.include).length} extracted items before saving
                </span>
              </div>

              {pendingDraft.extractedTextSummary && (
                <p className="font-body text-[12px] text-secondary-text">
                  {pendingDraft.extractedTextSummary}
                </p>
              )}

              {pendingDraft.uncertainSections && pendingDraft.uncertainSections.length > 0 && (
                <div className="bg-surface-peach text-on-surface-peach rounded-xl p-3 border border-outline flex flex-col gap-1">
                  <span className="font-label text-[12px] font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Unclear sections flagged (not guessed)
                  </span>
                  {pendingDraft.uncertainSections.map((sec, idx) => (
                    <p key={idx} className="font-body text-[12px]">
                      • {sec}
                    </p>
                  ))}
                </div>
              )}

              {pendingDraft.deadlines && pendingDraft.deadlines.length > 0 && (
                <div className="bg-surface-lavender rounded-xl p-3 border border-outline-strong flex flex-wrap gap-1.5 items-center">
                  <span className="font-label text-[11px] font-bold text-primary mr-1">
                    Explicit dates found:
                  </span>
                  {pendingDraft.deadlines.map((dl, idx) => (
                    <span
                      key={idx}
                      className="px-2 py-0.5 rounded-full bg-surface text-on-surface font-mono text-[11px]"
                    >
                      {dl.label}: {dl.date}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex flex-col gap-2">
                {(pendingDraft.items || []).length === 0 ? (
                  <p className="font-body text-[13px] text-secondary-text">
                    No chapters were clearly detected in this file. Try a clearer photo or paste the text directly.
                  </p>
                ) : (
                  (pendingDraft.items || []).map((item) => {
                    const isDup = existingChapterTitles.has(
                      `${item.subjectName.toLowerCase()}::${item.title.toLowerCase().trim()}`
                    );
                    return (
                      <div
                        key={item.id}
                        className={`rounded-xl p-2.5 border flex flex-col gap-1.5 ${
                          !item.include
                            ? 'bg-background/50 border-outline opacity-60'
                            : item.uncertain
                              ? 'bg-surface-peach/50 border-outline-strong'
                              : 'bg-background border-outline'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={item.include}
                            onChange={(e) =>
                              updateDraftItem(item.id, { include: e.target.checked })
                            }
                            aria-label={`Include ${item.title}`}
                            className="w-4 h-4 accent-primary shrink-0"
                          />
                          <SelectDropdown
                            size="sm"
                            ariaLabel="Subject"
                            value={item.subjectName}
                            onChange={(v) => updateDraftItem(item.id, { subjectName: v })}
                            options={[
                              ...SUBJECT_OPTIONS.map((opt) => ({ value: opt, label: opt })),
                              ...(!SUBJECT_OPTIONS.includes(item.subjectName)
                                ? [{ value: item.subjectName, label: item.subjectName }]
                                : []),
                            ]}
                            className="bg-surface text-primary w-auto min-w-[116px] shrink-0"
                          />
                          <input
                            type="text"
                            value={item.title}
                            onChange={(e) => updateDraftItem(item.id, { title: e.target.value })}
                            aria-label="Chapter title"
                            className="flex-1 min-w-0 rounded-lg border border-outline bg-surface px-2.5 py-1 font-body text-[12px] text-on-surface"
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 pl-6 text-[11px] font-body text-secondary-text">
                          {item.unit && <span>{item.unit}</span>}
                          {item.isPractical && (
                            <span className="px-1.5 py-0.5 rounded-full bg-surface-lavender text-primary font-label font-bold text-[10px]">
                              Practical
                            </span>
                          )}
                          {isDup && (
                            <span className="px-1.5 py-0.5 rounded-full bg-surface-sage text-on-surface-sage font-label font-bold text-[10px]">
                              Already in syllabus (progress kept)
                            </span>
                          )}
                          {item.uncertain && (
                            <span className="px-1.5 py-0.5 rounded-full bg-surface-peach text-on-surface-peach font-label font-bold text-[10px]">
                              Unclear: {item.uncertainNote || 'please verify'}
                            </span>
                          )}
                          {item.subtopics && item.subtopics.length > 0 && (
                            <span className="truncate max-w-full">
                              Topics: {item.subtopics.join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="grid grid-cols-2 gap-gutter-sm sticky bottom-0 bg-surface pt-2">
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
                  disabled={
                    (pendingDraft.items || []).filter((it) => it.include && it.title.trim())
                      .length === 0
                  }
                  onClick={handleConfirmDraft}
                  className="min-h-[46px] rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn disabled:opacity-45"
                >
                  Confirm &amp; link syllabus
                </button>
              </div>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Weekly Academic Weakness Report */}
      <BottomSheet
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Weekly academic report"
        maxWidthClass="max-w-lg"
        tall
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {subjects.map((s) => {
              const stats = getSubjectStats(s);
              return (
                <div
                  key={s.id}
                  className="rounded-xl bg-background border border-outline p-2.5 flex flex-col gap-1"
                >
                  <span className="font-label text-[11px] font-bold text-on-surface truncate">
                    {s.shortName}
                  </span>
                  <span className="font-mono text-[12px] text-primary font-bold tabular-nums">
                    {stats.hasReal ? `${stats.percent}%` : 'No syllabus'}
                  </span>
                  {stats.hasReal && (
                    <span className="font-body text-[11px] text-secondary-text">
                      {stats.left} not confident
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2">
            <span className="font-label text-[12px] font-bold text-secondary-text uppercase tracking-wider">
              Weakest areas to target first
            </span>
            {weakChaptersReport.length === 0 ? (
              <p className="font-body text-[13px] text-secondary-text">
                No syllabus chapters flagged yet. Upload your real syllabus and log practice/mistakes to see weak areas here.
              </p>
            ) : (
              weakChaptersReport.slice(0, 8).map((entry) => (
                <div
                  key={`${entry.subjectName}-${entry.chapter.id}`}
                  className="rounded-xl bg-surface-peach/50 border border-outline p-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-title text-[13px] font-bold text-on-surface truncate">
                      {entry.subjectName} · {entry.chapter.title}
                    </p>
                    <p className="font-body text-[11px] text-secondary-text truncate">
                      {STATUS_META[entry.chapter.status].label} · {entry.chapter.difficulty} ·{' '}
                      {entry.chapter.practiceCount} practiced · {entry.chapter.mistakesCount} mistakes
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const sub = subjects.find((s) => s.shortName === entry.subjectName);
                      setReportOpen(false);
                      onStartStudying(sub, entry.chapter);
                    }}
                    className="px-2.5 py-1 rounded-full bg-surface text-primary border border-outline font-label text-[11px] font-bold shrink-0"
                  >
                    Revise
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </BottomSheet>

      {/* AI Topic Mastery Study Plan */}
      <TopicPlanSheet
        open={topicPlanOpen}
        onClose={() => setTopicPlanOpen(false)}
        subjects={subjects}
        defaultSubject={activeSubject?.name}
        defaultExamDate={activeSubject?.examDate || examDate}
        onAddTasks={(tasks) => {
          onAddPlanTasks?.(tasks);
        }}
      />

      {/* AI Revision Notes & Formula Sheet */}
      <RevisionNotesSheet
        open={revisionSheetOpen}
        onClose={() => setRevisionSheetOpen(false)}
        subjects={subjects}
        syllabusFiles={syllabusFiles}
        initialSubjectId={revisionInitialSubjectId}
        initialNote={revisionInitialNote}
        onExtractPaperSource={handleExtractPaperSource}
        onSaveNote={onSaveRevisionNote}
      />

      {/* Smart Multi-Subject Auto-Sorter (Q-Papers vs Answer Keys) */}
      <SmartFileSorterModal
        open={smartSortOpen}
        onClose={() => setSmartSortOpen(false)}
        subjects={subjects}
        defaultSubjectId={activeSubject?.id}
        userId={userId}
        onExtractPreview={extractPaperPreviewForAI}
        onSaveSorted={onAddSortedPapers}
      />

      {/* Teacher's Important Topics Resource + Papers + Quiz Lab */}
      <TeacherTopicsModal
        open={teacherTopicsOpen}
        onClose={() => setTeacherTopicsOpen(false)}
        subjects={subjects}
        defaultSubjectId={activeSubject?.id}
        onPracticeSavedPaper={(subjectId, paperId) => {
          setPracticing({ subjectId, paperId });
        }}
        onOpenFormulaSheet={(subjectId) => openRevisionBuilder(subjectId, null)}
      />

      {/* Distraction-Free Fullscreen Test Practice Viewer */}
      {practicingSubject && practicingPaper && (
        <TestPracticeModal
          userId={userId}
          subject={practicingSubject}
          paper={practicingPaper}
          nextPaper={nextPracticingPaper}
          onClose={() => setPracticing(null)}
          onSelectNextPaper={() => {
            if (nextPracticingPaper) {
              setPracticing({
                subjectId: practicingSubject.id,
                paperId: nextPracticingPaper.id,
              });
            }
          }}
          onRecordAttempt={(attempt) =>
            onRecordTestAttempt(practicingSubject.id, practicingPaper.id, attempt)
          }
          onUpdatePageCount={(pageCount) =>
            onUpdateTestPaperMeta(practicingSubject.id, practicingPaper.id, { pageCount })
          }
          onUpdateCloudSync={(synced, chunkCount) =>
            onUpdateTestPaperMeta(practicingSubject.id, practicingPaper.id, {
              cloudSynced: synced,
              cloudChunkCount: chunkCount,
            })
          }
        />
      )}
    </div>
  );
}
