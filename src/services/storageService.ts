import {
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  serverTimestamp,
  query,
  where,
  limit,
} from 'firebase/firestore';
import { AppState } from '../types';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { createCleanUserState, INITIAL_STATE, mergeMissingDefaults } from '../data/initialState';

const ARRAY_MODULES = [
  'tasks',
  'timeline',
  'subjects',
  'syllabusFiles',
  'projects',
  'exploreTopics',
  'brainDumps',
  'focusHistory',
] as const;

const OBJECT_MODULES = [
  'quantara',
  'scholarships',
  'entertainment',
  'socialInbox',
  'preferencesExtra',
] as const;

export interface LoadedCloudWorkspace {
  state: AppState;
  existingModuleIds: string[];
}

export async function loadCloudWorkspace(
  userId: string,
  isOwner = false
): Promise<LoadedCloudWorkspace | null> {
  const profilePath = `users/${userId}/private/profile`;
  try {
    const profileSnap = await getDoc(doc(db, 'users', userId, 'private', 'profile'));
    if (!profileSnap.exists()) {
      return null;
    }
    const pData = profileSnap.data();

    const modulesRef = collection(db, 'users', userId, 'modules');
    const q = query(modulesRef, where('ownerId', '==', userId), limit(20));
    const modSnaps = await getDocs(q);

    const modMap = new Map<string, Record<string, unknown>>();
    modSnaps.forEach((d) => {
      modMap.set(d.id, d.data());
    });

    const getItems = <T,>(key: string, fallback: T[]): T[] => {
      const data = modMap.get(key);
      return Array.isArray(data?.items) ? (data.items as T[]) : fallback;
    };

    const getPayload = <T,>(key: string, fallback: T): T => {
      const data = modMap.get(key);
      return data?.payload && typeof data.payload === 'object'
        ? (data.payload as T)
        : fallback;
    };

    const baseState = isOwner ? INITIAL_STATE : createCleanUserState('');
    const existingModuleIds = Array.from(modMap.keys());
    const rawSocial = getPayload('socialInbox', baseState.socialInbox);
    const rawExtra = getPayload<Partial<AppState['preferences']>>('preferencesExtra', {});
    const assembled: AppState = {
      preferences: {
        ...baseState.preferences,
        ...rawExtra,
        workspaceMode: isOwner ? 'owner' : 'general',
        interests: Array.isArray(rawExtra.interests)
          ? rawExtra.interests
          : baseState.preferences.interests,
        focusGoals: Array.isArray(rawExtra.focusGoals)
          ? rawExtra.focusGoals
          : baseState.preferences.focusGoals,
        subjectDurations: {
          ...baseState.preferences.subjectDurations,
          ...(rawExtra.subjectDurations ?? {}),
        },
        subjectConfidence: {
          ...baseState.preferences.subjectConfidence,
          ...(rawExtra.subjectConfidence ?? {}),
        },
        longTermMemories: Array.isArray(rawExtra.longTermMemories)
          ? rawExtra.longTermMemories.slice(0, 40)
          : [],
        name: String(pData.name ?? baseState.preferences.name),
        schoolTimings: String(pData.schoolTimings ?? baseState.preferences.schoolTimings),
        wakeTime: String(pData.wakeTime ?? baseState.preferences.wakeTime),
        sleepTime: String(pData.sleepTime ?? baseState.preferences.sleepTime),
        examLabel: String(pData.examLabel ?? baseState.preferences.examLabel),
        examDate: String(pData.examDate ?? baseState.preferences.examDate),
        projectsSummary: String(pData.projectsSummary ?? baseState.preferences.projectsSummary),
        preferredEnv: pData.preferredEnv ?? baseState.preferences.preferredEnv,
        planningMode: pData.planningMode ?? baseState.preferences.planningMode,
        energyLevel: pData.energyLevel ?? baseState.preferences.energyLevel,
        moodLabel: String(pData.moodLabel ?? baseState.preferences.moodLabel),
        onboardingComplete: Boolean(pData.onboardingComplete),
        selectedSubjects: Array.isArray(pData.selectedSubjects)
          ? (pData.selectedSubjects as string[])
          : baseState.preferences.selectedSubjects,
      },
      tasks: getItems('tasks', baseState.tasks),
      timeline: getItems('timeline', baseState.timeline),
      subjects: getItems('subjects', baseState.subjects),
      syllabusFiles: getItems('syllabusFiles', baseState.syllabusFiles),
      projects: getItems('projects', baseState.projects),
      exploreTopics: getItems('exploreTopics', baseState.exploreTopics),
      brainDumps: getItems('brainDumps', baseState.brainDumps),
      focusHistory: getItems('focusHistory', baseState.focusHistory),
      quantara: getPayload('quantara', baseState.quantara),
      scholarships: getPayload('scholarships', baseState.scholarships),
      entertainment: getPayload('entertainment', baseState.entertainment),
      socialInbox: {
        ...baseState.socialInbox,
        ...rawSocial,
        reminders: Array.isArray(rawSocial?.reminders) ? rawSocial.reminders : [],
      },
    };
    return {
      state: isOwner ? mergeMissingDefaults(assembled) : assembled,
      existingModuleIds,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, profilePath);
  }
}

