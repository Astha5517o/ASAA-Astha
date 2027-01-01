import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileKey2,
  FileText,
  FolderOpen,
  Loader2,
  NotebookPen,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { SelectDropdown } from './SelectDropdown';
import {
  StudySubject,
  TestDocRole,
  TestPaperRecord,
  TestPaperType,
} from '../types';
import { saveVaultFile } from '../services/testVaultDB';

export interface PreviewExtractFn {
  (
    file: Blob,
    fileName: string,
    mimeType: string
  ): Promise<{
    base64: string;
    mimeType: string;
    extractedText: string;
    pageCount: number;
  } | null>;
}

interface StagedSortedFile {
  id: string;
  file: File;
  subjectId: string;
  title: string;
  chapterTag: string;
  paperType: TestPaperType;
  docRole: TestDocRole;
  maxMarks?: number;
  pageCount?: number;
  analyzing: boolean;
  aiSorted: boolean;
}

interface SmartFileSorterModalProps {
  open: boolean;
  onClose: () => void;
  subjects: StudySubject[];
  defaultSubjectId?: string | null;
  userId?: string | null;
  onExtractPreview: PreviewExtractFn;
  onSaveSorted: (batches: Array<{ subjectId: string; papers: TestPaperRecord[] }>) => void;
}

