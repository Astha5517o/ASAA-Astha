import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AppState,
  DayType,
  ExtractedSyllabusDraft,
  FocusConfig,
  KanbanColumn,
  PriorityTask,
  ProjectItem,
  RevisionSheetRecord,
  ScreenId,
  StudyChapter,
  StudySubject,
  SyllabusFile,
  TestAttemptRecord,
  TestPaperRecord,
  TimelineBlock,
  UserPreferences,
} from './types';
import {
  applyOnboardingToState,
  createCleanUserState,
  getTodayDayIndex,
  INITIAL_STATE,
  loadLocalState,
  mergeMissingDefaults,
  saveLocalState,
} from './data/initialState';
import {
  ACTIVE_SESSION_UID_KEY,
  isOwnerEmail,
} from './services/accountPolicy';
import {
  auth,
  signInWithGoogle,
  signOutAccount,
  testFirestoreConnection,
} from './firebase';
import {
  exportStateBackup,
  extractPreferencesExtra,
  loadCloudWorkspace,
  saveCloudModule,
  saveCloudProfile,
  seedFullCloudWorkspace,
} from './services/storageService';
import { syncLocalVaultFileToCloud } from './services/testVaultDB';
import {
  getNextTaskRecommendation,
  getRevisionRecommendations,
  NextRecommendation,
} from './services/recommendationEngine';
import { getTopPriorities, recalculateAllTaskPriorities } from './services/priorityEngine';
import { getISTDayOfWeek, getPreferredDuration } from './services/taskParser';
import {
  generateSmartDayTimetable,
  generateWeeklyExamTimetable,
  rescheduleMissedBlock,
} from './services/timetableGenerator';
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
import { QuickAddTaskSheet } from './components/QuickAddTaskSheet';
import { ProfilePreferencesSheet } from './components/ProfilePreferencesSheet';
import { AssistantSheet, AIAddedTask, AITaskAction } from './components/AssistantSheet';
import { MorningCheckInSheet } from './components/MorningCheckInSheet';
import { checkDueScheduleAlerts } from './services/notificationService';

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
  const [state, setState] = useState<AppState>(() => loadLocalState(null, null));
  const [currentScreen, setCurrentScreen] = useState<ScreenId>('onboarding');
  const [focusConfig, setFocusConfig] = useState<FocusConfig>({
    subject: 'Study',
    title: 'Focused Study',
    objective: 'Complete one calm goal',
    durationMinutes: 45,
    breakMinutes: 10,
    returnTo: 'home',
  });
  const [toast, setToast] = useState<string | null>(null);
  const [socialReturnTo, setSocialReturnTo] = useState<ScreenId>('wellness');
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [morningCheckInOpen, setMorningCheckInOpen] = useState(false);
  const [assistantProjectId, setAssistantProjectId] = useState<string | null>(null);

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

  // Background clock alerts for upcoming/starting IST timetable blocks (5m heads-up & start time)
  useEffect(() => {
    checkDueScheduleAlerts(stateRef.current.timeline, (msg) => setToast(msg));
    const id = window.setInterval(() => {
      checkDueScheduleAlerts(stateRef.current.timeline, (msg) => setToast(msg));
    }, 20000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to Auth State Changes & Load Cloud Workspace
  useEffect(() => {
    const mergeLocalVaultItems = (cloud: AppState, local: AppState): AppState => {
      const mergedSubjects = cloud.subjects.map((sub) => {
        const localSub = local.subjects.find((ls) => ls.id === sub.id);
        if (!localSub?.testPapers?.length) return sub;
        const cloudIds = new Set((sub.testPapers ?? []).map((p) => p.id));
        const localOnly = localSub.testPapers.filter((p) => !cloudIds.has(p.id));
        return localOnly.length > 0
          ? { ...sub, testPapers: [...localOnly, ...(sub.testPapers ?? [])] }
          : sub;
      });
      const cloudCertIds = new Set(cloud.scholarships.records.map((r) => r.id));
      const localOnlyCerts = local.scholarships.records.filter(
        (r) => r.type === 'certificate' && !cloudCertIds.has(r.id)
      );
      return {
        ...cloud,
        subjects: mergedSubjects,
        scholarships:
          localOnlyCerts.length > 0
            ? {
                ...cloud.scholarships,
                records: [...localOnlyCerts, ...cloud.scholarships.records],
              }
            : cloud.scholarships,
      };
    };

    const pushUnsyncedBlobs = async (uid: string, snapshot: AppState) => {
      const syncedPaperIds = new Set<string>();
      const syncedCertFileIds = new Set<string>();

      for (const sub of snapshot.subjects) {
        for (const p of sub.testPapers ?? []) {
          if (!p.cloudSynced) {
            const res = await syncLocalVaultFileToCloud(p.id, uid);
            if (res.synced) syncedPaperIds.add(p.id);
          }
        }
      }
      for (const rec of snapshot.scholarships.records) {
        if (rec.type === 'certificate' && rec.fileId && !rec.cloudSynced) {
          const res = await syncLocalVaultFileToCloud(rec.fileId, uid);
          if (res.synced) syncedCertFileIds.add(rec.fileId);
        }
      }

      if (syncedPaperIds.size > 0 || syncedCertFileIds.size > 0) {
        setState((prev) => ({
          ...prev,
          subjects:
            syncedPaperIds.size > 0
              ? prev.subjects.map((sub) => ({
                  ...sub,
                  testPapers: (sub.testPapers ?? []).map((p) =>
                    syncedPaperIds.has(p.id) ? { ...p, cloudSynced: true } : p
                  ),
                }))
              : prev.subjects,
          scholarships:
            syncedCertFileIds.size > 0
              ? {
                  ...prev.scholarships,
                  records: prev.scholarships.records.map((r) =>
                    r.fileId && syncedCertFileIds.has(r.fileId)
                      ? { ...r, cloudSynced: true }
                      : r
                  ),
                }
              : prev.scholarships,
        }));
      }
    };

    const activeUidRef = { current: null as string | null };

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      // Cancel any pending debounced write from a previous user immediately
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      cloudReadyRef.current = false;
      setAuthUser(user);

      if (!user || !user.emailVerified) {
        activeUidRef.current = null;
        try {
          window.localStorage.removeItem(ACTIVE_SESSION_UID_KEY);
        } catch {
          // ignore
        }
        const guestState = loadLocalState(null, null);
        setState(guestState);
        prevStateRef.current = guestState;
        setCurrentScreen(guestState.preferences.onboardingComplete ? 'home' : 'onboarding');
        setCloudStatus('local');
        return;
      }

      const isOwner = isOwnerEmail(user.email);
      const switchingAccount = activeUidRef.current !== null && activeUidRef.current !== user.uid;
      activeUidRef.current = user.uid;
      try {
        window.localStorage.setItem(ACTIVE_SESSION_UID_KEY, user.uid);
      } catch {
        // ignore
      }

      // Immediately clear previous user's in-memory view when switching accounts on shared devices
      if (switchingAccount) {
        const tempClean = isOwner
          ? INITIAL_STATE
          : createCleanUserState(user.displayName || '');
        setState(tempClean);
        prevStateRef.current = tempClean;
      }

      setCloudStatus('syncing');
      try {
        const loaded = await loadCloudWorkspace(user.uid, isOwner);
        if (loaded) {
          existingModulesRef.current = new Set(loaded.existingModuleIds);
          // Only merge local cached items for owner accounts to guarantee zero cross-account bleed
          const finalState = isOwner
            ? mergeLocalVaultItems(loaded.state, loadLocalState(user.uid, user.email))
            : loaded.state;
          setState(finalState);
          prevStateRef.current =
            finalState !== loaded.state ? loaded.state : finalState;
          saveLocalState(finalState, user.uid);
          if (isOwner || finalState.preferences.onboardingComplete) {
            setCurrentScreen((curr) => (curr === 'onboarding' ? 'home' : curr));
          } else {
            setCurrentScreen('onboarding');
          }
          if (isOwner) {
            void pushUnsyncedBlobs(user.uid, finalState);
          }
        } else {
          // Brand-new account in Firestore:
          // Owner accounts get Astha's full preset (plus any local owner cache).
          // Every other email gets a fresh blank workspace & starts the 3-step onboarding wizard!
          const freshState: AppState = isOwner
            ? loadLocalState(user.uid, user.email)
            : {
                ...createCleanUserState(user.displayName || ''),
              };
          await seedFullCloudWorkspace(user.uid, freshState);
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
            'preferencesExtra',
          ]);
          setState(freshState);
          prevStateRef.current = freshState;
          saveLocalState(freshState, user.uid);
          setCurrentScreen(
            isOwner && freshState.preferences.onboardingComplete ? 'home' : 'onboarding'
          );
          if (isOwner) {
            void pushUnsyncedBlobs(user.uid, freshState);
          }
        }
        cloudReadyRef.current = true;
        setCloudStatus('synced');
      } catch {
        // On transient failure, load ONLY this user's own scoped cache (never another user's)
        const fallbackLocal = loadLocalState(user.uid, user.email);
        setState(fallbackLocal);
        prevStateRef.current = fallbackLocal;
        setCloudStatus('error');
      }
    });
    return unsubscribe;
  }, []);

  // Auto-refresh from cloud when switching back to desktop/mobile tab so newly uploaded files appear immediately
  useEffect(() => {
    if (!authUser || !authUser.emailVerified) return;
    let refreshing = false;
    const isOwner = isOwnerEmail(authUser.email);
    const handleFocusRefresh = async () => {
      if (document.visibilityState === 'hidden') return;
      if (!cloudReadyRef.current || refreshing || syncTimerRef.current) return;
      refreshing = true;
      try {
        const loaded = await loadCloudWorkspace(authUser.uid, isOwner);
        if (!loaded) return;
        const curr = stateRef.current;
        const cloudSubjectsChanged =
          JSON.stringify(loaded.state.subjects) !== JSON.stringify(curr.subjects);
        const cloudCertsChanged =
          JSON.stringify(loaded.state.scholarships.records) !==
          JSON.stringify(curr.scholarships.records);
        if (
          cloudSubjectsChanged ||
          cloudCertsChanged ||
          loaded.state.tasks.length !== curr.tasks.length
        ) {
          existingModulesRef.current = new Set(loaded.existingModuleIds);
          setState(loaded.state);
          prevStateRef.current = loaded.state;
        }
      } catch {
        // Ignore transient offline focus refreshes
      } finally {
        refreshing = false;
      }
    };
    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleFocusRefresh);
    return () => {
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleFocusRefresh);
    };
  }, [authUser]);

  // Always persist to account-scoped localStorage immediately for fast offline/Android access
  useEffect(() => {
    saveLocalState(state, authUser?.uid ?? null);
  }, [state, authUser?.uid]);

  // Debounced targeted Firestore sync when authenticated
  useEffect(() => {
    if (!authUser || !authUser.emailVerified || !cloudReadyRef.current) return;
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);

    syncTimerRef.current = window.setTimeout(async () => {
      syncTimerRef.current = null;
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
          const isExtraCreate = !existingModulesRef.current.has('preferencesExtra');
          await saveCloudModule(
            uid,
            'preferencesExtra',
            { payload: extractPreferencesExtra(state.preferences) },
            isExtraCreate
          );
          existingModulesRef.current.add('preferencesExtra');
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
    }, 350);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [state, authUser]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 3400);
    return () => window.clearTimeout(id);
  }, [toast]);

  const recommendation = useMemo(() => getNextTaskRecommendation(state), [state]);
  const topPriorities = useMemo(() => getTopPriorities(state, 5), [state]);
  const focusMinutesToday = useMemo(
    () => state.focusHistory.reduce((sum, entry) => sum + entry.minutes, 0),
    [state.focusHistory]
  );
  const weeklyProgressLabel = useMemo(() => {
    const doneTasks = state.tasks.filter((t) => t.done).length;
    const totalTasks = state.tasks.length;
    const verifiedRecs = state.scholarships.records.filter(
      (r) => r.verificationStatus && r.verificationStatus !== 'self-reported'
    ).length;
    return `Progress: ${doneTasks}/${totalTasks} tasks · ${verifiedRecs}/${state.scholarships.records.length} evidence verified`;
  }, [state.tasks, state.scholarships.records]);
  const existingTodayTimes = useMemo(
    () =>
      state.timeline
        .filter((b) => !b.movedToTomorrow && b.dayOfWeek === getISTDayOfWeek())
        .map((b) => b.time),
    [state.timeline]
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
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    cloudReadyRef.current = false;
    await signOutAccount();
    try {
      window.localStorage.removeItem(ACTIVE_SESSION_UID_KEY);
    } catch {
      // ignore
    }
    const clean = createCleanUserState('');
    setState(clean);
    prevStateRef.current = clean;
    setQuickAddOpen(false);
    setPreferencesOpen(false);
    setAssistantOpen(false);
    setMorningCheckInOpen(false);
    setCurrentScreen('onboarding');
    setCloudStatus('local');
    setToast('Signed out cleanly. Another person can now sign in with a fresh space.');
  };

  // Backup Export / Import
  const handleExportBackup = () => {
    exportStateBackup(state);
    setToast('Exported ASAA JSON backup.');
  };

  const handleImportBackup = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText) as Partial<AppState>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setToast('Invalid backup JSON file.');
        return;
      }
      const rawPrefs =
        parsed.preferences && typeof parsed.preferences === 'object'
          ? parsed.preferences
          : ({} as Partial<UserPreferences>);
      const rawSocial =
        parsed.socialInbox && typeof parsed.socialInbox === 'object'
          ? parsed.socialInbox
          : ({} as Partial<AppState['socialInbox']>);
      const merged: AppState = {
        preferences: {
          ...INITIAL_STATE.preferences,
          ...rawPrefs,
          interests: Array.isArray(rawPrefs.interests)
            ? rawPrefs.interests
            : INITIAL_STATE.preferences.interests,
          selectedSubjects: Array.isArray(rawPrefs.selectedSubjects)
            ? rawPrefs.selectedSubjects
            : INITIAL_STATE.preferences.selectedSubjects,
          subjectDurations: {
            ...INITIAL_STATE.preferences.subjectDurations,
            ...(rawPrefs.subjectDurations ?? {}),
          },
          subjectConfidence: {
            ...INITIAL_STATE.preferences.subjectConfidence,
            ...(rawPrefs.subjectConfidence ?? {}),
          },
        },
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : INITIAL_STATE.tasks,
        timeline: Array.isArray(parsed.timeline) ? parsed.timeline : INITIAL_STATE.timeline,
        subjects: Array.isArray(parsed.subjects) ? parsed.subjects : INITIAL_STATE.subjects,
        syllabusFiles: Array.isArray(parsed.syllabusFiles)
          ? parsed.syllabusFiles
          : INITIAL_STATE.syllabusFiles,
        projects: Array.isArray(parsed.projects) ? parsed.projects : INITIAL_STATE.projects,
        quantara:
          parsed.quantara && typeof parsed.quantara === 'object'
            ? parsed.quantara
            : INITIAL_STATE.quantara,
        scholarships:
          parsed.scholarships && typeof parsed.scholarships === 'object'
            ? parsed.scholarships
            : INITIAL_STATE.scholarships,
        entertainment:
          parsed.entertainment && typeof parsed.entertainment === 'object'
            ? parsed.entertainment
            : INITIAL_STATE.entertainment,
        exploreTopics: Array.isArray(parsed.exploreTopics)
          ? parsed.exploreTopics
          : INITIAL_STATE.exploreTopics,
        brainDumps: Array.isArray(parsed.brainDumps)
          ? parsed.brainDumps
          : INITIAL_STATE.brainDumps,
        focusHistory: Array.isArray(parsed.focusHistory)
          ? parsed.focusHistory
          : INITIAL_STATE.focusHistory,
        socialInbox: {
          ...INITIAL_STATE.socialInbox,
          ...rawSocial,
          reminders: Array.isArray(rawSocial.reminders) ? rawSocial.reminders : [],
        },
      };
      const safeMerged = mergeMissingDefaults(merged);
      setState({ ...safeMerged, tasks: recalculateAllTaskPriorities(safeMerged) });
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
    setState((prev) => {
      const next = applyOnboardingToState(prev, updated);
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    setCurrentScreen('home');
    setToast(`Welcome, ${updated.name}. One calm step at a time.`);
  };

  const handleUpdatePreferences = (partial: Partial<UserPreferences>) => {
    setState((prev) => {
      const next: AppState = {
        ...prev,
        preferences: { ...prev.preferences, ...partial },
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
  };

  // Tasks (Home + Quick Add)
  const handleToggleTask = (taskId: string) => {
    const existing = stateRef.current.tasks.find((t) => t.id === taskId);
    const markingDone = existing ? !existing.done : false;
    setState((prev) => {
      const nextTasks = prev.tasks.map((t) =>
        t.id === taskId ? { ...t, done: !t.done } : t
      );
      const toggled = nextTasks.find((t) => t.id === taskId);
      const nextTimeline = prev.timeline.map((b) =>
        b.linkedTaskId === taskId && toggled ? { ...b, done: toggled.done } : b
      );
      const next: AppState = { ...prev, tasks: nextTasks, timeline: nextTimeline };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    if (markingDone && existing) {
      setToast(`Completed "${existing.title}" — priorities refreshed.`);
    }
  };

  const handleSaveQuickAddTasks = (newTasks: PriorityTask[]) => {
    setState((prev) => {
      const next: AppState = {
        ...prev,
        tasks: [...newTasks, ...prev.tasks],
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    setToast(
      newTasks.length > 1
        ? `Added ${newTasks.length} balanced sessions (${newTasks.reduce((s, t) => s + t.durationMinutes, 0)}m total).`
        : `Added "${newTasks[0].title}" (${newTasks[0].durationMinutes}m).`
    );
  };

  const handleUpdateTask = (updated: PriorityTask) => {
    setState((prev) => {
      const nextTasks = prev.tasks.map((t) => (t.id === updated.id ? updated : t));
      const nextTimeline = prev.timeline
        .map((b) =>
          b.linkedTaskId === updated.id
            ? {
                ...b,
                title: updated.title,
                durationMinutes: updated.durationMinutes,
                priority: updated.priority,
                done: updated.done,
                deadline: updated.deadline,
                time: updated.suggestedTime || b.time,
              }
            : b
        )
        .sort((a, b) => a.time.localeCompare(b.time));
      const next: AppState = { ...prev, tasks: nextTasks, timeline: nextTimeline };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    setToast(`Updated "${updated.title}".`);
  };

  const handleDeleteTask = (taskId: string) => {
    setState((prev) => {
      const next: AppState = {
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
        timeline: prev.timeline.filter((b) => b.linkedTaskId !== taskId),
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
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
      const next: AppState = { ...prev, timeline: nextTimeline, tasks: nextTasks };
      return toggled?.linkedTaskId
        ? { ...next, tasks: recalculateAllTaskPriorities(next) }
        : next;
    });
  };

  const handleRescheduleMissed = (blockId: string): { movedToDay: number; newTime: string } => {
    const result = rescheduleMissedBlock(
      stateRef.current.timeline,
      blockId,
      stateRef.current.preferences.wakeTime,
      stateRef.current.preferences.sleepTime,
      stateRef.current.preferences.schoolEnd || '14:30',
      stateRef.current.preferences.dayType ?? 'school'
    );
    setState((prev) => ({
      ...prev,
      timeline: result.updated.sort((a, b) => a.time.localeCompare(b.time)),
    }));
    return { movedToDay: result.movedToDay, newTime: result.newTime };
  };

  const handleGenerateSmartDay = (dayOfWeek: number, dayType: DayType) => {
    setState((prev) => {
      const freshBlocks = generateSmartDayTimetable(prev, dayOfWeek, dayType);
      const otherDays = prev.timeline.filter((b) => b.dayOfWeek !== dayOfWeek);
      return {
        ...prev,
        preferences: { ...prev.preferences, dayType },
        timeline: [...otherDays, ...freshBlocks].slice(0, 190),
      };
    });
  };

  const handleGenerateWeeklyExamPlan = () => {
    setState((prev) => {
      const freshWeek = generateWeeklyExamTimetable(prev);
      const preservedDone = prev.timeline.filter((b) => b.done);
      return {
        ...prev,
        timeline: [...preservedDone, ...freshWeek]
          .slice(0, 190)
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.time.localeCompare(b.time)),
      };
    });
    setToast('Built a 7-day exam timetable using your exam dates & uploaded test PDFs.');
  };

  const handleShiftRemaining = (minutes: number, dayOfWeek: number) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) =>
        b.dayOfWeek === dayOfWeek &&
        !b.done &&
        !b.movedToTomorrow &&
        !['meal', 'family', 'break'].includes(b.category)
          ? { ...b, time: addMinutesToTime(b.time, minutes) }
          : b
      ),
    }));
  };

  const handleSwitchOffline = (dayOfWeek: number) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) =>
        b.dayOfWeek === dayOfWeek && !b.done && !b.movedToTomorrow && b.offlineAlternative
          ? { ...b, title: b.offlineAlternative }
          : b
      ),
    }));
  };

  const handleMoveNonUrgentTomorrow = (dayOfWeek: number) => {
    setState((prev) => ({
      ...prev,
      timeline: prev.timeline.map((b) =>
        b.dayOfWeek === dayOfWeek &&
        !b.done &&
        !b.urgent &&
        !['meal', 'family', 'break'].includes(b.category)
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
      durationMinutes: opts.task.durationMinutes || getPreferredDuration(opts.task.subject || 'Study', state.preferences),
      breakMinutes: opts.task.durationMinutes >= 65 ? 15 : opts.task.durationMinutes >= 45 ? 10 : 5,
      linkedTaskId: opts.task.id,
      returnTo: currentScreen,
      });
    } else if (opts?.rec) {
      setFocusConfig({
        subject: opts.rec.subject,
        title: opts.rec.title,
        objective: opts.rec.objective,
        durationMinutes: opts.rec.durationMinutes,
        breakMinutes: opts.rec.durationMinutes >= 65 ? 15 : opts.rec.durationMinutes >= 45 ? 10 : 5,
        linkedTaskId: opts.rec.linkedTaskId,
        returnTo: currentScreen,
      });
    } else {
      setFocusConfig({
        subject: recommendation.subject,
        title: recommendation.title,
        objective: recommendation.objective,
        durationMinutes: recommendation.durationMinutes,
        breakMinutes: recommendation.durationMinutes >= 65 ? 15 : recommendation.durationMinutes >= 45 ? 10 : 5,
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
      durationMinutes: block.durationMinutes || 50,
      breakMinutes: block.durationMinutes >= 65 ? 15 : block.durationMinutes >= 45 ? 10 : 5,
      linkedTaskId: block.linkedTaskId,
      returnTo: 'my-day',
    });
    setCurrentScreen('focus');
  };

  const handleStartStudying = (subject?: StudySubject, chapter?: StudyChapter) => {
    const preferredDur = getPreferredDuration(subject?.name || 'Physics', state.preferences);
    setFocusConfig({
      subject: subject?.name || 'Physics',
      title: chapter?.title || 'Study Session',
      objective: chapter?.objective || 'Make calm chapter progress',
      durationMinutes: preferredDur,
      breakMinutes: preferredDur >= 65 ? 15 : preferredDur >= 45 ? 10 : 5,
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

      const next: AppState = {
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
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    setCurrentScreen('home');
    setToast(`Saved ${minutesSpent}m to your study journal.`);
  };

  // Academics & Syllabus OCR Confirmation
  const handleUpdateChapter = (subjectId: string, chapter: StudyChapter) => {
    setState((prev) => {
      const next: AppState = {
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? {
                ...sub,
                chapters: sub.chapters.map((ch) => (ch.id === chapter.id ? chapter : ch)),
              }
            : sub
        ),
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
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
    setState((prev) => {
      const next: AppState = {
        ...prev,
        subjects: prev.subjects.map((sub) =>
          sub.id === subjectId
            ? { ...sub, chapters: sub.chapters.filter((c) => c.id !== chapterId) }
            : sub
        ),
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
  };

  const handleConfirmExtractedSyllabus = (
    draft: ExtractedSyllabusDraft,
    fileMeta: SyllabusFile
  ) => {
    setState((prev) => {
      const newlyAddedTasks: PriorityTask[] = [];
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

        // Preserve all existing chapters & completed progress!
        const existingReal = sub.chapters.filter(
          (c) => !c.title.toLowerCase().includes('add pt2 chapters')
        );
        const existingTitles = new Set(existingReal.map((c) => c.title.toLowerCase().trim()));
        const richItems =
          match.items && match.items.length > 0
            ? match.items
            : match.chapters.map((title) => ({
                id: '',
                subjectName: sub.name,
                title,
                unit: undefined as string | undefined,
                subtopics: undefined as string[] | undefined,
                isPractical: undefined as boolean | undefined,
                uncertain: undefined as boolean | undefined,
                uncertainNote: undefined as string | undefined,
                include: true,
              }));

        const added: StudyChapter[] = richItems
          .filter((item) => !existingTitles.has(item.title.toLowerCase().trim()))
          .map((item, idx) => ({
            id: `ocr-${Date.now()}-${sub.id}-${idx}`,
            title: item.title,
            unit: item.unit,
            subtopics: item.subtopics,
            isPractical: item.isPractical,
            uncertain: item.uncertain,
            uncertainNote: item.uncertainNote,
            status: 'not-started',
            objective: item.subtopics?.length
              ? `Cover ${item.subtopics.slice(0, 3).join(', ')}`
              : `Notes & practice for ${item.title}`,
            difficulty: 'medium',
            practiceCount: 0,
            mistakesCount: 0,
            revisionHistory: [],
          }));

        if (added.length > 0) {
          const first = added[0];
          const taskExists = prev.tasks.some(
            (t) =>
              t.title.toLowerCase().includes(first.title.toLowerCase()) &&
              t.subject === sub.name
          );
          if (!taskExists) {
            newlyAddedTasks.push({
              id: `syltask-${Date.now()}-${sub.id}`,
              title: `Revise ${sub.shortName}: ${first.title}`,
              subject: sub.name,
              category: 'Study',
              priority: 'medium',
              done: false,
              durationMinutes: getPreferredDuration(sub.name, prev.preferences),
              linkedSubjectId: sub.id,
              linkedChapterId: first.id,
              deadline: match.examDate || undefined,
              isDeadlineExplicit: Boolean(match.examDate),
              objective: first.objective,
            });
          }
        }

        return {
          ...sub,
          examDate: match.examDate || sub.examDate,
          chapters: [...existingReal, ...added],
        };
      });

      const next: AppState = {
        ...prev,
        subjects: nextSubjects,
        tasks: [...newlyAddedTasks.slice(0, 3), ...prev.tasks],
        syllabusFiles: [fileMeta, ...prev.syllabusFiles],
        preferences: {
          ...prev.preferences,
          examLabel: draft.examLabel || prev.preferences.examLabel,
          examDate: draft.overallExamDate || prev.preferences.examDate,
        },
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    setToast('Syllabus saved, duplicates skipped & study tasks linked.');
  };

  const handleDeleteSyllabus = (fileId: string) => {
    setState((prev) => ({
      ...prev,
      syllabusFiles: prev.syllabusFiles.filter((f) => f.id !== fileId),
    }));
  };

  const handleAddTestPapers = (subjectId: string, papers: TestPaperRecord[]) => {
    if (!papers.length) return;
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              testPapers: [...papers, ...(sub.testPapers ?? [])],
            }
          : sub
      ),
    }));
    setToast(
      papers.length === 1
        ? `Saved "${papers[0].title}" to test vault.`
        : `Saved ${papers.length} test papers to vault.`
    );
  };

  const handleAddSortedPapers = (
    batches: Array<{ subjectId: string; papers: TestPaperRecord[] }>
  ) => {
    const valid = batches.filter((b) => b.papers.length > 0);
    if (!valid.length) return;
    const totalCount = valid.reduce((sum, b) => sum + b.papers.length, 0);
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) => {
        const match = valid.find((b) => b.subjectId === sub.id);
        if (!match) return sub;
        return {
          ...sub,
          testPapers: [...match.papers, ...(sub.testPapers ?? [])],
        };
      }),
    }));
    setToast(
      `Sorted & saved ${totalCount} file${totalCount === 1 ? '' : 's'} into ${valid.length} subject folder${valid.length === 1 ? '' : 's'}!`
    );
  };

  const handleDeleteTestPaper = (subjectId: string, paperId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              testPapers: (sub.testPapers ?? []).filter((p) => p.id !== paperId),
            }
          : sub
      ),
    }));
    setToast('Removed test paper.');
  };

  const handleUpdateTestPaperMeta = (
    subjectId: string,
    paperId: string,
    partial: Partial<TestPaperRecord>
  ) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              testPapers: (sub.testPapers ?? []).map((p) =>
                p.id === paperId ? { ...p, ...partial } : p
              ),
            }
          : sub
      ),
    }));
  };

  const handleRecordTestAttempt = (
    subjectId: string,
    paperId: string,
    attempt: TestAttemptRecord
  ) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) => {
        if (sub.id !== subjectId) return sub;
        const targetPaper = (sub.testPapers ?? []).find((p) => p.id === paperId);
        const chapterNeedle = targetPaper?.chapterTag?.trim().toLowerCase() || '';
        const wrongCount = attempt.questionBreakdown.filter(
          (q) => q.status === 'incorrect' || q.status === 'partial'
        ).length;
        const nextChapters = chapterNeedle
          ? sub.chapters.map((ch) => {
              const titleLower = ch.title.toLowerCase();
              if (titleLower.includes(chapterNeedle) || chapterNeedle.includes(titleLower)) {
                return {
                  ...ch,
                  practiceCount: ch.practiceCount + 1,
                  mistakesCount: ch.mistakesCount + wrongCount,
                  testScoreNote: `${attempt.awardedMarks}/${attempt.maxMarks} (${attempt.percentage}%)`,
                  lastRevisedAt: attempt.date,
                };
              }
              return ch;
            })
          : sub.chapters;

        return {
          ...sub,
          chapters: nextChapters,
          testPapers: (sub.testPapers ?? []).map((p) =>
            p.id === paperId
              ? {
                  ...p,
                  lastPracticedAt: attempt.date,
                  attempts: [attempt, ...(p.attempts ?? [])].slice(0, 30),
                }
              : p
          ),
        };
      }),
    }));
    setToast(`Scored ${attempt.awardedMarks}/${attempt.maxMarks} (${attempt.percentage}%) — saved!`);
  };

  const handleSaveRevisionNote = (subjectId: string, note: RevisionSheetRecord) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) => {
        if (sub.id !== subjectId) return sub;
        const existing = (sub.revisionNotes ?? []).filter((n) => n.id !== note.id);
        return {
          ...sub,
          revisionNotes: [note, ...existing].slice(0, 12),
        };
      }),
    }));
    setToast(`Saved "${note.title}" to ${note.subjectName}.`);
  };

  const handleDeleteRevisionNote = (subjectId: string, noteId: string) => {
    setState((prev) => ({
      ...prev,
      subjects: prev.subjects.map((sub) =>
        sub.id === subjectId
          ? {
              ...sub,
              revisionNotes: (sub.revisionNotes ?? []).filter((n) => n.id !== noteId),
            }
          : sub
      ),
    }));
    setToast('Removed revision note.');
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
      time: i === 0 ? '16:00' : i === 1 ? '17:00' : '16:15',
      title: `${r.subjectName}: ${r.chapter.title}`,
      category: 'study',
      priority: 'high',
      durationMinutes: getPreferredDuration(r.subjectName, state.preferences),
      done: false,
      urgent: true,
    }));
    setState((prev) => ({
      ...prev,
      timeline: [...prev.timeline, ...newBlocks],
    }));
    setToast(`Added ${newBlocks.length} revision blocks with your preferred durations.`);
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

  const handleDeleteMilestone = (projectId: string, milestoneId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              milestones: (p.milestones || []).filter((m) => m.id !== milestoneId),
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

  const handleUpdateProjectMemory = (projectId: string, partial: Partial<ProjectItem>) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) => (p.id === projectId ? { ...p, ...partial } : p)),
    }));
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

  const handleUpdateJournal = (projectId: string, entryId: string, text: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              journal: (p.journal || []).map((j) => (j.id === entryId ? { ...j, text } : j)),
            }
          : p
      ),
    }));
  };

  const handleDeleteJournal = (projectId: string, entryId: string) => {
    setState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              journal: (p.journal || []).filter((j) => j.id !== entryId),
            }
          : p
      ),
    }));
  };

  const handleOpenAssistant = (projectId?: string | null) => {
    setAssistantProjectId(projectId ?? null);
    setAssistantOpen(true);
  };

  const handleApplyMorningSchedule = (
    blocks: TimelineBlock[],
    homework: string,
    energyScore: number,
    dayOfWeek: number
  ) => {
    const mappedEnergy = energyScore <= 3 ? 'low' : energyScore <= 7 ? 'medium' : 'high';
    const mappedMode = energyScore <= 3 ? 'low-energy' : stateRef.current.preferences.planningMode;
    setState((prev) => {
      const otherDays = prev.timeline.filter((b) => b.dayOfWeek !== dayOfWeek);
      return {
        ...prev,
        preferences: {
          ...prev.preferences,
          energyLevel: mappedEnergy,
          planningMode: mappedMode,
          lastMorningCheckIn: {
            date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }),
            homework,
            energyScore,
            generatedAt: new Date().toISOString(),
          },
        },
        timeline: [...otherDays, ...blocks],
      };
    });
    setToast('Today’s strict coach schedule applied to My Day.');
    setCurrentScreen('my-day');
  };

  const handleAddTasksFromAI = (incoming: AIAddedTask[]) => {
    if (!incoming.length) return;
    const todayDow = getISTDayOfWeek();
    setState((prev) => {
      const createdTasks: PriorityTask[] = [];
      const createdBlocks: TimelineBlock[] = [];
      incoming.forEach((item, idx) => {
        const taskId = `ai-task-${Date.now()}-${idx}`;
        const task: PriorityTask = {
          id: taskId,
          title: item.title,
          subject: item.subject,
          category: item.subject.toLowerCase().includes('scholarship')
            ? 'Scholarship'
            : /robot|farmer|quantara/i.test(item.subject)
              ? 'Project'
              : /research/i.test(item.subject)
                ? 'Research'
                : 'Study',
          priority: item.priority,
          done: false,
          objective: item.objective,
          whyItMatters: item.whyItMatters,
          durationMinutes: item.durationMinutes,
          workingDate: item.workingDate,
          deadline: item.deadline,
          isDeadlineExplicit: Boolean(item.isDeadlineExplicit && item.deadline),
          suggestedTime: item.suggestedTime,
        };
        createdTasks.push(task);

        if (item.addToTodaySchedule) {
          const cat: TimelineBlock['category'] = item.subject.toLowerCase().includes('physics')
            ? 'science'
            : item.subject.toLowerCase().includes('chem')
              ? 'chemistry'
              : /robot|farmer|quantara/i.test(item.subject)
                ? 'robotics'
                : 'study';
          createdBlocks.push({
            id: `ai-tl-${Date.now()}-${idx}`,
            dayOfWeek: todayDow,
            time: item.suggestedTime || '17:00',
            title: item.title,
            category: cat,
            priority: item.priority,
            durationMinutes: item.durationMinutes,
            done: false,
            linkedTaskId: taskId,
            deadline: item.deadline,
            urgent: item.priority === 'high',
          });
        }
      });

      const next: AppState = {
        ...prev,
        tasks: [...createdTasks, ...prev.tasks].slice(0, 195),
        timeline:
          createdBlocks.length > 0
            ? [...prev.timeline, ...createdBlocks]
                .slice(0, 190)
                .sort((a, b) => a.time.localeCompare(b.time))
            : prev.timeline,
      };
      return { ...next, tasks: recalculateAllTaskPriorities(next) };
    });
    setToast(
      incoming.length === 1
        ? `Added "${incoming[0].title}" to your planner.`
        : `Added ${incoming.length} tasks to your planner.`
    );
  };

  const handleApplyTaskActionsFromAI = (actions: AITaskAction[]) => {
    if (!actions.length) return;
    const todayDow = getISTDayOfWeek();
    const todayIST = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const findMatchingTask = (tasks: PriorityTask[], taskId?: string, matchTitle?: string) => {
      if (taskId) {
        const exact = tasks.find((t) => t.id === taskId);
        if (exact) return exact;
      }
      if (matchTitle) {
        const needle = matchTitle.toLowerCase().trim();
        return (
          tasks.find((t) => t.title.toLowerCase() === needle) ??
          tasks.find((t) => t.title.toLowerCase().includes(needle)) ??
          tasks.find((t) => needle.includes(t.title.toLowerCase()))
        );
      }
      return undefined;
    };

    const validBlockCategory = (raw?: string): TimelineBlock['category'] => {
      const allowed: TimelineBlock['category'][] = [
        'morning',
        'science',
        'break',
        'chemistry',
        'robotics',
        'walk',
        'study',
        'meal',
        'family',
        'leisure',
        'custom',
      ];
      return raw && allowed.includes(raw as TimelineBlock['category'])
        ? (raw as TimelineBlock['category'])
        : 'study';
    };

    setState((prev) => {
      let nextTasks = [...prev.tasks];
      let nextTimeline = [...prev.timeline];
      let nextSubjects = [...prev.subjects];
      let nextProjects = [...prev.projects];
      let nextPrefs = { ...prev.preferences };

      for (const action of actions) {
        if (action.kind === 'update-task') {
          const target = findMatchingTask(nextTasks, action.taskId, action.matchTitle);
          if (!target) continue;
          const nextDeadline =
            action.deadline === ''
              ? undefined
              : action.deadline !== undefined
                ? action.deadline
                : target.deadline;
          const updated: PriorityTask = {
            ...target,
            title: action.title ?? target.title,
            subject: action.subject ?? target.subject,
            durationMinutes: action.durationMinutes ?? target.durationMinutes,
            priority: action.priority ?? target.priority,
            done: action.done ?? target.done,
            workingDate: action.workingDate ?? target.workingDate,
            deadline: nextDeadline,
            isDeadlineExplicit:
              action.deadline === ''
                ? false
                : action.deadline !== undefined
                  ? true
                  : target.isDeadlineExplicit,
            suggestedTime: action.suggestedTime ?? target.suggestedTime,
            objective: action.objective ?? target.objective,
            whyItMatters: action.whyItMatters ?? target.whyItMatters,
          };
          nextTasks = nextTasks.map((t) => (t.id === target.id ? updated : t));
          nextTimeline = nextTimeline.map((b) =>
            b.linkedTaskId === target.id
              ? {
                  ...b,
                  title: updated.title,
                  durationMinutes: updated.durationMinutes,
                  priority: updated.priority,
                  done: updated.done,
                  deadline: updated.deadline,
                  time: updated.suggestedTime || b.time,
                }
              : b
          );
        } else if (action.kind === 'delete-task') {
          const target = findMatchingTask(nextTasks, action.taskId, action.matchTitle);
          if (!target) continue;
          nextTasks = nextTasks.filter((t) => t.id !== target.id);
          nextTimeline = nextTimeline.filter((b) => b.linkedTaskId !== target.id);
        } else if (action.kind === 'manage-block') {
          const targetDow = action.dayOfWeek ?? todayDow;
          if (action.operation === 'add' && action.title) {
            nextTimeline.push({
              id: `ai-blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              dayOfWeek: targetDow,
              time: action.time || '18:00',
              title: action.title,
              category: validBlockCategory(action.category),
              priority: action.priority || 'medium',
              durationMinutes: action.durationMinutes || 30,
              done: Boolean(action.done),
              urgent: action.priority === 'high',
            });
          } else {
            const matchNeedle = (action.matchTitle || '').toLowerCase().trim();
            const target =
              (action.blockId ? nextTimeline.find((b) => b.id === action.blockId) : undefined) ??
              nextTimeline.find(
                (b) =>
                  b.dayOfWeek === targetDow &&
                  matchNeedle &&
                  b.title.toLowerCase().includes(matchNeedle)
              ) ??
              nextTimeline.find((b) => matchNeedle && b.title.toLowerCase().includes(matchNeedle));
            if (target) {
              if (action.operation === 'delete') {
                nextTimeline = nextTimeline.filter((b) => b.id !== target.id);
              } else {
                nextTimeline = nextTimeline.map((b) =>
                  b.id === target.id
                    ? {
                        ...b,
                        dayOfWeek: action.dayOfWeek ?? b.dayOfWeek,
                        title: action.title ?? b.title,
                        time: action.time ?? b.time,
                        durationMinutes: action.durationMinutes ?? b.durationMinutes,
                        done: action.done ?? b.done,
                        priority: action.priority ?? b.priority,
                        category: action.category ? validBlockCategory(action.category) : b.category,
                      }
                    : b
                );
              }
            }
          }
        } else if (action.kind === 'set-datesheet') {
          if (action.examLabel) {
            nextPrefs.examLabel = action.examLabel;
          }
          if (action.overallExamDate) {
            nextPrefs.examDate = action.overallExamDate;
          }
          if (action.subjectExams.length > 0) {
            nextSubjects = nextSubjects.map((sub) => {
              const matched = action.subjectExams.find((ex) => {
                const needle = ex.subjectName.toLowerCase().trim();
                const sName = sub.name.toLowerCase();
                const sShort = sub.shortName.toLowerCase();
                return (
                  sName === needle ||
                  sShort === needle ||
                  sName.includes(needle) ||
                  needle.includes(sName)
                );
              });
              return matched ? { ...sub, examDate: matched.examDate } : sub;
            });
            if (!nextPrefs.examDate) {
              const earliest = [...action.subjectExams]
                .map((e) => e.examDate)
                .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
                .sort()[0];
              if (earliest) nextPrefs.examDate = earliest;
            }
          }
        } else if (action.kind === 'apply-weekly-timetable') {
          const coveredDays = new Set(action.blocks.map((b) => b.dayOfWeek));
          const routineCategories = new Set(['morning', 'meal', 'family']);
          if (action.replaceStudyBlocks) {
            nextTimeline = nextTimeline.filter((existing) => {
              if (!coveredDays.has(existing.dayOfWeek)) return true;
              if (existing.done) return true;
              if (routineCategories.has(existing.category)) {
                const aiHasRoutineOnDay = action.blocks.some(
                  (nb) => nb.dayOfWeek === existing.dayOfWeek && nb.category === existing.category
                );
                return !aiHasRoutineOnDay;
              }
              return false;
            });
          }
          const createdWeekBlocks: TimelineBlock[] = action.blocks.map((b, idx) => ({
            id: `ai-wk-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
            dayOfWeek: b.dayOfWeek,
            time: b.time,
            title: b.title,
            category: validBlockCategory(b.category),
            priority: b.priority,
            durationMinutes: b.durationMinutes,
            done: false,
            urgent: b.priority === 'high',
            offlineAlternative: b.linkedPaperTitle
              ? `Solve uploaded test PDF: ${b.linkedPaperTitle}`
              : undefined,
          }));
          nextTimeline = [...nextTimeline, ...createdWeekBlocks].slice(0, 190);
        } else if (action.kind === 'manage-study') {
          const subNeedle = action.subjectName.toLowerCase().trim();
          const sub = nextSubjects.find(
            (s) =>
              s.name.toLowerCase().includes(subNeedle) ||
              subNeedle.includes(s.name.toLowerCase()) ||
              s.shortName.toLowerCase() === subNeedle
          );
          if (sub) {
            const chapNeedle = (action.chapterTitle || '').toLowerCase().trim();
            const existing =
              (action.chapterId
                ? sub.chapters.find((c) => c.id === action.chapterId)
                : undefined) ??
              (chapNeedle
                ? sub.chapters.find((c) => c.title.toLowerCase().includes(chapNeedle))
                : undefined);

            let updatedChapters = sub.chapters.filter(
              (c) => !c.title.toLowerCase().includes('add pt2 chapters')
            );
            if (existing) {
              updatedChapters = updatedChapters.map((c) =>
                c.id === existing.id
                  ? {
                      ...c,
                      status: action.status ?? c.status,
                      weakTopics: action.weakTopics ?? c.weakTopics,
                      subtopics: action.subtopics ?? c.subtopics,
                      testScoreNote: action.testScoreNote ?? c.testScoreNote,
                      errorNotes: action.errorNotes ?? c.errorNotes,
                      lastRevisedAt: action.status === 'completed' ? todayIST : c.lastRevisedAt,
                    }
                  : c
              );
            } else if (action.addIfMissing && action.chapterTitle) {
              updatedChapters = [
                ...updatedChapters,
                {
                  id: `ch-ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  title: action.chapterTitle,
                  status: action.status ?? 'not-started',
                  objective: action.subtopics?.length
                    ? `Cover ${action.subtopics.slice(0, 3).join(', ')}`
                    : `Master ${action.chapterTitle}`,
                  difficulty: 'medium',
                  weakTopics: action.weakTopics,
                  subtopics: action.subtopics,
                  testScoreNote: action.testScoreNote,
                  errorNotes: action.errorNotes,
                  practiceCount: 0,
                  mistakesCount: 0,
                  revisionHistory: [],
                },
              ];
            }
            nextSubjects = nextSubjects.map((s) =>
              s.id === sub.id
                ? {
                    ...s,
                    examDate: action.examDate || s.examDate,
                    chapters: updatedChapters,
                  }
                : s
            );
          }
        } else if (action.kind === 'manage-project') {
          const pNeedle = action.projectNameOrId.toLowerCase().trim();
          const proj = nextProjects.find(
            (p) =>
              p.id.toLowerCase() === pNeedle ||
              p.name.toLowerCase().includes(pNeedle)
          );
          if (proj) {
            nextProjects = nextProjects.map((p) => {
              if (p.id !== proj.id) return p;
              if (action.operation === 'add-card') {
                return {
                  ...p,
                  cards: [
                    ...p.cards,
                    {
                      id: `pc-ai-${Date.now()}`,
                      title: action.text,
                      area: action.area,
                      column: 'todo',
                    },
                  ],
                };
              }
              if (action.operation === 'add-milestone') {
                return {
                  ...p,
                  milestones: [
                    ...p.milestones,
                    { id: `pm-ai-${Date.now()}`, title: action.text, done: false },
                  ],
                };
              }
              if (action.operation === 'toggle-milestone') {
                const mNeedle = action.text.toLowerCase().trim();
                return {
                  ...p,
                  milestones: p.milestones.map((m) =>
                    m.title.toLowerCase().includes(mNeedle) ? { ...m, done: !m.done } : m
                  ),
                };
              }
              return {
                ...p,
                journal: [
                  { id: `pj-ai-${Date.now()}`, date: todayIST, text: action.text },
                  ...(p.journal || []),
                ],
              };
            });
          }
        } else if (action.kind === 'update-preferences') {
          nextPrefs = {
            ...nextPrefs,
            ...(action.energyLevel ? { energyLevel: action.energyLevel } : {}),
            ...(action.planningMode ? { planningMode: action.planningMode } : {}),
            ...(action.dayType ? { dayType: action.dayType } : {}),
          };
        } else if (action.kind === 'save-memory') {
          const existing = Array.isArray(nextPrefs.longTermMemories)
            ? nextPrefs.longTermMemories
            : [];
          const normalizedNew = action.text.trim().toLowerCase();
          if (normalizedNew && !existing.some((m) => m.text.trim().toLowerCase() === normalizedNew)) {
            nextPrefs = {
              ...nextPrefs,
              longTermMemories: [
                {
                  id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  category: action.category,
                  text: action.text.trim(),
                  createdAt: todayIST,
                },
                ...existing,
              ].slice(0, 40),
            };
          }
        }
      }

      const nextState: AppState = {
        ...prev,
        preferences: nextPrefs,
        tasks: nextTasks.slice(0, 195),
        timeline: nextTimeline
          .slice(0, 190)
          .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.time.localeCompare(b.time)),
        subjects: nextSubjects,
        projects: nextProjects,
      };
      return { ...nextState, tasks: recalculateAllTaskPriorities(nextState) };
    });

    setToast(
      actions.some((a) => a.kind === 'apply-weekly-timetable')
        ? 'Saved your exam dates & weekly timetable to My Day!'
        : actions.some((a) => a.kind === 'save-memory') && actions.length === 1
          ? 'Saved to your long-term memory!'
          : actions.length === 1
            ? 'Updated your ASAA workspace.'
            : `Applied ${actions.length} updates to your workspace.`
    );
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

  const toastBanner = toast ? (
    <button
      type="button"
      onClick={() => setToast(null)}
      role="status"
      aria-live="polite"
      aria-label={`${toast} — tap to dismiss`}
      className="fixed top-4 left-1/2 -translate-x-1/2 z-[130] max-w-sm w-[calc(100%-2rem)] bg-on-surface text-surface px-5 py-3 rounded-2xl shadow-xl font-label text-[13px] font-bold flex items-center justify-between gap-3 text-left sheet-enter hover:opacity-95 active:scale-[0.98] transition-transform cursor-pointer"
    >
      <span className="min-w-0 leading-snug">{toast}</span>
      <span className="text-[11px] font-body text-surface/70 shrink-0">Dismiss</span>
    </button>
  ) : null;

  if (currentScreen === 'onboarding') {
    return (
      <>
        {toastBanner}
        <OnboardingScreen
          preferences={state.preferences}
          authUser={
            authUser
              ? { displayName: authUser.displayName, email: authUser.email }
              : null
          }
          onSignIn={handleSignIn}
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
        onOpenAssistant={() => handleOpenAssistant(null)}
        onOpenPreferences={() => setPreferencesOpen(true)}
        userName={state.preferences.name}
      >
        {currentScreen === 'home' && (
          <HomeScreen
            userName={state.preferences.name}
            planningMode={state.preferences.planningMode}
            energyLevel={state.preferences.energyLevel}
            topThreeTasks={topPriorities}
            totalTasksCount={state.tasks.length}
            doneTasksCount={state.tasks.filter((t) => t.done).length}
            subjects={state.subjects}
            projects={state.projects}
            timeline={state.timeline}
            focusMinutesToday={focusMinutesToday}
            recommendation={recommendation}
            onToggleTask={handleToggleTask}
            onUpdateTask={handleUpdateTask}
            onDeleteTask={handleDeleteTask}
            onStartFocus={handleStartFocus}
            onOpenQuickAdd={() => setQuickAddOpen(true)}
            onOpenAssistant={handleOpenAssistant}
            onOpenMorningCheckIn={() => setMorningCheckInOpen(true)}
            onUpdateEnergy={(energyLevel, planningMode) =>
              handleUpdatePreferences({ energyLevel, planningMode })
            }
            lastCheckInDate={state.preferences.lastMorningCheckIn?.date}
            dayType={state.preferences.dayType}
            preferences={state.preferences}
            weeklyProgressLabel={weeklyProgressLabel}
            onNavigate={setCurrentScreen}
          />
        )}

        {currentScreen === 'my-day' && (
          <MyDayScreen
            timeline={state.timeline}
            planningMode={state.preferences.planningMode}
            dayType={state.preferences.dayType ?? 'school'}
            schoolTimings={`${state.preferences.schoolStart || '07:15'}–${state.preferences.schoolEnd || '14:30'}`}
            wakeTime={state.preferences.wakeTime}
            sleepTime={state.preferences.sleepTime}
            onSetPlanningMode={(mode) => handleUpdatePreferences({ planningMode: mode })}
            onSetDayType={(dayType) => handleUpdatePreferences({ dayType })}
            onGenerateSmartDay={handleGenerateSmartDay}
            onGenerateWeeklyExamPlan={handleGenerateWeeklyExamPlan}
            onToggleBlock={handleToggleBlock}
            onRescheduleMissed={handleRescheduleMissed}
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
            userId={authUser?.uid ?? null}
            authEmail={authUser?.email ?? null}
            onSignIn={handleSignIn}
            subjects={state.subjects}
            syllabusFiles={state.syllabusFiles}
            examBadge={
              [
                state.preferences.examLabel.replace(' Exams', '').trim(),
                state.preferences.currentClass?.trim(),
              ]
                .filter(Boolean)
                .join(' · ') || 'My Studies'
            }
            examDate={state.preferences.examDate}
            onUpdateChapter={handleUpdateChapter}
            onAddChapter={handleAddChapter}
            onDeleteChapter={handleDeleteChapter}
            onConfirmExtractedSyllabus={handleConfirmExtractedSyllabus}
            onDeleteSyllabus={handleDeleteSyllabus}
            onGenerateStudyTimetable={handleGenerateStudyTimetable}
            onStartStudying={handleStartStudying}
            onAddTestPapers={handleAddTestPapers}
            onAddSortedPapers={handleAddSortedPapers}
            onDeleteTestPaper={handleDeleteTestPaper}
            onRecordTestAttempt={handleRecordTestAttempt}
            onUpdateTestPaperMeta={handleUpdateTestPaperMeta}
            onSaveRevisionNote={handleSaveRevisionNote}
            onDeleteRevisionNote={handleDeleteRevisionNote}
            onAddPlanTasks={(planTasks) => {
              setState((prev) => {
                const next: AppState = {
                  ...prev,
                  tasks: [...planTasks, ...prev.tasks],
                };
                return { ...next, tasks: recalculateAllTaskPriorities(next) };
              });
              setToast(`Added ${planTasks.length} study plan task(s) to your planner.`);
            }}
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
            onDeleteMilestone={handleDeleteMilestone}
            onUpdateNotes={handleUpdateNotes}
            onUpdateMemory={handleUpdateProjectMemory}
            onAddAttachment={handleAddAttachment}
            onAddJournal={handleAddJournal}
            onUpdateJournal={handleUpdateJournal}
            onDeleteJournal={handleDeleteJournal}
            onCreateProject={handleCreateProject}
            onOpenAssistant={(pid) => handleOpenAssistant(pid)}
          />
        )}

        {currentScreen === 'explore' && (
          <ExploreScreen
            appState={state}
            authUser={
              authUser
                ? {
                    uid: authUser.uid,
                    displayName: authUser.displayName,
                    email: authUser.email,
                  }
                : null
            }
            topics={state.exploreTopics}
            quantara={state.quantara}
            scholarships={state.scholarships}
            onUpdateQuantara={(quantara) => setState((prev) => ({ ...prev, quantara }))}
            onUpdateScholarships={(scholarships) =>
              setState((prev) => ({ ...prev, scholarships }))
            }
            onAddGeneratedTasks={(generated) => {
              setState((prev) => {
                const next: AppState = {
                  ...prev,
                  tasks: [...generated, ...prev.tasks],
                };
                return { ...next, tasks: recalculateAllTaskPriorities(next) };
              });
              setToast(`Added ${generated.length} scholarship action task(s) to planner.`);
            }}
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
            onOpenPreferences={() => setPreferencesOpen(true)}
            onNavigate={handleNavigate}
          />
        )}
      </AppShell>

      <QuickAddTaskSheet
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        preferences={state.preferences}
        subjectNames={state.subjects.map((s) => s.name)}
        projectNames={state.projects.map((p) => p.name)}
        existingTodayTimes={existingTodayTimes}
        onSaveTasks={handleSaveQuickAddTasks}
      />

      <ProfilePreferencesSheet
        open={preferencesOpen}
        onClose={() => setPreferencesOpen(false)}
        preferences={state.preferences}
        onSave={(partial) => {
          handleUpdatePreferences(partial);
          setToast('Profile & preferences saved.');
        }}
      />

      <AssistantSheet
        open={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        state={state}
        initialProjectId={assistantProjectId}
        onSaveProjectMemory={(projectId, text) => {
          handleAddJournal(projectId, text);
          setToast('Saved insight to project memory.');
        }}
        onAddTasksFromAI={handleAddTasksFromAI}
        onApplyTaskActionsFromAI={handleApplyTaskActionsFromAI}
        onDeleteLongTermMemory={(memoryId) => {
          setState((prev) => ({
            ...prev,
            preferences: {
              ...prev.preferences,
              longTermMemories: (prev.preferences.longTermMemories ?? []).filter(
                (m) => m.id !== memoryId
              ),
            },
          }));
          setToast('Removed memory note.');
        }}
        onOpenPlanner={() => setCurrentScreen('my-day')}
      />

      <MorningCheckInSheet
        open={morningCheckInOpen}
        onClose={() => setMorningCheckInOpen(false)}
        state={state}
        onApplySchedule={handleApplyMorningSchedule}
      />
    </>
  );
}
