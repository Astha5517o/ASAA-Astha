import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  CloudCheck,
  ExternalLink,
  Eye,
  FileCheck2,
  FolderOpen,
  Globe,
  GraduationCap,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { BottomSheet } from './BottomSheet';
import { SelectDropdown } from './SelectDropdown';
import {
  AcademicGradeLevel,
  AchievementRecord,
  AppState,
  CertificateCategory,
  DriveFolderLink,
  ProfileSkill,
  ScholarDocItem,
  ScholarshipWorkspace,
} from '../types';
import { deleteVaultFile, getVaultFile, saveVaultFile } from '../services/testVaultDB';

interface ScholarProfileSheetProps {
  open: boolean;
  onClose: () => void;
  appState: AppState;
  authUser?: { uid: string; displayName: string | null; email: string | null } | null;
  scholarships: ScholarshipWorkspace;
  onUpdateScholarships: (next: ScholarshipWorkspace) => void;
  onShowToast: (msg: string) => void;
}

const DEFAULT_SCHOLAR_DOCS: ScholarDocItem[] = [
  {
    id: 'doc-9th',
    label: 'Class 9 Transcript / Marksheet',
    category: 'academic',
    requiredFor: 'Most UG scholarships',
    status: 'missing',
    notes: 'School-attested English PDF copy',
  },
  {
    id: 'doc-10th',
    label: 'Class 10 Board Marksheet & Certificate',
    category: 'academic',
    requiredFor: 'MEXT, GKS, CSC, Hungary',
    status: 'missing',
    notes: 'Keep both CBSE original scan & attested copy',
  },
  {
    id: 'doc-11th',
    label: 'Class 11 Marksheet / Predicted Grades',
    category: 'academic',
    requiredFor: 'Early UG cycles',
    status: 'missing',
    notes: 'Add once final exams wrap up',
  },
  {
    id: 'doc-passport',
    label: 'Valid Passport (or application proof)',
    category: 'identity',
    requiredFor: 'All international scholarships',
    status: 'missing',
    notes: 'Check minimum 6–12 months validity before travel',
  },
  {
    id: 'doc-lors',
    label: '2 Letters of Recommendation (LOR)',
    category: 'recommendation',
    requiredFor: 'MEXT, GKS, US/EU merit',
    status: 'missing',
    notes: 'From Maths/Physics/CS teacher & Principal on letterhead',
  },
  {
    id: 'doc-sop',
    label: 'Personal Statement / Study Plan',
    category: 'essays',
    requiredFor: 'MEXT, GKS, Stipendium Hungaricum',
    status: 'missing',
    notes: 'Tie real builds (robotics/research) to target major',
  },
  {
    id: 'doc-lang',
    label: 'Language Proof (IELTS / TOEFL / JLPT / TOPIK)',
    category: 'language',
    requiredFor: 'Track-dependent',
    status: 'missing',
    notes: 'Check medium-of-instruction waiver vs official score',
  },
  {
    id: 'doc-medical',
    label: 'Medical / Health Certificate Form',
    category: 'medical',
    requiredFor: 'MEXT, GKS, CSC',
    status: 'missing',
    notes: 'Complete on the official embassy template near deadline',
  },
];

const CERT_CAT_META: Record<CertificateCategory, { label: string; tone: string }> = {
  academic: { label: 'Academic', tone: 'bg-surface-academic text-on-surface-academic' },
  extracurricular: { label: 'Extracurricular', tone: 'bg-surface-peach text-on-surface-peach' },
  competition: { label: 'Competitions', tone: 'bg-surface-cream text-warning' },
  leadership: { label: 'Leadership', tone: 'bg-surface-sage text-on-surface-sage' },
  research: { label: 'Research', tone: 'bg-surface-lavender text-primary' },
  language: { label: 'Language', tone: 'bg-surface-sage text-on-surface-sage' },
  other: { label: 'Other', tone: 'bg-background text-secondary-text' },
};

const GRADE_OPTIONS: Array<'all' | AcademicGradeLevel> = ['all', '9th', '10th', '11th', '12th', 'other'];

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

function nextLevel(lvl: ProfileSkill['level']): ProfileSkill['level'] {
  if (lvl === 'learning') return 'solid';
  if (lvl === 'solid') return 'strong';
  return 'learning';
}

function nextDocStatus(s: ScholarDocItem['status']): ScholarDocItem['status'] {
  if (s === 'missing') return 'in-progress';
  if (s === 'in-progress') return 'ready';
  return 'missing';
}

