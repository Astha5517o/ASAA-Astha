import { StudySubject } from '../types';

export const OWNER_EMAILS = [
  'astha5517o@gmail.com',
  'reenaramesh61@gmail.com',
] as const;

export const LEGACY_STORAGE_KEY = 'asaa_companion_state_v2';
export const ACTIVE_SESSION_UID_KEY = 'asaa_active_uid_v3';

export function normalizeEmail(email: string | null | undefined): string {
  return String(email ?? '').trim().toLowerCase();
}

export function isOwnerEmail(email: string | null | undefined): boolean {
  const norm = normalizeEmail(email);
  if (!norm) return false;
  return (OWNER_EMAILS as readonly string[]).includes(norm);
}

export function getStorageKeyForUser(uid: string | null | undefined): string {
  if (!uid) return `${LEGACY_STORAGE_KEY}:guest`;
  return `${LEGACY_STORAGE_KEY}:user:${uid}`;
}

const SUBJECT_TONES: Array<StudySubject['tone']> = [
  'academic',
  'sage',
  'lavender',
  'peach',
  'cream',
];

const SUBJECT_ICONS: Record<string, StudySubject['iconKey']> = {
  physics: 'physics',
  chemistry: 'chemistry',
  math: 'maths',
  mathematics: 'maths',
  maths: 'maths',
  'computer science': 'cs',
  cs: 'cs',
  coding: 'cs',
  'artificial intelligence': 'ai',
  ai: 'ai',
  english: 'english',
  biology: 'chemistry',
  history: 'english',
  geography: 'english',
  economics: 'maths',
};

export function buildSubjectsFromNames(names: string[]): StudySubject[] {
  const seen = new Set<string>();
  const cleanNames = names
    .map((n) => n.trim())
    .filter((n) => {
      if (!n) return false;
      const key = n.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

  return cleanNames.map((name, idx) => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `subject-${idx + 1}`;
    const shortName = name.length > 14 ? name.split(/\s+/)[0].slice(0, 12) : name;
    const lower = name.toLowerCase();
    const iconKey: StudySubject['iconKey'] =
      SUBJECT_ICONS[lower] ??
      (lower.includes('phys')
        ? 'physics'
        : lower.includes('chem') || lower.includes('bio')
          ? 'chemistry'
          : lower.includes('math') || lower.includes('calc') || lower.includes('stat') || lower.includes('econ')
            ? 'maths'
            : lower.includes('comp') || lower.includes('code') || lower.includes('prog')
              ? 'cs'
              : lower.includes('ai') || lower.includes('data')
                ? 'ai'
                : 'english');

    const tone = SUBJECT_TONES[idx % SUBJECT_TONES.length];
    return {
      id: `sub-${slug}`,
      name,
      shortName,
      subtitle: 'Ready for your syllabus & tests',
      tone,
      barTone: tone === 'sage' ? 'success' : 'primary',
      iconKey,
      chapters: [],
      testPapers: [],
      revisionNotes: [],
    };
  });
}
