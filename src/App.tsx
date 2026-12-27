import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AppState,
  ExtractedSyllabusDraft,
  FocusConfig,
  KanbanColumn,
  PriorityLevel,
  PriorityTask,
  ScreenId,
  StudyChapter,
  StudySubject,
  SyllabusFile,
  TimelineBlock,
  UserPreferences,
} from './types';
import {
  getTodayDayIndex,
  INITIAL_STATE,
  loadLocalState,
  saveLocalState,
} from './data/initialState';
import {
  auth,
  signInWithGoogle,
  signOutAccount,
  testFirestoreConnection,
} from './firebase';
import {
  exportStateBackup,
  loadCloudWorkspace,
  saveCloudModule,
  saveCloudProfile,
  seedFullCloudWorkspace,
} from './services/storageService';
import {
  getNextTaskRecommendation,
  getRevisionRecommendations,
  NextRecommendation,
} from './services/recommendationEngine';
import { AppShell } from './components/AppShell';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MyDayScreen } from './screens/MyDayScreen';
import { FocusScreen } from './screens/FocusScreen';
import { StudyScreen } from './screens/StudyScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { WellnessScreen } from './screens/WellnessScreen';
import { SocialInboxScreen } from './screens/SocialInboxScreen';
import { OfflineIndicator } from './components/OfflineIndicator';

