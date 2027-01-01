import { useState } from 'react';
import {
  FlaskConical,
  GraduationCap,
  Terminal,
  Sparkles,
  ChevronRight,
  CheckCircle2,
  Circle,
  Plus,
  ExternalLink,
  Trash2,
  ClipboardCheck,
  FileText,
  CalendarCheck2,
  Download,
  ShieldCheck,
  AlertCircle,
  Zap,
} from 'lucide-react';
import {
  AchievementRecord,
  AppState,
  ExploreTopic,
  PriorityTask,
  QuantaraWorkspace,
  ReadinessCategory,
  ScholarshipItem,
  ScholarshipWorkspace,
  StudioDrafts,
  VerificationTier,
  WeeklyReviewRecord,
} from '../types';
import {
  buildVerifiedAchievementsSnippet,
  computeReadinessDashboard,
  exportEvidenceRegisterCSV,
  exportPortfolioMarkdown,
  generateScholarshipActionTasks,
  generateWeeklyReviewDraft,
} from '../services/readinessEngine';
import { getISTDateString } from '../services/taskParser';
import { BottomSheet } from '../components/BottomSheet';
import { PageHeader } from '../components/PageHeader';
import { SelectDropdown } from '../components/SelectDropdown';
import { ScholarProfileSheet } from '../components/ScholarProfileSheet';
import exploreGrowthImg from '../assets/images/explore_growth_banner_1798718939569.jpg';

interface ExploreScreenProps {
  appState: AppState;
  authUser?: { uid: string; displayName: string | null; email: string | null } | null;
  topics: ExploreTopic[];
  quantara: QuantaraWorkspace;
  scholarships: ScholarshipWorkspace;
  onUpdateQuantara: (next: QuantaraWorkspace) => void;
  onUpdateScholarships: (next: ScholarshipWorkspace) => void;
  onAddGeneratedTasks: (tasks: PriorityTask[]) => void;
  onToggleChecklist: (topicId: string, itemId: string) => void;
  onAddChecklistItem: (topicId: string, text: string) => void;
  onUpdateNote: (topicId: string, note: string) => void;
}

const ICONS = {
  quantara: FlaskConical,
  scholarships: GraduationCap,
  hackclub: Terminal,
  skills: Sparkles,
};

const TONE_STYLES: Record<
  ExploreTopic['tone'],
  { card: string; iconColor: string }
> = {
  academic: {
    card: 'bg-surface-academic text-on-surface-academic',
    iconColor: 'text-primary',
  },
  lavender: {
    card: 'bg-surface-lavender text-on-surface-lavender',
    iconColor: 'text-primary',
  },
  peach: {
    card: 'bg-surface-peach text-on-surface-peach',
    iconColor: 'text-warning',
  },
  sage: {
    card: 'bg-surface-sage text-on-surface-sage',
    iconColor: 'text-success',
  },
};

