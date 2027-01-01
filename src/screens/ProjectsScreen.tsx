import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  CheckCircle2,
  Circle,
  Paperclip,
  BookMarked,
  Sparkles,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import { KanbanColumn, ProjectItem } from '../types';
import { BottomSheet } from '../components/BottomSheet';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { PageHeader } from '../components/PageHeader';
import { SelectDropdown } from '../components/SelectDropdown';

interface ProjectsScreenProps {
  projects: ProjectItem[];
  onMoveCard: (projectId: string, cardId: string, target: KanbanColumn) => void;
  onAddCard: (projectId: string, title: string, column: KanbanColumn) => void;
  onDeleteCard: (projectId: string, cardId: string) => void;
  onToggleMilestone: (projectId: string, milestoneId: string) => void;
  onAddMilestone: (projectId: string, title: string) => void;
  onDeleteMilestone: (projectId: string, milestoneId: string) => void;
  onUpdateNotes: (projectId: string, notes: string) => void;
  onUpdateMemory: (projectId: string, partial: Partial<ProjectItem>) => void;
  onAddAttachment: (projectId: string, name: string, sizeLabel: string) => void;
  onAddJournal: (projectId: string, text: string) => void;
  onUpdateJournal: (projectId: string, entryId: string, text: string) => void;
  onDeleteJournal: (projectId: string, entryId: string) => void;
  onCreateProject: (name: string, firstTask: string) => void;
  onOpenAssistant: (projectId: string) => void;
}

const COLUMNS: { id: KanbanColumn; label: string; bg: string; labelClass: string }[] = [
  { id: 'todo', label: 'To do', bg: 'bg-background', labelClass: 'text-secondary-text' },
  { id: 'doing', label: 'Doing', bg: 'bg-surface-lavender', labelClass: 'text-primary' },
  { id: 'done', label: 'Done', bg: 'bg-surface-sage', labelClass: 'text-success' },
];

type WorkspaceTab = 'kanban' | 'memory' | 'milestones' | 'notes' | 'journal';

function getProjectProgress(project: ProjectItem): number {
  if (project.cards.length === 0) return 0;
  const done = project.cards.filter((c) => c.column === 'done').length;
  const doing = project.cards.filter((c) => c.column === 'doing').length;
  return Math.round(((done + doing * 0.45) / project.cards.length) * 100);
}

function getNextLabel(project: ProjectItem): string {
  const doing = project.cards.find((c) => c.column === 'doing');
  if (doing) return `Next: ${doing.title}`;
  const todo = project.cards.find((c) => c.column === 'todo');
  if (todo) return `Next: ${todo.title}`;
  return 'All cards complete';
}

