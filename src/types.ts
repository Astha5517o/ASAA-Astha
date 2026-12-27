export type ScreenId =
  | 'onboarding'
  | 'home'
  | 'my-day'
  | 'focus'
  | 'study'
  | 'projects'
  | 'explore'
  | 'wellness'
  | 'social-inbox';

export type StudyEnvironment = 'desk' | 'bed' | 'noisy';
export type PlanningMode = 'normal' | 'low-energy' | 'busy-noisy';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type PriorityLevel = 'high' | 'medium' | 'low';

export interface UserPreferences {
  name: string;
  selectedSubjects: string[];
  schoolTimings: string;
  wakeTime: string;
  sleepTime: string;
  examLabel: string;
  examDate: string;
  projectsSummary: string;
  preferredEnv: StudyEnvironment;
  planningMode: PlanningMode;
  energyLevel: EnergyLevel;
  moodLabel: string;
  onboardingComplete: boolean;
}

export interface PriorityTask {
  id: string;
  title: string;
  subject?: string;
  category?: string;
  priority: PriorityLevel;
  done: boolean;
  objective?: string;
  durationMinutes: number;
  deadline?: string;
}

export type TimelineCategory =
  | 'morning'
  | 'science'
  | 'break'
  | 'chemistry'
  | 'robotics'
  | 'walk'
  | 'study'
  | 'meal'
  | 'family'
  | 'leisure'
  | 'custom';

export interface TimelineBlock {
  id: string;
  time: string;
  dayOfWeek: number; // 0 = Mon, 6 = Sun
  title: string;
  category: TimelineCategory;
  priority: PriorityLevel;
  durationMinutes: number;
  done: boolean;
  missed?: boolean;
  urgent?: boolean;
  movedToTomorrow?: boolean;
  deadline?: string;
  offlineAlternative?: string;
  linkedTaskId?: string;
}

export type ChapterStatus =
  | 'not-started'
  | 'learning'
  | 'practising'
  | 'needs-revision'
  | 'completed';

export interface StudyChapter {
  id: string;
  title: string;
  status: ChapterStatus;
  objective: string;
  difficulty: 'easy' | 'medium' | 'hard';
  weakTopics?: string;
  practiceCount: number;
  mistakesCount: number;
  lastRevisedAt?: string;
  testScoreNote?: string;
  khanAcademyUrl?: string;
  khanAcademyTitle?: string;
  revisionHistory: string[];
}

export type SubjectTone =
  | 'academic'
  | 'peach'
  | 'lavender'
  | 'sage'
  | 'cream'
  | 'surface';

export interface StudySubject {
  id: string;
  name: string;
  shortName: string;
  iconKey: 'physics' | 'chemistry' | 'maths' | 'cs' | 'ai' | 'english';
  tone: SubjectTone;
  barTone: 'primary' | 'success';
  examDate?: string;
  chapters: StudyChapter[];
}

export interface SyllabusFile {
  id: string;
  name: string;
  sizeLabel: string;
  mimeType: string;
  uploadedAt: string;
  verified: boolean;
  extractedSummary?: string;
}

export interface ExtractedSyllabusDraft {
  fileName: string;
  examLabel?: string;
  overallExamDate?: string;
  extractedTextSummary: string;
  subjects: {
    name: string;
    examDate?: string;
    chapters: string[];
  }[];
}

export type KanbanColumn = 'todo' | 'doing' | 'done';

export interface ProjectCardItem {
  id: string;
  title: string;
  area?: string;
  column: KanbanColumn;
  notes?: string;
}

export interface ProjectMilestone {
  id: string;
  title: string;
  done: boolean;
  targetDate?: string;
}

export interface ProjectAttachment {
  id: string;
  name: string;
  sizeLabel: string;
  addedAt: string;
}

export interface ProjectJournalEntry {
  id: string;
  text: string;
  date: string;
}

export interface ProjectItem {
  id: string;
  name: string;
  subtitle?: string;
  image?: string;
  barTone: 'success' | 'primary';
  buttonStyle: 'primary' | 'lavender';
  cards: ProjectCardItem[];
  milestones: ProjectMilestone[];
  technicalNotes: string;
  attachments: ProjectAttachment[];
  journal: ProjectJournalEntry[];
}