export const ScholarProfileSheet: React.FC<ScholarProfileSheetProps> = ({
  open,
  onClose,
  appState,
  authUser,
  scholarships,
  onUpdateScholarships,
  onShowToast,
}) => {
  const [tab, setTab] = useState<'skills' | 'certs' | 'docs' | 'drive'>('skills');

  // Skills form
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCat, setNewSkillCat] = useState<ProfileSkill['category']>('technical');
  const [newSkillLevel, setNewSkillLevel] = useState<ProfileSkill['level']>('solid');

  // Certificates state + filters
  const [certCatFilter, setCertCatFilter] = useState<'all' | CertificateCategory>('all');
  const [certGradeFilter, setCertGradeFilter] = useState<'all' | AcademicGradeLevel>('all');
  const [uploadingCert, setUploadingCert] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const [openingCertId, setOpeningCertId] = useState<string | null>(null);
  const [viewingCert, setViewingCert] = useState<{
    title: string;
    url: string;
    mimeType: string;
  } | null>(null);

  // Scholarship live check
  const [checkingReqs, setCheckingReqs] = useState(false);
  const [reqsSummary, setReqsSummary] = useState<string | null>(null);
  const [reqsError, setReqsError] = useState<string | null>(null);
  const [newDocLabel, setNewDocLabel] = useState('');

  // Drive state
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderUrl, setNewFolderUrl] = useState('');
  const [newFolderCat, setNewFolderCat] = useState<DriveFolderLink['category']>('certificates');

  const skills = scholarships.skills ?? [];
  const certs = scholarships.records.filter((r) => r.type === 'certificate');
  const docs =
    scholarships.scholarDocs && scholarships.scholarDocs.length > 0
      ? scholarships.scholarDocs
      : DEFAULT_SCHOLAR_DOCS;

  const docsReadyCount = docs.filter((d) => d.status === 'ready').length;

  // Compute compact visual International Scholar Readiness %
  const readinessPct = useMemo(() => {
    const skillScore = Math.min(30, skills.length * 5);
    const certScore = Math.min(35, certs.length * 6);
    const docScore = docs.length > 0 ? Math.round((docsReadyCount / docs.length) * 35) : 0;
    return Math.min(100, skillScore + certScore + docScore);
  }, [skills.length, certs.length, docs.length, docsReadyCount]);

  // Pillar bars
  const pillarBars = useMemo(() => {
    const academicCerts = certs.filter((c) => c.certCategory === 'academic').length;
    const extraCerts = certs.filter(
      (c) => c.certCategory === 'extracurricular' || c.certCategory === 'competition'
    ).length;
    const stemSkills = skills.filter((s) => s.category === 'technical' || s.category === 'science').length;
    const leadSkills =
      skills.filter((s) => s.category === 'leadership').length +
      certs.filter((c) => c.certCategory === 'leadership').length;
    const langCount =
      skills.filter((s) => s.category === 'language').length +
      certs.filter((c) => c.certCategory === 'language').length;
    return [
      { label: 'Academic', pct: Math.min(100, academicCerts * 34 + (appState.subjects.length > 0 ? 15 : 0)) },
      { label: 'STEM / Builds', pct: Math.min(100, stemSkills * 25 + (appState.projects.length > 0 ? 20 : 0)) },
      { label: 'Activities', pct: Math.min(100, extraCerts * 34) },
      { label: 'Leadership', pct: Math.min(100, leadSkills * 34) },
      { label: 'Language', pct: Math.min(100, langCount * 50) },
      { label: 'Docs Ready', pct: docs.length > 0 ? Math.round((docsReadyCount / docs.length) * 100) : 0 },
    ];
  }, [certs, skills, docs.length, docsReadyCount, appState.subjects.length, appState.projects.length]);

  const filteredCerts = useMemo(
    () =>
      certs.filter((c) => {
        if (certCatFilter !== 'all' && (c.certCategory || 'other') !== certCatFilter) return false;
        if (certGradeFilter !== 'all' && (c.academicGrade || 'other') !== certGradeFilter) return false;
        return true;
      }),
    [certs, certCatFilter, certGradeFilter]
  );

  const handleBatchUploadCerts = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    e.target.value = '';
    if (!picked.length) return;

    setUploadingCert(true);
    const added: AchievementRecord[] = [];
    let syncedCount = 0;

    try {
      for (let i = 0; i < picked.length; i += 1) {
        const file = picked[i];
        setUploadStatusText(`Reading & sorting ${i + 1}/${picked.length}...`);
        const fileId = `cert_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`;
        const mimeType =
          file.type ||
          (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');

        // Run cloud save + AI metadata extraction in parallel
        const vaultPromise = saveVaultFile(fileId, file, mimeType, file.name, authUser?.uid);
        const aiPromise = (async () => {
          if (file.size > 6.5 * 1024 * 1024) return null;
          try {
            const dataBase64 = await fileToBase64(file);
            const resp = await fetch('/api/analyze-certificate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ dataBase64, mimeType, fileName: file.name }),
            });
            if (!resp.ok) return null;
            return (await resp.json()) as {
              title?: string;
              organizer?: string;
              date?: string;
              certCategory?: CertificateCategory;
              academicGrade?: AcademicGradeLevel;
              honestLabel?: AchievementRecord['honestLabel'];
              readinessCategory?: AchievementRecord['readinessCategory'];
              skillsExtracted?: string[];
              summary?: string;
            };
          } catch {
            return null;
          }
        })();

        const [vaultRes, aiMeta] = await Promise.all([vaultPromise, aiPromise]);
        if (vaultRes.synced) syncedCount += 1;

        const cleanFallback = file.name
          .replace(/\.(pdf|jpe?g|png|webp)$/i, '')
          .replace(/[_-]+/g, ' ')
          .trim();

        added.push({
          id: `ach-${Date.now()}-${i}`,
          title: aiMeta?.title || cleanFallback || 'Certificate',
          type: 'certificate',
          date:
            aiMeta?.date ||
            new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
          fileName: file.name,
          fileId,
          mimeType,
          sizeLabel:
            file.size >= 1024 * 1024
              ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
              : `${Math.max(1, Math.round(file.size / 1024))} KB`,
          cloudSynced: vaultRes.synced,
          organizer: aiMeta?.organizer || undefined,
          verificationStatus: 'document-uploaded',
          honestLabel: aiMeta?.honestLabel || 'certificate',
          readinessCategory: aiMeta?.readinessCategory || 'application-docs',
          certCategory: aiMeta?.certCategory || 'other',
          academicGrade: aiMeta?.academicGrade || 'other',
          skillsExtracted: aiMeta?.skillsExtracted || [],
          summary: aiMeta?.summary || undefined,
        });
      }

      onUpdateScholarships({
        ...scholarships,
        records: [...added, ...scholarships.records],
      });
      onShowToast(
        added.length === 1
          ? `Sorted "${added[0].title}" into ${CERT_CAT_META[added[0].certCategory || 'other'].label}${
              added[0].academicGrade && added[0].academicGrade !== 'other'
                ? ` · ${added[0].academicGrade}`
                : ''
            }`
          : `Auto-sorted ${added.length} certificates (${syncedCount} synced to cloud)`
      );
    } finally {
      setUploadingCert(false);
      setUploadStatusText('');
    }
  };

  const handleAddExtractedSkill = (skillName: string) => {
    const clean = skillName.trim();
    if (!clean) return;
    if (skills.some((s) => s.name.toLowerCase() === clean.toLowerCase())) {
      onShowToast(`"${clean}" is already in your skills.`);
      return;
    }
    const entry: ProfileSkill = {
      id: `skill-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name: clean,
      category: 'technical',
      level: 'solid',
    };
    onUpdateScholarships({
      ...scholarships,
      skills: [entry, ...skills],
    });
    onShowToast(`Added "${clean}" to your profile skills!`);
  };

  const handleCheckLiveRequirements = async () => {
    setCheckingReqs(true);
    setReqsError(null);
    try {
      const targetNames =
        scholarships.opportunities
          .filter((o) => o.category === 'scholarship')
          .map((o) => o.name)
          .slice(0, 4);
      const resp = await fetch('/api/scholarship-requirements', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scholarships:
            targetNames.length > 0
              ? targetNames
              : appState.preferences.workspaceMode === 'owner'
                ? ['MEXT Japan', 'GKS Korea', 'Stipendium Hungaricum', 'CSC China']
                : appState.preferences.scholarshipTargets
                  ? appState.preferences.scholarshipTargets
                      .split(/[,;/]+/)
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : ['Undergraduate merit scholarships', 'International university financial aid'],
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Could not fetch requirements.');

      const incoming: ScholarDocItem[] = Array.isArray(data.items) ? data.items : [];
      // Preserve status on existing docs with matching labels
      const merged: ScholarDocItem[] = incoming.map((inc) => {
        const match = docs.find((d) =>
          d.label.toLowerCase().includes(inc.label.toLowerCase().slice(0, 12)) ||
          inc.label.toLowerCase().includes(d.label.toLowerCase().slice(0, 12))
        );
        return match ? { ...inc, id: match.id, status: match.status } : inc;
      });
      onUpdateScholarships({
        ...scholarships,
        scholarDocs: merged.length > 0 ? merged : docs,
      });
      setReqsSummary(data.summary || 'Updated checklist from official scholarship guidelines.');
      onShowToast('Checked live international scholarship requirements!');
    } catch (err) {
      setReqsError(err instanceof Error ? err.message : 'Failed to check live requirements.');
    } finally {
      setCheckingReqs(false);
    }
  };

  const ringR = 26;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC - (readinessPct / 100) * ringC;

  return (
    <BottomSheet
      open={open}
      onClose={() => {
        if (viewingCert) {
          URL.revokeObjectURL(viewingCert.url);
          setViewingCert(null);
        }
        onClose();
      }}
      title={authUser?.displayName || appState.preferences.name || 'International Scholar Profile'}
      subtitle={authUser?.email || 'Class 11 · International Scholar Portfolio'}
      maxWidthClass="max-w-3xl"
      tall
    >
      <div className="flex flex-col gap-4">
        {/* Compact Visual Scholar Readiness Strip */}
        <div className="rounded-2xl bg-surface-lavender/45 border border-outline p-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative w-16 h-16 shrink-0 flex items-center justify-center">
              <svg width={64} height={64} className="-rotate-90" aria-hidden="true">
                <circle cx={32} cy={32} r={ringR} fill="none" stroke="currentColor" strokeWidth={5} className="text-black/10" />
                <circle
                  cx={32}
                  cy={32}
                  r={ringR}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeDasharray={ringC}
                  strokeDashoffset={ringOffset}
                  className="text-primary transition-all duration-500"
                />
              </svg>
              <span className="absolute font-mono text-[13px] font-extrabold text-on-surface tabular-nums">
                {readinessPct}%
              </span>
            </div>
            <div className="min-w-0">
              <h3 className="font-title text-[15px] font-bold text-on-surface truncate">
                Scholar Readiness Score
              </h3>
              <p className="font-body text-[12px] text-secondary-text mt-0.5 tabular-nums">
                {skills.length} skills · {certs.length} certificates · {docsReadyCount}/{docs.length} docs ready
              </p>
            </div>
          </div>
          <GraduationCap className="w-7 h-7 text-primary/70 shrink-0 hidden sm:block" aria-hidden="true" />
        </div>

        {/* 4 Clean Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-2xl bg-background border border-outline">
          {(
            [
              { id: 'skills', label: 'Skills' },
              { id: 'certs', label: `Certs (${certs.length})` },
              { id: 'docs', label: `Docs (${docsReadyCount}/${docs.length})` },
              { id: 'drive', label: 'Drive' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] rounded-xl font-label text-[11.5px] sm:text-[12px] font-bold transition-colors truncate px-1 ${
                tab === t.id
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'text-secondary-text hover:text-on-surface'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* TAB 1: INTERNATIONAL SCHOLAR PILLARS + INTERACTIVE SKILLS */}
        {tab === 'skills' && (
          <div className="flex flex-col gap-4">
            {/* Compact 6-bar visual strength grid */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {pillarBars.map((bar) => (
                <div
                  key={bar.label}
                  className="rounded-xl bg-background border border-outline p-3 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-[11.5px] font-bold text-on-surface truncate">
                      {bar.label}
                    </span>
                    <span className="font-mono text-[11px] font-bold text-primary tabular-nums">
                      {bar.pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-lavender/60 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-500"
                      style={{ width: `${Math.max(4, bar.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {/* Interactive Skill Cards (tap level to cycle!) */}
            <div className="flex flex-wrap gap-2">
              {skills.length === 0 ? (
                <p className="font-body text-[13px] text-secondary-text py-2">
                  Add skills below or upload certificates — AI will suggest extracted skills automatically.
                </p>
              ) : (
                skills.map((sk) => (
                  <div
                    key={sk.id}
                    className="inline-flex items-center gap-1.5 pl-3 pr-2 py-1.5 rounded-xl bg-surface border border-outline asaa-card"
                  >
                    <span className="font-label text-[12.5px] font-bold text-on-surface">
                      {sk.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScholarships({
                          ...scholarships,
                          skills: skills.map((x) =>
                            x.id === sk.id ? { ...x, level: nextLevel(x.level) } : x
                          ),
                        })
                      }
                      title="Tap to cycle level"
                      className={`px-2 py-0.5 rounded-lg font-label text-[10px] font-bold uppercase ${
                        sk.level === 'strong'
                          ? 'bg-surface-sage text-on-surface-sage'
                          : sk.level === 'solid'
                            ? 'bg-surface-lavender text-primary'
                            : 'bg-surface-cream text-warning'
                      }`}
                    >
                      {sk.level}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScholarships({
                          ...scholarships,
                          skills: skills.filter((s) => s.id !== sk.id),
                        })
                      }
                      aria-label={`Remove ${sk.name}`}
                      className="text-secondary-text hover:text-error p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newSkillName.trim();
                if (!clean) return;
                onUpdateScholarships({
                  ...scholarships,
                  skills: [
                    {
                      id: `skill-${Date.now()}`,
                      name: clean,
                      category: newSkillCat,
                      level: newSkillLevel,
                    },
                    ...skills,
                  ],
                });
                setNewSkillName('');
                onShowToast(`Added skill "${clean}"`);
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-2 border-t border-outline"
            >
              <input
                type="text"
                value={newSkillName}
                onChange={(e) => setNewSkillName(e.target.value)}
                placeholder="Add skill (Python, CAD, Research, Public Speaking...)"
                className="sm:col-span-5 min-h-[42px] px-3 rounded-xl bg-background border border-outline font-body text-[13px]"
              />
              <div className="sm:col-span-3">
                <SelectDropdown
                  ariaLabel="Skill category"
                  value={newSkillCat}
                  onChange={(v) => setNewSkillCat(v as ProfileSkill['category'])}
                  options={[
                    { value: 'technical', label: 'Technical' },
                    { value: 'science', label: 'Science' },
                    { value: 'leadership', label: 'Leadership' },
                    { value: 'creative', label: 'Creative' },
                    { value: 'language', label: 'Language' },
                  ]}
                />
              </div>
              <div className="sm:col-span-2">
                <SelectDropdown
                  ariaLabel="Skill level"
                  value={newSkillLevel}
                  onChange={(v) => setNewSkillLevel(v as ProfileSkill['level'])}
                  options={[
                    { value: 'learning', label: 'Learning' },
                    { value: 'solid', label: 'Solid' },
                    { value: 'strong', label: 'Strong' },
                  ]}
                />
              </div>
              <button
                type="submit"
                disabled={!newSkillName.trim()}
                className="sm:col-span-2 min-h-[42px] rounded-xl bg-primary text-on-primary font-label text-[12.5px] font-bold disabled:opacity-40 inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>
          </div>
        )}

        {/* TAB 2: AI AUTO-SORTING CERTIFICATE VAULT */}
        {tab === 'certs' && (
          <div className="flex flex-col gap-3">
            <label className="w-full py-4 px-4 rounded-2xl border-2 border-dashed border-primary/40 bg-surface-lavender/30 hover:bg-surface-lavender/50 transition-colors flex items-center justify-center gap-3 cursor-pointer">
              <span className="w-10 h-10 rounded-xl bg-primary text-on-primary flex items-center justify-center shrink-0">
                {uploadingCert ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </span>
              <div className="min-w-0">
                <span className="block font-title text-[14px] font-bold text-primary">
                  {uploadingCert
                    ? uploadStatusText || 'AI extracting & sorting...'
                    : 'Upload certificate PDFs or photos'}
                </span>
                <span className="block font-body text-[11.5px] text-secondary-text">
                  AI auto-files into Academic / Extracurricular &amp; Grade 9th / 10th / 11th / 12th
                </span>
              </div>
              <input
                type="file"
                multiple
                disabled={uploadingCert}
                accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleBatchUploadCerts}
              />
            </label>

            {/* Category Folder Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCertCatFilter('all')}
                className={`min-h-[34px] px-3 rounded-full font-label text-[11px] font-bold whitespace-nowrap ${
                  certCatFilter === 'all'
                    ? 'bg-primary text-on-primary'
                    : 'bg-background border border-outline text-secondary-text'
                }`}
              >
                All ({certs.length})
              </button>
              {(Object.keys(CERT_CAT_META) as CertificateCategory[]).map((cat) => {
                const count = certs.filter((c) => (c.certCategory || 'other') === cat).length;
                if (count === 0 && certCatFilter !== cat) return null;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCertCatFilter(cat)}
                    className={`min-h-[34px] px-3 rounded-full font-label text-[11px] font-bold whitespace-nowrap ${
                      certCatFilter === cat
                        ? 'bg-primary text-on-primary'
                        : 'bg-background border border-outline text-secondary-text'
                    }`}
                  >
                    {CERT_CAT_META[cat].label} ({count})
                  </button>
                );
              })}
            </div>

            {/* Grade Folder Filter */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {GRADE_OPTIONS.map((gr) => (
                <button
                  key={gr}
                  type="button"
                  onClick={() => setCertGradeFilter(gr)}
                  className={`min-h-[30px] px-2.5 rounded-lg font-label text-[11px] font-bold whitespace-nowrap ${
                    certGradeFilter === gr
                      ? 'bg-surface-lavender text-primary border border-primary/40'
                      : 'bg-surface border border-outline text-secondary-text'
                  }`}
                >
                  {gr === 'all' ? 'All grades' : gr === 'other' ? 'Other' : `Class ${gr}`}
                </button>
              ))}
            </div>

            {viewingCert && (
              <div className="rounded-2xl bg-background border border-outline p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="font-label text-[12px] font-bold text-on-surface truncate">
                    {viewingCert.title}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(viewingCert.url);
                      setViewingCert(null);
                    }}
                    className="font-label text-[11.5px] font-bold text-primary"
                  >
                    Close
                  </button>
                </div>
                {viewingCert.mimeType === 'application/pdf' ? (
                  <iframe
                    src={viewingCert.url}
                    title={viewingCert.title}
                    className="w-full h-72 rounded-xl border border-outline bg-white"
                  />
                ) : (
                  <img
                    src={viewingCert.url}
                    alt={viewingCert.title}
                    className="w-full max-h-72 object-contain rounded-xl bg-white"
                  />
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {filteredCerts.length === 0 ? (
                <div className="sm:col-span-2 rounded-2xl bg-background border border-outline p-6 text-center font-body text-[13px] text-secondary-text">
                  No certificates in this folder yet.
                </div>
              ) : (
                filteredCerts.map((cert) => {
                  const cat = cert.certCategory || 'other';
                  return (
                    <div
                      key={cert.id}
                      className="rounded-2xl bg-surface border border-outline p-3.5 asaa-card flex flex-col gap-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <Award className="w-4 h-4 text-primary shrink-0" />
                            <span className="font-title text-[13.5px] font-bold text-on-surface truncate">
                              {cert.title}
                            </span>
                            {cert.cloudSynced && (
                              <CloudCheck className="w-3.5 h-3.5 text-success shrink-0" />
                            )}
                          </div>
                          <span className="block font-body text-[11.5px] text-secondary-text truncate mt-0.5">
                            {cert.organizer ? `${cert.organizer} · ` : ''}
                            {cert.date}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            if (cert.fileId) await deleteVaultFile(cert.fileId, authUser?.uid);
                            onUpdateScholarships({
                              ...scholarships,
                              records: scholarships.records.filter((r) => r.id !== cert.id),
                            });
                          }}
                          aria-label={`Delete ${cert.title}`}
                          className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-secondary-text hover:text-error shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Quick manual override for Category + Grade folders */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <SelectDropdown
                          size="sm"
                          ariaLabel="Certificate category"
                          value={cat}
                          onChange={(v) =>
                            onUpdateScholarships({
                              ...scholarships,
                              records: scholarships.records.map((r) =>
                                r.id === cert.id
                                  ? { ...r, certCategory: v as CertificateCategory }
                                  : r
                              ),
                            })
                          }
                          options={(Object.keys(CERT_CAT_META) as CertificateCategory[]).map((k) => ({
                            value: k,
                            label: CERT_CAT_META[k].label,
                          }))}
                        />
                        <SelectDropdown
                          size="sm"
                          ariaLabel="Academic grade"
                          value={cert.academicGrade || 'other'}
                          onChange={(v) =>
                            onUpdateScholarships({
                              ...scholarships,
                              records: scholarships.records.map((r) =>
                                r.id === cert.id
                                  ? { ...r, academicGrade: v as AcademicGradeLevel }
                                  : r
                              ),
                            })
                          }
                          options={[
                            { value: '9th', label: 'Class 9th' },
                            { value: '10th', label: 'Class 10th' },
                            { value: '11th', label: 'Class 11th' },
                            { value: '12th', label: 'Class 12th' },
                            { value: 'other', label: 'Other' },
                          ]}
                        />
                      </div>

                      {cert.skillsExtracted && cert.skillsExtracted.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {cert.skillsExtracted.map((sk) => (
                            <button
                              key={sk}
                              type="button"
                              onClick={() => handleAddExtractedSkill(sk)}
                              className="px-2 py-0.5 rounded-md bg-surface-lavender/65 text-primary font-label text-[10px] font-bold hover:opacity-85"
                              title="Add to profile skills"
                            >
                              + {sk}
                            </button>
                          ))}
                        </div>
                      )}

                      {cert.fileId && (
                        <button
                          type="button"
                          disabled={openingCertId === cert.id}
                          onClick={async () => {
                            setOpeningCertId(cert.id);
                            try {
                              const stored = await getVaultFile(cert.fileId!, authUser?.uid);
                              if (!stored) {
                                onShowToast('File not found in cloud yet — re-upload once.');
                                return;
                              }
                              if (viewingCert) URL.revokeObjectURL(viewingCert.url);
                              setViewingCert({
                                title: cert.title,
                                url: URL.createObjectURL(stored.blob),
                                mimeType: stored.mimeType,
                              });
                            } finally {
                              setOpeningCertId(null);
                            }
                          }}
                          className="min-h-[36px] rounded-xl bg-surface-lavender text-primary font-label text-[11.5px] font-bold inline-flex items-center justify-center gap-1.5"
                        >
                          {openingCertId === cert.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                          <span>View certificate</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* TAB 3: INTERNATIONAL SCHOLARSHIP DOCUMENTS CHECKLIST */}
        {tab === 'docs' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="font-body text-[12px] text-secondary-text">
                Tap any document status to update: Missing → Working → Ready
              </span>
              <button
                type="button"
                disabled={checkingReqs}
                onClick={handleCheckLiveRequirements}
                className="min-h-[38px] px-3.5 rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                {checkingReqs ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Checking live...</span>
                  </>
                ) : (
                  <>
                    <Globe className="w-3.5 h-3.5" />
                    <span>Check live requirements</span>
                  </>
                )}
              </button>
            </div>

            {reqsSummary && (
              <div className="rounded-xl bg-surface-sage/45 border border-outline px-3 py-2 font-body text-[12px] text-on-surface">
                <Sparkles className="w-3.5 h-3.5 inline mr-1.5 text-success" />
                {reqsSummary}
              </div>
            )}
            {reqsError && (
              <div className="rounded-xl bg-surface-peach px-3 py-2 font-body text-[12px] text-on-surface-peach">
                {reqsError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {docs.map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl bg-surface border border-outline p-3 flex flex-col gap-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 font-title text-[13px] font-bold text-on-surface leading-snug">
                        <FileCheck2
                          className={`w-4 h-4 shrink-0 ${
                            d.status === 'ready'
                              ? 'text-success'
                              : d.status === 'in-progress'
                                ? 'text-warning'
                                : 'text-secondary-text'
                          }`}
                        />
                        <span>{d.label}</span>
                      </span>
                      <span className="block font-body text-[11px] text-secondary-text mt-0.5">
                        {d.requiredFor}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateScholarships({
                          ...scholarships,
                          scholarDocs: docs.map((item) =>
                            item.id === d.id
                              ? { ...item, status: nextDocStatus(item.status) }
                              : item
                          ),
                        })
                      }
                      className={`shrink-0 px-2.5 py-1 rounded-full font-label text-[10.5px] font-bold capitalize ${
                        d.status === 'ready'
                          ? 'bg-surface-sage text-on-surface-sage'
                          : d.status === 'in-progress'
                            ? 'bg-surface-cream text-warning'
                            : 'bg-background border border-outline text-secondary-text'
                      }`}
                    >
                      {d.status === 'in-progress' ? 'Working' : d.status}
                    </button>
                  </div>
                  {d.notes && (
                    <p className="font-body text-[11.5px] text-secondary-text leading-snug">
                      {d.notes}
                    </p>
                  )}
                  {d.sourceUrl && (
                    <a
                      href={d.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-label text-[11px] font-bold text-primary hover:underline inline-flex items-center gap-1 w-fit"
                    >
                      <span>Official guide</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = newDocLabel.trim();
                if (!clean) return;
                onUpdateScholarships({
                  ...scholarships,
                  scholarDocs: [
                    ...docs,
                    {
                      id: `sdoc-${Date.now()}`,
                      label: clean,
                      category: 'academic',
                      requiredFor: 'Personal target',
                      status: 'missing',
                    },
                  ],
                });
                setNewDocLabel('');
              }}
              className="flex gap-2 pt-1"
            >
              <input
                type="text"
                value={newDocLabel}
                onChange={(e) => setNewDocLabel(e.target.value)}
                placeholder="Add custom required document..."
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-background border border-outline font-body text-[13px]"
              />
              <button
                type="submit"
                disabled={!newDocLabel.trim()}
                className="min-h-[40px] px-4 rounded-xl bg-primary text-on-primary font-label text-[12.5px] font-bold disabled:opacity-40"
              >
                Add
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: GOOGLE DRIVE FOLDERS */}
        {tab === 'drive' && (
          <div className="flex flex-col gap-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const name = newFolderName.trim();
                const rawUrl = newFolderUrl.trim();
                if (!name || !rawUrl) return;
                const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
                onUpdateScholarships({
                  ...scholarships,
                  driveFolders: [
                    {
                      id: `drv-${Date.now()}`,
                      name,
                      url: safeUrl,
                      category: newFolderCat,
                      addedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                    },
                    ...(scholarships.driveFolders ?? []),
                  ],
                });
                setNewFolderName('');
                setNewFolderUrl('');
                onShowToast('Google Drive folder linked!');
              }}
              className="rounded-2xl bg-background border border-outline p-3 grid grid-cols-1 sm:grid-cols-12 gap-2"
            >
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Class 10 Marksheets)"
                className="sm:col-span-7 min-h-[40px] px-3 rounded-xl bg-surface border border-outline font-body text-[13px]"
              />
              <div className="sm:col-span-5">
                <SelectDropdown
                  ariaLabel="Drive folder category"
                  value={newFolderCat}
                  onChange={(v) => setNewFolderCat(v as DriveFolderLink['category'])}
                  options={[
                    { value: 'certificates', label: 'Certificates' },
                    { value: 'scholarships', label: 'Scholarships' },
                    { value: 'projects', label: 'Projects' },
                    { value: 'study', label: 'Study' },
                    { value: 'other', label: 'Other' },
                  ]}
                  className="bg-surface"
                />
              </div>
              <input
                type="text"
                value={newFolderUrl}
                onChange={(e) => setNewFolderUrl(e.target.value)}
                placeholder="Paste Google Drive folder link..."
                className="sm:col-span-9 min-h-[40px] px-3 rounded-xl bg-surface border border-outline font-body text-[13px]"
              />
              <button
                type="submit"
                disabled={!newFolderName.trim() || !newFolderUrl.trim()}
                className="sm:col-span-3 min-h-[40px] rounded-xl bg-primary text-on-primary font-label text-[12.5px] font-bold disabled:opacity-40"
              >
                Save
              </button>
            </form>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(scholarships.driveFolders ?? []).length === 0 ? (
                <p className="sm:col-span-2 font-body text-[13px] text-secondary-text py-4 text-center">
                  Link your Google Drive folders for instant phone &amp; desktop access.
                </p>
              ) : (
                (scholarships.driveFolders ?? []).map((folder) => (
                  <div
                    key={folder.id}
                    className="rounded-xl bg-surface border border-outline p-3 flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-9 h-9 rounded-xl bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                        <FolderOpen className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="block font-title text-[13.5px] font-bold text-on-surface truncate">
                          {folder.name}
                        </span>
                        <span className="block font-label text-[10px] font-bold uppercase text-secondary-text">
                          {folder.category} · {folder.addedAt}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={folder.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-2.5 rounded-lg bg-surface-sage text-on-surface-sage font-label text-[11px] font-bold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Open
                      </a>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateScholarships({
                            ...scholarships,
                            driveFolders: (scholarships.driveFolders ?? []).filter(
                              (f) => f.id !== folder.id
                            ),
                          })
                        }
                        aria-label={`Delete ${folder.name}`}
                        className="min-h-[34px] min-w-[34px] rounded-lg flex items-center justify-center text-secondary-text hover:text-error"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 text-[11px] font-body text-secondary-text">
          <span className="inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-success" />
            Synced across devices with your account
          </span>
        </div>
      </div>
    </BottomSheet>
  );
};
