import { AppState } from '../types';

export const ASAA_MASCOT_IMG = '/src/assets/images/asaa_logo_1798345352274.jpg';
export const FARMER_BUDDY_IMG = '/src/assets/images/project_farmer_buddy_1798343659550.jpg';
export const ROBOTICS_IMG = '/src/assets/images/project_robotics_1798343660585.jpg';

export const STORAGE_KEY = 'asaa_companion_state_v2';

export const ALL_ACADEMIC_SUBJECTS = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'Computer Science',
  'Artificial Intelligence',
  'English',
];

export function getTodayDayIndex(): number {
  const jsDay = new Date().getDay(); // 0 = Sun, 1 = Mon...
  return jsDay === 0 ? 6 : jsDay - 1;
}

const TODAY_IDX = getTodayDayIndex();

export const INITIAL_STATE: AppState = {
  preferences: {
    name: 'Astha',
    selectedSubjects: [...ALL_ACADEMIC_SUBJECTS],
    schoolTimings: '07:30 – 14:15',
    wakeTime: '06:00',
    sleepTime: '22:30',
    examLabel: 'PT2 Exams',
    examDate: 'January (confirm via syllabus)',
    projectsSummary: 'Farmer Buddy, Robotics, QUANTARA · MEXT',
    preferredEnv: 'bed',
    planningMode: 'normal',
    energyLevel: 'medium',
    moodLabel: 'Calm',
    onboardingComplete: false,
  },
  tasks: [
    {
      id: 'task-physics',
      title: 'Physics revision',
      subject: 'Physics',
      category: 'Study',
      priority: 'high',
      done: true,
      objective: 'Solve 4 NCERT examples',
      durationMinutes: 25,
    },
    {
      id: 'task-chemistry',
      title: 'Chemistry practice',
      subject: 'Chemistry',
      category: 'Study',
      priority: 'high',
      done: false,
      objective: 'Balance 5 redox equations',
      durationMinutes: 25,
    },
    {
      id: 'task-robot-cad',
      title: 'Robot CAD',
      subject: 'Robotics',
      category: 'Project',
      priority: 'medium',
      done: false,
      objective: 'Review Onshape wheel mount clearance',
      durationMinutes: 25,
    },
  ],
  timeline: [
    {
      id: 'tl-morning',
      time: '07:30',
      dayOfWeek: TODAY_IDX,
      title: 'Morning prep',
      category: 'morning',
      priority: 'medium',
      durationMinutes: 30,
      done: true,
      urgent: true,
    },
    {
      id: 'tl-physics',
      time: '09:00',
      dayOfWeek: TODAY_IDX,
      title: 'Physics revision',
      category: 'science',
      priority: 'high',
      durationMinutes: 30,
      done: false,
      urgent: true,
      linkedTaskId: 'task-physics',
      offlineAlternative: 'Read Physics NCERT summary notes',
    },
    {
      id: 'tl-break',
      time: '09:30',
      dayOfWeek: TODAY_IDX,
      title: 'Short break',
      category: 'break',
      priority: 'low',
      durationMinutes: 15,
      done: false,
      urgent: true,
      offlineAlternative: 'Water & shoulder stretch',
    },
    {
      id: 'tl-chemistry',
      time: '10:00',
      dayOfWeek: TODAY_IDX,
      title: 'Chemistry practice',
      category: 'chemistry',
      priority: 'high',
      durationMinutes: 40,
      done: false,
      urgent: true,
      linkedTaskId: 'task-chemistry',
      offlineAlternative: 'Review redox formulas on paper',
    },
    {
      id: 'tl-lunch',
      time: '13:00',
      dayOfWeek: TODAY_IDX,
      title: 'Meal & rest',
      category: 'meal',
      priority: 'low',
      durationMinutes: 45,
      done: false,
      urgent: true,
      offlineAlternative: 'Meal & screen-free rest',
    },
    {
      id: 'tl-robotics',
      time: '16:00',
      dayOfWeek: TODAY_IDX,
      title: 'Robot CAD',
      category: 'robotics',
      priority: 'medium',
      durationMinutes: 45,
      done: false,
      urgent: false,
      linkedTaskId: 'task-robot-cad',
      offlineAlternative: 'Sketch chassis layout dimensions on paper',
    },
    {
      id: 'tl-walk',
      time: '18:30',
      dayOfWeek: TODAY_IDX,
      title: 'Evening walk',
      category: 'walk',
      priority: 'low',
      durationMinutes: 25,
      done: false,
      urgent: false,
      offlineAlternative: 'Gentle balcony stretch',
    },
    {
      id: 'tl-family',
      time: '20:00',
      dayOfWeek: TODAY_IDX,
      title: 'Dinner & family time',
      category: 'family',
      priority: 'low',
      durationMinutes: 45,
      done: false,
      urgent: true,
    },
    // Light sample across week days
    {
      id: 'tl-wk-1',
      time: '17:00',
      dayOfWeek: (TODAY_IDX + 1) % 7,
      title: 'Maths practice block',
      category: 'study',
      priority: 'high',
      durationMinutes: 45,
      done: false,
      urgent: true,
    },
    {
      id: 'tl-wk-2',
      time: '17:30',
      dayOfWeek: (TODAY_IDX + 2) % 7,
      title: 'Farmer Buddy wiring notes',
      category: 'robotics',
      priority: 'medium',
      durationMinutes: 40,
      done: false,
      urgent: false,
    },
  ],
  subjects: [
    {
      id: 'sub-physics',
      name: 'Physics',
      shortName: 'Physics',
      iconKey: 'physics',
      tone: 'academic',
      barTone: 'primary',
      chapters: [
        {
          id: 'phy-1',
          title: 'Add PT2 chapters or upload syllabus',
          status: 'not-started',
          objective: 'Upload your official PT2 syllabus to populate chapters',
          difficulty: 'medium',
          practiceCount: 0,
          mistakesCount: 0,
          revisionHistory: [],
        },
      ],
    },
    {
      id: 'sub-chemistry',
      name: 'Chemistry',
      shortName: 'Chemistry',
      iconKey: 'chemistry',
      tone: 'peach',
      barTone: 'primary',
      chapters: [
        {
          id: 'che-1',
          title: 'Add PT2 chapters or upload syllabus',
          status: 'not-started',
          objective: 'Upload your official PT2 syllabus to populate chapters',
          difficulty: 'medium',
          practiceCount: 0,
          mistakesCount: 0,
          revisionHistory: [],
        },
      ],
    },
    {
      id: 'sub-maths',
      name: 'Mathematics',
      shortName: 'Maths',
      iconKey: 'maths',
      tone: 'lavender',
      barTone: 'primary',
      chapters: [
        {
          id: 'mat-1',
          title: 'Add PT2 chapters or upload syllabus',
          status: 'not-started',
          objective: 'Upload your official PT2 syllabus to populate chapters',
          difficulty: 'medium',
          practiceCount: 0,
          mistakesCount: 0,
          revisionHistory: [],
        },
      ],
    },
    {
      id: 'sub-cs',
      name: 'Computer Science',
      shortName: 'Computer Science',
      iconKey: 'cs',
      tone: 'sage',
      barTone: 'success',
      chapters: [
        {
          id: 'cs-1',
          title: 'Add PT2 chapters or upload syllabus',
          status: 'not-started',
          objective: 'Upload your official PT2 syllabus to populate chapters',
          difficulty: 'medium',
          practiceCount: 0,
          mistakesCount: 0,
          revisionHistory: [],
        },
      ],
    },
    {
      id: 'sub-ai',
      name: 'Artificial Intelligence',
      shortName: 'AI',
      iconKey: 'ai',
      tone: 'cream',
      barTone: 'primary',
      chapters: [
        {
          id: 'ai-1',
          title: 'Add PT2 chapters or upload syllabus',
          status: 'not-started',
          objective: 'Upload your official PT2 syllabus to populate chapters',
          difficulty: 'medium',
          practiceCount: 0,
          mistakesCount: 0,
          revisionHistory: [],
        },
      ],
    },
    {
      id: 'sub-english',
      name: 'English',
      shortName: 'English',
      iconKey: 'english',
      tone: 'surface',
      barTone: 'primary',
      chapters: [
        {
          id: 'eng-1',
          title: 'Add PT2 chapters or upload syllabus',
          status: 'not-started',
          objective: 'Upload your official PT2 syllabus to populate chapters',
          difficulty: 'medium',
          practiceCount: 0,
          mistakesCount: 0,
          revisionHistory: [],
        },
      ],
    },
  ],
  syllabusFiles: [],
  projects: [
    {
      id: 'proj-farmer-buddy',
      name: 'Farmer Buddy',
      subtitle: 'Smart agriculture prototype',
      image: FARMER_BUDDY_IMG,
      barTone: 'success',
      buttonStyle: 'primary',
      cards: [
        { id: 'fb-esp32', title: 'ESP32 setup', area: 'ESP32', column: 'todo' },
        { id: 'fb-sensors', title: 'Sensors integration', area: 'Sensors', column: 'todo' },
        { id: 'fb-firmware', title: 'Firmware structure', area: 'Firmware', column: 'todo' },
        { id: 'fb-soil', title: 'Soil monitoring calibration', area: 'Soil monitoring', column: 'todo' },
        { id: 'fb-oled', title: 'OLED status display', area: 'OLED', column: 'todo' },
        { id: 'fb-bt', title: 'Bluetooth data link', area: 'Bluetooth', column: 'todo' },
        { id: 'fb-ai', title: 'AI assistant scope', area: 'AI assistant', column: 'todo' },
        { id: 'fb-app', title: 'Mobile app wireframes', area: 'Mobile app', column: 'todo' },
        { id: 'fb-pcb', title: 'PCB schematic & layout', area: 'PCB', column: 'todo' },
        { id: 'fb-cad', title: 'CAD enclosure draft', area: 'CAD enclosure', column: 'todo' },
        { id: 'fb-test', title: 'Field testing checklist', area: 'Testing', column: 'todo' },
        { id: 'fb-doc', title: 'Documentation log', area: 'Documentation', column: 'todo' },
      ],
      milestones: [
        { id: 'fb-m1', title: 'Bench sensor readings stable on ESP32', done: false },
        { id: 'fb-m2', title: 'OLED + Bluetooth working together', done: false },
        { id: 'fb-m3', title: 'Enclosure ready for outdoor test', done: false },
      ],
      technicalNotes: '',
      attachments: [],
      journal: [],
    },
    {
      id: 'proj-robotics',
      name: 'Robotics',
      subtitle: 'CAD & autonomous rover build',
      image: ROBOTICS_IMG,
      barTone: 'primary',
      buttonStyle: 'lavender',
      cards: [
        { id: 'rb-cad', title: 'Onshape CAD wheel mounts', area: 'Onshape CAD', column: 'todo' },
        { id: 'rb-chassis', title: 'Chassis layout', area: 'Chassis', column: 'todo' },
        { id: 'rb-esp', title: 'ESP32 controller wiring', area: 'ESP32 controller', column: 'todo' },
        { id: 'rb-us', title: 'Ultrasonic sensor mount', area: 'Ultrasonic sensor', column: 'todo' },
        { id: 'rb-mpu', title: 'MPU sensor placement', area: 'MPU sensor', column: 'todo' },
        { id: 'rb-pos', title: 'Component positioning', area: 'Component positioning', column: 'todo' },
        { id: 'rb-elec', title: 'Electronics & power rail', area: 'Electronics', column: 'todo' },
        { id: 'rb-mech', title: 'Mechanical assembly', area: 'Mechanical assembly', column: 'todo' },
        { id: 'rb-test', title: 'Drive & obstacle testing', area: 'Testing', column: 'todo' },
      ],
      milestones: [
        { id: 'rb-m1', title: 'Finalize Onshape chassis & mounts', done: false },
        { id: 'rb-m2', title: 'Test ESP32 with ultrasonic + MPU', done: false },
        { id: 'rb-m3', title: 'Complete mechanical test run', done: false },
      ],
      technicalNotes: '',
      attachments: [],
      journal: [],
    },
  ],
  quantara: {
    ideas: [
      { id: 'qi-1', title: 'Define first collective research problem', status: 'idea', owner: 'Team' },
    ],
    members: [
      { id: 'qm-1', name: 'Astha', role: 'Lead / Coordinator', responsibility: 'Research direction & prototype tracking' },
    ],
    meetings: [],
    documents: [],
  },
  scholarships: {
    opportunities: [
      {
        id: 'opp-mext',
        name: 'MEXT',
        category: 'scholarship',
        url: 'https://www.studyinjapan.go.jp/en/smap-stopj-applications-undergraduate.html',
        deadline: '',
        eligibilityNotes: 'Verify official embassy circular and eligibility criteria before applying.',
        essayDraftNotes: '',
        checklist: [
          { id: 'm-1', text: 'Check official embassy announcement', done: false },
          { id: 'm-2', text: 'Gather Class 10 & 11 transcripts', done: false },
        ],
      },
      {
        id: 'opp-coca',
        name: 'COCA',
        category: 'scholarship',
        url: '',
        deadline: '',
        eligibilityNotes: 'Add official eligibility notes and verified deadline.',
        essayDraftNotes: '',
        checklist: [
          { id: 'c-1', text: 'Verify program eligibility', done: false },
        ],
      },
      {
        id: 'opp-hackclub',
        name: 'Hack Club',
        category: 'hackclub',
        url: 'https://hackclub.com/',
        deadline: '',
        eligibilityNotes: 'Track active programs, YSWS, and maker club projects.',
        essayDraftNotes: '',
        checklist: [
          { id: 'hc-1', text: 'Document build progress for submissions', done: false },
        ],
      },
      {
        id: 'opp-crossroads',
        name: 'Crossroads',
        category: 'hackclub',
        url: '',
        deadline: '',
        eligibilityNotes: 'Add Crossroads requirements and verified timeline.',
        essayDraftNotes: '',
        checklist: [],
      },
      {
        id: 'opp-fabricate',
        name: 'Fabricate',
        category: 'funding',
        url: '',
        deadline: '',
        eligibilityNotes: 'Track hardware grant requirements and bill of materials.',
        essayDraftNotes: '',
        checklist: [],
      },
    ],
    records: [],
  },
  entertainment: {
    movies: [],
    anime: [],
    leisureNote: 'Keep rest guilt-free and scrolling intentional.',
    instagramMinutesToday: 0,
    instagramLimitMinutes: 30,
    breakReminderEnabled: true,
  },
  exploreTopics: [
    {
      id: 'exp-quantara',
      title: 'QUANTARA',
      summary: 'Research ideas, team roles & meeting notes',
      detail: 'Research ideas, team roles & meeting notes',
      tone: 'academic',
      iconKey: 'quantara',
      checklist: [],
      note: '',
    },
    {
      id: 'exp-scholarships',
      title: 'Scholarships',
      summary: 'MEXT, COCA, eligibility & certificates',
      detail: 'MEXT, COCA, eligibility & certificates',
      tone: 'lavender',
      iconKey: 'scholarships',
      checklist: [],
      note: '',
    },
    {
      id: 'exp-hackclub',
      title: 'Hack Club',
      summary: 'Crossroads, Fabricate & hardware grants',
      detail: 'Crossroads, Fabricate & hardware grants',
      tone: 'peach',
      iconKey: 'hackclub',
      checklist: [],
      note: '',
    },
    {
      id: 'exp-skills',
      title: 'Skills',
      summary: 'ESP32, Onshape CAD, Python & AI',
      detail: 'ESP32, Onshape CAD, Python & AI',
      tone: 'sage',
      iconKey: 'skills',
      checklist: [
        { id: 'sk-1', text: 'ESP32 sensor calibration practice', done: false },
        { id: 'sk-2', text: 'Onshape CAD mate & assembly practice', done: false },
        { id: 'sk-3', text: 'Python & AI fundamentals exercises', done: false },
      ],
      note: '',
    },
  ],
  brainDumps: [],
  focusHistory: [],
  socialInbox: {
    window1: '1:00 PM',
    window2: '7:00 PM',
    replyRemindersEnabled: true,
    reminders: [],
  },
};