const ROLE_META: Record<TestDocRole, { label: string; short: string; icon: React.ComponentType<{ className?: string }> }> = {
  'question-paper': { label: 'Question Paper', short: 'Q-Paper', icon: FileText },
  'answer-key': { label: 'Answer Key', short: 'Key', icon: FileKey2 },
  notes: { label: 'Notes', short: 'Notes', icon: NotebookPen },
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.(pdf|jpe?g|png|webp)$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchSubjectId(rawName: string, subjects: StudySubject[], fallbackId: string): string {
  const needle = rawName.trim().toLowerCase();
  if (!needle) return fallbackId;
  const exact = subjects.find(
    (s) =>
      s.name.toLowerCase() === needle ||
      s.shortName.toLowerCase() === needle ||
      s.id.toLowerCase() === needle
  );
  if (exact) return exact.id;
  const fuzzy = subjects.find(
    (s) =>
      needle.includes(s.shortName.toLowerCase()) ||
      s.name.toLowerCase().includes(needle) ||
      (needle.includes('math') && s.name.toLowerCase().includes('math')) ||
      (needle.includes('phys') && s.name.toLowerCase().includes('phys')) ||
      (needle.includes('chem') && s.name.toLowerCase().includes('chem')) ||
      ((needle.includes('cs') || needle.includes('computer') || needle.includes('python')) &&
        s.name.toLowerCase().includes('computer')) ||
      ((needle.includes('ai') || needle.includes('artificial')) &&
        s.name.toLowerCase().includes('artificial')) ||
      (needle.includes('eng') && s.name.toLowerCase().includes('english'))
  );
  return fuzzy?.id || fallbackId;
}

export const SmartFileSorterModal: React.FC<SmartFileSorterModalProps> = ({
  open,
  onClose,
  subjects,
  defaultSubjectId,
  userId,
  onExtractPreview,
  onSaveSorted,
}) => {
  const fallbackSubId = defaultSubjectId || subjects[0]?.id || '';
  const [files, setFiles] = useState<StagedSortedFile[]>([]);
  const [saving, setSaving] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const analyzingCount = files.filter((f) => f.analyzing).length;

  const groupedPreview = useMemo(() => {
    const map = new Map<string, StagedSortedFile[]>();
    files.forEach((f) => {
      const existing = map.get(f.subjectId) ?? [];
      existing.push(f);
      map.set(f.subjectId, existing);
    });
    return Array.from(map.entries()).map(([subjectId, items]) => ({
      subject: subjects.find((s) => s.id === subjectId),
      subjectId,
      items,
    }));
  }, [files, subjects]);

  const roleCounts = useMemo(() => {
    let q = 0;
    let k = 0;
    let n = 0;
    files.forEach((f) => {
      if (f.docRole === 'answer-key') k += 1;
      else if (f.docRole === 'notes') n += 1;
      else q += 1;
    });
    return { q, k, n };
  }, [files]);

  const analyzeBatch = async (targets: Array<{ id: string; file: File }>) => {
    const queue = [...targets];
    const usedTitles = new Set<string>(
      subjects.flatMap((s) => (s.testPapers ?? []).map((p) => p.title.trim())).filter(Boolean)
    );

    const worker = async () => {
      while (queue.length > 0) {
        const next = queue.shift();
        if (!next) break;
        try {
          const preview = await onExtractPreview(
            next.file,
            next.file.name,
            next.file.type || ''
          );
          if (!preview?.base64) {
            setFiles((prev) =>
              prev.map((x) => (x.id === next.id ? { ...x, analyzing: false } : x))
            );
            continue;
          }
          const resp = await fetch('/api/analyze-paper', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              imageBase64: preview.base64,
              mimeType: preview.mimeType,
              fileName: next.file.name,
              currentSubject: '',
              availableSubjects: subjects.map((s) => s.name),
              extractedText: preview.extractedText,
              pageCount: preview.pageCount,
              existingTitles: Array.from(usedTitles).slice(0, 28),
            }),
          });
          if (!resp.ok) throw new Error('analyze_failed');
          const data = (await resp.json()) as {
            title?: string;
            subjectName?: string;
            chapterTag?: string;
            paperType?: TestPaperType;
            docRole?: TestDocRole;
            maxMarks?: number;
          };
          if (data.title?.trim()) usedTitles.add(data.title.trim());
          const targetSubId = matchSubjectId(
            String(data.subjectName || ''),
            subjects,
            fallbackSubId
          );
          setFiles((prev) =>
            prev.map((x) =>
              x.id === next.id
                ? {
                    ...x,
                    subjectId: targetSubId,
                    title: data.title?.trim() || x.title,
                    chapterTag: data.chapterTag?.trim() || x.chapterTag,
                    paperType: data.paperType || x.paperType,
                    docRole:
                      data.docRole === 'answer-key' || data.docRole === 'notes'
                        ? data.docRole
                        : 'question-paper',
                    maxMarks: data.maxMarks || x.maxMarks,
                    pageCount: preview.pageCount,
                    analyzing: false,
                    aiSorted: true,
                  }
                : x
            )
          );
        } catch {
          setFiles((prev) =>
            prev.map((x) => (x.id === next.id ? { ...x, analyzing: false } : x))
          );
        }
      }
    };

    const concurrency = Math.min(2, Math.max(1, queue.length));
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  };

  const handleSelectFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) return;
    setError(null);

    const accepted = picked.filter((f) => {
      const lower = f.name.toLowerCase();
      return (
        f.type === 'application/pdf' ||
        f.type === 'image/jpeg' ||
        f.type === 'image/png' ||
        f.type === 'image/webp' ||
        /\.(pdf|jpe?g|png|webp)$/i.test(lower)
      );
    });

    if (accepted.length === 0) {
      setError('Upload PDF, JPG, PNG, or WebP files.');
      return;
    }

    const mapped: StagedSortedFile[] = accepted.map((file, idx) => ({
      id: `sort-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      subjectId: fallbackSubId,
      title: cleanFileTitle(file.name),
      chapterTag: '',
      paperType: 'test',
      docRole: 'question-paper',
      analyzing: true,
      aiSorted: false,
    }));

    setFiles((prev) => [...prev, ...mapped]);
    void analyzeBatch(mapped.map((m) => ({ id: m.id, file: m.file })));
  };

  const handleSaveAll = async () => {
    if (files.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const uploadedAt = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      });
      const bySubject = new Map<string, TestPaperRecord[]>();
      for (let i = 0; i < files.length; i += 1) {
        const item = files[i];
        setProgressText(
          userId
            ? `Syncing ${i + 1}/${files.length} to folders...`
            : `Sorting ${i + 1}/${files.length}...`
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
        const record: TestPaperRecord = {
          id: item.id,
          subjectId: item.subjectId,
          title: item.title.trim() || cleanFileTitle(item.file.name),
          fileName: item.file.name,
          mimeType: inferredMime,
          sizeLabel: formatFileSize(item.file.size),
          pageCount: item.pageCount,
          chapterTag: item.chapterTag.trim() || undefined,
          paperType: item.paperType,
          docRole: item.docRole,
          maxMarks: item.maxMarks,
          uploadedAt,
          cloudSynced: uploadRes.synced,
          cloudChunkCount: uploadRes.chunkCount || undefined,
          attempts: [],
        };
        const arr = bySubject.get(item.subjectId) ?? [];
        arr.push(record);
        bySubject.set(item.subjectId, arr);
      }

      onSaveSorted(
        Array.from(bySubject.entries()).map(([subjectId, papers]) => ({
          subjectId,
          papers,
        }))
      );
      setFiles([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save sorted files.');
    } finally {
      setSaving(false);
      setProgressText('');
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (!saving) onClose();
      }}
      title="Smart Auto-Sort Upload"
      maxWidthClass="max-w-2xl"
      tall
    >
      <div className="flex flex-col gap-3.5">
        {/* Compact Visual Drop Button */}
        <label className="w-full py-5 px-4 rounded-2xl border-2 border-dashed border-primary/40 bg-surface-lavender/35 hover:bg-surface-lavender/55 transition-colors flex flex-col sm:flex-row items-center justify-center gap-3 cursor-pointer text-center sm:text-left">
          <span className="w-11 h-11 rounded-2xl bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <span className="block font-title text-[14.5px] font-bold text-primary">
              Drop mixed PDFs &amp; photos together
            </span>
            <span className="block font-body text-[12px] text-secondary-text">
              AI files each into its subject &amp; separates Q-Papers from Answer Keys
            </span>
          </div>
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleSelectFiles}
          />
        </label>

        {error && (
          <div className="rounded-xl bg-surface-peach text-on-surface-peach px-3.5 py-2.5 font-body text-[12.5px]">
            {error}
          </div>
        )}

        {/* Compact Status Strip */}
        {files.length > 0 && (
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <span className="font-label text-[12px] font-bold text-on-surface inline-flex items-center gap-1.5">
              {analyzingCount > 0 ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                  <span>Sorting {analyzingCount} left...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5 text-primary" />
                  <span>{files.length} sorted across {groupedPreview.length} folder{groupedPreview.length === 1 ? '' : 's'}</span>
                </>
              )}
            </span>
            <span className="font-body text-[12px] text-secondary-text tabular-nums">
              {roleCounts.q} Q-Paper{roleCounts.q === 1 ? '' : 's'} · {roleCounts.k} Key{roleCounts.k === 1 ? '' : 's'}
              {roleCounts.n > 0 ? ` · ${roleCounts.n} Notes` : ''}
            </span>
          </div>
        )}

        {/* Visual Folder Groups */}
        {groupedPreview.map((group) => (
          <div
            key={group.subjectId}
            className="rounded-2xl bg-background border border-outline p-3 flex flex-col gap-2"
          >
            <div className="flex items-center gap-2 px-1">
              <FolderOpen className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
              <span className="font-title text-[13.5px] font-bold text-on-surface">
                {group.subject?.name || 'Subject'}
              </span>
              <span className="font-mono text-[11px] font-bold text-secondary-text">
                {group.items.length}
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {group.items.map((item) => {
                const roleInfo = ROLE_META[item.docRole];
                const RoleIcon = roleInfo.icon;
                return (
                  <div
                    key={item.id}
                    className="rounded-xl bg-surface border border-outline p-2.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          item.docRole === 'answer-key'
                            ? 'bg-surface-sage text-on-surface-sage'
                            : item.docRole === 'notes'
                              ? 'bg-surface-cream text-warning'
                              : 'bg-surface-lavender text-primary'
                        }`}
                      >
                        {item.analyzing ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <RoleIcon className="w-4 h-4" />
                        )}
                      </span>
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) =>
                          setFiles((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, title: e.target.value } : x
                            )
                          )
                        }
                        className="flex-1 min-w-0 font-body text-[13px] font-semibold text-on-surface bg-transparent focus:outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Remove file"
                        onClick={() =>
                          setFiles((prev) => prev.filter((x) => x.id !== item.id))
                        }
                        className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-secondary-text hover:text-error"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                      <SelectDropdown
                        size="sm"
                        ariaLabel="Subject folder"
                        value={item.subjectId}
                        onChange={(v) =>
                          setFiles((prev) =>
                            prev.map((x) =>
                              x.id === item.id ? { ...x, subjectId: v } : x
                            )
                          )
                        }
                        options={subjects.map((s) => ({ value: s.id, label: s.shortName, sublabel: s.name }))}
                      />

                      <SelectDropdown
                        size="sm"
                        ariaLabel="Document type"
                        value={item.docRole}
                        onChange={(v) =>
                          setFiles((prev) =>
                            prev.map((x) =>
                              x.id === item.id
                                ? { ...x, docRole: v as TestDocRole }
                                : x
                            )
                          )
                        }
                        options={[
                          { value: 'question-paper', label: 'Question Paper' },
                          { value: 'answer-key', label: 'Answer Key' },
                          { value: 'notes', label: 'Notes' },
                        ]}
                      />

                      <span className="hidden sm:flex items-center justify-end font-mono text-[10.5px] text-secondary-text px-1 truncate">
                        {item.chapterTag || formatFileSize(item.file.size)}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {files.length > 0 && (
          <button
            type="button"
            disabled={saving || analyzingCount > 0}
            onClick={handleSaveAll}
            className="w-full min-h-[48px] rounded-full bg-primary text-on-primary clay-btn font-label text-[14px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-55"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{progressText || 'Saving...'}</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  Save &amp; sort {files.length} file{files.length === 1 ? '' : 's'}
                </span>
              </>
            )}
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