function addMinutesToTime(time24: string, minsToAdd: number): string {
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;
  const total = (h * 60 + m + minsToAdd) % (24 * 60);
  const nh = Math.floor(total / 60);
  const nm = total % 60;
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`;
}

export default function App() {
  const [state, setState] = useState<AppState>(() => loadLocalState());
  const [currentScreen, setCurrentScreen] = useState<ScreenId>(() =>
    loadLocalState().preferences.onboardingComplete ? 'home' : 'onboarding'
  );
  const [focusConfig, setFocusConfig] = useState<FocusConfig>({
    subject: 'Physics',
    title: 'Focused Study',
    objective: 'Complete one calm goal',
    durationMinutes: 25,
    breakMinutes: 5,
    returnTo: 'home',
  });
  const [toast, setToast] = useState<string | null>(null);
  const [socialReturnTo, setSocialReturnTo] = useState<ScreenId>('wellness');

  // Firebase Auth & Sync state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'local' | 'syncing' | 'synced' | 'error'>('local');
  const cloudReadyRef = useRef(false);
  const existingModulesRef = useRef<Set<string>>(new Set());
  const syncTimerRef = useRef<number | null>(null);
  const prevStateRef = useRef<AppState>(state);
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  // Test Firestore connection on boot
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Subscribe to Auth State Changes & Load Cloud Workspace
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (!user || !user.emailVerified) {
        cloudReadyRef.current = false;
        setCloudStatus('local');
        return;
      }
      setCloudStatus('syncing');
      try {
        const loaded = await loadCloudWorkspace(user.uid);
        if (loaded) {
          existingModulesRef.current = new Set(loaded.existingModuleIds);
          setState(loaded.state);
          prevStateRef.current = loaded.state;
          saveLocalState(loaded.state);
          if (loaded.state.preferences.onboardingComplete) {
            setCurrentScreen((curr) => (curr === 'onboarding' ? 'home' : curr));
          }
        } else {
          // Seed cloud workspace with user's latest local state once
          const latest = stateRef.current;
          await seedFullCloudWorkspace(user.uid, latest);
          existingModulesRef.current = new Set([
            'tasks',
            'timeline',
            'subjects',
            'syllabusFiles',
            'projects',
            'exploreTopics',
            'brainDumps',
            'focusHistory',
            'quantara',
            'scholarships',
            'entertainment',
            'socialInbox',
          ]);
          prevStateRef.current = latest;
        }
        cloudReadyRef.current = true;
        setCloudStatus('synced');
      } catch {
        setCloudStatus('error');
      }
    });
    return unsubscribe;
  }, []);

  // Always persist to localStorage immediately for fast offline/Android access
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Debounced targeted Firestore sync when authenticated
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !cloudReadyRef.current) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);

    syncTimerRef.current = window.setTimeout(async () => {
      const prev = prevStateRef.current;
      const uid = authUser.uid;
      try {
        let didWrite = false;
        const arrayKeys = [
          'tasks',
          'timeline',
          'subjects',
          'syllabusFiles',
          'projects',
          'exploreTopics',
          'brainDumps',
          'focusHistory',
        ] as const;
        const objKeys = ['quantara', 'scholarships', 'entertainment', 'socialInbox'] as const;

        if (JSON.stringify(prev.preferences) !== JSON.stringify(state.preferences)) {
          setCloudStatus('syncing');
          await saveCloudProfile(uid, state, true);
          didWrite = true;
        }
        for (const k of arrayKeys) {
          if (prev[k] !== state[k]) {
            setCloudStatus('syncing');
            const isCreate = !existingModulesRef.current.has(k);
            await saveCloudModule(uid, k, { items: state[k] as unknown[] }, isCreate);
            existingModulesRef.current.add(k);
            didWrite = true;
          }
        }
        for (const k of objKeys) {
          if (prev[k] !== state[k]) {
            setCloudStatus('syncing');
            const isCreate = !existingModulesRef.current.has(k);
            await saveCloudModule(
              uid,
              k,
              { payload: state[k] as unknown as Record<string, unknown> },
              isCreate
            );
            existingModulesRef.current.add(k);
            didWrite = true;
          }
        }
        prevStateRef.current = state;
        if (didWrite) setCloudStatus('synced');
      } catch {
        setCloudStatus('error');
      }
    }, 1000);

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [state, authUser]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  const recommendation = useMemo(() => getNextTaskRecommendation(state), [state]);
  const focusMinutesToday = useMemo(
    () => state.focusHistory.reduce((sum, entry) => sum + entry.minutes, 0),
    [state.focusHistory]
  );

  // Auth handlers
  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
      setToast('Signed in — your ASAA workspace will sync automatically.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      setToast(msg.includes('popup-closed') ? 'Sign-in cancelled.' : 'Could not sign in right now.');
    }
  };

  const handleSignOut = async () => {
    await signOutAccount();
    cloudReadyRef.current = false;
    setCloudStatus('local');
    setToast('Signed out. Local copy remains saved on this device.');
  };

  // Backup Export / Import
  const handleExportBackup = () => {
    exportStateBackup(state);
    setToast('Exported ASAA JSON backup.');
  };

  const handleImportBackup = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<AppState>;
      const merged: AppState = {
        ...INITIAL_STATE,
        ...parsed,
        preferences: { ...INITIAL_STATE.preferences, ...(parsed.preferences ?? {}) },
      };
      setState(merged);
      setToast('Restored backup successfully.');
    } catch {
      setToast('Invalid backup JSON file.');
    }
  };

  const handleNavigate = (screen: ScreenId) => {
    if (screen === 'social-inbox' && currentScreen !== 'social-inbox') {
      setSocialReturnTo(currentScreen);
    }
    setCurrentScreen(screen);
  };

  // Onboarding / Preferences
  const handleCompleteOnboarding = (updated: UserPreferences) => {
    setState((prev) => ({ ...prev, preferences: updated }));
    setCurrentScreen('home');
    setToast(`Welcome, ${updated.name}. One calm step at a time.`);
  };

  const handleUpdatePreferences = (partial: Partial<UserPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, ...partial },
    }));
  };

  // Tasks (Home)
  const handleToggleTask = (taskId: string) => {
    setState((prev) => {
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      );
      const toggled = nextTasks.find((t) => t.id === taskId);
      const nextTimeline = prev.timeline.map((b) =>
        b.linkedTaskId === taskId && toggled ? { ...b, done: toggled.done } : b
      );
      return { ...prev, tasks: nextTasks, timeline: nextTimeline };
    });
  };

  const handleAddTask = (taskInput: {
    title: string;
    subject: string;
    priority: PriorityLevel;
    durationMinutes: number;
    deadline?: string;
  }) => {
    const newTask: PriorityTask = {
      id: `task-${Date.now()}`,
      title: taskInput.title,
      subject: taskInput.subject,
      category: ['Farmer Buddy', 'Robotics'].includes(taskInput.subject) ? 'Project' : 'Study',
      priority: taskInput.priority,
      done: false,
      objective: `Focus on ${taskInput.title}`,
      durationMinutes: taskInput.durationMinutes,
      deadline: taskInput.deadline,
    };
    setState((prev) => ({ ...prev, tasks: [...prev.tasks, newTask] }));
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
    }));
  };

  // Timeline (My Day / Weekly)
  const handleToggleBlock = (blockId: string) => {
    setState((prev) => {
      const nextTimeline = prev.timeline.map((b) =>
        b.id === blockId ? { ...b, done: !b.done, missed: false } : b
      );
      const toggled = nextTimeline.find((b) => b.id === blockId);
      const nextTasks = toggled?.linkedTaskId
        ? prev.tasks.map((t) =>
            t.id === toggled.linkedTaskId ? { ...t, done: toggled.done } : t
          )
        : prev.tasks;
      return { ...prev, timeline: nextTimeline, tasks: nextTasks };
    });
  };

  const handleMarkMissedAndSuggest = (blockId: string, newTime: string) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline
        .map((b) => (b.id === blockId ? { ...b, time: newTime, missed: true } : b))
        .sort((a, b) => a.time.localeCompare(b.time)),
    }));
  };

  const handleShiftRemaining = (minutes: number) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) =>
        !b.done && !b.movedToTomorrow && !['meal', 'family', 'break'].includes(b.category)
          ? { ...b, time: addMinutesToTime(b.time, minutes) }
          : b
      ),
    }));
  };

  const handleSwitchOffline = () => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) =>
        !b.done && !b.movedToTomorrow && b.offlineAlternative
          ? { ...b, title: b.offlineAlternative }
          : b
      ),
    }));
  };

  const handleMoveNonUrgentTomorrow = () => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) =>
        !b.done && !b.urgent && !['meal', 'family', 'break'].includes(b.category)
          ? { ...b, movedToTomorrow: true }
          : b
      ),
    }));
  };

  const handleRestoreTomorrow = () => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) => ({ ...b, movedToTomorrow: false })),
    }));
  };

  const handleAddBlock = (block: Omit<TimelineBlock, 'id' | 'done'>) => {
    const newBlock: TimelineBlock = {
      ...block,
      id: `tl-${Date.now()}`,
      done: false,
    };
    setState((prev) => ({
      ...prev,
      timeline: [...prev.timeline, newBlock].sort((a, b) => a.time.localeCompare(b.time)),
    }));
  };

  const handleUpdateBlock = (updated: TimelineBlock) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline
        .map((b) => (b.id === updated.id ? updated : b))
        .sort((a, b) => a.time.localeCompare(b.time)),
    }));
  };

  const handleDeleteBlock = (blockId: string) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.filter((b) => b.id !== blockId),
    }));
  };

  // Focus Mode
  const handleStartFocus = (opts?: { task?: PriorityTask; rec?: NextRecommendation }) => {
    if (opts?.task) {
      setFocusConfig({
        subject: opts.task.subject || 'Focus',
        title: opts.task.title,
        objective: opts.task.objective || `Progress on ${opts.task.title}`,
        durationMinutes: opts.task.durationMinutes || 25,
        breakMinutes: 5,
        linkedTaskId: opts.task.id,
        returnTo: currentScreen,
      });
    } else if (opts?.rec) {
      setFocusConfig({
        subject: opts.rec.subject,
        title: opts.rec.title,
        objective: opts.rec.objective,
        durationMinutes: opts.rec.durationMinutes,
        breakMinutes: opts.rec.durationMinutes >= 45 ? 10 : 5,
        linkedTaskId: opts.rec.linkedTaskId,
        returnTo: currentScreen,
      });
    } else {
      setFocusConfig({
        subject: recommendation.subject,
        title: recommendation.title,
        objective: recommendation.objective,
        durationMinutes: recommendation.durationMinutes,
        breakMinutes: 5,
        linkedTaskId: recommendation.linkedTaskId,
        returnTo: currentScreen,
      });
    }
    setCurrentScreen('focus');
  };

  const handleStartFocusFromBlock = (block: TimelineBlock) => {
    setFocusConfig({
      subject:
        block.category === 'robotics'
          ? 'Robotics'
          : block.category === 'chemistry'
            ? 'Chemistry'
            : block.category === 'science'
              ? 'Physics'
              : 'Focus',
      title: block.title,
      objective: block.offlineAlternative || 'Work calmly for one session',
      durationMinutes: block.durationMinutes || 25,
      breakMinutes: 5,
      linkedTaskId: block.linkedTaskId,
      returnTo: 'my-day',
    });
    setCurrentScreen('focus');
  };

  const handleStartStudying = (subject?: StudySubject, chapter?: StudyChapter) => {
    setFocusConfig({
      subject: subject?.name || 'Physics',
      title: chapter?.title || 'Study Session',
      objective: chapter?.objective || 'Make calm chapter progress',
      durationMinutes: state.preferences.energyLevel === 'low' ? 20 : 25,
      breakMinutes: 5,
      linkedChapter:
        subject && chapter ? { subjectId: subject.id, chapterId: chapter.id } : undefined,
      returnTo: 'study',
    });
    setCurrentScreen('focus');
  };

  const handleCompleteFocus = (
    minutesSpent: number,
    cfg: FocusConfig,
    finishedNote: string
  ) => {
    setState((prev) => {
      const nextTasks = cfg.linkedTaskId
        ? prev.tasks.map((t) => (t.id === cfg.linkedTaskId ? { ...t, done: true } : t))
        : prev.tasks;
      const nextTimeline = cfg.linkedTaskId
        ? prev.timeline.map((b) =>
            b.linkedTaskId === cfg.linkedTaskId ? { ...b, done: true } : b
          )
        : prev.timeline;
      const nextSubjects = cfg.linkedChapter
        ? prev.subjects.map((sub) =>
            sub.id === cfg.linkedChapter?.subjectId
              ? {
                  ...sub,
                  chapters: sub.chapters.map((ch) =>
                    ch.id === cfg.linkedChapter?.chapterId
                      ? {
                          ...ch,
                          status:
                            ch.status === 'not-started' ? ('learning' as const) : ch.status,
                          lastRevisedAt: new Date().toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          }),
                        }
                      : ch
                  ),
                }
              : sub
          )
        : prev.subjects;

      return {
        ...prev,
        tasks: nextTasks,
        timeline: nextTimeline,
        subjects: nextSubjects,
        focusHistory: [
          {
            id: `fh-${Date.now()}`,
            subject: cfg.subject,
            title: cfg.title,
            minutes: minutesSpent,
            finishedNote,
            completedAt: new Date().toLocaleTimeString('en-US', {
              hour: 'numeric',
              minute: '2-digit',
            }),
          },
          ...prev.focusHistory,
        ].slice(0, 100),
      };
    });
    setCurrentScreen('home');
    setToast(`Saved ${minutesSpent}m to your study journal.`);
  };

  // Academics & Syllabus OCR Confirmation
  const handleUpdateChapter = (subjectId: string, chapter: StudyChapter) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: sub.chapters.map((ch) => (ch.id === chapter.id ? chapter : ch)),
            }
          : sub
      ),
    }));
    setToast('Chapter updated.');
  };

  const handleAddChapter = (subjectId: string, title: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              chapters: [
                ...sub.chapters.filter((c) => !c.title.toLowerCase().includes('add pt2 chapters')),
                {
                  id: `ch-${Date.now()}`,
                  title,
                  status: 'not-started',
                  objective: `Study and summarize ${title}`,
                  difficulty: 'medium',
                  practiceCount: 0,
                  mistakesCount: 0,
                  revisionHistory: [],
                },
              ],
            }
          : sub
      ),
    }));
  };

  const handleDeleteChapter = (subjectId: string, chapterId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? { ...sub, chapters: sub.chapters.filter((c) => c.id !== chapterId) }
          : sub
      ),
    }));
  };

  const handleConfirmExtractedSyllabus = (
    draft: ExtractedSyllabusDraft,
    fileMeta: SyllabusFile
  ) => {
    setState((prev) => {
      const nextSubjects = prev.subjects.map((sub) => {
        const match = draft.subjects.find(
          (d) =>
            d.name.toLowerCase() === sub.name.toLowerCase() ||
            d.name.toLowerCase() === sub.shortName.toLowerCase() ||
            (sub.id === 'sub-maths' && d.name.toLowerCase().includes('math')) ||
            (sub.id === 'sub-ai' && d.name.toLowerCase().includes('artificial')) ||
            (sub.id === 'sub-cs' && d.name.toLowerCase().includes('computer'))
        );
        if (!match || match.chapters.length === 0) return sub;

        const existingReal = sub.chapters.filter(
          (c) => !c.title.toLowerCase().includes('add pt2 chapters')
        );
        const existingTitles = new Set(existingReal.map((c) => c.title.toLowerCase()));
        const added: StudyChapter[] = match.chapters
          .filter((title) => !existingTitles.has(title.toLowerCase()))
          .map((title, idx) => ({
            id: `ocr-${Date.now()}-${idx}`,
            title,
            status: 'not-started',
            objective: `NCERT notes & practice for ${title}`,
            difficulty: 'medium',
            practiceCount: 0,
            mistakesCount: 0,
            revisionHistory: [],
          }));
        return {
          ...sub,
          examDate: match.examDate || sub.examDate,
          chapters: [...existingReal, ...added],
        };
      });

      return {
        ...prev,
        subjects: nextSubjects,
        syllabusFiles: [fileMeta, ...prev.syllabusFiles],
        preferences: {
          ...prev.preferences,
          examLabel: draft.examLabel || prev.preferences.examLabel,
          examDate: draft.overallExamDate || prev.preferences.examDate,
        },
      };
    });
    setToast('Verified syllabus saved.');
  };

  const handleDeleteSyllabus = (fileId: string) => {
    setState((prev) => ({
      ...prev,
      syllabusFiles: prev.syllabusFiles.filter((f) => f.id !== fileId),
    }));
  };

  const handleGenerateStudyTimetable = () => {
    const recs = getRevisionRecommendations(state.subjects).slice(0, 3);
    if (recs.length === 0) {
      setToast('Add syllabus chapters first to generate a study timetable.');
      return;
    }
    const todayIdx = getTodayDayIndex();
    const newBlocks: TimelineBlock[] = recs.map((r, i) => ({
      id: `rev-${Date.now()}-${i}`,
      dayOfWeek: (todayIdx + i) % 7,
      time: i === 0 ? '17:00' : i === 1 ? '17:30' : '16:30',
      title: `${r.subjectName}: ${r.chapter.title}`,
      category: 'study',
      priority: 'high',
      durationMinutes: 35,
      done: false,
      urgent: true,
    }));
    setState((prev) => ({
      ...prev,
      timeline: [...prev.timeline, ...newBlocks],
    }));
    setToast(`Added ${newBlocks.length} revision blocks to your weekly planner.`);
  };

  // Projects
  const handleMoveCard = (projectId: string, cardId: string, target: KanbanColumn) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              cards: p.cards.map((c) => (c.id === cardId ? { ...c, column: target } : c)),
            }
          : p
      ),
    }));
  };

  const handleAddCard = (projectId: string, title: string, column: KanbanColumn) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? { ...p, cards: [...p.cards, { id: `pc-${Date.now()}`, title, column }] }
          : p
      ),
    }));
  };

  const handleDeleteCard = (projectId: string, cardId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, cards: p.cards.filter((c) => c.id !== cardId) } : p
      ),
    }));
  };

  const handleToggleMilestone = (projectId: string, milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: (p.milestones || []).map((m) =>
                m.id === milestoneId ? { ...m, done: !m.done } : m
              ),
            }
          : p
      ),
    }));
  };

  const handleAddMilestone = (projectId: string, title: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: [...(p.milestones || []), { id: `pm-${Date.now()}`, title, done: false }],
            }
          : p
      ),
    }));
  };

  const handleUpdateNotes = (projectId: string, notes: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId ? { ...p, technicalNotes: notes } : p
      ),
    }));
  };

  const handleAddAttachment = (projectId: string, name: string, sizeLabel: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              attachments: [
                ...(p.attachments || []),
                {
                  id: `att-${Date.now()}`,
                  name,
                  sizeLabel,
                  addedAt: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                },
              ],
            }
          : p
      ),
    }));
    setToast(`Attached ${name}.`);
  };

  const handleAddJournal = (projectId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              journal: [
                {
                  id: `pj-${Date.now()}`,
                  text,
                  date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                },
                ...(p.journal || []),
              ],
            }
          : p
      ),
    }));
  };

  const handleCreateProject = (name: string, firstTask: string) => {
    setState((prev) => ({
      ...prev,
      projects: [
        ...prev.projects,
        {
          id: `proj-${Date.now()}`,
          name,
          barTone: 'primary',
          buttonStyle: 'lavender',
          cards: [{ id: `pc-${Date.now()}`, title: firstTask, column: 'todo' }],
          milestones: [],
          technicalNotes: '',
          attachments: [],
          journal: [],
        },
      ],
    }));
  };

  // Explore
  const handleToggleChecklist = (topicId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      exploreTopics: prev.exploreTopics.map((t) =>
        t.id === topicId
          ? {
              ...t,
              checklist: t.checklist.map((i) =>
                i.id === itemId ? { ...i, done: !i.done } : i
              ),
            }
          : t
      ),
    }));
  };

  const handleAddChecklistItem = (topicId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      exploreTopics: prev.exploreTopics.map((t) =>
        t.id === topicId
          ? {
              ...t,
              checklist: [...t.checklist, { id: `ec-${Date.now()}`, text, done: false }],
            }
          : t
      ),
    }));
  };

  const handleUpdateNote = (topicId: string, note: string) => {
    setState((prev) => ({
      ...prev,
      exploreTopics: prev.exploreTopics.map((t) =>
        t.id === topicId ? { ...t, note } : t
      ),
    }));
  };

  const handleSaveBrainDump = (
    text: string,
    urgentItems: string[],
    laterItems: string[],
    suggestedStep: string
  ) => {
    setState((prev) => ({
      ...prev,
      brainDumps: [
        {
          id: `bd-${Date.now()}`,
          text,
          urgentItems,
          laterItems,
          suggestedStep,
          createdAt: new Date().toISOString(),
        },
        ...prev.brainDumps,
      ].slice(0, 50),
    }));
  };

  const assistantContext = useMemo(
    () => ({
      energy: state.preferences.energyLevel,
      planningMode: state.preferences.planningMode,
      mood: state.preferences.moodLabel,
      pendingTasks: state.tasks
        .filter((t) => !t.done)
        .map((t) => ({ title: t.title, priority: t.priority, duration: t.durationMinutes, deadline: t.deadline })),
      nextSchedule: state.timeline
        .filter((b) => !b.done && !b.movedToTomorrow)
        .slice(0, 5)
        .map((b) => ({ time: b.time, title: b.title })),
    }),
    [state.preferences, state.tasks, state.timeline]
  );

  const toastBanner = toast ? (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-sm w-[calc(100%-2rem)] bg-on-surface text-surface px-gutter-lg py-gutter-md rounded-full shadow-lg text-center font-label text-[13px] font-bold fade-enter"
    >
      {toast}
    </div>
  ) : null;

  if (currentScreen === 'onboarding') {
    return (
      <>
        {toastBanner}
        <OnboardingScreen
          preferences={state.preferences}
          onComplete={handleCompleteOnboarding}
          onSkipToHome={() => setCurrentScreen('home')}
        />
      </>
    );
  }

  if (currentScreen === 'focus') {
    return (
      <>
        {toastBanner}
        <FocusScreen
          config={focusConfig}
          focusHistory={state.focusHistory}
          onExit={() =>
            setCurrentScreen(focusConfig.returnTo === 'focus' ? 'home' : focusConfig.returnTo)
          }
          onComplete={handleCompleteFocus}
        />
      </>
    );
  }

  if (currentScreen === 'social-inbox') {
    return (
      <>
        {toastBanner}
        <SocialInboxScreen
          socialInbox={state.socialInbox}
          onUpdateSocialInbox={(socialInbox) =>
            setState((prev) => ({ ...prev, socialInbox }))
          }
          onClose={() =>
            setCurrentScreen(socialReturnTo === 'social-inbox' ? 'home' : socialReturnTo)
          }
        />
      </>
    );
  }

  return (
    <>
      <OfflineIndicator />
      {toastBanner}
      <AppShell
        currentScreen={currentScreen}
        onNavigate={handleNavigate}
        onQuickFocus={() => handleStartFocus({ rec: recommendation })}
        userName={state.preferences.name}
      >
        {currentScreen === 'home' && (
          <HomeScreen
            userName={state.preferences.name}
            tasks={state.tasks}
            timeline={state.timeline}
            focusMinutesToday={focusMinutesToday}
            recommendation={recommendation}
            assistantContext={assistantContext}
            onToggleTask={handleToggleTask}
            onAddTask={handleAddTask}
            onDeleteTask={handleDeleteTask}
            onStartFocus={handleStartFocus}
            onNavigate={setCurrentScreen}
          />
        )}

        {currentScreen === 'my-day' && (
          <MyDayScreen
            timeline={state.timeline}
            planningMode={state.preferences.planningMode}
            wakeTime={state.preferences.wakeTime}
            sleepTime={state.preferences.sleepTime}
            onSetPlanningMode={(mode) => handleUpdatePreferences({ planningMode: mode })}
            onToggleBlock={handleToggleBlock}
            onMarkMissedAndSuggest={handleMarkMissedAndSuggest}
            onShiftRemaining={handleShiftRemaining}
            onSwitchOffline={handleSwitchOffline}
            onMoveNonUrgentTomorrow={handleMoveNonUrgentTomorrow}
            onRestoreTomorrow={handleRestoreTomorrow}
            onAddBlock={handleAddBlock}
            onUpdateBlock={handleUpdateBlock}
            onDeleteBlock={handleDeleteBlock}
            onStartFocusFromBlock={handleStartFocusFromBlock}
            onNavigate={setCurrentScreen}
          />
        )}

        {currentScreen === 'study' && (
          <StudyScreen
            subjects={state.subjects}
            syllabusFiles={state.syllabusFiles}
            examBadge={`${state.preferences.examLabel.replace(' Exams', '')} · Class 11`}
            onUpdateChapter={handleUpdateChapter}
            onAddChapter={handleAddChapter}
            onDeleteChapter={handleDeleteChapter}
            onConfirmExtractedSyllabus={handleConfirmExtractedSyllabus}
            onDeleteSyllabus={handleDeleteSyllabus}
            onGenerateStudyTimetable={handleGenerateStudyTimetable}
            onStartStudying={handleStartStudying}
          />
        )}

        {currentScreen === 'projects' && (
          <ProjectsScreen
            projects={state.projects}
            onMoveCard={handleMoveCard}
            onAddCard={handleAddCard}
            onDeleteCard={handleDeleteCard}
            onToggleMilestone={handleToggleMilestone}
            onAddMilestone={handleAddMilestone}
            onUpdateNotes={handleUpdateNotes}
            onAddAttachment={handleAddAttachment}
            onAddJournal={handleAddJournal}
            onCreateProject={handleCreateProject}
          />
        )}

        {currentScreen === 'explore' && (
          <ExploreScreen
            topics={state.exploreTopics}
            quantara={state.quantara}
            scholarships={state.scholarships}
            onUpdateQuantara={(quantara) => setState((prev) => ({ ...prev, quantara }))}
            onUpdateScholarships={(scholarships) =>
              setState((prev) => ({ ...prev, scholarships }))
            }
            onToggleChecklist={handleToggleChecklist}
            onAddChecklistItem={handleAddChecklistItem}
            onUpdateNote={handleUpdateNote}
          />
        )}

        {currentScreen === 'wellness' && (
          <WellnessScreen
            preferences={state.preferences}
            tasks={state.tasks}
            focusHistory={state.focusHistory}
            entertainment={state.entertainment}
            socialInbox={state.socialInbox}
            authUser={
              authUser
                ? { displayName: authUser.displayName, email: authUser.email }
                : null
            }
            cloudStatus={cloudStatus}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onSaveBrainDump={handleSaveBrainDump}
            onUpdatePreferences={handleUpdatePreferences}
            onUpdateEntertainment={(entertainment) =>
              setState((prev) => ({ ...prev, entertainment }))
            }
            onNavigate={handleNavigate}
          />
        )}
      </AppShell>
    </>
  );
}