export function ProjectsScreen({
  projects,
  onMoveCard,
  onAddCard,
  onDeleteCard,
  onToggleMilestone,
  onAddMilestone,
  onDeleteMilestone,
  onUpdateNotes,
  onUpdateMemory,
  onAddAttachment,
  onAddJournal,
  onUpdateJournal,
  onDeleteJournal,
  onCreateProject,
  onOpenAssistant,
}: ProjectsScreenProps) {
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('kanban');
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardColumn, setNewCardColumn] = useState<KanbanColumn>('todo');
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newJournalText, setNewJournalText] = useState('');
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editingEntryText, setEditingEntryText] = useState('');
  const [newProjOpen, setNewProjOpen] = useState(false);
  const [newProjName, setNewProjName] = useState('');
  const [newProjTask, setNewProjTask] = useState('');

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newCardTitle.trim()) return;
    onAddCard(activeProject.id, newCardTitle.trim(), newCardColumn);
    setNewCardTitle('');
  };

  const handleAddMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newMilestoneTitle.trim()) return;
    onAddMilestone(activeProject.id, newMilestoneTitle.trim());
    setNewMilestoneTitle('');
  };

  const handleAddJournal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newJournalText.trim()) return;
    onAddJournal(activeProject.id, newJournalText.trim());
    setNewJournalText('');
  };

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!activeProject) return;
    const f = e.target.files?.[0];
    if (!f) return;
    const kb = Math.max(1, Math.round(f.size / 1024));
    onAddAttachment(activeProject.id, f.name, kb > 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`);
    e.target.value = '';
  };

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newProjName.trim();
    if (!name) return;
    onCreateProject(name, newProjTask.trim() || 'Outline first milestone');
    setNewProjName('');
    setNewProjTask('');
    setNewProjOpen(false);
  };

  return (
    <div className="flex flex-col">
      <PageHeader
        title="Projects"
        subtitle={`${projects.length} active build${projects.length === 1 ? '' : 's'}`}
        actions={
          <button
            type="button"
            onClick={() => setNewProjOpen(true)}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-full bg-primary text-on-primary clay-btn font-label text-[12px] font-bold"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>New project</span>
          </button>
        }
      />

      {/* Large Visual Project Cards */}
      <main className="px-5 md:px-10 grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
        {projects.map((project) => {
          const percent = getProjectProgress(project);
          const ringSize = 44;
          const strokeWidth = 4;
          const radius = (ringSize - strokeWidth) / 2;
          const circumference = 2 * Math.PI * radius;
          const dashOffset = circumference - (percent / 100) * circumference;

          return (
            <article
              key={project.id}
              onClick={() => {
                setActiveTab('kanban');
                setEditingEntryId(null);
                setEditingEntryText('');
                setActiveProjectId(project.id);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveTab('kanban');
                  setEditingEntryId(null);
                  setEditingEntryText('');
                  setActiveProjectId(project.id);
                }
              }}
              className="group bg-surface rounded-3xl overflow-hidden border border-outline asaa-card asaa-interactive flex flex-col cursor-pointer"
            >
              <div className="relative overflow-hidden">
                <ImageWithFallback
                  src={project.image}
                  alt={`${project.name} project preview`}
                  className="w-full h-40 md:h-48 object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  fallbackLabel={project.name}
                  fallbackTone={project.barTone === 'success' ? 'sage' : 'lavender'}
                />
                <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
              </div>

              <div className="p-5 md:p-6 flex flex-col gap-4 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-title text-[19px] leading-[24px] font-bold text-on-surface truncate">
                      {project.name}
                    </h2>
                    {project.projectTier && (
                      <p className="font-body text-[12px] text-secondary-text capitalize mt-0.5">
                        {project.projectTier} project
                      </p>
                    )}
                  </div>

                  {/* Circular Progress Ring */}
                  <div className="relative w-11 h-11 shrink-0 flex items-center justify-center">
                    <svg width={ringSize} height={ringSize} className="-rotate-90" aria-hidden="true">
                      <circle
                        cx={ringSize / 2}
                        cy={ringSize / 2}
                        r={radius}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth={strokeWidth}
                        className="text-background"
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
                          project.barTone === 'success' ? 'text-success' : 'text-primary'
                        }`}
                      />
                    </svg>
                    <span className="absolute font-mono text-[10px] font-bold text-on-surface tabular-nums">
                      {percent}%
                    </span>
                  </div>
                </div>

                <p className="font-body text-[13px] text-secondary-text line-clamp-2">
                  {getNextLabel(project)}
                </p>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveTab('kanban');
                    setEditingEntryId(null);
                    setEditingEntryText('');
                    setActiveProjectId(project.id);
                  }}
                  className={`mt-auto w-full min-h-[46px] rounded-full font-label text-[13px] font-bold transition-all active:scale-[0.98] ${
                    project.buttonStyle === 'primary'
                      ? 'bg-primary text-on-primary clay-btn'
                      : 'bg-surface-lavender text-primary border border-outline-strong hover:bg-primary hover:text-on-primary'
                  }`}
                >
                  Open project
                </button>
              </div>
            </article>
          );
        })}
      </main>

      {/* Full Workspace Bottom Sheet / Modal */}
      <BottomSheet
        open={Boolean(activeProject)}
        onClose={() => {
          setActiveProjectId(null);
          setNewCardTitle('');
          setEditingEntryId(null);
          setEditingEntryText('');
        }}
        title={activeProject?.name ?? 'Project'}
        maxWidthClass="max-w-3xl"
        tall
      >
        {activeProject && (
          <div className="flex flex-col gap-gutter-md">
            {/* Workspace Tabs + Ask AI */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                {(
                  [
                    { id: 'kanban', label: 'Board' },
                    { id: 'memory', label: 'Memory' },
                    { id: 'milestones', label: 'Milestones' },
                    { id: 'notes', label: 'Notes & Files' },
                    { id: 'journal', label: 'Journal' },
                  ] as { id: WorkspaceTab; label: string }[]
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-gutter-md py-1.5 rounded-full font-label text-[12px] font-bold border whitespace-nowrap shrink-0 ${
                      activeTab === tab.id
                        ? 'bg-primary text-on-primary border-primary'
                        : 'bg-background text-secondary-text border-outline'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onOpenAssistant(activeProject.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-surface-lavender text-primary border border-outline-strong font-label text-[12px] font-bold hover:opacity-90 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Ask AI about this project</span>
              </button>
            </div>

            {activeTab === 'memory' && (
              <div className="flex flex-col gap-gutter-sm">
                <p className="font-body text-[12px] text-secondary-text">
                  ASAA AI reads this memory automatically so you never have to restart from scratch.
                </p>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Objective
                  </span>
                  <input
                    type="text"
                    value={activeProject.objective || ''}
                    onChange={(e) => onUpdateMemory(activeProject.id, { objective: e.target.value })}
                    placeholder="Main goal of this project..."
                    className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
                  />
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Current stage
                    </span>
                    <input
                      type="text"
                      value={activeProject.currentStage || ''}
                      onChange={(e) =>
                        onUpdateMemory(activeProject.id, { currentStage: e.target.value })
                      }
                      placeholder="e.g., Sensor calibration"
                      className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Next recommended action
                    </span>
                    <input
                      type="text"
                      value={activeProject.nextAction || ''}
                      onChange={(e) =>
                        onUpdateMemory(activeProject.id, { nextAction: e.target.value })
                      }
                      placeholder="Single clearest next step..."
                      className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[13px]"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Components &amp; tools
                  </span>
                  <textarea
                    rows={2}
                    value={activeProject.componentsAndTools || ''}
                    onChange={(e) =>
                      onUpdateMemory(activeProject.id, { componentsAndTools: e.target.value })
                    }
                    placeholder="ESP32, Onshape CAD, sensors, libraries..."
                    className="rounded-xl border border-outline bg-background p-3 font-body text-[13px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Technical decisions
                  </span>
                  <textarea
                    rows={2}
                    value={activeProject.technicalDecisions || ''}
                    onChange={(e) =>
                      onUpdateMemory(activeProject.id, { technicalDecisions: e.target.value })
                    }
                    placeholder="Key choices & why (so AI respects them)..."
                    className="rounded-xl border border-outline bg-background p-3 font-body text-[13px]"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Files &amp; references
                  </span>
                  <textarea
                    rows={2}
                    value={activeProject.references || ''}
                    onChange={(e) =>
                      onUpdateMemory(activeProject.id, { references: e.target.value })
                    }
                    placeholder="Links to Onshape docs, GitHub repos, datasheets..."
                    className="rounded-xl border border-outline bg-background p-3 font-body text-[13px]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      GitHub repo URL
                    </span>
                    <input
                      type="url"
                      value={activeProject.githubUrl || ''}
                      onChange={(e) =>
                        onUpdateMemory(activeProject.id, { githubUrl: e.target.value })
                      }
                      placeholder="https://github.com/..."
                      className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[12px]"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-[11px] font-bold text-secondary-text">
                      Demo video URL
                    </span>
                    <input
                      type="url"
                      value={activeProject.demoVideoUrl || ''}
                      onChange={(e) =>
                        onUpdateMemory(activeProject.id, { demoVideoUrl: e.target.value })
                      }
                      placeholder="https://..."
                      className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[12px]"
                    />
                  </label>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Accuracy limitations &amp; real testing notes (no unverified claims)
                  </span>
                  <textarea
                    rows={2}
                    value={activeProject.accuracyLimitations || ''}
                    onChange={(e) =>
                      onUpdateMemory(activeProject.id, { accuracyLimitations: e.target.value })
                    }
                    placeholder="Log actual readings, variance, and limitations honestly..."
                    className="rounded-xl border border-outline bg-background p-3 font-body text-[12px]"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-label text-[11px] font-bold text-secondary-text">
                    Exhibition / recognition status (verify with evidence)
                  </span>
                  <input
                    type="text"
                    value={activeProject.exhibitionStatus || ''}
                    onChange={(e) =>
                      onUpdateMemory(activeProject.id, { exhibitionStatus: e.target.value })
                    }
                    placeholder="e.g., Regional RSBVP winner; national selection (attach proof)"
                    className="rounded-xl border border-outline bg-background px-3 py-2 font-body text-[12px]"
                  />
                </label>
              </div>
            )}

            {activeTab === 'kanban' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
                  {COLUMNS.map((col, colIndex) => {
                    const colCards = activeProject.cards.filter((c) => c.column === col.id);
                    return (
                      <div
                        key={col.id}
                        className={`${col.bg} rounded-xl p-gutter-sm flex flex-col gap-gutter-xs min-h-[120px]`}
                      >
                        <div className="flex items-center justify-between px-1 pb-0.5">
                          <span className={`font-label text-[12px] font-bold ${col.labelClass}`}>
                            {col.label}
                          </span>
                          <span className="font-mono text-[11px] text-secondary-text tabular-nums">
                            {colCards.length}
                          </span>
                        </div>

                        {colCards.length === 0 ? (
                          <p className="font-body text-[12px] text-secondary-text/70 px-1 py-2">
                            Empty
                          </p>
                        ) : (
                          colCards.map((card) => (
                            <div
                              key={card.id}
                              className="bg-surface p-gutter-sm rounded-lg border border-outline flex flex-col gap-1.5"
                            >
                              <span className="font-body text-[13px] text-on-surface leading-[17px]">
                                {card.title}
                              </span>
                              <div className="flex items-center justify-between gap-1">
                                <div className="flex items-center gap-1">
                                  {colIndex > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onMoveCard(activeProject.id, card.id, COLUMNS[colIndex - 1].id)
                                      }
                                      aria-label={`Move ${card.title} to ${COLUMNS[colIndex - 1].label}`}
                                      className="w-6 h-6 rounded-md bg-background text-secondary-text hover:text-primary flex items-center justify-center"
                                    >
                                      <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                  {colIndex < COLUMNS.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onMoveCard(activeProject.id, card.id, COLUMNS[colIndex + 1].id)
                                      }
                                      aria-label={`Move ${card.title} to ${COLUMNS[colIndex + 1].label}`}
                                      className="w-6 h-6 rounded-md bg-background text-secondary-text hover:text-primary flex items-center justify-center"
                                    >
                                      <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                  )}
                                </div>
                                <button
                                  type="button"
                                  onClick={() => onDeleteCard(activeProject.id, card.id)}
                                  aria-label={`Delete ${card.title}`}
                                  className="w-6 h-6 rounded-md text-secondary-text/60 hover:text-error flex items-center justify-center"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleAddCard}
                  className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm"
                >
                  <input
                    type="text"
                    value={newCardTitle}
                    onChange={(e) => setNewCardTitle(e.target.value)}
                    placeholder="Add a task card..."
                    className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[14px] text-on-surface"
                  />
                  <div className="flex items-center gap-gutter-sm">
                    <div className="w-[106px] shrink-0">
                      <SelectDropdown
                        size="sm"
                        ariaLabel="Column"
                        value={newCardColumn}
                        onChange={(v) => setNewCardColumn(v as KanbanColumn)}
                        options={[
                          { value: 'todo', label: 'To do' },
                          { value: 'doing', label: 'Doing' },
                          { value: 'done', label: 'Done' },
                        ]}
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={!newCardTitle.trim()}
                      className="px-gutter-lg py-gutter-sm rounded-full bg-primary text-on-primary font-label text-[13px] font-bold disabled:opacity-50"
                    >
                      Add
                    </button>
                  </div>
                </form>
              </>
            )}

            {activeTab === 'milestones' && (
              <div className="flex flex-col gap-gutter-sm">
                {(activeProject.milestones || []).map((m) => (
                  <div
                    key={m.id}
                    className={`w-full flex items-center gap-gutter-sm p-gutter-md rounded-xl ${
                      m.done
                        ? 'bg-surface-sage text-on-surface-sage'
                        : 'bg-background text-on-surface border border-outline'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleMilestone(activeProject.id, m.id)}
                      className="flex-1 min-w-0 text-left flex items-center gap-gutter-sm"
                    >
                      {m.done ? (
                        <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                      ) : (
                        <Circle className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
                      )}
                      <span className={`font-body text-[14px] truncate ${m.done ? 'line-through' : ''}`}>
                        {m.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMilestone(activeProject.id, m.id)}
                      aria-label={`Delete milestone ${m.title}`}
                      className="w-7 h-7 rounded-full text-secondary-text/70 hover:text-error flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
                <form onSubmit={handleAddMilestone} className="flex items-center gap-gutter-sm">
                  <input
                    type="text"
                    value={newMilestoneTitle}
                    onChange={(e) => setNewMilestoneTitle(e.target.value)}
                    placeholder="Add milestone..."
                    className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[14px]"
                  />
                  <button
                    type="submit"
                    disabled={!newMilestoneTitle.trim()}
                    className="px-gutter-lg py-gutter-sm rounded-full bg-primary text-on-primary font-label text-[13px] font-bold disabled:opacity-50"
                  >
                    Add
                  </button>
                </form>
              </div>
            )}

            {activeTab === 'notes' && (
              <div className="flex flex-col gap-gutter-md">
                <label className="flex flex-col gap-1">
                  <span className="font-label text-[12px] font-bold text-secondary-text">
                    Technical notes (wiring, pins, dimensions)
                  </span>
                  <textarea
                    rows={5}
                    value={activeProject.technicalNotes || ''}
                    onChange={(e) => onUpdateNotes(activeProject.id, e.target.value)}
                    placeholder="ESP32 pin mapping, sensor calibration readings, Onshape dimensions..."
                    className="w-full rounded-xl border border-outline bg-background p-gutter-md font-mono text-[13px] text-on-surface"
                  />
                </label>

                <div className="flex flex-col gap-gutter-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-label text-[12px] font-bold text-secondary-text">
                      File attachments
                    </span>
                    <label className="inline-flex items-center gap-1 px-gutter-md py-1 rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold cursor-pointer">
                      <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Attach file</span>
                      <input type="file" className="hidden" onChange={handleFileAttach} />
                    </label>
                  </div>
                  {(activeProject.attachments || []).length === 0 ? (
                    <p className="font-body text-[12px] text-secondary-text">
                      No file metadata attached yet.
                    </p>
                  ) : (
                    activeProject.attachments.map((att) => (
                      <div
                        key={att.id}
                        className="flex items-center justify-between p-gutter-sm rounded-lg bg-surface-cream border border-outline text-[13px]"
                      >
                        <span className="font-body font-bold truncate">{att.name}</span>
                        <span className="font-mono text-[11px] text-secondary-text shrink-0">
                          {att.sizeLabel} · {att.addedAt}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === 'journal' && (
              <div className="flex flex-col gap-gutter-md">
                <form onSubmit={handleAddJournal} className="flex items-center gap-gutter-sm">
                  <input
                    type="text"
                    value={newJournalText}
                    onChange={(e) => setNewJournalText(e.target.value)}
                    placeholder="Log what you tested or learned..."
                    className="flex-1 rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-body text-[14px]"
                  />
                  <button
                    type="submit"
                    disabled={!newJournalText.trim()}
                    className="px-gutter-lg py-gutter-sm rounded-full bg-primary text-on-primary font-label text-[13px] font-bold disabled:opacity-50"
                  >
                    Log
                  </button>
                </form>

                <div className="flex flex-col gap-gutter-xs">
                  {(activeProject.journal || []).length === 0 ? (
                    <p className="font-body text-[13px] text-secondary-text text-center py-4">
                      Your build journal entries will appear here.
                    </p>
                  ) : (
                    activeProject.journal.map((entry) => (
                      <div
                        key={entry.id}
                        className="bg-surface-cream rounded-xl p-gutter-md border border-outline flex items-start gap-gutter-sm"
                      >
                        <BookMarked className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          {editingEntryId === entry.id ? (
                            <div className="flex flex-col gap-1.5">
                              <textarea
                                rows={2}
                                value={editingEntryText}
                                onChange={(e) => setEditingEntryText(e.target.value)}
                                className="w-full rounded-lg border border-outline bg-surface p-2 font-body text-[13px]"
                              />
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (editingEntryText.trim()) {
                                      onUpdateJournal(activeProject.id, entry.id, editingEntryText.trim());
                                    }
                                    setEditingEntryId(null);
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary text-on-primary font-label text-[11px] font-bold"
                                >
                                  <Check className="w-3 h-3" aria-hidden="true" />
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingEntryId(null)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface text-secondary-text border border-outline font-label text-[11px] font-bold"
                                >
                                  <X className="w-3 h-3" aria-hidden="true" />
                                  Cancel
                                </button>
                              </div>
                            </div>
                          ) : (
                            <>
                              <p className="font-body text-[13px] text-on-surface whitespace-pre-wrap">
                                {entry.text}
                              </p>
                              <p className="font-mono text-[11px] text-secondary-text mt-0.5">
                                {entry.date}
                              </p>
                            </>
                          )}
                        </div>
                        {editingEntryId !== entry.id && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEntryId(entry.id);
                                setEditingEntryText(entry.text);
                              }}
                              aria-label="Edit journal entry"
                              className="w-7 h-7 rounded-full text-secondary-text hover:text-primary hover:bg-surface flex items-center justify-center"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteJournal(activeProject.id, entry.id)}
                              aria-label="Delete journal entry"
                              className="w-7 h-7 rounded-full text-secondary-text hover:text-error hover:bg-surface flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* New Project Sheet */}
      <BottomSheet
        open={newProjOpen}
        onClose={() => setNewProjOpen(false)}
        title="New project"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCreateProject} className="flex flex-col gap-gutter-md">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              Project name
            </span>
            <input
              type="text"
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="e.g., Weather Station"
              className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[14px] text-on-surface"
              autoFocus
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-[12px] font-bold text-secondary-text">
              First small step
            </span>
            <input
              type="text"
              value={newProjTask}
              onChange={(e) => setNewProjTask(e.target.value)}
              placeholder="e.g., List sensors needed"
              className="w-full rounded-xl border border-outline bg-background px-gutter-lg py-gutter-md font-body text-[14px] text-on-surface"
            />
          </label>
          <button
            type="submit"
            disabled={!newProjName.trim()}
            className="w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn disabled:opacity-50"
          >
            Create project
          </button>
        </form>
      </BottomSheet>
    </div>
  );
}