export function ExploreScreen({
  appState,
  authUser,
  topics,
  quantara,
  scholarships,
  onUpdateQuantara,
  onUpdateScholarships,
  onAddGeneratedTasks,
  onToggleChecklist,
  onAddChecklistItem,
  onUpdateNote,
}: ExploreScreenProps) {
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [quantaraTab, setQuantaraTab] = useState<'ideas' | 'team' | 'meetings' | 'docs'>('ideas');
  const [schTab, setSchTab] = useState<'opportunities' | 'records'>('opportunities');
  const [editingOppId, setEditingOppId] = useState<string | null>(null);
  const [editingRecId, setEditingRecId] = useState<string | null>(null);
  const [readinessOpen, setReadinessOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioTab, setStudioTab] = useState<keyof StudioDrafts>('cvNotes');
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewDraft, setReviewDraft] = useState<WeeklyReviewRecord['answers']>(() =>
    generateWeeklyReviewDraft(appState)
  );
  const [actionToast, setActionToast] = useState<string | null>(null);

  // Profile Dashboard (Skills + Cross-Device Certificates + Google Drive Folders)
  const [profileOpen, setProfileOpen] = useState(false);

  // Inputs
  const [newIdea, setNewIdea] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState('');
  const [newMeetingTitle, setNewMeetingTitle] = useState('');
  const [newMeetingDate, setNewMeetingDate] = useState('');
  const [newMeetingNotes, setNewMeetingNotes] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocUrl, setNewDocUrl] = useState('');
  const [newDocDeadline, setNewDocDeadline] = useState('');

  const [newOppName, setNewOppName] = useState('');
  const [newOppUrl, setNewOppUrl] = useState('');
  const [newOppDeadline, setNewOppDeadline] = useState('');
  const [newOppCheck, setNewOppCheck] = useState('');
  const [newRecordTitle, setNewRecordTitle] = useState('');
  const [newRecordType, setNewRecordType] = useState<AchievementRecord['type']>('certificate');
  const [newItemText, setNewItemText] = useState('');

  const activeTopic = topics.find((t) => t.id === activeTopicId) ?? null;
  const activeOpp =
    scholarships.opportunities.find((o) => o.id === editingOppId) ?? null;
  const activeRec =
    scholarships.records.find((r) => r.id === editingRecId) ?? null;
  const readinessItems = computeReadinessDashboard(appState);
  const studioDrafts: StudioDrafts = {
    cvNotes: '',
    personalStatement: '',
    sopDraft: '',
    portfolioSummary: '',
    recommendationNotes: '',
    interviewNotes: '',
    examPrepNotes: '',
    ...(scholarships.studioDrafts ?? {}),
  };

  const showToast = (msg: string) => {
    setActionToast(msg);
    setTimeout(() => setActionToast(null), 3200);
  };

  const updateStudioDraft = (key: keyof StudioDrafts, val: string) => {
    onUpdateScholarships({
      ...scholarships,
      studioDrafts: { ...studioDrafts, [key]: val },
    });
  };

  const updateRecord = (updated: AchievementRecord) => {
    onUpdateScholarships({
      ...scholarships,
      records: scholarships.records.map((r) => (r.id === updated.id ? updated : r)),
    });
  };

  const isScholarshipTopic =
    activeTopic?.id === 'exp-scholarships' || activeTopic?.id === 'exp-hackclub';
  const filteredOpps = scholarships.opportunities.filter((o) =>
    activeTopic?.id === 'exp-hackclub'
      ? o.category === 'hackclub' || o.category === 'funding'
      : o.category === 'scholarship' || o.category === 'funding'
  );

  const updateOpp = (updated: ScholarshipItem) => {
    onUpdateScholarships({
      ...scholarships,
      opportunities: scholarships.opportunities.map((o) =>
        o.id === updated.id ? updated : o
      ),
    });
  };

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Explore"
        subtitle="Profile, research & scholarships"
      />

      {/* Profile Hero + Explore Visual Cards */}
      <main className="px-5 md:px-10 flex flex-col gap-5 md:gap-6">
        {actionToast && (
          <div className="rounded-2xl bg-surface-sage text-on-surface-sage px-4 py-3 text-[13px] font-label font-bold border border-outline asaa-card fade-enter">
            {actionToast}
          </div>
        )}

        {/* Editorial Visual Profile, Skills, Certificates & Drive Hero Card */}
        <section
          aria-label="Profile overview"
          onClick={() => setProfileOpen(true)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setProfileOpen(true);
            }
          }}
          className="group relative rounded-3xl overflow-hidden asaa-card-lg asaa-interactive border border-outline/60 min-h-[178px] md:min-h-[196px] flex items-end cursor-pointer"
        >
          <img
            src={exploreGrowthImg}
            alt="Growth, scholarship achievements, certificates, and cloud folders"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1F1F38]/90 via-[#2E2A60]/68 to-[#2E2A60]/30" />

          <div className="relative z-10 w-full p-5 md:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {(() => {
                const sCount = scholarships.skills?.length ?? 0;
                const cCount = scholarships.records.filter((r) => r.type === 'certificate').length;
                const docs = scholarships.scholarDocs ?? [];
                const dReady = docs.filter((d) => d.status === 'ready').length;
                const pct = Math.min(
                  100,
                  Math.min(30, sCount * 5) +
                    Math.min(35, cCount * 6) +
                    (docs.length > 0 ? Math.round((dReady / docs.length) * 35) : 0)
                );
                const r = 24;
                const c = 2 * Math.PI * r;
                const off = c - (pct / 100) * c;
                return (
                  <div className="relative w-14 h-14 shrink-0 flex items-center justify-center rounded-2xl bg-white/14 backdrop-blur-md">
                    <svg width={56} height={56} className="-rotate-90" aria-hidden="true">
                      <circle cx={28} cy={28} r={r} fill="none" stroke="rgba(255,255,255,0.25)" strokeWidth={4.5} />
                      <circle
                        cx={28}
                        cy={28}
                        r={r}
                        fill="none"
                        stroke="#FFFFFF"
                        strokeWidth={4.5}
                        strokeLinecap="round"
                        strokeDasharray={c}
                        strokeDashoffset={off}
                      />
                    </svg>
                    <span className="absolute font-mono text-[12px] font-extrabold text-white tabular-nums">
                      {pct}%
                    </span>
                  </div>
                );
              })()}
              <div className="min-w-0">
                <h2 className="font-headline text-[21px] leading-[26px] md:text-[25px] md:leading-[30px] font-extrabold text-white truncate">
                  {authUser?.displayName || appState.preferences.name || 'International Scholar'}
                </h2>
                <p className="font-body text-[13px] text-white/85 truncate mt-0.5 tabular-nums">
                  {scholarships.skills?.length ?? 0} skills ·{' '}
                  {scholarships.records.filter((r) => r.type === 'certificate').length} certificates ·{' '}
                  {scholarships.driveFolders?.length ?? 0} Drive folders
                </p>
              </div>
            </div>
            <span className="min-h-[42px] px-4 rounded-full bg-white text-on-surface shadow-md font-label text-[13px] font-bold inline-flex items-center justify-center gap-1.5 shrink-0 self-start sm:self-end group-hover:bg-surface-lavender transition-colors">
              Scholar profile
              <ChevronRight className="w-4 h-4 text-primary" aria-hidden="true" />
            </span>
          </div>
        </section>

        {/* Primary Explore Topic Cards */}
        <section aria-label="Spaces" className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
          {topics.map((topic) => {
            const Icon = ICONS[topic.iconKey];
            const tone = TONE_STYLES[topic.tone];
            return (
              <button
                key={topic.id}
                type="button"
                onClick={() => {
                  setEditingOppId(null);
                  setEditingRecId(null);
                  setSchTab('opportunities');
                  setActiveTopicId(topic.id);
                }}
                className={`group text-left rounded-3xl p-5 md:p-6 border border-outline asaa-card asaa-interactive flex items-center justify-between gap-4 ${tone.card}`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    className={`w-12 h-12 rounded-2xl bg-surface shadow-sm flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${tone.iconColor}`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-[18px] leading-[24px] font-bold truncate">
                      {topic.title}
                    </span>
                    <span className="font-body text-[12px] md:text-[13px] opacity-80 truncate mt-0.5">
                      {topic.summary}
                    </span>
                  </div>
                </div>
                <span className="w-9 h-9 rounded-full bg-white/60 flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:translate-x-0.5">
                  <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </span>
              </button>
            );
          })}
        </section>

        {/* Scholarship Readiness, Application Studio & Weekly Sunday Review */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => setReadinessOpen(true)}
            className="group text-left rounded-3xl p-5 bg-surface border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-surface-lavender text-primary flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <ClipboardCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block font-title text-[15px] font-bold text-on-surface truncate">
                  Readiness Dashboard
                </span>
                <span className="block font-body text-[12px] text-secondary-text truncate">
                  8 categories · verified evidence
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-secondary-text shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setStudioOpen(true)}
            className="group text-left rounded-3xl p-5 bg-surface border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-surface-academic text-primary flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <FileText className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block font-title text-[15px] font-bold text-on-surface truncate">
                  Application Studio
                </span>
                <span className="block font-body text-[12px] text-secondary-text truncate">
                  CV, PS, SOP &amp; interviews
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-secondary-text shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => {
              setReviewDraft(generateWeeklyReviewDraft(appState));
              setReviewOpen(true);
            }}
            className="group text-left rounded-3xl p-5 bg-surface border border-outline asaa-card asaa-interactive flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-surface-cream text-warning flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105">
                <CalendarCheck2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <span className="block font-title text-[15px] font-bold text-on-surface truncate">
                  Sunday Review
                </span>
                <span className="block font-body text-[12px] text-secondary-text truncate">
                  Honest 8-question weekly audit
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-secondary-text shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </section>
      </main>

      {/* QUANTARA Research Workspace Modal */}
      <BottomSheet
        open={activeTopic?.id === 'exp-quantara'}
        onClose={() => setActiveTopicId(null)}
        title="QUANTARA"
        maxWidthClass="max-w-2xl"
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                { id: 'ideas', label: 'Ideas' },
                { id: 'team', label: 'Team' },
                { id: 'meetings', label: 'Meetings' },
                { id: 'docs', label: 'Docs & Proposals' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setQuantaraTab(t.id)}
                className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold border whitespace-nowrap ${
                  quantaraTab === t.id
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-background text-secondary-text border-outline'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {quantaraTab === 'ideas' && (
            <div className="flex flex-col gap-gutter-sm">
              {quantara.ideas.map((idea) => (
                <div
                  key={idea.id}
                  className="bg-surface-academic/50 rounded-xl p-gutter-md border border-outline flex items-center justify-between gap-2"
                >
                  <span className="font-body text-[14px] font-bold text-on-surface">
                    {idea.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const order: ('idea' | 'draft' | 'active')[] = ['idea', 'draft', 'active'];
                        const next = order[(order.indexOf(idea.status) + 1) % order.length];
                        onUpdateQuantara({
                          ...quantara,
                          ideas: quantara.ideas.map((i) =>
                            i.id === idea.id ? { ...i, status: next } : i
                          ),
                        });
                      }}
                      className="px-2.5 py-0.5 rounded-full bg-surface text-primary font-label text-[11px] font-bold border border-outline capitalize"
                    >
                      {idea.status}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateQuantara({
                          ...quantara,
                          ideas: quantara.ideas.filter((i) => i.id !== idea.id),
                        })
                      }
                      aria-label="Delete idea"
                      className="text-secondary-text hover:text-error"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newIdea.trim()) return;
                  onUpdateQuantara({
                    ...quantara,
                    ideas: [
                      ...quantara.ideas,
                      { id: `qi-${Date.now()}`, title: newIdea.trim(), status: 'idea' },
                    ],
                  });
                  setNewIdea('');
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newIdea}
                  onChange={(e) => setNewIdea(e.target.value)}
                  placeholder="Add research idea..."
                  className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[14px]"
                />
                <button
                  type="submit"
                  className="px-gutter-lg rounded-full bg-primary text-on-primary font-label text-[13px] font-bold"
                >
                  Add
                </button>
              </form>
            </div>
          )}

          {quantaraTab === 'team' && (
            <div className="flex flex-col gap-gutter-sm">
              {quantara.members.map((m) => (
                <div
                  key={m.id}
                  className="bg-surface-cream rounded-xl p-gutter-md border border-outline flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-title text-[14px] font-bold text-on-surface">{m.name}</p>
                    <p className="font-body text-[12px] text-secondary-text">
                      {m.role} · {m.responsibility}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateQuantara({
                        ...quantara,
                        members: quantara.members.filter((x) => x.id !== m.id),
                      })
                    }
                    aria-label="Remove member"
                    className="text-secondary-text hover:text-error"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newMemberName.trim()) return;
                  onUpdateQuantara({
                    ...quantara,
                    members: [
                      ...quantara.members,
                      {
                        id: `qm-${Date.now()}`,
                        name: newMemberName.trim(),
                        role: newMemberRole.trim() || 'Contributor',
                        responsibility: 'Research & builds',
                      },
                    ],
                  });
                  setNewMemberName('');
                  setNewMemberRole('');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-2"
              >
                <input
                  type="text"
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="Member name"
                  className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                />
                <input
                  type="text"
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value)}
                  placeholder="Role"
                  className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                />
                <button
                  type="submit"
                  className="rounded-full bg-primary text-on-primary font-label text-[13px] font-bold py-2"
                >
                  Add member
                </button>
              </form>
            </div>
          )}

          {quantaraTab === 'meetings' && (
            <div className="flex flex-col gap-gutter-sm">
              {quantara.meetings.length === 0 ? (
                <p className="font-body text-[13px] text-secondary-text">
                  No meetings logged yet.
                </p>
              ) : (
                quantara.meetings.map((mt) => (
                  <div
                    key={mt.id}
                    className="bg-background rounded-xl p-gutter-md border border-outline flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-title text-[14px] font-bold truncate">{mt.title}</span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-[11px] text-primary">{mt.date}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantara({
                              ...quantara,
                              meetings: quantara.meetings.filter((x) => x.id !== mt.id),
                            })
                          }
                          aria-label="Delete meeting"
                          className="text-secondary-text hover:text-error"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                    {mt.notes && (
                      <p className="font-body text-[12px] text-secondary-text">{mt.notes}</p>
                    )}
                  </div>
                ))
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newMeetingTitle.trim()) return;
                  onUpdateQuantara({
                    ...quantara,
                    meetings: [
                      {
                        id: `qmt-${Date.now()}`,
                        title: newMeetingTitle.trim(),
                        date: newMeetingDate || 'TBD',
                        notes: newMeetingNotes.trim(),
                      },
                      ...quantara.meetings,
                    ],
                  });
                  setNewMeetingTitle('');
                  setNewMeetingDate('');
                  setNewMeetingNotes('');
                }}
                className="flex flex-col gap-2"
              >
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newMeetingTitle}
                    onChange={(e) => setNewMeetingTitle(e.target.value)}
                    placeholder="Meeting title"
                    className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                  />
                  <input
                    type="text"
                    value={newMeetingDate}
                    onChange={(e) => setNewMeetingDate(e.target.value)}
                    placeholder="Date (e.g., Jan 4)"
                    className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                  />
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMeetingNotes}
                    onChange={(e) => setNewMeetingNotes(e.target.value)}
                    placeholder="Key decisions / notes..."
                    className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                  />
                  <button
                    type="submit"
                    className="px-gutter-lg rounded-full bg-primary text-on-primary font-label text-[13px] font-bold"
                  >
                    Save
                  </button>
                </div>
              </form>
            </div>
          )}

          {quantaraTab === 'docs' && (
            <div className="flex flex-col gap-gutter-sm">
              {quantara.documents.length === 0 ? (
                <p className="font-body text-[13px] text-secondary-text">
                  Add links to research papers, drafts, or project proposals.
                </p>
              ) : (
                quantara.documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="bg-background rounded-xl p-gutter-md border border-outline flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-title text-[14px] font-bold truncate">{doc.title}</p>
                      <p className="font-body text-[11px] text-secondary-text">
                        {doc.category}
                        {doc.deadline ? ` · Due ${doc.deadline}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {doc.url && (
                        <a
                          href={doc.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-primary hover:underline inline-flex items-center gap-1 font-label text-[12px] font-bold"
                        >
                          Open
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateQuantara({
                            ...quantara,
                            documents: quantara.documents.filter((x) => x.id !== doc.id),
                          })
                        }
                        aria-label="Delete document"
                        className="text-secondary-text hover:text-error"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newDocTitle.trim()) return;
                  onUpdateQuantara({
                    ...quantara,
                    documents: [
                      ...quantara.documents,
                      {
                        id: `qd-${Date.now()}`,
                        title: newDocTitle.trim(),
                        url: newDocUrl.trim(),
                        category: 'proposal',
                        deadline: newDocDeadline.trim() || undefined,
                      },
                    ],
                  });
                  setNewDocTitle('');
                  setNewDocUrl('');
                  setNewDocDeadline('');
                }}
                className="flex flex-col gap-2"
              >
                <input
                  type="text"
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="Document or proposal title"
                  className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="url"
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="https://..."
                    className="sm:col-span-2 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                  />
                  <input
                    type="text"
                    value={newDocDeadline}
                    onChange={(e) => setNewDocDeadline(e.target.value)}
                    placeholder="Deadline"
                    className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                  />
                </div>
                <button
                  type="submit"
                  className="self-end px-gutter-lg py-2 rounded-full bg-primary text-on-primary font-label text-[13px] font-bold"
                >
                  Add document
                </button>
              </form>
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Scholarships / Hack Club / Crossroads / Fabricate Tracker */}
      <BottomSheet
        open={Boolean(isScholarshipTopic)}
        onClose={() => {
          setActiveTopicId(null);
          setEditingOppId(null);
        }}
        title={activeOpp ? activeOpp.name : activeTopic?.title ?? 'Opportunities'}
        maxWidthClass="max-w-2xl"
        tall
      >
        {activeOpp ? (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setEditingOppId(null)}
                className="font-label text-[12px] font-bold text-primary hover:underline"
              >
                ← Back to list
              </button>
              <button
                type="button"
                onClick={() => {
                  const generated = generateScholarshipActionTasks(activeOpp);
                  if (generated.length > 0) {
                    onAddGeneratedTasks(generated);
                    showToast(`Added ${generated.length} action task(s) for ${activeOpp.name} to planner`);
                  }
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-surface-lavender text-primary border border-outline-strong font-label text-[11px] font-bold hover:opacity-90"
              >
                <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Generate tasks</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Country</span>
                <input
                  type="text"
                  value={activeOpp.country || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, country: e.target.value })}
                  placeholder="Japan, Korea..."
                  className="rounded-xl border border-outline bg-background px-3 py-1.5 font-body text-[12px]"
                />
              </label>
              <div className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Funding type</span>
                <SelectDropdown
                  size="sm"
                  ariaLabel="Funding type"
                  value={activeOpp.fundingType || 'needs-verification'}
                  onChange={(v) =>
                    updateOpp({
                      ...activeOpp,
                      fundingType: v as ScholarshipItem['fundingType'],
                    })
                  }
                  options={[
                    { value: 'needs-verification', label: 'Needs verification' },
                    { value: 'fully-funded', label: 'Fully funded' },
                    { value: 'partial-waiver', label: 'Partial waiver' },
                  ]}
                />
              </div>
              <div className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">Verification</span>
                <SelectDropdown
                  size="sm"
                  ariaLabel="Verification"
                  value={activeOpp.verificationStatus || 'needs-verification'}
                  onChange={(v) =>
                    updateOpp({
                      ...activeOpp,
                      verificationStatus: v as ScholarshipItem['verificationStatus'],
                      lastVerifiedDate:
                        v === 'verified'
                          ? getISTDateString()
                          : activeOpp.lastVerifiedDate,
                    })
                  }
                  options={[
                    { value: 'needs-verification', label: 'Needs verification' },
                    { value: 'verified', label: 'Officially verified' },
                    { value: 'outdated', label: 'Outdated' },
                  ]}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">
                  Opening window
                </span>
                <input
                  type="text"
                  value={activeOpp.openingWindow || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, openingWindow: e.target.value })}
                  placeholder="Check official portal"
                  className="rounded-xl border border-outline bg-background px-3 py-1.5 font-body text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">
                  Verified deadline
                </span>
                <input
                  type="text"
                  value={activeOpp.deadline || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, deadline: e.target.value })}
                  placeholder="Add official date only"
                  className="rounded-xl border border-outline bg-background px-3 py-1.5 font-body text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">
                  Official URL
                </span>
                <input
                  type="url"
                  value={activeOpp.url || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, url: e.target.value })}
                  placeholder="https://..."
                  className="rounded-xl border border-outline bg-background px-3 py-1.5 font-body text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[11px] font-bold text-secondary-text">
                  Last verified date
                </span>
                <input
                  type="text"
                  value={activeOpp.lastVerifiedDate || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, lastVerifiedDate: e.target.value })}
                  placeholder="Needs official check"
                  className="rounded-xl border border-outline bg-background px-3 py-1.5 font-mono text-[12px]"
                />
              </label>
            </div>

            <div className="bg-surface-cream rounded-xl p-3 border border-outline grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] font-bold text-secondary-text">Tuition</span>
                <input
                  type="text"
                  value={activeOpp.tuitionCoverage || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, tuitionCoverage: e.target.value })}
                  placeholder="Verify full vs partial"
                  className="rounded-lg border border-outline bg-surface px-2 py-1 text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] font-bold text-secondary-text">Monthly stipend</span>
                <input
                  type="text"
                  value={activeOpp.monthlyStipend || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, monthlyStipend: e.target.value })}
                  placeholder="Verify official figure"
                  className="rounded-lg border border-outline bg-surface px-2 py-1 text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] font-bold text-secondary-text">Accommodation</span>
                <input
                  type="text"
                  value={activeOpp.accommodation || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, accommodation: e.target.value })}
                  placeholder="Dorm / subsidy / self"
                  className="rounded-lg border border-outline bg-surface px-2 py-1 text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] font-bold text-secondary-text">Travel &amp; Insurance</span>
                <input
                  type="text"
                  value={activeOpp.travel || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, travel: e.target.value })}
                  placeholder="Airfare & insurance check"
                  className="rounded-lg border border-outline bg-surface px-2 py-1 text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] font-bold text-secondary-text">Exams required</span>
                <input
                  type="text"
                  value={activeOpp.requiredExams || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, requiredExams: e.target.value })}
                  placeholder="Verify exams"
                  className="rounded-lg border border-outline bg-surface px-2 py-1 text-[12px]"
                />
              </label>
              <label className="flex flex-col gap-0.5">
                <span className="font-label text-[10px] font-bold text-secondary-text">Language</span>
                <input
                  type="text"
                  value={activeOpp.languageRequirements || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, languageRequirements: e.target.value })}
                  placeholder="English / Japanese / TOPIK / HSK"
                  className="rounded-lg border border-outline bg-surface px-2 py-1 text-[12px]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Eligibility &amp; degree notes
              </span>
              <textarea
                rows={2}
                value={activeOpp.eligibilityNotes}
                onChange={(e) => updateOpp({ ...activeOpp, eligibilityNotes: e.target.value })}
                className="rounded-xl border border-outline bg-background p-gutter-sm font-body text-[13px]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Essay preparation notes
              </span>
              <textarea
                rows={2}
                value={activeOpp.essayDraftNotes}
                onChange={(e) => updateOpp({ ...activeOpp, essayDraftNotes: e.target.value })}
                placeholder="Outline story, projects & goals..."
                className="rounded-xl border border-outline bg-background p-gutter-sm font-body text-[13px]"
              />
            </label>

            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Application checklist
              </span>
              {activeOpp.checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    updateOpp({
                      ...activeOpp,
                      checklist: activeOpp.checklist.map((c) =>
                        c.id === item.id ? { ...c, done: !c.done } : c
                      ),
                    })
                  }
                  className={`w-full text-left flex items-center gap-2 p-gutter-sm rounded-xl ${
                    item.done
                      ? 'bg-surface-sage text-on-surface-sage'
                      : 'bg-background text-on-surface border border-outline'
                  }`}
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
                  )}
                  <span className={`font-body text-[13px] ${item.done ? 'line-through' : ''}`}>
                    {item.text}
                  </span>
                </button>
              ))}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newOppCheck.trim()) return;
                  updateOpp({
                    ...activeOpp,
                    checklist: [
                      ...activeOpp.checklist,
                      { id: `chk-${Date.now()}`, text: newOppCheck.trim(), done: false },
                    ],
                  });
                  setNewOppCheck('');
                }}
                className="flex gap-2 mt-1"
              >
                <input
                  type="text"
                  value={newOppCheck}
                  onChange={(e) => setNewOppCheck(e.target.value)}
                  placeholder="Add checklist item..."
                  className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-xs font-body text-[13px]"
                />
                <button
                  type="submit"
                  className="px-gutter-md py-gutter-xs rounded-full bg-primary text-on-primary font-label text-[12px] font-bold"
                >
                  Add
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSchTab('opportunities')}
                className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold border ${
                  schTab === 'opportunities'
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-background text-secondary-text border-outline'
                }`}
              >
                Opportunities
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingRecId(null);
                  setSchTab('records');
                }}
                className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold border ${
                  schTab === 'records'
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-background text-secondary-text border-outline'
                }`}
              >
                Evidence Vault
              </button>
            </div>

            {schTab === 'opportunities' ? (
              <>
                <div className="flex flex-col gap-gutter-xs">
                  {filteredOpps.map((opp) => (
                    <button
                      key={opp.id}
                      type="button"
                      onClick={() => setEditingOppId(opp.id)}
                      className="w-full text-left bg-background rounded-xl p-gutter-md border border-outline flex items-center justify-between gap-2 hover:border-outline-strong"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-title text-[14px] font-bold text-on-surface truncate">
                            {opp.name}
                          </p>
                          <span
                            className={`px-1.5 py-0.5 rounded-full font-label text-[10px] font-bold ${
                              opp.fundingType === 'fully-funded'
                                ? 'bg-surface-sage text-on-surface-sage'
                                : opp.fundingType === 'partial-waiver'
                                  ? 'bg-surface-cream text-warning'
                                  : 'bg-surface-peach text-on-surface-peach'
                            }`}
                          >
                            {opp.fundingType === 'fully-funded'
                              ? 'Full'
                              : opp.fundingType === 'partial-waiver'
                                ? 'Partial'
                                : 'Unverified'}
                          </span>
                          {opp.verificationStatus === 'verified' ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-label font-bold text-success">
                              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                              Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-label font-bold text-warning">
                              <AlertCircle className="w-3 h-3" aria-hidden="true" />
                              Check portal
                            </span>
                          )}
                        </div>
                        <p className="font-body text-[12px] text-secondary-text truncate">
                          {opp.deadline ? `Due ${opp.deadline}` : opp.openingWindow || 'Deadline unverified'} ·{' '}
                          {opp.checklist.filter((c) => c.done).length}/{opp.checklist.length} done
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newOppName.trim()) return;
                    onUpdateScholarships({
                      ...scholarships,
                      opportunities: [
                        ...scholarships.opportunities,
                        {
                          id: `opp-${Date.now()}`,
                          name: newOppName.trim(),
                          category:
                            activeTopic?.id === 'exp-hackclub' ? 'hackclub' : 'scholarship',
                          url: newOppUrl.trim() || undefined,
                          deadline: newOppDeadline.trim() || undefined,
                          eligibilityNotes: '',
                          essayDraftNotes: '',
                          checklist: [],
                        },
                      ],
                    });
                    setNewOppName('');
                    setNewOppUrl('');
                    setNewOppDeadline('');
                  }}
                  className="bg-surface-cream rounded-xl p-gutter-md border border-outline flex flex-col gap-2"
                >
                  <span className="font-label text-[12px] font-bold text-secondary-text">
                    Add opportunity manually
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={newOppName}
                      onChange={(e) => setNewOppName(e.target.value)}
                      placeholder="Program name"
                      className="rounded-xl border border-outline bg-surface px-gutter-sm py-1.5 font-body text-[13px]"
                    />
                    <input
                      type="text"
                      value={newOppDeadline}
                      onChange={(e) => setNewOppDeadline(e.target.value)}
                      placeholder="Deadline (optional)"
                      className="rounded-xl border border-outline bg-surface px-gutter-sm py-1.5 font-body text-[13px]"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={newOppUrl}
                      onChange={(e) => setNewOppUrl(e.target.value)}
                      placeholder="Official URL (https://..., optional)"
                      className="flex-1 rounded-xl border border-outline bg-surface px-gutter-sm py-1.5 font-body text-[13px]"
                    />
                    <button
                      type="submit"
                      className="px-gutter-lg rounded-full bg-primary text-on-primary font-label text-[13px] font-bold py-1.5"
                    >
                      Add
                    </button>
                  </div>
                </form>
              </>
            ) : activeRec ? (
              <div className="flex flex-col gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setEditingRecId(null)}
                  className="self-start font-label text-[12px] font-bold text-primary hover:underline"
                >
                  ← All Evidence Vault records
                </button>
                <input
                  type="text"
                  value={activeRec.title}
                  onChange={(e) => updateRecord({ ...activeRec, title: e.target.value })}
                  className="rounded-xl border border-outline bg-background px-3 py-2 font-title text-[14px] font-bold"
                />
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-[10px] font-bold text-secondary-text">Verification tier</span>
                    <SelectDropdown
                      size="sm"
                      ariaLabel="Verification tier"
                      value={activeRec.verificationStatus || 'self-reported'}
                      onChange={(v) =>
                        updateRecord({
                          ...activeRec,
                          verificationStatus: v as VerificationTier,
                        })
                      }
                      options={[
                        { value: 'self-reported', label: 'Self-reported' },
                        { value: 'document-uploaded', label: 'Document uploaded' },
                        { value: 'officially-verified', label: 'Officially verified' },
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-[10px] font-bold text-secondary-text">Honest label</span>
                    <SelectDropdown
                      size="sm"
                      ariaLabel="Honest label"
                      value={activeRec.honestLabel || 'certificate'}
                      onChange={(v) =>
                        updateRecord({
                          ...activeRec,
                          honestLabel: v as AchievementRecord['honestLabel'],
                        })
                      }
                      options={[
                        { value: 'winner', label: 'Winner / Award' },
                        { value: 'selection', label: 'Selection (not award)' },
                        { value: 'participation', label: 'Participation' },
                        { value: 'certificate', label: 'Certificate' },
                        { value: 'hours', label: 'Hours log' },
                        { value: 'project', label: 'Project artifact' },
                      ]}
                    />
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <span className="font-label text-[10px] font-bold text-secondary-text">Readiness category</span>
                    <SelectDropdown
                      size="sm"
                      ariaLabel="Readiness category"
                      value={activeRec.readinessCategory || 'scientific-achievements'}
                      onChange={(v) =>
                        updateRecord({
                          ...activeRec,
                          readinessCategory: v as ReadinessCategory,
                        })
                      }
                      options={[
                        { value: 'academic-excellence', label: 'Academic excellence' },
                        { value: 'scientific-achievements', label: 'Scientific achievements' },
                        { value: 'innovation-projects', label: 'Innovation & projects' },
                        { value: 'leadership-community', label: 'Leadership & community' },
                        { value: 'research-curiosity', label: 'Research & curiosity' },
                        { value: 'communication-interview', label: 'Communication' },
                        { value: 'language-exam', label: 'Language & exams' },
                        { value: 'application-docs', label: 'Application docs' },
                      ]}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={activeRec.organizer || ''}
                    onChange={(e) => updateRecord({ ...activeRec, organizer: e.target.value })}
                    placeholder="Organizer name"
                    className="rounded-xl border border-outline bg-background px-3 py-1.5 text-[12px]"
                  />
                  <input
                    type="text"
                    value={activeRec.date}
                    onChange={(e) => updateRecord({ ...activeRec, date: e.target.value })}
                    placeholder="Exact date"
                    className="rounded-xl border border-outline bg-background px-3 py-1.5 text-[12px]"
                  />
                </div>
                <textarea
                  rows={2}
                  value={activeRec.contribution || ''}
                  onChange={(e) => updateRecord({ ...activeRec, contribution: e.target.value })}
                  placeholder="Describe your actual contribution honestly..."
                  className="rounded-xl border border-outline bg-background p-2.5 text-[12px]"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="url"
                    value={activeRec.evidenceUrl || ''}
                    onChange={(e) => updateRecord({ ...activeRec, evidenceUrl: e.target.value })}
                    placeholder="GitHub / certificate / result URL"
                    className="rounded-xl border border-outline bg-background px-3 py-1.5 text-[12px]"
                  />
                  <label className="rounded-xl border border-dashed border-outline-strong bg-background px-3 py-1.5 text-[12px] text-primary font-label font-bold flex items-center justify-center cursor-pointer truncate">
                    {activeRec.fileName ? `Attached: ${activeRec.fileName}` : 'Attach certificate / photo filename'}
                    <input
                      type="file"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        updateRecord({
                          ...activeRec,
                          fileName: f.name,
                          verificationStatus:
                            activeRec.verificationStatus === 'officially-verified'
                              ? 'officially-verified'
                              : 'document-uploaded',
                        });
                      }}
                    />
                  </label>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-body text-[12px] text-secondary-text">
                    {scholarships.records.filter((r) => r.verificationStatus === 'officially-verified').length}{' '}
                    verified · {scholarships.records.filter((r) => r.verificationStatus === 'document-uploaded').length}{' '}
                    uploaded · {scholarships.records.filter((r) => !r.verificationStatus || r.verificationStatus === 'self-reported').length}{' '}
                    self-reported
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => exportEvidenceRegisterCSV(scholarships.records)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-background border border-outline font-label text-[11px] font-bold text-primary hover:bg-surface-lavender"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      CSV Register
                    </button>
                    <button
                      type="button"
                      onClick={() => exportPortfolioMarkdown(appState)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-background border border-outline font-label text-[11px] font-bold text-primary hover:bg-surface-lavender"
                    >
                      <Download className="w-3 h-3" aria-hidden="true" />
                      Portfolio MD
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {scholarships.records.length === 0 ? (
                    <p className="font-body text-[13px] text-secondary-text">
                      Keep your certificates, awards, and project portfolio records here.
                    </p>
                  ) : (
                    scholarships.records.map((rec) => (
                      <div
                        key={rec.id}
                        className="bg-surface-cream rounded-xl p-gutter-md border border-outline flex items-start justify-between gap-2"
                      >
                        <button
                          type="button"
                          onClick={() => setEditingRecId(rec.id)}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-title text-[13px] font-bold text-on-surface">{rec.title}</p>
                            <span
                              className={`px-1.5 py-0.5 rounded-full font-label text-[10px] font-bold ${
                                rec.verificationStatus === 'officially-verified'
                                  ? 'bg-surface-sage text-on-surface-sage'
                                  : rec.verificationStatus === 'document-uploaded'
                                    ? 'bg-surface-lavender text-primary'
                                    : 'bg-surface-peach text-on-surface-peach'
                              }`}
                            >
                              {rec.verificationStatus === 'officially-verified'
                                ? 'Verified'
                                : rec.verificationStatus === 'document-uploaded'
                                  ? 'Uploaded'
                                  : 'Self-reported'}
                            </span>
                          </div>
                          <p className="font-body text-[11px] text-secondary-text mt-0.5">
                            {rec.honestLabel ? `${rec.honestLabel} · ` : ''}
                            {rec.organizer ? `${rec.organizer} · ` : ''}
                            {rec.date}
                          </p>
                          {rec.needsVerificationNote && (!rec.verificationStatus || rec.verificationStatus === 'self-reported') && (
                            <p className="font-body text-[11px] text-warning mt-0.5">
                              {rec.needsVerificationNote}
                            </p>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateScholarships({
                              ...scholarships,
                              records: scholarships.records.filter((r) => r.id !== rec.id),
                            })
                          }
                          aria-label="Remove record"
                          className="text-secondary-text hover:text-error shrink-0"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    ))
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!newRecordTitle.trim()) return;
                    onUpdateScholarships({
                      ...scholarships,
                      records: [
                        {
                          id: `rec-${Date.now()}`,
                          title: newRecordTitle.trim(),
                          type: newRecordType,
                          date: getISTDateString(),
                          verificationStatus: 'self-reported',
                          readinessCategory:
                            newRecordType === 'project'
                              ? 'innovation-projects'
                              : newRecordType === 'certificate'
                                ? 'research-curiosity'
                                : 'scientific-achievements',
                        },
                        ...scholarships.records,
                      ],
                    });
                    setNewRecordTitle('');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-3 gap-2"
                >
                  <input
                    type="text"
                    value={newRecordTitle}
                    onChange={(e) => setNewRecordTitle(e.target.value)}
                    placeholder="Add record title..."
                    className="rounded-xl border border-outline bg-background px-gutter-sm py-1.5 font-body text-[13px]"
                  />
                  <SelectDropdown
                    size="sm"
                    ariaLabel="Record type"
                    value={newRecordType}
                    onChange={(v) => setNewRecordType(v as AchievementRecord['type'])}
                    options={[
                      { value: 'certificate', label: 'Certificate' },
                      { value: 'achievement', label: 'Achievement' },
                      { value: 'project', label: 'Project' },
                    ]}
                  />
                  <button
                    type="submit"
                    className="rounded-full bg-primary text-on-primary font-label text-[13px] font-bold py-1.5"
                  >
                    Save record
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Skills Checklist Sheet */}
      <BottomSheet
        open={activeTopic?.id === 'exp-skills'}
        onClose={() => {
          setActiveTopicId(null);
          setNewItemText('');
        }}
        title="Skills"
        maxWidthClass="max-w-md"
      >
        {activeTopic && (
          <div className="flex flex-col gap-gutter-md">
            <p className="font-body text-[14px] text-secondary-text -mt-1">
              {activeTopic.detail}
            </p>
            <div className="flex flex-col gap-gutter-xs">
              {activeTopic.checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onToggleChecklist(activeTopic.id, item.id)}
                  className={`w-full text-left flex items-center gap-gutter-sm p-gutter-md rounded-xl transition-colors ${
                    item.done
                      ? 'bg-surface-sage text-on-surface-sage'
                      : 'bg-background text-on-surface border border-outline'
                  }`}
                >
                  {item.done ? (
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                  ) : (
                    <Circle className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
                  )}
                  <span className={`font-body text-[14px] ${item.done ? 'line-through' : ''}`}>
                    {item.text}
                  </span>
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newItemText.trim()) return;
                onAddChecklistItem(activeTopic.id, newItemText.trim());
                setNewItemText('');
              }}
              className="flex items-center gap-gutter-sm"
            >
              <input
                type="text"
                value={newItemText}
                onChange={(e) => setNewItemText(e.target.value)}
                placeholder="Add skill goal..."
                className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[14px]"
              />
              <button
                type="submit"
                aria-label="Add skill"
                className="w-10 h-10 rounded-xl bg-surface-lavender text-primary flex items-center justify-center shrink-0"
              >
                <Plus className="w-5 h-5" aria-hidden="true" />
              </button>
            </form>
            <textarea
              rows={2}
              value={activeTopic.note}
              onChange={(e) => onUpdateNote(activeTopic.id, e.target.value)}
              placeholder="Personal notes..."
              className="w-full rounded-xl border border-outline bg-background p-gutter-md font-body text-[14px]"
            />
          </div>
        )}
      </BottomSheet>

      {/* 8-Category Scholarship Readiness Dashboard */}
      <BottomSheet
        open={readinessOpen}
        onClose={() => setReadinessOpen(false)}
        title="Scholarship Readiness Dashboard"
        maxWidthClass="max-w-2xl"
        tall
      >
        <div className="flex flex-col gap-gutter-sm">
          <p className="font-body text-[12px] text-secondary-text">
            Transparent status based solely on documented &amp; verified records in ASAA — no invented success percentages.
          </p>
          {readinessItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-outline bg-background p-gutter-md flex flex-col gap-1"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-title text-[14px] font-bold text-on-surface">{item.title}</span>
                <span
                  className={`px-2 py-0.5 rounded-full font-label text-[10px] font-bold shrink-0 ${
                    item.verificationStatus === 'verified'
                      ? 'bg-surface-sage text-on-surface-sage'
                      : item.verificationStatus === 'partial'
                        ? 'bg-surface-lavender text-primary'
                        : 'bg-surface-peach text-on-surface-peach'
                  }`}
                >
                  {item.progressLabel}
                </span>
              </div>
              <p className="font-body text-[12px] text-on-surface">
                <strong>Evidence:</strong> {item.currentEvidence}
              </p>
              <p className="font-body text-[12px] text-secondary-text">
                <strong>Missing:</strong> {item.missingEvidence}
              </p>
              <p className="font-body text-[12px] text-primary">
                <strong>Next action:</strong> {item.nextAction}
              </p>
            </div>
          ))}
        </div>
      </BottomSheet>

      {/* Application Preparation Studio */}
      <BottomSheet
        open={studioOpen}
        onClose={() => setStudioOpen(false)}
        title="Application Preparation Studio"
        maxWidthClass="max-w-2xl"
        tall
      >
        <div className="flex flex-col gap-gutter-sm">
          <p className="font-body text-[12px] text-secondary-text">
            Draft directly from verified achievements and real project logs — never fabricate claims.
          </p>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ['cvNotes', 'CV'],
                ['personalStatement', 'Personal Statement'],
                ['sopDraft', 'SOP'],
                ['portfolioSummary', 'Portfolio'],
                ['recommendationNotes', 'Recommendations'],
                ['interviewNotes', 'Interviews'],
                ['examPrepNotes', 'Exams'],
              ] as Array<[keyof StudioDrafts, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStudioTab(key)}
                className={`px-3 py-1.5 rounded-full font-label text-[11px] font-bold border whitespace-nowrap ${
                  studioTab === key
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-background text-secondary-text border-outline'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            rows={8}
            value={studioDrafts[studioTab]}
            onChange={(e) => updateStudioDraft(studioTab, e.target.value)}
            placeholder="Write your honest draft grounded in verified evidence..."
            className="w-full rounded-xl border border-outline bg-background p-3 font-body text-[13px]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                const snippet = buildVerifiedAchievementsSnippet(scholarships.records);
                const current = studioDrafts[studioTab];
                updateStudioDraft(
                  studioTab,
                  current ? `${current}\n\n${snippet}` : snippet
                );
              }}
              className="px-3 py-1.5 rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold border border-outline-strong"
            >
              Insert verified records list
            </button>
            <button
              type="button"
              onClick={() => exportPortfolioMarkdown(appState)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-primary text-on-primary font-label text-[12px] font-bold"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export portfolio
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Weekly Sunday Strategy Review */}
      <BottomSheet
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Weekly Sunday Strategy Review"
        maxWidthClass="max-w-2xl"
        tall
      >
        <div className="flex flex-col gap-gutter-sm">
          <p className="font-body text-[12px] text-secondary-text">
            Honest review auto-seeded from your real workspace. Edit with truth — outcomes matter more than busy activity.
          </p>
          {(
            [
              ['academicImprovements', '1. Real academic improvements this week'],
              ['weakChapters', '2. Weakest chapters still needing work'],
              ['projectMilestone', '3. Project milestone completed (with evidence)'],
              ['newEvidence', '4. New verified evidence added'],
              ['verifiedScholarships', '5. Verified scholarship requirements'],
              ['remainingAppPrep', '6. Remaining application prep'],
              ['lowOutcomeTimeSinks', '7. Low-outcome time sinks noticed'],
              ['nextWeekTopFive', '8. Next week’s 5 most important outcomes'],
            ] as Array<[keyof WeeklyReviewRecord['answers'], string]>
          ).map(([key, label]) => (
            <label key={key} className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-on-surface">{label}</span>
              <textarea
                rows={key === 'nextWeekTopFive' ? 4 : 2}
                value={reviewDraft[key]}
                onChange={(e) => setReviewDraft({ ...reviewDraft, [key]: e.target.value })}
                className="rounded-xl border border-outline bg-background p-2.5 font-body text-[12px]"
              />
            </label>
          ))}
          <button
            type="button"
            onClick={() => {
              const snapshot: WeeklyReviewRecord = {
                id: `rev-${Date.now()}`,
                date: getISTDateString(),
                answers: reviewDraft,
              };
              onUpdateScholarships({
                ...scholarships,
                weeklyReviews: [snapshot, ...(scholarships.weeklyReviews ?? [])].slice(0, 20),
              });
              showToast('Saved weekly strategy review');
              setReviewOpen(false);
            }}
            className="min-h-[46px] rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn mt-1"
          >
            Save Sunday review snapshot
          </button>

          {(scholarships.weeklyReviews ?? []).length > 0 && (
            <div className="pt-2 border-t border-outline flex flex-col gap-1.5">
              <span className="font-label text-[11px] font-bold text-secondary-text uppercase">
                Past reviews
              </span>
              {(scholarships.weeklyReviews ?? []).slice(0, 4).map((rev) => (
                <button
                  key={rev.id}
                  type="button"
                  onClick={() => setReviewDraft(rev.answers)}
                  className="text-left rounded-xl bg-surface-cream border border-outline px-3 py-2 text-[12px] font-body"
                >
                  <span className="font-mono font-bold text-primary">{rev.date}</span> ·{' '}
                  <span className="text-secondary-text truncate">{rev.answers.academicImprovements}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </BottomSheet>

      {/* Upgraded International Scholar Profile Sheet */}
      <ScholarProfileSheet
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        appState={appState}
        authUser={authUser}
        scholarships={scholarships}
        onUpdateScholarships={onUpdateScholarships}
        onShowToast={showToast}
      />
    </div>
  );
}