export interface QuantaraIdea {
  id: string;
  title: string;
  status: 'idea' | 'draft' | 'active';
  owner?: string;
}

export interface QuantaraMember {
  id: string;
  name: string;
  role: string;
  responsibility: string;
}

export interface QuantaraMeeting {
  id: string;
  title: string;
  date: string;
  notes: string;
}

export interface QuantaraDocument {
  id: string;
  title: string;
  url: string;
  category: 'research' | 'proposal';
  deadline?: string;
}

export interface QuantaraWorkspace {
  ideas: QuantaraIdea[];
  members: QuantaraMember[];
  meetings: QuantaraMeeting[];
  documents: QuantaraDocument[];
}

export interface ScholarshipItem {
  id: string;
  name: string;
  category: 'scholarship' | 'hackclub' | 'funding';
  url?: string;
  deadline?: string;
  eligibilityNotes: string;
  essayDraftNotes: string;
  checklist: { id: string; text: string; done: boolean }[];
}

export interface AchievementRecord {
  id: string;
  title: string;
  type: 'certificate' | 'achievement' | 'project';
  date: string;
  fileName?: string;
}

export interface ScholarshipWorkspace {
  opportunities: ScholarshipItem[];
  records: AchievementRecord[];
}

export interface AnimeEntry {
  id: string;
  title: string;
  currentEp: number;
  totalEp?: number;
}

export interface MovieEntry {
  id: string;
  title: string;
  plannedFor: string;
  watched: boolean;
}

export interface EntertainmentWorkspace {
  movies: MovieEntry[];
  anime: AnimeEntry[];
  leisureNote: string;
  instagramMinutesToday: number;
  instagramLimitMinutes: number;
  breakReminderEnabled: boolean;
}

export interface ExploreChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface ExploreTopic {
  id: string;
  title: string;
  summary: string;
  detail: string;
  tone: 'academic' | 'lavender' | 'peach' | 'sage';
  iconKey: 'quantara' | 'scholarships' | 'hackclub' | 'skills';
  checklist: ExploreChecklistItem[];
  note: string;
}

export interface FocusConfig {
  subject: string;
  title: string;
  objective: string;
  durationMinutes: number;
  breakMinutes: number;
  linkedTaskId?: string;
  linkedChapter?: {
    subjectId: string;
    chapterId: string;
  };
  returnTo: ScreenId;
}

export interface BrainDumpEntry {
  id: string;
  text: string;
  urgentItems: string[];
  laterItems: string[];
  suggestedStep: string;
  createdAt: string;
}

export interface FocusSessionRecord {
  id: string;
  subject: string;
  title: string;
  minutes: number;
  finishedNote: string;
  completedAt: string;
}

export interface SocialReplyReminder {
  id: string;
  username: string;
  note: string;
  windowLabel: string;
  done: boolean;
  createdAt: string;
}

export interface SocialInboxState {
  window1: string;
  window2: string;
  replyRemindersEnabled: boolean;
  reminders: SocialReplyReminder[];
}

export interface InstagramProfile {
  id: string;
  username: string;
  profilePictureUrl?: string;
  accountType?: string;
}

export interface InstagramStatus {
  configured: boolean;
  connected: boolean;
  eligible: boolean;
  reason: string | null;
  profile: InstagramProfile | null;
}

export interface InstagramMessage {
  id: string;
  text: string;
  fromMe: boolean;
  createdAt: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'file';
  mediaName?: string;
  deliveryStatus?: 'sent' | 'seen' | 'unread';
}

export interface InstagramConversation {
  id: string;
  recipientId: string;
  username: string;
  profilePictureUrl?: string;
  unreadCount: number;
  updatedAt: string;
  latestPreview: string;
  messages: InstagramMessage[];
}

export interface AppState {
  preferences: UserPreferences;
  tasks: PriorityTask[];
  timeline: TimelineBlock[];
  subjects: StudySubject[];
  syllabusFiles: SyllabusFile[];
  projects: ProjectItem[];
  quantara: QuantaraWorkspace;
  scholarships: ScholarshipWorkspace;
  entertainment: EntertainmentWorkspace;
  exploreTopics: ExploreTopic[];
  brainDumps: BrainDumpEntry[];
  focusHistory: FocusSessionRecord[];
  socialInbox: SocialInboxState;
}
