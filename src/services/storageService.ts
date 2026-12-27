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
import { INITIAL_STATE } from '../data/initialState';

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

const OBJECT_MODULES = ['quantara', 'scholarships', 'entertainment', 'socialInbox'] as const;

export interface LoadedCloudWorkspace {
  state: AppState;
  existingModuleIds: string[];
}

export async function loadCloudWorkspace(userId: string): Promise<LoadedCloudWorkspace | null> {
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

    const existingModuleIds = Array.from(modMap.keys());
    const rawSocial = getPayload('socialInbox', INITIAL_STATE.socialInbox);
    return {
      state: {
        preferences: {
          ...INITIAL_STATE.preferences,
          name: String(pData.name ?? INITIAL_STATE.preferences.name),
          schoolTimings: String(pData.schoolTimings ?? INITIAL_STATE.preferences.schoolTimings),
          wakeTime: String(pData.wakeTime ?? INITIAL_STATE.preferences.wakeTime),
          sleepTime: String(pData.sleepTime ?? INITIAL_STATE.preferences.sleepTime),
          examLabel: String(pData.examLabel ?? INITIAL_STATE.preferences.examLabel),
          examDate: String(pData.examDate ?? INITIAL_STATE.preferences.examDate),
          projectsSummary: String(pData.projectsSummary ?? INITIAL_STATE.preferences.projectsSummary),
          preferredEnv: pData.preferredEnv ?? INITIAL_STATE.preferences.preferredEnv,
          planningMode: pData.planningMode ?? INITIAL_STATE.preferences.planningMode,
          energyLevel: pData.energyLevel ?? INITIAL_STATE.preferences.energyLevel,
          moodLabel: String(pData.moodLabel ?? INITIAL_STATE.preferences.moodLabel),
          onboardingComplete: Boolean(pData.onboardingComplete),
          selectedSubjects: Array.isArray(pData.selectedSubjects)
            ? (pData.selectedSubjects as string[])
            : INITIAL_STATE.preferences.selectedSubjects,
        },
        tasks: getItems('tasks', INITIAL_STATE.tasks),
        timeline: getItems('timeline', INITIAL_STATE.timeline),
        subjects: getItems('subjects', INITIAL_STATE.subjects),
        syllabusFiles: getItems('syllabusFiles', INITIAL_STATE.syllabusFiles),
        projects: getItems('projects', INITIAL_STATE.projects),
        exploreTopics: getItems('exploreTopics', INITIAL_STATE.exploreTopics),
        brainDumps: getItems('brainDumps', INITIAL_STATE.brainDumps),
        focusHistory: getItems('focusHistory', INITIAL_STATE.focusHistory),
        quantara: getPayload('quantara', INITIAL_STATE.quantara),
        scholarships: getPayload('scholarships', INITIAL_STATE.scholarships),
        entertainment: getPayload('entertainment', INITIAL_STATE.entertainment),
        socialInbox: {
          ...INITIAL_STATE.socialInbox,
          ...rawSocial,
          reminders: Array.isArray(rawSocial?.reminders) ? rawSocial.reminders : [],
        },
      },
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
    await saveCloudModule(
      userId,
      key,
      { payload: state[key] as unknown as Record<string, unknown> },
      true
    );
  }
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
