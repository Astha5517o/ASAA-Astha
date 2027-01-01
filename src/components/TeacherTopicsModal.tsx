import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  ExternalLink,
  FileKey2,
  FileText,
  Globe,
  HelpCircle,
  Lightbulb,
  Loader2,
  NotebookPen,
  Play,
  Search,
  Sparkles,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { PasteActions } from './PasteActions';
import { SelectDropdown } from './SelectDropdown';
import { StudySubject, TestPaperRecord } from '../types';

interface TopicCard {
  name: string;
  keyIdea: string;
  keyFormula: string;
  masteryTip: string;
  khanUrl: string;
}

interface StudyResource {
  title: string;
  source: string;
  topicTag: string;
  url: string;
  kind: 'lesson' | 'video' | 'notes';
}

interface BrowsedPaper {
  title: string;
  source: string;
  url: string;
  examLevel: string;
}

interface PracticeQuestion {
  question: string;
  marks: number;
  difficulty: 'easy' | 'medium' | 'hard';
  topic: string;
  hint: string;
  answer: string;
}

interface TopicResourcesResponse {
  subjectDetected: string;
  topics: TopicCard[];
  studyResources: StudyResource[];
  browsedPapers: BrowsedPaper[];
  practiceQuestions: PracticeQuestion[];
}

interface TeacherTopicsModalProps {
  open: boolean;
  onClose: () => void;
  subjects: StudySubject[];
  defaultSubjectId?: string | null;
  onPracticeSavedPaper: (subjectId: string, paperId: string) => void;
  onOpenFormulaSheet?: (subjectId: string | null) => void;
}

