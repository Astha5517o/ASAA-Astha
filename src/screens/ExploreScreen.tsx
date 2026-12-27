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
} from 'lucide-react';
import {
  AchievementRecord,
  ExploreTopic,
  QuantaraWorkspace,
  ScholarshipItem,
  ScholarshipWorkspace,
} from '../types';
import { BottomSheet } from '../components/BottomSheet';

interface ExploreScreenProps {
  topics: ExploreTopic[];
  quantara: QuantaraWorkspace;
  scholarships: ScholarshipWorkspace;
  onUpdateQuantara: (next: QuantaraWorkspace) => void;
  onUpdateScholarships: (next: ScholarshipWorkspace) => void;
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
  topics,
  quantara,
  scholarships,
  onUpdateQuantara,
  onUpdateScholarships,
  onToggleChecklist,
  onAddChecklistItem,
  onUpdateNote,
}: ExploreScreenProps) {
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null);
  const [quantaraTab, setQuantaraTab] = useState<'ideas' | 'team' | 'meetings' | 'docs'>('ideas');
  const [schTab, setSchTab] = useState<'opportunities' | 'records'>('opportunities');
  const [editingOppId, setEditingOppId] = useState<string | null>(null);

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
      <header className="px-page-margin md:px-10 pt-gutter-xl md:pt-10 pb-gutter-md flex items-center justify-between">
        <h1 className="font-headline text-[24px] leading-[30px] md:text-[30px] tracking-[-0.2px] font-bold text-on-surface">
          Explore
        </h1>
      </header>

      {/* Four Clean Visual Cards (Preserves Stitch Design Verbatim) */}
      <main className="px-page-margin md:px-10 grid grid-cols-1 md:grid-cols-2 gap-gutter-md md:gap-5">
        {topics.map((topic) => {
          const Icon = ICONS[topic.iconKey];
          const tone = TONE_STYLES[topic.tone];
          return (
            <button
              key={topic.id}
              type="button"
              onClick={() => {
                setEditingOppId(null);
                setSchTab('opportunities');
                setActiveTopicId(topic.id);
              }}
              className={`text-left rounded-2xl p-gutter-xl border border-outline clay-card flex items-center justify-between gap-gutter-md hover:border-outline-strong active:scale-[0.99] transition-transform ${tone.card}`}
            >
              <div className="flex items-center gap-gutter-lg min-w-0">
                <span
                  className={`w-12 h-12 rounded-2xl bg-surface flex items-center justify-center shrink-0 ${tone.iconColor}`}
                >
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </span>
                <div className="flex flex-col min-w-0">
                  <span className="font-title text-[18px] leading-[24px] font-bold truncate">
                    {topic.title}
                  </span>
                  <span className="hidden md:block font-body text-[13px] opacity-80 truncate mt-0.5">
                    {topic.summary}
                  </span>
                </div>
              </div>
              <ChevronRight className="w-5 h-5 shrink-0" aria-hidden="true" />
            </button>
          );
        })}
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
                    <div className="flex items-center justify-between">
                      <span className="font-title text-[14px] font-bold">{mt.title}</span>
                      <span className="font-mono text-[11px] text-primary">{mt.date}</span>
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
                    {doc.url && (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline inline-flex items-center gap-1 font-label text-[12px] font-bold shrink-0"
                      >
                        Open
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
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
      >
        {activeOpp ? (
          <div className="flex flex-col gap-gutter-md">
            <button
              type="button"
              onClick={() => setEditingOppId(null)}
              className="self-start font-label text-[12px] font-bold text-primary hover:underline"
            >
              ← Back to list
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-secondary-text">
                  Verified deadline
                </span>
                <input
                  type="text"
                  value={activeOpp.deadline || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, deadline: e.target.value })}
                  placeholder="Add official date"
                  className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-label text-[12px] font-bold text-secondary-text">
                  Official URL
                </span>
                <input
                  type="url"
                  value={activeOpp.url || ''}
                  onChange={(e) => updateOpp({ ...activeOpp, url: e.target.value })}
                  placeholder="https://..."
                  className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[13px]"
                />
              </label>
            </div>

            <label className="flex flex-col gap-1">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Eligibility notes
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
                onClick={() => setSchTab('records')}
                className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold border ${
                  schTab === 'records'
                    ? 'bg-primary text-on-primary border-primary'
                    : 'bg-background text-secondary-text border-outline'
                }`}
              >
                Certificates &amp; Achievements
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
                        <p className="font-title text-[15px] font-bold text-on-surface truncate">
                          {opp.name}
                        </p>
                        <p className="font-body text-[12px] text-secondary-text truncate">
                          {opp.deadline ? `Due ${opp.deadline}` : 'Add verified deadline'} ·{' '}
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
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                {scholarships.records.length === 0 ? (
                  <p className="font-body text-[13px] text-secondary-text">
                    Keep your certificates, awards, and project portfolio records here.
                  </p>
                ) : (
                  scholarships.records.map((rec) => (
                    <div
                      key={rec.id}
                      className="bg-surface-cream rounded-xl p-gutter-md border border-outline flex items-center justify-between gap-2"
                    >
                      <div>
                        <p className="font-title text-[14px] font-bold">{rec.title}</p>
                        <p className="font-body text-[12px] text-secondary-text capitalize">
                          {rec.type} · {rec.date}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateScholarships({
                            ...scholarships,
                            records: scholarships.records.filter((r) => r.id !== rec.id),
                          })
                        }
                        aria-label="Remove record"
                        className="text-secondary-text hover:text-error"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  ))
                )}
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
                          date: new Date().toLocaleDateString('en-US', {
                            month: 'short',
                            year: 'numeric',
                          }),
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
                    placeholder="Title (e.g., Science Olympiad)"
                    className="rounded-xl border border-outline bg-background px-gutter-sm py-1.5 font-body text-[13px]"
                  />
                  <select
                    value={newRecordType}
                    onChange={(e) => setNewRecordType(e.target.value as AchievementRecord['type'])}
                    className="rounded-xl border border-outline bg-background px-gutter-sm py-1.5 font-body text-[13px]"
                  >
                    <option value="certificate">Certificate</option>
                    <option value="achievement">Achievement</option>
                    <option value="project">Project</option>
                  </select>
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
    </div>
  );
}
