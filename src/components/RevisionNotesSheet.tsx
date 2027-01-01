import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileText,
  FlaskConical,
  Loader2,
  Paperclip,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { PasteActions } from './PasteActions';
import { SelectDropdown } from './SelectDropdown';
import {
  RevisionSheetMode,
  RevisionSheetRecord,
  StudySubject,
  SyllabusFile,
  TestPaperRecord,
} from '../types';

export interface ExtractedPaperSourcePayload {
  title: string;
  chapterTag?: string;
  paperType?: string;
  extractedText?: string;
  previewImageBase64?: string;
  previewImageMimeType?: string;
}

interface RevisionNotesSheetProps {
  open: boolean;
  onClose: () => void;
  subjects: StudySubject[];
  syllabusFiles: SyllabusFile[];
  initialSubjectId?: string | null;
  initialNote?: RevisionSheetRecord | null;
  onExtractPaperSource: (paper: TestPaperRecord) => Promise<ExtractedPaperSourcePayload>;
  onSaveNote: (subjectId: string, note: RevisionSheetRecord) => void;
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

function formatNoteAsText(note: RevisionSheetRecord): string {
  const lines: string[] = [
    note.title.toUpperCase(),
    `${note.subjectName} · ${note.summary}`,
    '',
  ];

  if (note.formulas.length > 0) {
    lines.push('=== FORMULA SHEET ===');
    note.formulas.forEach((f, idx) => {
      lines.push(`${idx + 1}. ${f.name}${f.chapter ? ` [${f.chapter}]` : ''}`);
      lines.push(`   Formula: ${f.formula}`);
      if (f.variables) lines.push(`   Variables: ${f.variables}`);
      if (f.whenToUse) lines.push(`   When to use: ${f.whenToUse}`);
      lines.push('');
    });
  }

  if (note.keyConcepts.length > 0) {
    lines.push('=== REVISION NOTES ===');
    note.keyConcepts.forEach((sec) => {
      lines.push(`## ${sec.heading}${sec.chapter ? ` (${sec.chapter})` : ''}`);
      sec.bullets.forEach((b) => lines.push(`- ${b}`));
      if (sec.examTip) lines.push(`  Exam tip: ${sec.examTip}`);
      lines.push('');
    });
  }

  if (note.commonMistakes.length > 0) {
    lines.push('=== COMMON EXAM TRAPS ===');
    note.commonMistakes.forEach((m) => {
      lines.push(`- Trap: ${m.trap}`);
      lines.push(`  Fix: ${m.fix}`);
    });
    lines.push('');
  }

  if (note.quickSelfCheck.length > 0) {
    lines.push('=== QUICK SELF-CHECK ===');
    note.quickSelfCheck.forEach((q, idx) => {
      lines.push(`Q${idx + 1}: ${q.question}`);
      lines.push(`Ans: ${q.answer}`);
      lines.push('');
    });
  }

  return lines.join('\n').trim();
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildPrintableHtml(note: RevisionSheetRecord): string {
  const formulaCards = note.formulas
    .map(
      (f) => `
      <div class="card">
        <div class="card-head">
          <strong>${escapeHtml(f.name)}</strong>
          ${f.chapter ? `<span class="meta">${escapeHtml(f.chapter)}</span>` : ''}
        </div>
        <div class="formula-box">${escapeHtml(f.formula)}</div>
        ${f.variables ? `<p class="small"><strong>Vars:</strong> ${escapeHtml(f.variables)}</p>` : ''}
        ${f.whenToUse ? `<p class="small"><strong>Use:</strong> ${escapeHtml(f.whenToUse)}</p>` : ''}
      </div>`
    )
    .join('');

  const conceptBlocks = note.keyConcepts
    .map(
      (c) => `
      <div class="section-box">
        <h3>${escapeHtml(c.heading)}${c.chapter ? ` <span class="meta">· ${escapeHtml(c.chapter)}</span>` : ''}</h3>
        <ul>${c.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>
        ${c.examTip ? `<p class="tip"><strong>Exam tip:</strong> ${escapeHtml(c.examTip)}</p>` : ''}
      </div>`
    )
    .join('');

  const mistakeRows = note.commonMistakes
    .map(
      (m) => `
      <div class="section-box">
        <p><strong>Trap:</strong> ${escapeHtml(m.trap)}</p>
        <p><strong>Fix:</strong> ${escapeHtml(m.fix)}</p>
      </div>`
    )
    .join('');

  const checkRows = note.quickSelfCheck
    .map(
      (q, i) => `
      <div class="section-box">
        <p><strong>Q${i + 1}. ${escapeHtml(q.question)}</strong></p>
        <p class="small"><strong>Ans:</strong> ${escapeHtml(q.answer)}</p>
      </div>`
    )
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(note.title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1f1f38; max-width: 880px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
    h1 { margin: 0 0 6px; font-size: 22px; }
    h2 { font-size: 16px; margin: 22px 0 10px; border-bottom: 1px solid #e5e4f0; padding-bottom: 4px; }
    h3 { font-size: 14px; margin: 0 0 6px; }
    .meta { color: #676685; font-size: 12px; font-weight: 500; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 12px; }
    .card, .section-box { border: 1px solid #deddf0; border-radius: 12px; padding: 12px; background: #fff; break-inside: avoid; margin-bottom: 10px; }
    .card-head { display: flex; justify-content: space-between; gap: 8px; margin-bottom: 6px; }
    .formula-box { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 14px; font-weight: 700; background: #f3f2fc; border-radius: 8px; padding: 8px 10px; margin-bottom: 6px; }
    .small { font-size: 12.5px; color: #444460; margin: 3px 0; }
    .tip { font-size: 12.5px; background: #fef6e4; padding: 6px 8px; border-radius: 8px; margin: 8px 0 0; }
    ul { margin: 4px 0 0 18px; padding: 0; font-size: 13.5px; }
    li { margin-bottom: 4px; }
    @media print { body { margin: 12px; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(note.title)}</h1>
  <p class="meta">${escapeHtml(note.subjectName)} · ${escapeHtml(note.summary)}</p>
  ${note.formulas.length > 0 ? `<h2>Formula Sheet</h2><div class="grid">${formulaCards}</div>` : ''}
  ${note.keyConcepts.length > 0 ? `<h2>Revision Notes</h2>${conceptBlocks}` : ''}
  ${note.commonMistakes.length > 0 ? `<h2>Common Traps</h2>${mistakeRows}` : ''}
  ${note.quickSelfCheck.length > 0 ? `<h2>Quick Self-Check</h2>${checkRows}` : ''}
</body>
</html>`;
}

export const RevisionNotesSheet: React.FC<RevisionNotesSheetProps> = ({
  open,
  onClose,
  subjects,
  syllabusFiles,
  initialSubjectId = null,
  initialNote = null,
  onExtractPaperSource,
  onSaveNote,
}) => {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    initialSubjectId || subjects[0]?.id || ''
  );
  const [mode, setMode] = useState<RevisionSheetMode>('both');
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [selectedPaperIds, setSelectedPaperIds] = useState<string[]>([]);
  const [customNotes, setCustomNotes] = useState('');
  const [attachedFile, setAttachedFile] = useState<{
    fileName: string;
    mimeType: string;
    dataBase64: string;
  } | null>(null);

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupOpen, setSetupOpen] = useState(true);
  const [activeNote, setActiveNote] = useState<RevisionSheetRecord | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const [viewTab, setViewTab] = useState<'formulas' | 'notes' | 'check'>('formulas');
  const [formulaQuery, setFormulaQuery] = useState('');
  const [collapsedConcepts, setCollapsedConcepts] = useState<Record<number, boolean>>({});
  const [revealedChecks, setRevealedChecks] = useState<Record<number, boolean>>({});

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeSubject = useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) || subjects[0],
    [subjects, selectedSubjectId]
  );

  // Sync modal state whenever opened or target changes
  useEffect(() => {
    if (!open) return;
    setError(null);
    setCopied(false);
    setFormulaQuery('');
    setCollapsedConcepts({});
    setRevealedChecks({});

    if (initialNote) {
      setSelectedSubjectId(initialNote.subjectId);
      setMode(initialNote.mode);
      setActiveNote(initialNote);
      setIsSaved(true);
      setSetupOpen(false);
      if (initialNote.mode === 'notes' && initialNote.keyConcepts.length > 0) {
        setViewTab('notes');
      } else if (initialNote.formulas.length > 0) {
        setViewTab('formulas');
      } else {
        setViewTab('notes');
      }
      return;
    }

    const sub =
      subjects.find((s) => s.id === initialSubjectId) || subjects[0];
    if (sub) {
      setSelectedSubjectId(sub.id);
      const pending = sub.chapters.filter((c) => c.status !== 'completed');
      const defaults = (pending.length > 0 ? pending : sub.chapters)
        .slice(0, 6)
        .map((c) => c.id);
      setSelectedChapterIds(defaults);
      setSelectedPaperIds((sub.testPapers ?? []).slice(0, 2).map((p) => p.id));
    }
    setActiveNote(null);
    setIsSaved(false);
    setSetupOpen(true);
  }, [open, initialSubjectId, initialNote, subjects]);

  const handleSubjectSwitch = (nextId: string) => {
    setSelectedSubjectId(nextId);
    const sub = subjects.find((s) => s.id === nextId);
    if (sub) {
      const pending = sub.chapters.filter((c) => c.status !== 'completed');
      setSelectedChapterIds(
        (pending.length > 0 ? pending : sub.chapters).slice(0, 6).map((c) => c.id)
      );
      setSelectedPaperIds((sub.testPapers ?? []).slice(0, 2).map((p) => p.id));
    } else {
      setSelectedChapterIds([]);
      setSelectedPaperIds([]);
    }
  };

  const matchingSyllabus = useMemo(() => {
    if (!activeSubject) return [];
    const tokens = [
      activeSubject.name.toLowerCase(),
      activeSubject.shortName.toLowerCase(),
    ];
    return syllabusFiles.filter((f) => {
      const hay = `${f.name} ${f.extractedSummary || ''} ${f.rawTextPreview || ''}`.toLowerCase();
      return tokens.some((t) => hay.includes(t)) || syllabusFiles.length === 1;
    });
  }, [activeSubject, syllabusFiles]);

  const handleToggleChapter = (id: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleTogglePaper = (id: string) => {
    setSelectedPaperIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleAttachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 7 * 1024 * 1024) {
      setError('Please upload a file smaller than 7 MB.');
      return;
    }
    try {
      const dataBase64 = await fileToBase64(file);
      setAttachedFile({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        dataBase64,
      });
      setError(null);
    } catch {
      setError('Could not read that file. Please try PDF, DOCX, image, or paste notes.');
    }
  };

  const handleGenerate = async () => {
    if (!activeSubject) return;
    const chosenChapters = activeSubject.chapters.filter((c) =>
      selectedChapterIds.includes(c.id)
    );
    const chosenPapers = (activeSubject.testPapers ?? []).filter((p) =>
      selectedPaperIds.includes(p.id)
    );

    if (
      chosenChapters.length === 0 &&
      matchingSyllabus.length === 0 &&
      chosenPapers.length === 0 &&
      !customNotes.trim() &&
      !attachedFile
    ) {
      setError('Pick at least one chapter, test paper, or paste notes first.');
      return;
    }

    setGenerating(true);
    setError(null);

    try {
      const paperPayloads = await Promise.all(
        chosenPapers.slice(0, 4).map((p) => onExtractPaperSource(p))
      );

      const resp = await fetch('/api/revision-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: activeSubject.name,
          focusMode: mode,
          chapters: chosenChapters.map((c) => ({
            title: c.title,
            unit: c.unit,
            subtopics: c.subtopics,
            weakTopics: c.weakTopics,
            errorNotes: c.errorNotes,
            difficulty: c.difficulty,
          })),
          syllabusNotes: matchingSyllabus.slice(0, 4).map((s) => ({
            fileName: s.name,
            summary: s.extractedSummary || '',
            rawTextPreview: s.rawTextPreview || '',
          })),
          testPaperSources: paperPayloads,
          customNotes: customNotes.trim(),
          uploadedFile: attachedFile ?? undefined,
        }),
      });

      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Could not generate revision notes.');
      }

      const nextRecord: RevisionSheetRecord = {
        id: `revnote-${Date.now()}`,
        subjectId: activeSubject.id,
        subjectName: activeSubject.name,
        mode,
        title: data.title || `${activeSubject.shortName} Revision & Formula Sheet`,
        summary: data.summary || '',
        chaptersCovered:
          Array.isArray(data.chaptersCovered) && data.chaptersCovered.length > 0
            ? data.chaptersCovered
            : chosenChapters.map((c) => c.title),
        sourcesUsed: Array.isArray(data.sourcesUsed) ? data.sourcesUsed : [],
        formulas: Array.isArray(data.formulas) ? data.formulas : [],
        keyConcepts: Array.isArray(data.keyConcepts) ? data.keyConcepts : [],
        commonMistakes: Array.isArray(data.commonMistakes) ? data.commonMistakes : [],
        quickSelfCheck: Array.isArray(data.quickSelfCheck) ? data.quickSelfCheck : [],
        createdAt: new Date().toISOString().slice(0, 10),
      };

      setActiveNote(nextRecord);
      setIsSaved(false);
      setSetupOpen(false);
      setCollapsedConcepts({});
      setRevealedChecks({});
      setFormulaQuery('');
      if (mode === 'notes' && nextRecord.keyConcepts.length > 0) {
        setViewTab('notes');
      } else if (nextRecord.formulas.length > 0) {
        setViewTab('formulas');
      } else {
        setViewTab('notes');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not reach AI notes generator. Please try again.'
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleSave = () => {
    if (!activeNote) return;
    onSaveNote(activeNote.subjectId, activeNote);
    setIsSaved(true);
  };

  const handleCopy = async () => {
    if (!activeNote) return;
    try {
      await navigator.clipboard.writeText(formatNoteAsText(activeNote));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('Clipboard access was blocked — try Download instead.');
    }
  };

  const handleDownloadSheet = () => {
    if (!activeNote) return;
    const html = buildPrintableHtml(activeNote);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeNote.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'revision-sheet'}.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const filteredFormulas = useMemo(() => {
    if (!activeNote) return [];
    const q = formulaQuery.trim().toLowerCase();
    if (!q) return activeNote.formulas;
    return activeNote.formulas.filter((f) =>
      `${f.name} ${f.formula} ${f.variables} ${f.chapter || ''}`.toLowerCase().includes(q)
    );
  }, [activeNote, formulaQuery]);

  const subjectPapers = activeSubject?.testPapers ?? [];

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={activeNote && !setupOpen ? activeNote.title : 'AI Revision Notes & Formulas'}
      maxWidthClass="max-w-3xl"
      tall
    >
      <div className="flex flex-col gap-4">
        {error && (
          <div className="rounded-2xl bg-surface-peach text-on-surface-peach px-4 py-3 text-[13px] font-body flex items-start gap-2 border border-outline">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Source Builder Form */}
        {(!activeNote || setupOpen) && (
          <div className="flex flex-col gap-4">
            {/* Subject + Mode Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="rev-subject-select"
                  className="font-label text-[12px] font-bold text-secondary-text"
                >
                  Subject
                </label>
                <SelectDropdown
                  id="rev-subject-select"
                  ariaLabel="Subject"
                  value={activeSubject?.id || ''}
                  onChange={(v) => handleSubjectSwitch(v)}
                  options={subjects.map((s) => ({
                    value: s.id,
                    label: s.name,
                    sublabel: `${s.chapters.length} ch · ${s.testPapers?.length ?? 0} tests`,
                  }))}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <span className="font-label text-[12px] font-bold text-secondary-text">
                  What should AI create?
                </span>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-background border border-outline min-h-[44px]">
                  {(
                    [
                      { id: 'both', label: 'Both' },
                      { id: 'formulas', label: 'Formulas' },
                      { id: 'notes', label: 'Notes' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setMode(item.id)}
                      className={`min-h-[36px] rounded-lg font-label text-[12px] font-bold transition-colors ${
                        mode === item.id
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-secondary-text hover:text-on-surface'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Syllabus Chapters Picker */}
            {activeSubject && activeSubject.chapters.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[12px] font-bold text-secondary-text">
                    Chapters from syllabus ({selectedChapterIds.length}/{activeSubject.chapters.length})
                  </span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedChapterIds(activeSubject.chapters.map((c) => c.id))
                      }
                      className="font-label text-[12px] font-bold text-primary hover:underline min-h-[32px] px-1"
                    >
                      Select all
                    </button>
                    {selectedChapterIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSelectedChapterIds([])}
                        className="font-label text-[12px] font-bold text-secondary-text hover:text-on-surface min-h-[32px] px-1"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeSubject.chapters.map((ch) => {
                    const checked = selectedChapterIds.includes(ch.id);
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleToggleChapter(ch.id)}
                        className={`min-h-[44px] text-left rounded-xl px-3 py-2 border transition-colors flex items-center gap-2.5 ${
                          checked
                            ? 'bg-surface-lavender/65 border-primary/50 text-on-surface'
                            : 'bg-background border-outline text-secondary-text hover:text-on-surface'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-primary border-primary text-on-primary'
                              : 'border-outline bg-surface'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block font-body text-[13px] font-semibold truncate">
                            {ch.title}
                          </span>
                          {(ch.weakTopics || ch.unit) && (
                            <span className="block font-body text-[11px] text-secondary-text truncate">
                              {ch.weakTopics ? `Weak: ${ch.weakTopics}` : ch.unit}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Uploaded Syllabus & Test Papers */}
            <div className="rounded-2xl bg-surface-cream/65 border border-outline p-3.5 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="font-label text-[12px] font-bold text-on-surface inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-primary" aria-hidden="true" />
                  <span>Grounded in your uploaded content</span>
                </span>
                <span className="font-body text-[11.5px] text-secondary-text">
                  {matchingSyllabus.length > 0
                    ? `${matchingSyllabus.length} syllabus file${matchingSyllabus.length === 1 ? '' : 's'} linked`
                    : 'Add syllabus or select test PDFs below'}
                </span>
              </div>

              {subjectPapers.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {subjectPapers.map((paper) => {
                    const checked = selectedPaperIds.includes(paper.id);
                    return (
                      <button
                        key={paper.id}
                        type="button"
                        onClick={() => handleTogglePaper(paper.id)}
                        className={`min-h-[44px] text-left rounded-xl px-3 py-2 border transition-colors flex items-center gap-2 ${
                          checked
                            ? 'bg-surface border-primary/50 text-on-surface'
                            : 'bg-surface/60 border-outline text-secondary-text'
                        }`}
                      >
                        <span
                          className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                            checked
                              ? 'bg-primary border-primary text-on-primary'
                              : 'border-outline bg-background'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" aria-hidden="true" />}
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="block font-body text-[12.5px] font-semibold truncate">
                            {paper.title}
                          </span>
                          <span className="block font-body text-[11px] text-secondary-text truncate">
                            {paper.chapterTag || paper.paperType}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Extra Notes / Optional Upload */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label
                  htmlFor="rev-extra-notes"
                  className="font-label text-[12px] font-bold text-secondary-text"
                >
                  Extra notes, derivations, or important topics (optional)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.txt,.md,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png,image/webp,text/plain"
                    onChange={handleAttachFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-full bg-surface-lavender text-primary font-label text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:opacity-90"
                  >
                    <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{attachedFile ? 'Change file' : 'Attach PDF / Notes'}</span>
                  </button>
                </div>
              </div>

              {attachedFile && (
                <div className="rounded-xl bg-surface-lavender/50 border border-outline px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-body text-[12px] font-semibold text-on-surface truncate">
                    Attached: {attachedFile.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    aria-label="Remove attached file"
                    className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-secondary-text hover:text-error"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <PasteActions value={customNotes} onChange={setCustomNotes} />
              </div>

              <textarea
                id="rev-extra-notes"
                rows={4}
                value={customNotes}
                onChange={(e) => setCustomNotes(e.target.value)}
                placeholder="Paste teacher notes, textbook text, or focus areas (e.g. Pascal's law numericals, Stokes' theorem, Bayes' theorem)..."
                className="w-full min-h-[116px] shrink-0 rounded-2xl border border-outline-strong/70 bg-background px-3.5 py-3 font-body text-[14.5px] leading-relaxed text-on-surface placeholder:text-secondary-text/75 focus:border-primary focus:bg-surface outline-none resize-y transition-colors"
              />
            </div>

            {/* Submit Row */}
            <div className="flex items-center gap-2.5">
              {activeNote && (
                <button
                  type="button"
                  onClick={() => setSetupOpen(false)}
                  className="min-h-[48px] px-4 rounded-full bg-background border border-outline font-label text-[13px] font-bold text-secondary-text hover:text-on-surface"
                >
                  Back to sheet
                </button>
              )}
              <button
                type="button"
                disabled={generating}
                onClick={handleGenerate}
                className="flex-1 min-h-[48px] px-5 rounded-full bg-primary text-on-primary clay-btn font-label text-[14px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {generating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Reading your syllabus &amp; tests...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {mode === 'formulas'
                        ? 'Generate formula sheet'
                        : mode === 'notes'
                          ? 'Generate revision notes'
                          : 'Generate notes & formula sheet'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Interactive Sheet Viewer */}
        {activeNote && !setupOpen && (
          <div className="flex flex-col gap-4">
            {/* Summary + Action Strip */}
            <div className="rounded-2xl bg-surface-lavender/45 border border-outline p-4 flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <p className="font-body text-[13.5px] text-on-surface leading-relaxed">
                  {activeNote.summary}
                </p>
                <p className="font-body text-[11.5px] text-secondary-text">
                  {activeNote.subjectName}
                  {activeNote.chaptersCovered.length > 0
                    ? ` · ${activeNote.chaptersCovered.length} chapter${
                        activeNote.chaptersCovered.length === 1 ? '' : 's'
                      }`
                    : ''}
                  {activeNote.sourcesUsed.length > 0
                    ? ` · Grounded in ${activeNote.sourcesUsed.slice(0, 2).join(', ')}${
                        activeNote.sourcesUsed.length > 2
                          ? ` +${activeNote.sourcesUsed.length - 2}`
                          : ''
                      }`
                    : ''}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={isSaved}
                  className={`min-h-[42px] px-4 rounded-full font-label text-[12.5px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                    isSaved
                      ? 'bg-surface-sage text-on-surface-sage border border-outline'
                      : 'bg-primary text-on-primary clay-btn'
                  }`}
                >
                  {isSaved ? (
                    <>
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Saved to {activeNote.subjectName}</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4" aria-hidden="true" />
                      <span>Save note</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[42px] px-3.5 rounded-full bg-surface border border-outline font-label text-[12.5px] font-bold text-on-surface hover:bg-background inline-flex items-center gap-1.5"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadSheet}
                  className="min-h-[42px] px-3.5 rounded-full bg-surface border border-outline font-label text-[12.5px] font-bold text-on-surface hover:bg-background inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  <span>Save HTML</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSetupOpen(true)}
                  className="min-h-[42px] px-3.5 rounded-full bg-surface border border-outline font-label text-[12.5px] font-bold text-secondary-text hover:text-on-surface inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Edit sources</span>
                </button>
              </div>
            </div>

            {/* Interactive Viewer Tabs */}
            <div
              role="tablist"
              aria-label="Revision sheet sections"
              className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-background border border-outline"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewTab === 'formulas'}
                onClick={() => setViewTab('formulas')}
                className={`min-h-[42px] rounded-xl font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  viewTab === 'formulas'
                    ? 'bg-surface text-primary shadow-sm border border-outline'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Formulas ({activeNote.formulas.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={viewTab === 'notes'}
                onClick={() => setViewTab('notes')}
                className={`min-h-[42px] rounded-xl font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  viewTab === 'notes'
                    ? 'bg-surface text-primary shadow-sm border border-outline'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">Notes ({activeNote.keyConcepts.length})</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={viewTab === 'check'}
                onClick={() => setViewTab('check')}
                className={`min-h-[42px] rounded-xl font-label text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  viewTab === 'check'
                    ? 'bg-surface text-primary shadow-sm border border-outline'
                    : 'text-secondary-text hover:text-on-surface'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  Self-Check ({activeNote.quickSelfCheck.length})
                </span>
              </button>
            </div>

            {/* Tab 1: Formula Sheet */}
            {viewTab === 'formulas' && (
              <div className="flex flex-col gap-3">
                {activeNote.formulas.length >= 6 && (
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-secondary-text absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={formulaQuery}
                      onChange={(e) => setFormulaQuery(e.target.value)}
                      placeholder="Filter formulas by name or symbol..."
                      className="w-full min-h-[42px] rounded-xl border border-outline bg-background pl-9 pr-3 font-body text-[13px] text-on-surface"
                    />
                  </div>
                )}

                {filteredFormulas.length === 0 ? (
                  <p className="font-body text-[13px] text-secondary-text py-4 text-center">
                    No formulas match that filter.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {filteredFormulas.map((item, idx) => (
                      <div
                        key={`${item.name}-${idx}`}
                        className="rounded-2xl bg-surface border border-outline p-4 asaa-card flex flex-col gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-title text-[14px] font-bold text-on-surface leading-snug">
                            {item.name}
                          </h3>
                          {item.chapter && (
                            <span className="font-body text-[11px] text-secondary-text shrink-0">
                              {item.chapter}
                            </span>
                          )}
                        </div>
                        <div className="rounded-xl bg-surface-lavender/65 border border-primary/15 px-3.5 py-2.5 font-mono text-[14px] md:text-[15px] font-bold text-on-surface break-words select-all">
                          {item.formula}
                        </div>
                        {item.variables && (
                          <p className="font-body text-[12px] text-secondary-text leading-snug">
                            <strong className="text-on-surface font-semibold">Where: </strong>
                            {item.variables}
                          </p>
                        )}
                        {item.whenToUse && (
                          <p className="font-body text-[12px] text-primary leading-snug">
                            Use when: {item.whenToUse}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Tab 2: Revision Notes */}
            {viewTab === 'notes' && (
              <div className="flex flex-col gap-3">
                {activeNote.keyConcepts.length === 0 ? (
                  <p className="font-body text-[13px] text-secondary-text py-4 text-center">
                    Switch to Formulas tab for the equation sheet, or regenerate in Both mode.
                  </p>
                ) : (
                  activeNote.keyConcepts.map((sec, idx) => {
                    const collapsed = Boolean(collapsedConcepts[idx]);
                    return (
                      <div
                        key={`${sec.heading}-${idx}`}
                        className="rounded-2xl bg-surface border border-outline asaa-card overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedConcepts((prev) => ({
                              ...prev,
                              [idx]: !prev[idx],
                            }))
                          }
                          className="w-full min-h-[48px] px-4 py-3 text-left flex items-center justify-between gap-3 hover:bg-background/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <h3 className="font-title text-[14.5px] font-bold text-on-surface">
                              {sec.heading}
                            </h3>
                            {sec.chapter && (
                              <span className="block font-body text-[11.5px] text-secondary-text mt-0.5">
                                {sec.chapter}
                              </span>
                            )}
                          </div>
                          {collapsed ? (
                            <ChevronDown className="w-4 h-4 text-secondary-text shrink-0" />
                          ) : (
                            <ChevronUp className="w-4 h-4 text-secondary-text shrink-0" />
                          )}
                        </button>

                        {!collapsed && (
                          <div className="px-4 pb-4 flex flex-col gap-2.5 border-t border-outline/60 pt-3">
                            <ul className="flex flex-col gap-1.5 list-disc pl-4 font-body text-[13.5px] text-on-surface leading-relaxed">
                              {sec.bullets.map((b, bIdx) => (
                                <li key={bIdx}>{b}</li>
                              ))}
                            </ul>
                            {sec.examTip && (
                              <div className="rounded-xl bg-surface-cream border border-outline/80 px-3 py-2 font-body text-[12px] text-on-surface">
                                <strong className="font-bold text-primary">Exam tip: </strong>
                                {sec.examTip}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* Tab 3: Common Traps & Interactive Quick Recall */}
            {viewTab === 'check' && (
              <div className="flex flex-col gap-4">
                {activeNote.commonMistakes.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="font-label text-[12px] font-bold text-secondary-text uppercase tracking-wider">
                      Traps to watch out for
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {activeNote.commonMistakes.map((m, idx) => (
                        <div
                          key={idx}
                          className="rounded-2xl bg-surface-peach/40 border border-outline p-3.5 flex flex-col gap-1.5"
                        >
                          <p className="font-body text-[13px] font-semibold text-on-surface">
                            Trap: {m.trap}
                          </p>
                          <p className="font-body text-[12.5px] text-on-surface/85">
                            Fix: {m.fix}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeNote.quickSelfCheck.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <h3 className="font-label text-[12px] font-bold text-secondary-text uppercase tracking-wider">
                      Tap a question to reveal answer
                    </h3>
                    <div className="flex flex-col gap-2.5">
                      {activeNote.quickSelfCheck.map((item, idx) => {
                        const revealed = Boolean(revealedChecks[idx]);
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setRevealedChecks((prev) => ({
                                ...prev,
                                [idx]: !prev[idx],
                              }))
                            }
                            className="text-left rounded-2xl bg-surface border border-outline p-4 asaa-card asaa-interactive flex flex-col gap-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <span className="font-title text-[13.5px] font-bold text-on-surface leading-snug">
                                Q{idx + 1}. {item.question}
                              </span>
                              <span className="font-label text-[11px] font-bold text-primary shrink-0 mt-0.5">
                                {revealed ? 'Hide' : 'Reveal'}
                              </span>
                            </div>
                            {revealed && (
                              <div className="rounded-xl bg-surface-sage/55 border border-outline px-3 py-2 font-body text-[13px] text-on-surface">
                                {item.answer}
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