export const TeacherTopicsModal: React.FC<TeacherTopicsModalProps> = ({
  open,
  onClose,
  subjects,
  defaultSubjectId = null,
  onPracticeSavedPaper,
  onOpenFormulaSheet,
}) => {
  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId || '');
  const [topicsText, setTopicsText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TopicResourcesResponse | null>(null);
  const [tab, setTab] = useState<'learn' | 'papers' | 'quiz'>('learn');
  const [hintShown, setHintShown] = useState<Record<number, boolean>>({});
  const [answerShown, setAnswerShown] = useState<Record<number, boolean>>({});

  const selectedSubject = useMemo(
    () => subjects.find((s) => s.id === subjectId) || null,
    [subjects, subjectId]
  );

  // Match student's OWN saved question papers + answer keys against pasted topic keywords
  const matchedSavedPapers = useMemo(() => {
    const raw = `${topicsText} ${result?.topics.map((t) => t.name).join(' ') || ''}`.toLowerCase();
    const keywords = raw
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length >= 4 && !['with', 'from', 'that', 'this', 'laws', 'part', 'full', 'test', 'important', 'topics', 'exam', 'chapter', 'class'].includes(w));
    const uniqueKw = Array.from(new Set(keywords));

    const pool: Array<{ subject: StudySubject; paper: TestPaperRecord; score: number }> = [];
    subjects.forEach((sub) => {
      if (selectedSubject && sub.id !== selectedSubject.id) return;
      (sub.testPapers ?? []).forEach((paper) => {
        const hay = `${paper.title} ${paper.chapterTag || ''} ${paper.fileName}`.toLowerCase();
        let score = 0;
        uniqueKw.forEach((kw) => {
          if (hay.includes(kw)) score += 2;
        });
        if (selectedSubject && sub.id === selectedSubject.id && score === 0) {
          score = 1;
        }
        if (score > 0 || uniqueKw.length === 0) {
          pool.push({ subject: sub, paper, score });
        }
      });
    });

    return pool.sort((a, b) => b.score - a.score).slice(0, 8);
  }, [subjects, selectedSubject, topicsText, result]);

  const handleFind = async () => {
    const clean = topicsText.trim();
    if (!clean) {
      setError('Paste the important topics sent by your teacher.');
      return;
    }
    setLoading(true);
    setError(null);
    setHintShown({});
    setAnswerShown({});
    try {
      const resp = await fetch('/api/topic-resources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: selectedSubject?.name || '',
          topicsText: clean,
          studentClass: 'Class 11',
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not search resources.');
      setResult(data as TopicResourcesResponse);
      setTab('learn');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please retry.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Teacher's Important Topics"
      subtitle="Paste topics to get notes, web links, PYQs & quiz"
      maxWidthClass="max-w-3xl"
      tall
    >
      <div className="flex flex-col gap-4">
        {/* Clean, spacious input section: Paste box FIRST, controls BELOW */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <label
              htmlFor="teacher-topics-textarea"
              className="font-label text-[13px] font-bold text-on-surface"
            >
              Paste topics list
            </label>
            <PasteActions value={topicsText} onChange={setTopicsText} />
          </div>

          <textarea
            id="teacher-topics-textarea"
            rows={5}
            value={topicsText}
            onChange={(e) => setTopicsText(e.target.value)}
            placeholder="Paste teacher's WhatsApp or notes list here (e.g. Pascal's law & hydraulic lift, Bernoulli theorem, Stokes' law, terminal velocity)..."
            className="w-full min-h-[132px] shrink-0 rounded-2xl border border-outline-strong/70 bg-background px-4 py-3 font-body text-[15px] leading-relaxed text-on-surface placeholder:text-secondary-text/75 focus:border-primary focus:bg-surface outline-none resize-y transition-colors"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <SelectDropdown
              ariaLabel="Subject filter"
              value={subjectId}
              onChange={(v) => setSubjectId(v)}
              options={[
                { value: '', label: 'Auto-detect subject' },
                ...subjects.map((s) => ({ value: s.id, label: s.name })),
              ]}
              className="bg-background"
            />
            <button
              type="button"
              disabled={loading}
              onClick={handleFind}
              className="sm:col-span-2 min-h-[48px] px-5 rounded-2xl bg-primary text-on-primary clay-btn font-label text-[14px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Finding resources &amp; papers...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>Find resources, papers &amp; quiz</span>
                </>
              )}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-surface-peach text-on-surface-peach px-3.5 py-2.5 font-body text-[12.5px]">
            {error}
          </div>
        )}

        {/* Interactive Results */}
        {result && (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                role="tablist"
                aria-label="Important topic tools"
                className="inline-flex items-center gap-1 p-1 rounded-full bg-background border border-outline"
              >
                {(
                  [
                    { id: 'learn', label: `Learn (${result.topics.length})`, icon: BookOpen },
                    {
                      id: 'papers',
                      label: `Papers (${matchedSavedPapers.length + result.browsedPapers.length})`,
                      icon: FileText,
                    },
                    {
                      id: 'quiz',
                      label: `Quiz (${result.practiceQuestions.length})`,
                      icon: HelpCircle,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={tab === item.id}
                      onClick={() => setTab(item.id)}
                      className={`min-h-[38px] px-3.5 rounded-full font-label text-[12px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                        tab === item.id
                          ? 'bg-primary text-on-primary shadow-sm'
                          : 'text-secondary-text hover:text-on-surface'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>

              {onOpenFormulaSheet && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenFormulaSheet(selectedSubject?.id || null);
                  }}
                  className="min-h-[38px] px-3.5 rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold inline-flex items-center gap-1.5 hover:opacity-90"
                >
                  <NotebookPen className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Formula sheet</span>
                </button>
              )}
            </div>

            {/* LEARN TAB: Visual Topic Cards + Verified Web Links */}
            {tab === 'learn' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {result.topics.map((t, idx) => (
                    <div
                      key={idx}
                      className="rounded-2xl bg-surface border border-outline p-3.5 asaa-card flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-title text-[14px] font-bold text-on-surface leading-snug">
                          {t.name}
                        </h3>
                        <a
                          href={t.khanUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 min-h-[30px] px-2.5 rounded-full bg-surface-sage text-on-surface-sage font-label text-[10.5px] font-bold inline-flex items-center gap-1 hover:opacity-90"
                        >
                          <span>Khan</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                      {t.keyFormula && (
                        <div className="rounded-xl bg-surface-lavender/60 px-3 py-2 font-mono text-[13px] font-bold text-on-surface break-words">
                          {t.keyFormula}
                        </div>
                      )}
                      <p className="font-body text-[12.5px] text-secondary-text leading-snug">
                        {t.keyIdea}
                      </p>
                    </div>
                  ))}
                </div>

                {result.studyResources.length > 0 && (
                  <div className="flex flex-col gap-2">
                    <span className="font-label text-[11.5px] font-bold uppercase tracking-wider text-secondary-text">
                      Best web resources found
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {result.studyResources.map((res, idx) => (
                        <a
                          key={idx}
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-xl bg-background border border-outline hover:border-primary/45 p-3 flex items-center justify-between gap-2.5 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-9 h-9 rounded-xl bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                              <Globe className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <span className="block font-title text-[13px] font-bold text-on-surface truncate">
                                {res.title}
                              </span>
                              <span className="block font-body text-[11px] text-secondary-text truncate">
                                {res.source} · {res.kind}
                              </span>
                            </div>
                          </div>
                          <ExternalLink className="w-3.5 h-3.5 text-primary shrink-0" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PAPERS TAB: Student's SAVED papers + Browsed Web PYQs */}
            {tab === 'papers' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Saved Vault Matches */}
                <div className="flex flex-col gap-2">
                  <span className="font-label text-[11.5px] font-bold uppercase tracking-wider text-secondary-text">
                    From your saved vault ({matchedSavedPapers.length})
                  </span>
                  {matchedSavedPapers.length === 0 ? (
                    <div className="rounded-2xl bg-background border border-outline p-4 text-center font-body text-[12.5px] text-secondary-text">
                      No matching papers saved yet. Upload tests via Smart Auto-Sort!
                    </div>
                  ) : (
                    matchedSavedPapers.map(({ subject, paper }) => (
                      <button
                        key={paper.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onPracticeSavedPaper(subject.id, paper.id);
                        }}
                        className="text-left rounded-2xl bg-surface border border-outline p-3 asaa-card asaa-interactive flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                              paper.docRole === 'answer-key'
                                ? 'bg-surface-sage text-on-surface-sage'
                                : 'bg-surface-lavender text-primary'
                            }`}
                          >
                            {paper.docRole === 'answer-key' ? (
                              <FileKey2 className="w-4 h-4" />
                            ) : (
                              <FileText className="w-4 h-4" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <span className="block font-title text-[13px] font-bold text-on-surface truncate">
                              {paper.title}
                            </span>
                            <span className="block font-body text-[11px] text-secondary-text truncate">
                              {subject.shortName} ·{' '}
                              {paper.docRole === 'answer-key' ? 'Answer Key' : 'Question Paper'}
                            </span>
                          </div>
                        </div>
                        <span className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0">
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </span>
                      </button>
                    ))
                  )}
                </div>

                {/* Browsed Online PYQs & Question Papers */}
                <div className="flex flex-col gap-2">
                  <span className="font-label text-[11.5px] font-bold uppercase tracking-wider text-secondary-text">
                    Found online ({result.browsedPapers.length})
                  </span>
                  {result.browsedPapers.length === 0 ? (
                    <div className="rounded-2xl bg-background border border-outline p-4 text-center font-body text-[12.5px] text-secondary-text">
                      Try adding the subject name for more online paper links.
                    </div>
                  ) : (
                    result.browsedPapers.map((p, idx) => (
                      <a
                        key={idx}
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-2xl bg-background border border-outline hover:border-primary/45 p-3 flex items-center justify-between gap-2.5 transition-colors"
                      >
                        <div className="min-w-0">
                          <span className="block font-title text-[13px] font-bold text-on-surface truncate">
                            {p.title}
                          </span>
                          <span className="block font-body text-[11px] text-secondary-text truncate">
                            {p.source} · {p.examLevel}
                          </span>
                        </div>
                        <ExternalLink className="w-4 h-4 text-primary shrink-0" />
                      </a>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* QUIZ TAB: Interactive Hint + Answer Reveal */}
            {tab === 'quiz' && (
              <div className="flex flex-col gap-2.5">
                {result.practiceQuestions.map((q, idx) => {
                  const showHint = Boolean(hintShown[idx]);
                  const showAns = Boolean(answerShown[idx]);
                  return (
                    <div
                      key={idx}
                      className="rounded-2xl bg-surface border border-outline p-4 asaa-card flex flex-col gap-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-title text-[13.5px] font-bold text-on-surface leading-snug">
                          Q{idx + 1}. {q.question}
                        </p>
                        <span className="font-mono text-[11px] font-bold text-primary shrink-0">
                          {q.marks}m
                        </span>
                      </div>
                      <span className="font-body text-[11px] text-secondary-text -mt-1">
                        {q.topic} · {q.difficulty}
                      </span>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setHintShown((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="min-h-[36px] px-3 rounded-full bg-surface-cream border border-outline font-label text-[11.5px] font-bold text-on-surface inline-flex items-center gap-1"
                        >
                          <Lightbulb className="w-3.5 h-3.5 text-warning" />
                          <span>{showHint ? 'Hide hint' : 'Hint'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAnswerShown((prev) => ({ ...prev, [idx]: !prev[idx] }))
                          }
                          className="min-h-[36px] px-3 rounded-full bg-surface-lavender border border-outline font-label text-[11.5px] font-bold text-primary inline-flex items-center gap-1"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{showAns ? 'Hide solution' : 'Solution'}</span>
                        </button>
                      </div>

                      {showHint && (
                        <div className="rounded-xl bg-surface-cream/75 px-3 py-2 font-body text-[12.5px] text-on-surface">
                          <strong className="font-bold">Hint:</strong> {q.hint}
                        </div>
                      )}
                      {showAns && (
                        <div className="rounded-xl bg-surface-sage/55 px-3 py-2.5 font-body text-[13px] text-on-surface leading-relaxed">
                          {q.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </BottomSheet>
  );
};