export function loadLocalState(): AppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return INITIAL_STATE;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      preferences: { ...INITIAL_STATE.preferences, ...(parsed.preferences ?? {}) },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : INITIAL_STATE.tasks,
      timeline: Array.isArray(parsed.timeline) ? parsed.timeline : INITIAL_STATE.timeline,
      subjects: Array.isArray(parsed.subjects) ? parsed.subjects : INITIAL_STATE.subjects,
      syllabusFiles: Array.isArray(parsed.syllabusFiles)
        ? parsed.syllabusFiles
        : INITIAL_STATE.syllabusFiles,
      projects: Array.isArray(parsed.projects) ? parsed.projects : INITIAL_STATE.projects,
      quantara: parsed.quantara ?? INITIAL_STATE.quantara,
      scholarships: parsed.scholarships ?? INITIAL_STATE.scholarships,
      entertainment: parsed.entertainment ?? INITIAL_STATE.entertainment,
      exploreTopics: Array.isArray(parsed.exploreTopics)
        ? parsed.exploreTopics
        : INITIAL_STATE.exploreTopics,
      brainDumps: Array.isArray(parsed.brainDumps) ? parsed.brainDumps : INITIAL_STATE.brainDumps,
      focusHistory: Array.isArray(parsed.focusHistory)
        ? parsed.focusHistory
        : INITIAL_STATE.focusHistory,
      socialInbox: {
        ...INITIAL_STATE.socialInbox,
        ...(parsed.socialInbox ?? {}),
        reminders: Array.isArray(parsed.socialInbox?.reminders)
          ? parsed.socialInbox.reminders
          : [],
      },
    };
  } catch {
    return INITIAL_STATE;
  }
}

export function saveLocalState(state: AppState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota issues
  }
}