export async function saveCloudProfile(
  userId: string,
  state: AppState,
  existsAlready: boolean
): Promise<void> {
  const path = `users/${userId}/private/profile`;
  try {
    const ref = doc(db, 'users', userId, 'private', 'profile');
    const prefs = state.preferences;
    const base = {
      ownerId: userId,
      name: (prefs.name || 'Astha').slice(0, 80),
      schoolTimings: prefs.schoolTimings.slice(0, 60),
      wakeTime: prefs.wakeTime.slice(0, 10),
      sleepTime: prefs.sleepTime.slice(0, 10),
      examLabel: prefs.examLabel.slice(0, 80),
      examDate: prefs.examDate.slice(0, 40),
      projectsSummary: prefs.projectsSummary.slice(0, 200),
      preferredEnv: prefs.preferredEnv,
      planningMode: prefs.planningMode,
      energyLevel: prefs.energyLevel,
      moodLabel: (prefs.moodLabel || 'Calm').slice(0, 40),
      onboardingComplete: Boolean(prefs.onboardingComplete),
      selectedSubjects: prefs.selectedSubjects.slice(0, 10),
      updatedAt: serverTimestamp(),
    };
    if (existsAlready) {
      await setDoc(ref, base, { merge: true });
    } else {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function saveCloudModule(
  userId: string,
  moduleId: string,
  data: { items?: unknown[]; payload?: Record<string, unknown> },
  isCreate: boolean
): Promise<void> {
  const path = `users/${userId}/modules/${moduleId}`;
  try {
    const ref = doc(db, 'users', userId, 'modules', moduleId);
    const docData: Record<string, unknown> = {
      ownerId: userId,
      moduleType: moduleId,
      schemaVersion: 1,
      updatedAt: serverTimestamp(),
    };
    if (data.items !== undefined) {
      docData.items = stripUndefined(data.items.slice(0, 200));
    }
    if (data.payload !== undefined) {
      docData.payload = stripUndefined(data.payload);
    }
    if (isCreate) {
      docData.createdAt = serverTimestamp();
      await setDoc(ref, docData);
    } else {
      await setDoc(ref, docData, { merge: true });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedFullCloudWorkspace(
  userId: string,
  state: AppState
): Promise<void> {
  await saveCloudProfile(userId, state, false);
  for (const key of ARRAY_MODULES) {
    await saveCloudModule(userId, key, { items: state[key] as unknown[] }, true);
  }
  for (const key of OBJECT_MODULES) {
    const payload =
      key === 'preferencesExtra'
        ? extractPreferencesExtra(state.preferences)
        : (state[key] as unknown as Record<string, unknown>);
    await saveCloudModule(userId, key, { payload }, true);
  }
}

export function extractPreferencesExtra(
  prefs: AppState['preferences']
): Record<string, unknown> {
  return {
    workspaceMode: prefs.workspaceMode ?? 'general',
    currentClass: prefs.currentClass ?? '',
    schoolName: prefs.schoolName ?? '',
    class10Percentage: prefs.class10Percentage ?? '',
    targetPercentage: prefs.targetPercentage ?? '',
    academicGoals: prefs.academicGoals ?? '',
    schoolStart: prefs.schoolStart ?? '08:00',
    schoolEnd: prefs.schoolEnd ?? '14:30',
    hasFixedSchoolHours: prefs.hasFixedSchoolHours !== false,
    availableStudyHours: prefs.availableStudyHours ?? 3,
    interests: prefs.interests ?? [],
    focusGoals: prefs.focusGoals ?? [],
    scholarshipTargets: prefs.scholarshipTargets ?? '',
    subjectDurations: prefs.subjectDurations ?? {},
    subjectConfidence: prefs.subjectConfidence ?? {},
    breakDurationMinutes: prefs.breakDurationMinutes ?? 10,
    preferredBreakActivities: prefs.preferredBreakActivities ?? '',
    entertainmentActivities: prefs.entertainmentActivities ?? '',
    dayType: prefs.dayType ?? 'school',
    ...(prefs.lastMorningCheckIn ? { lastMorningCheckIn: prefs.lastMorningCheckIn } : {}),
    longTermMemories: Array.isArray(prefs.longTermMemories)
      ? prefs.longTermMemories.slice(0, 40)
      : [],
  };
}

export function exportStateBackup(state: AppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `asaa-backup-${dateStr}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
