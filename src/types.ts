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

export type DayType = 'school' | 'holiday' | 'exam' | 'weekend';
export type ConfidenceLevel = 'low' | 'medium' | 'high';

export interface UserPreferences {
  name: string;
  currentClass?: string;
  schoolName?: string;
  class10Percentage?: string;
  targetPercentage?: string;
  academicGoals?: string;
  selectedSubjects: string[];
  schoolTimings: string;
  schoolStart?: string;
  schoolEnd?: string;
  availableStudyHours?: number;
  wakeTime: string;
  sleepTime: string;
  examLabel: string;
  examDate: string;
  projectsSummary: string;
  interests?: string[];
  subjectDurations?: Record<string, number>;
  subjectConfidence?: Record<string, ConfidenceLevel>;
  breakDurationMinutes?: number;
  preferredBreakActivities?: string;
  entertainmentActivities?: string;
  dayType?: DayType;
  preferredEnv: StudyEnvironment;
  planningMode: PlanningMode;
  energyLevel: EnergyLevel;
  moodLabel: string;
  onboardingComplete: boolean;
  lastMorningCheckIn?: {
    date: string;
    homework: string;
    energyScore: number;
    generatedAt: string;
  };
  longTermMemories?: MemoryEntry[];
  workspaceMode?: 'owner' | 'general';
  focusGoals?: string[];
  scholarshipTargets?: string;
  hasFixedSchoolHours?: boolean;
}

export type MemoryCategory =
  | 'routine'
  | 'weak-topic'
  | 'exam-tip'
  | 'sleep-energy'
  | 'goal'
  | 'note';

export interface MemoryEntry {
  id: string;
  category: MemoryCategory;
  text: string;
  createdAt: string; // YYYY-MM-DD
}

