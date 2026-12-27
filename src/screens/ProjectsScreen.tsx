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
} from 'lucide-react';
import { KanbanColumn, ProjectItem } from '../types';
import { BottomSheet } from '../components/BottomSheet';
import { ImageWithFallback } from '../components/ImageWithFallback';

interface ProjectsScreenProps {
  projects: ProjectItem[];
  onMoveCard: (projectId: string, cardId: string, target: KanbanColumn) => void;
  onAddCard: (projectId: string, title: string, column: KanbanColumn) => void;
  onDeleteCard: (projectId: string, cardId: string) => void;
  onToggleMilestone: (projectId: string, milestoneId: string) => void;
  onAddMilestone: (projectId: string, title: string) => void;
  onUpdateNotes: (projectId: string, notes: string) => void;
  onAddAttachment: (projectId: string, name: string, sizeLabel: string) => void;
  onAddJournal: (projectId: string, text: string) => void;
  onCreateProject: (name: string, firstTask: string) => void;
}

const COLUMNS: { id: KanbanColumn; label: string; bg: string; labelClass: string }[] = [
  { id: 'todo', label: 'To do', bg: 'bg-background', labelClass: 'text-secondary-text' },
  { id: 'doing', label: 'Doing', bg: 'bg-surface-lavender', labelClass: 'text-primary' },
  { id: 'done', label: 'Done', bg: 'bg-surface-sage', labelClass: 'text-success' },
];

type WorkspaceTab = 'kanban' | 'milestones' | 'notes' | 'journal';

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
  onUpdateNotes,
  onAddAttachment,
  onAddJournal,
  onCreateProject,
}: ProjectsScreenProps) {
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('kanban');
  const [newCardTitle, setNewCardTitle] = useState('');
  const [newCardColumn, setNewCardColumn] = useState<KanbanColumn>('todo');
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newJournalText, setNewJournalText] = useState('');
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
      {/* Header */}
      <header className="px-page-margin md:px-10 pt-gutter-xl md:pt-10 pb-gutter-md flex items-center justify-between gap-gutter-md">
        <div className="flex items-baseline gap-gutter-md">
          <h1 className="font-headline text-[24px] leading-[30px] md:text-[30px] tracking-[-0.2px] font-bold text-on-surface">
            Projects
          </h1>
          <span className="font-label text-[12px] font-bold text-secondary-text tabular-nums">
            {projects.length} active
          </span>
        </div>

        <button
          type="button"
          onClick={() => setNewProjOpen(true)}
          className="inline-flex items-center gap-1 min-h-[38px] px-gutter-md py-gutter-xs rounded-full bg-surface text-primary border border-outline font-label text-[12px] font-bold hover:bg-surface-lavender transition-colors"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>New</span>
        </button>
      </header>

      {/* Large Visual Project Cards */}
      <main className="px-page-margin md:px-10 grid grid-cols-1 md:grid-cols-2 gap-gutter-lg md:gap-6">
        {projects.map((project) => {
          const percent = getProjectProgress(project);
          return (
            <article
              key={project.id}
              className="bg-surface rounded-2xl overflow-hidden border border-outline clay-card flex flex-col"
            >
              <ImageWithFallback
                src={project.image}
                alt={`${project.name} project preview`}
                className="w-full h-36 md:h-48 object-cover"
                fallbackLabel={project.name}
                fallbackTone={project.barTone === 'success' ? 'sage' : 'lavender'}
              />
              <div className="p-gutter-lg md:p-gutter-xl flex flex-col gap-gutter-md flex-1">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <h2 className="font-title text-[18px] leading-[24px] font-bold text-on-surface">
                    {project.name}
                  </h2>
                  <span
                    className={`font-label text-[12px] font-bold tabular-nums ${
                      project.barTone === 'success' ? 'text-success' : 'text-primary'
                    }`}
                  >
                    {percent}%
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-background overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      project.barTone === 'success' ? 'bg-success' : 'bg-primary'
                    }`}
                    style={{ width: `${percent}%` }}
                  />
                </div>

                <p className="font-body text-[14px] text-secondary-text">
                  {getNextLabel(project)}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('kanban');
                    setActiveProjectId(project.id);
                  }}
                  className={`mt-auto w-full min-h-[48px] py-gutter-md rounded-full font-label text-[14px] font-bold transition-all active:scale-[0.98] ${
                    project.buttonStyle === 'primary'
                      ? 'bg-primary text-on-primary clay-btn hover:opacity-95'
                      : 'bg-surface-lavender text-primary border border-outline-strong hover:opacity-90'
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
        }}
        title={activeProject?.name ?? 'Project'}
        maxWidthClass="max-w-3xl"
      >
        {activeProject && (
          <div className="flex flex-col gap-gutter-md">
            {/* Workspace Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'kanban', label: 'Board' },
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

            {activeTab === 'kanban' && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm max-h-[46vh] overflow-y-auto">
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
                    <select
                      value={newCardColumn}
                      onChange={(e) => setNewCardColumn(e.target.value as KanbanColumn)}
                      aria-label="Column"
                      className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-label text-[12px] font-bold text-on-surface"
                    >
                      <option value="todo">To do</option>
                      <option value="doing">Doing</option>
                      <option value="done">Done</option>
                    </select>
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
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onToggleMilestone(activeProject.id, m.id)}
                    className={`w-full text-left flex items-center gap-gutter-sm p-gutter-md rounded-xl ${
                      m.done
                        ? 'bg-surface-sage text-on-surface-sage'
                        : 'bg-background text-on-surface border border-outline'
                    }`}
                  >
                    {m.done ? (
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
                    ) : (
                      <Circle className="w-4 h-4 text-secondary-text shrink-0" aria-hidden="true" />
                    )}
                    <span className={`font-body text-[14px] ${m.done ? 'line-through' : ''}`}>
                      {m.title}
                    </span>
                  </button>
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

                <div className="flex flex-col gap-gutter-xs max-h-[40vh] overflow-y-auto">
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
                        <div className="min-w-0">
                          <p className="font-body text-[13px] text-on-surface">{entry.text}</p>
                          <p className="font-mono text-[11px] text-secondary-text mt-0.5">
                            {entry.date}
                          </p>
                        </div>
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