export interface PriorityTask {
  id: string;
  title: string;
  subject?: string;
  category?: string;
  priority: PriorityLevel;
  priorityReason?: string;
  whyItMatters?: string;
  expectedOutcome?: string;
  evidenceToSave?: string;
  done: boolean;
  objective?: string;
  durationMinutes: number;
  workingDate?: string; // YYYY-MM-DD (suggested working date in Asia/Kolkata)
  deadline?: string; // Explicit actual deadline (never invented)
  isDeadlineExplicit?: boolean;
  dependsOnTaskId?: string;
  linkedSubjectId?: string;
  linkedChapterId?: string;
  suggestedTime?: string;
  splitGroupId?: string;
  partIndex?: number;
  totalParts?: number;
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
  unit?: string;
  subtopics?: string[];
  isPractical?: boolean;
  uncertain?: boolean;
  uncertainNote?: string;
  status: ChapterStatus;
  objective: string;
  difficulty: 'easy' | 'medium' | 'hard';
  weakTopics?: string;
  practiceCount: number;
  mistakesCount: number;
  lastRevisedAt?: string;
  testScoreNote?: string;
  activeRecallDone?: boolean;
  errorNotes?: string;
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

export type TestPaperType =
  | 'test'
  | 'pt1'
  | 'pt2'
  | 'half-yearly'
  | 'final'
  | 'previous-year'
  | 'extra-class'
  | 'other';

export interface TestQuestionGrade {
  label: string;
  awarded: number;
  max: number;
  status: 'correct' | 'partial' | 'incorrect';
  feedback: string;
  correction: string;
}

export interface TestAttemptRecord {
  id: string;
  date: string;
  awardedMarks: number;
  maxMarks: number;
  percentage: number;
  summaryFeedback: string;
  strengths: string[];
  mistakes: string[];
  questionBreakdown: TestQuestionGrade[];
  photoCount: number;
  timeSpentSeconds?: number;
}

export type TestDocRole = 'question-paper' | 'answer-key' | 'notes';

export interface TestPaperRecord {
  id: string;
  subjectId: string;
  title: string;
  fileName: string;
  mimeType: string;
  sizeLabel: string;
  pageCount?: number;
  chapterTag?: string;
  paperType: TestPaperType;
  docRole?: TestDocRole;
  maxMarks?: number;
  notes?: string;
  uploadedAt: string;
  lastPracticedAt?: string;
  cloudSynced?: boolean;
  cloudChunkCount?: number;
  attempts: TestAttemptRecord[];
}

export type RevisionSheetMode = 'both' | 'formulas' | 'notes';

export interface FormulaEntry {
  name: string;
  formula: string;
  variables: string;
  whenToUse: string;
  chapter?: string;
}

export interface RevisionConceptSection {
  heading: string;
  chapter?: string;
  bullets: string[];
  examTip?: string;
}

export interface RevisionMistakeItem {
  trap: string;
  fix: string;
}

export interface RevisionSelfCheckItem {
  question: string;
  answer: string;
}

export interface RevisionSheetRecord {
  id: string;
  subjectId: string;
  subjectName: string;
  mode: RevisionSheetMode;
  title: string;
  summary: string;
  chaptersCovered: string[];
  sourcesUsed: string[];
  formulas: FormulaEntry[];
  keyConcepts: RevisionConceptSection[];
  commonMistakes: RevisionMistakeItem[];
  quickSelfCheck: RevisionSelfCheckItem[];
  createdAt: string;
}

export interface StudySubject {
  id: string;
  name: string;
  shortName: string;
  iconKey: 'physics' | 'chemistry' | 'maths' | 'cs' | 'ai' | 'english';
  tone: SubjectTone;
  barTone: 'primary' | 'success';
  examDate?: string;
  chapters: StudyChapter[];
  testPapers?: TestPaperRecord[];
  revisionNotes?: RevisionSheetRecord[];
}

export interface SyllabusFile {
  id: string;
  name: string;
  sizeLabel: string;
  mimeType: string;
  uploadedAt: string;
  verified: boolean;
  extractedSummary?: string;
  rawTextPreview?: string;
  chapterCount?: number;
}

export interface ExtractedChapterDraft {
  id: string;
  subjectName: string;
  title: string;
  unit?: string;
  subtopics?: string[];
  isPractical?: boolean;
  uncertain?: boolean;
  uncertainNote?: string;
  examDate?: string;
  include: boolean;
}

export interface ExtractedSyllabusDraft {
  fileName: string;
  examLabel?: string;
  overallExamDate?: string;
  extractedTextSummary: string;
  rawTextPreview?: string;
  deadlines?: { label: string; date: string }[];
  uncertainSections?: string[];
  subjects: {
    name: string;
    examDate?: string;
    chapters: string[];
    items?: ExtractedChapterDraft[];
  }[];
  items?: ExtractedChapterDraft[];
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
  objective?: string;
  currentStage?: string;
  componentsAndTools?: string;
  technicalDecisions?: string;
  references?: string;
  nextAction?: string;
  projectTier?: 'flagship' | 'core' | 'secondary';
  accuracyLimitations?: string;
  githubUrl?: string;
  demoVideoUrl?: string;
  exhibitionStatus?: string;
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

export type ReadinessCategory =
  | 'academic-excellence'
  | 'scientific-achievements'
  | 'innovation-projects'
  | 'leadership-community'
  | 'research-curiosity'
  | 'communication-interview'
  | 'language-exam'
  | 'application-docs';

export type VerificationTier =
  | 'self-reported'
  | 'document-uploaded'
  | 'officially-verified';

export interface ScholarshipItem {
  id: string;
  name: string;
  country?: string;
  category: 'scholarship' | 'hackclub' | 'funding';
  fundingType?: 'fully-funded' | 'partial-waiver' | 'needs-verification';
  verificationStatus?: 'verified' | 'needs-verification' | 'outdated';
  lastVerifiedDate?: string;
  url?: string;
  openingWindow?: string;
  deadline?: string;
  eligibleDegrees?: string;
  academicRequirements?: string;
  requiredExams?: string;
  languageRequirements?: string;
  tuitionCoverage?: string;
  monthlyStipend?: string;
  accommodation?: string;
  travel?: string;
  insurance?: string;
  requiredDocuments?: string[];
  interviewRequired?: boolean;
  interviewNotes?: string;
  eligibilityNotes: string;
  essayDraftNotes: string;
  checklist: { id: string; text: string; done: boolean }[];
}

export type CertificateCategory =
  | 'academic'
  | 'extracurricular'
  | 'competition'
  | 'leadership'
  | 'research'
  | 'language'
  | 'other';

export type AcademicGradeLevel = '9th' | '10th' | '11th' | '12th' | 'other';

export interface AchievementRecord {
  id: string;
  title: string;
  type: 'certificate' | 'achievement' | 'project';
  date: string;
  fileName?: string;
  fileId?: string;
  mimeType?: string;
  sizeLabel?: string;
  cloudSynced?: boolean;
  organizer?: string;
  contribution?: string;
  evidenceUrl?: string;
  evidenceKind?:
    | 'certificate'
    | 'photo'
    | 'video'
    | 'github'
    | 'journal'
    | 'result'
    | 'teacher-verified';
  verificationStatus?: VerificationTier;
  readinessCategory?: ReadinessCategory;
  needsVerificationNote?: string;
  honestLabel?: 'winner' | 'selection' | 'participation' | 'certificate' | 'hours' | 'project';
  certCategory?: CertificateCategory;
  academicGrade?: AcademicGradeLevel;
  skillsExtracted?: string[];
  summary?: string;
}

export interface ProfileSkill {
  id: string;
  name: string;
  category: 'technical' | 'science' | 'creative' | 'leadership' | 'language';
  level: 'learning' | 'solid' | 'strong';
  proof?: string;
}

export interface DriveFolderLink {
  id: string;
  name: string;
  url: string;
  category: 'certificates' | 'projects' | 'study' | 'scholarships' | 'other';
  addedAt: string;
}

export interface StudioDrafts {
  cvNotes: string;
  personalStatement: string;
  sopDraft: string;
  portfolioSummary: string;
  recommendationNotes: string;
  interviewNotes: string;
  examPrepNotes: string;
}

export interface WeeklyReviewRecord {
  id: string;
  date: string;
  answers: {
    academicImprovements: string;
    weakChapters: string;
    projectMilestone: string;
    newEvidence: string;
    verifiedScholarships: string;
    remainingAppPrep: string;
    lowOutcomeTimeSinks: string;
    nextWeekTopFive: string;
  };
}

export interface ScholarDocItem {
  id: string;
  label: string;
  category:
    | 'academic'
    | 'identity'
    | 'language'
    | 'essays'
    | 'extracurricular'
    | 'recommendation'
    | 'financial'
    | 'medical';
  requiredFor: string;
  status: 'missing' | 'in-progress' | 'ready';
  notes?: string;
  sourceUrl?: string;
}

export interface ScholarshipWorkspace {
  opportunities: ScholarshipItem[];
  records: AchievementRecord[];
  skills?: ProfileSkill[];
  driveFolders?: DriveFolderLink[];
  studioDrafts?: StudioDrafts;
  weeklyReviews?: WeeklyReviewRecord[];
  scholarDocs?: ScholarDocItem[];
  targetScholarships?: string[];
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
