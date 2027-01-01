import { AppState } from '../types';
import {
  buildSubjectsFromNames,
  getStorageKeyForUser,
  isOwnerEmail,
  LEGACY_STORAGE_KEY,
} from '../services/accountPolicy';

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
    currentClass: 'Class 11 CBSE',
    schoolName: 'KV CRPF Saraikhas, Jalandhar',
    class10Percentage: '91.4%',
    targetPercentage: '95%+',
    academicGoals: '95%+ in Class 11 & 12 CBSE; fully funded CS bachelor’s scholarship abroad (2028, zero gap year)',
    selectedSubjects: [...ALL_ACADEMIC_SUBJECTS],
    schoolTimings: '07:15 – 14:30',
    schoolStart: '07:15',
    schoolEnd: '14:30',
    availableStudyHours: 4,
    wakeTime: '06:00',
    sleepTime: '22:30',
    examLabel: 'PT2 Exams',
    examDate: '',
    projectsSummary: 'Farmer Buddy (Flagship), Robotics & CAD, QUANTARA, ASAA',
    interests: ['AI', 'Coding', 'CAD', 'Research', 'Innovation', 'Scholarships'],
    subjectDurations: {
      Physics: 50,
      Chemistry: 50,
      Mathematics: 50,
      'Computer Science': 45,
      'Artificial Intelligence': 45,
      English: 40,
      'Farmer Buddy': 75,
      Robotics: 75,
      QUANTARA: 60,
    },
    subjectConfidence: {
      Physics: 'medium',
      Chemistry: 'medium',
      Mathematics: 'medium',
      'Computer Science': 'high',
      'Artificial Intelligence': 'high',
      English: 'high',
    },
    breakDurationMinutes: 10,
    preferredBreakActivities: 'Water, shoulder stretch, short walk',
    entertainmentActivities: 'Anime, movies, music',
    dayType: 'school',
    preferredEnv: 'desk',
    planningMode: 'normal',
    energyLevel: 'medium',
    moodLabel: 'Calm',
    onboardingComplete: false,
    workspaceMode: 'owner',
    hasFixedSchoolHours: true,
    focusGoals: ['exams', 'projects', 'scholarships'],
    scholarshipTargets: 'MEXT Japan, GKS Korea, University of Aizu, Singapore/Taiwan/China (2028)',
  },
  tasks: [
    {
      id: 'task-physics',
      title: 'Physics revision',
      subject: 'Physics',
      category: 'Study',
      priority: 'high',
      done: false,
      objective: 'Work through key concepts & NCERT examples',
      durationMinutes: 50,
    },
    {
      id: 'task-chemistry',
      title: 'Chemistry practice',
      subject: 'Chemistry',
      category: 'Study',
      priority: 'medium',
      done: false,
      objective: 'Review equations and notes',
      durationMinutes: 50,
    },
    {
      id: 'task-robot-cad',
      title: 'Robot CAD',
      subject: 'Robotics',
      category: 'Project',
      priority: 'medium',
      done: false,
      objective: 'Continue next Onshape CAD operation',
      durationMinutes: 75,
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
      durationMinutes: 50,
      done: false,
      urgent: true,
      linkedTaskId: 'task-physics',
      offlineAlternative: 'Read Physics NCERT summary notes',
    },
    {
      id: 'tl-break',
      time: '09:50',
      dayOfWeek: TODAY_IDX,
      title: 'Short break',
      category: 'break',
      priority: 'low',
      durationMinutes: 10,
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
      durationMinutes: 50,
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
      durationMinutes: 75,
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
      subtitle: 'Flagship · ESP32 soil monitoring & advisory',
      image: FARMER_BUDDY_IMG,
      barTone: 'success',
      buttonStyle: 'primary',
      projectTier: 'flagship',
      cards: [
        { id: 'fb-esp32', title: 'ESP32 hardware & power setup', area: 'Hardware', column: 'todo' },
        { id: 'fb-sensors', title: 'Soil moisture, pH & temp sensing', area: 'Sensors', column: 'todo' },
        { id: 'fb-pcb', title: 'Circuit & PCB improvements', area: 'Circuit / PCB', column: 'todo' },
        { id: 'fb-cad', title: 'CAD enclosure draft', area: 'CAD enclosure', column: 'todo' },
        { id: 'fb-app', title: 'Farmer-focused mobile app UI', area: 'Software', column: 'todo' },
        { id: 'fb-multi', title: 'Multilingual support', area: 'Software', column: 'todo' },
        { id: 'fb-ai', title: 'AI irrigation & plant guidance', area: 'AI advisory', column: 'todo' },
        { id: 'fb-test', title: 'Actual field readings & test log', area: 'Testing', column: 'todo' },
        { id: 'fb-limits', title: 'Document accuracy limitations', area: 'Validation', column: 'todo' },
        { id: 'fb-doc', title: 'Technical documentation', area: 'Documentation', column: 'todo' },
        { id: 'fb-gh', title: 'GitHub repo updates & README', area: 'GitHub', column: 'todo' },
        { id: 'fb-video', title: 'Record demo video', area: 'Demo video', column: 'todo' },
        { id: 'fb-exhib', title: 'Verify exhibition recognition records', area: 'Recognition', column: 'todo' },
      ],
      milestones: [
        { id: 'fb-m1', title: 'Log real moisture, pH & temp bench readings', done: false },
        { id: 'fb-m2', title: 'Verify irrigation guidance & note limitations', done: false },
        { id: 'fb-m3', title: 'Publish GitHub docs + short demo video', done: false },
      ],
      technicalNotes: '',
      objective: 'ESP32 soil monitoring (moisture, pH, temp) with AI-assisted multilingual farmer advisory app',
      currentStage: 'Hardware & prototype tracking',
      componentsAndTools: 'ESP32, soil moisture, pH & temperature sensors, PCB, CAD enclosure, mobile app',
      technicalDecisions: '',
      references: '',
      nextAction: 'Record baseline sensor readings and note calibration limitations',
      accuracyLimitations: 'Add real test variance and sensor limits before claiming scientific validation.',
      githubUrl: '',
      demoVideoUrl: '',
      exhibitionStatus: 'Regional RSBVP winner; selected for national-level RSBVP (attach evidence).',
      attachments: [],
      journal: [],
    },
    {
      id: 'proj-robotics',
      name: 'Robotics & CAD',
      subtitle: 'Ocean Labs ESP32 DevKit V1 · HC-SR04 & MPU',
      image: ROBOTICS_IMG,
      barTone: 'primary',
      buttonStyle: 'lavender',
      projectTier: 'core',
      cards: [
        { id: 'rb-cad', title: 'Mechanical design & CAD mounts', area: 'CAD', column: 'todo' },
        { id: 'rb-chassis', title: 'Chassis layout', area: 'Mechanical', column: 'todo' },
        { id: 'rb-esp', title: 'Ocean Labs ESP32 DevKit V1 setup', area: 'ESP32', column: 'todo' },
        { id: 'rb-us', title: 'HC-SR04 ultrasonic integration', area: 'HC-SR04', column: 'todo' },
        { id: 'rb-mpu', title: 'MPU sensor integration', area: 'MPU sensor', column: 'todo' },
        { id: 'rb-test', title: 'Component testing & logs', area: 'Testing', column: 'todo' },
        { id: 'rb-doc', title: 'Wiring & CAD documentation', area: 'Documentation', column: 'todo' },
      ],
      milestones: [
        { id: 'rb-m1', title: 'Finalize Onshape chassis & mounts', done: false },
        { id: 'rb-m2', title: 'Verify HC-SR04 & MPU readings on ESP32 DevKit V1', done: false },
        { id: 'rb-m3', title: 'Document test run results', done: false },
      ],
      technicalNotes: '',
      objective: 'Robot development using Ocean Labs ESP32 DevKit V1, HC-SR04 & MPU sensors, and CAD',
      currentStage: '',
      componentsAndTools: 'Ocean Labs ESP32 DevKit V1, HC-SR04 ultrasonic sensor, MPU sensor, Onshape CAD',
      technicalDecisions: '',
      references: '',
      nextAction: '',
      attachments: [],
      journal: [],
    },
    {
      id: 'proj-quantara',
      name: 'QUANTARA',
      subtitle: 'Scientific research & innovation initiative',
      barTone: 'primary',
      buttonStyle: 'lavender',
      projectTier: 'core',
      objective: 'Meaningful scientific research activities, contributors, milestones, and documented outputs',
      currentStage: '',
      componentsAndTools: 'Research notes, experiment logs, contributor records, outputs',
      technicalDecisions: '',
      references: '',
      nextAction: '',
      cards: [
        { id: 'qt-topic', title: 'Define concrete research question', area: 'Research', column: 'todo' },
        { id: 'qt-contrib', title: 'Log real contributors & roles', area: 'Contributors', column: 'todo' },
        { id: 'qt-output', title: 'Publish first documented output', area: 'Output', column: 'todo' },
      ],
      milestones: [
        { id: 'qt-m1', title: 'Document first research activity & output', done: false },
      ],
      technicalNotes: '',
      attachments: [],
      journal: [],
    },
    {
      id: 'proj-asaa',
      name: 'ASAA',
      subtitle: 'Secondary · Personal academic & scholarship OS',
      barTone: 'primary',
      buttonStyle: 'lavender',
      projectTier: 'secondary',
      objective: 'Track features built, real testing, user feedback, and focused improvements without crowding academics',
      currentStage: 'Active personal tool',
      componentsAndTools: 'React, TypeScript, Vite, Express, Firebase Firestore',
      technicalDecisions: '',
      references: '',
      nextAction: 'Log one real usability improvement after weekly review',
      cards: [
        { id: 'asaa-feat', title: 'Document core features built', area: 'Features', column: 'todo' },
        { id: 'asaa-test', title: 'Run weekly usability check', area: 'Testing', column: 'todo' },
        { id: 'asaa-fb', title: 'Collect real feedback notes', area: 'Feedback', column: 'todo' },
      ],
      milestones: [
        { id: 'asaa-m1', title: 'Complete 4 weeks of real daily planning', done: false },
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
        name: 'MEXT Undergraduate (Japan)',
        country: 'Japan',
        category: 'scholarship',
        fundingType: 'fully-funded',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: 'https://www.studyinjapan.go.jp/en/smap-stopj-applications-undergraduate.html',
        openingWindow: 'Typically spring (check Embassy of Japan in India)',
        deadline: '',
        eligibleDegrees: 'Undergraduate (verify Natural Sciences / CS track & Japanese prep year)',
        academicRequirements: 'Verify Class 10–12 minimum marks and age rules on official circular.',
        requiredExams: 'MEXT written exams (verify subjects: Maths, English, Physics/Chemistry, Japanese)',
        languageRequirements: 'Verify Japanese / English medium options',
        tuitionCoverage: 'Verify on official Study in Japan circular',
        monthlyStipend: 'Verify current allowance on official circular',
        accommodation: 'Verify university/embassy guidance',
        travel: 'Verify airfare terms on official circular',
        insurance: 'Verify health insurance terms',
        requiredDocuments: ['Class 10 & 11 transcripts', 'Recommendation letter', 'Medical certificate', 'Research/study plan'],
        interviewRequired: true,
        interviewNotes: 'Embassy interview typically follows written exam screening.',
        eligibilityNotes: 'Verify official Embassy of Japan in India circular before relying on dates or funding.',
        essayDraftNotes: '',
        checklist: [
          { id: 'm-1', text: 'Check official Embassy of Japan in India announcement', done: false },
          { id: 'm-2', text: 'Gather Class 10 & 11 transcripts', done: false },
          { id: 'm-3', text: 'Verify MEXT past paper syllabus', done: false },
        ],
      },
      {
        id: 'opp-gks',
        name: 'GKS Undergraduate (South Korea)',
        country: 'South Korea',
        category: 'scholarship',
        fundingType: 'fully-funded',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: 'https://www.studyinkorea.go.kr/',
        openingWindow: 'Typically autumn (verify NIIED guideline)',
        deadline: '',
        eligibleDegrees: 'Undergraduate (verify CS/Engineering universities under Embassy & University tracks)',
        academicRequirements: 'Verify minimum GPA/percentage and Indian CBSE eligibility in latest NIIED PDF.',
        requiredExams: 'Verify track requirements (interviews/portfolios)',
        languageRequirements: 'Verify TOPIK / Korean language prep year and English proof',
        tuitionCoverage: 'Verify on latest Study in Korea guideline',
        monthlyStipend: 'Verify current monthly stipend on NIIED PDF',
        accommodation: 'Verify dormitory coverage',
        travel: 'Verify round-trip airfare terms',
        insurance: 'Verify medical insurance allowance',
        requiredDocuments: ['Apostilled transcripts', 'Personal Statement & Study Plan', 'Recommendation letters', 'Passport copy'],
        interviewRequired: true,
        interviewNotes: 'Embassy and/or university interviews depending on track.',
        eligibilityNotes: 'Do not assume dates or quotas; confirm on Study in Korea official PDF.',
        essayDraftNotes: '',
        checklist: [
          { id: 'gks-1', text: 'Verify latest NIIED GKS-U guideline & Indian embassy track', done: false },
          { id: 'gks-2', text: 'List CS/Engineering target universities', done: false },
        ],
      },
      {
        id: 'opp-cgs',
        name: 'Chinese Government Scholarship (CGS)',
        country: 'China',
        category: 'scholarship',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: 'https://www.campuschina.org/',
        openingWindow: 'Check Campus China & university portals',
        deadline: '',
        eligibleDegrees: 'Undergraduate (verify Type A Embassy / Type B University & English-taught CS programs)',
        academicRequirements: 'Verify CBSE equivalence & age limit on Campus China.',
        requiredExams: 'Verify CSCA/entrance tests if required by target university',
        languageRequirements: 'Verify HSK or English proficiency requirement',
        tuitionCoverage: 'Verify full vs partial waiver per program',
        monthlyStipend: 'Verify official CSC stipend table',
        accommodation: 'Verify dorm vs housing subsidy',
        travel: 'Verify whether airfare is included (often NOT included — check!)',
        insurance: 'Verify comprehensive medical insurance',
        requiredDocuments: ['Transcripts', 'Study plan', 'Two recommendations', 'Physical exam form', 'Non-criminal record'],
        interviewRequired: true,
        interviewNotes: 'Many universities hold online interviews.',
        eligibilityNotes: 'Carefully distinguish full CSC awards from partial tuition waivers.',
        essayDraftNotes: '',
        checklist: [
          { id: 'cgs-1', text: 'Verify English-taught CS bachelor routes on Campus China', done: false },
        ],
      },
      {
        id: 'opp-taiwan',
        name: 'Taiwan MOE & University Scholarships',
        country: 'Taiwan',
        category: 'scholarship',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: 'https://taiwanscholarship.moe.gov.tw/',
        openingWindow: 'Check TECC India & university portals',
        deadline: '',
        eligibleDegrees: 'Undergraduate CS / Electrical / Engineering routes',
        academicRequirements: 'Verify CBSE marks & eligibility on TECC India site.',
        requiredExams: 'Verify university-specific requirements',
        languageRequirements: 'Verify English/TOCFL requirement by degree track',
        tuitionCoverage: 'Verify MOE cap vs university full tuition waiver',
        monthlyStipend: 'Verify current NTD monthly stipend',
        accommodation: 'Verify dorm coverage (often separate from MOE stipend)',
        travel: 'Verify airfare (often self-funded — check!)',
        insurance: 'Verify student health insurance terms',
        requiredDocuments: ['Transcripts', 'Study plan', 'Recommendations', 'Passport'],
        interviewRequired: false,
        interviewNotes: 'Verify whether selected university requires interview.',
        eligibilityNotes: 'Confirm whether MOE + university aid covers total cost of living.',
        essayDraftNotes: '',
        checklist: [
          { id: 'tw-1', text: 'Check TECC India Taiwan Scholarship notice', done: false },
          { id: 'tw-2', text: 'Compare full vs partial funding gap', done: false },
        ],
      },
      {
        id: 'opp-vietnam',
        name: 'Vietnam & Other Fully Funded Routes',
        country: 'Vietnam / Global',
        category: 'scholarship',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: '',
        openingWindow: 'Research verified official government & university calls',
        deadline: '',
        eligibleDegrees: 'Undergraduate CS / AI / Engineering (English-taught)',
        academicRequirements: 'Add verified academic eligibility once checked.',
        requiredExams: 'Add SAT / IELTS / university tests if required',
        languageRequirements: 'Verify English proficiency requirement',
        tuitionCoverage: 'Verify full vs partial waiver',
        monthlyStipend: 'Verify stipend & living costs',
        accommodation: 'Verify dorm coverage',
        travel: 'Verify flight coverage',
        insurance: 'Verify medical insurance',
        requiredDocuments: ['Transcripts', 'CV', 'Personal statement', 'Recommendations'],
        interviewRequired: false,
        interviewNotes: '',
        eligibilityNotes: 'Also track Singapore (NTU/NUS/SMU) & other verified full-ride undergraduate scholarships here.',
        essayDraftNotes: '',
        checklist: [
          { id: 'vn-1', text: 'Shortlist verified fully funded undergraduate CS programs', done: false },
        ],
      },
      {
        id: 'opp-coca',
        name: 'COCA',
        country: 'Global',
        category: 'scholarship',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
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
        country: 'Global',
        category: 'hackclub',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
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
        country: 'Global',
        category: 'hackclub',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: '',
        deadline: '',
        eligibilityNotes: 'Add Crossroads requirements and verified timeline.',
        essayDraftNotes: '',
        checklist: [],
      },
      {
        id: 'opp-fabricate',
        name: 'Fabricate',
        country: 'Global',
        category: 'funding',
        fundingType: 'needs-verification',
        verificationStatus: 'needs-verification',
        lastVerifiedDate: 'Needs official check',
        url: '',
        deadline: '',
        eligibilityNotes: 'Track hardware grant requirements and bill of materials.',
        essayDraftNotes: '',
        checklist: [],
      },
    ],
    records: [
      {
        id: 'rec-rsbvp-regional',
        title: 'Regional RSBVP Science Exhibition — Winner',
        type: 'achievement',
        date: 'Needs exact date',
        organizer: 'RSBVP (Regional)',
        contribution: 'Document exact project submitted, role, and official result.',
        verificationStatus: 'self-reported',
        readinessCategory: 'scientific-achievements',
        honestLabel: 'winner',
        needsVerificationNote: 'Attach official winner certificate or result circular.',
      },
      {
        id: 'rec-rsbvp-national',
        title: 'National-level RSBVP — Selected',
        type: 'achievement',
        date: 'Needs exact date',
        organizer: 'RSBVP (National)',
        contribution: 'Selection for national-level exhibition (selection, not an award).',
        verificationStatus: 'self-reported',
        readinessCategory: 'scientific-achievements',
        honestLabel: 'selection',
        needsVerificationNote: 'Attach selection letter; do not list as winning an award.',
      },
      {
        id: 'rec-inspire-manak',
        title: 'Two INSPIRE-MANAK entries/achievements',
        type: 'achievement',
        date: 'Needs exact dates',
        organizer: 'INSPIRE-MANAK (DST / NIF)',
        contribution: 'Exact level/status (entry vs district/state/national award) must be verified.',
        verificationStatus: 'self-reported',
        readinessCategory: 'scientific-achievements',
        honestLabel: 'selection',
        needsVerificationNote: 'Verify exact status of both entries and upload official certificates.',
      },
      {
        id: 'rec-scouts-rajya',
        title: 'Scouts & Guides — Rajya Puraskar',
        type: 'achievement',
        date: 'Needs exact date',
        organizer: 'Bharat Scouts & Guides',
        contribution: 'Record badge work, camps, and community service completed.',
        verificationStatus: 'self-reported',
        readinessCategory: 'leadership-community',
        honestLabel: 'winner',
        needsVerificationNote: 'Upload official Rajya Puraskar certificate.',
      },
      {
        id: 'rec-hackclub-hours',
        title: 'Hack Club coding/making hours (136+ previously reported)',
        type: 'project',
        date: 'Ongoing',
        organizer: 'Hack Club',
        contribution: 'Previously reported 136+ hours; link shipped projects and logs to verify.',
        verificationStatus: 'self-reported',
        readinessCategory: 'innovation-projects',
        honestLabel: 'hours',
        needsVerificationNote: 'Export screenshot/log of verified hours and shipped GitHub repos.',
      },
      {
        id: 'rec-elements-ai',
        title: 'Elements of AI Certificate',
        type: 'certificate',
        date: 'Needs exact date',
        organizer: 'University of Helsinki / MinnaLearn',
        contribution: 'Completed introductory AI course.',
        verificationStatus: 'self-reported',
        readinessCategory: 'research-curiosity',
        honestLabel: 'certificate',
        needsVerificationNote: 'Upload certificate PDF or verification link.',
      },
      {
        id: 'rec-hp-life-ds',
        title: 'HP LIFE — Data Science & Analytics',
        type: 'certificate',
        date: 'Needs exact date',
        organizer: 'HP LIFE',
        contribution: 'Completed Data Science & Analytics course.',
        verificationStatus: 'self-reported',
        readinessCategory: 'research-curiosity',
        honestLabel: 'certificate',
        needsVerificationNote: 'Upload certificate PDF.',
      },
      {
        id: 'rec-yiic',
        title: 'YIIC Participation (reported top 5% of 10,000+)',
        type: 'achievement',
        date: 'Needs exact date',
        organizer: 'YIIC',
        contribution: 'Participation (not listed as winning); verify top-5% claim with official letter.',
        verificationStatus: 'self-reported',
        readinessCategory: 'scientific-achievements',
        honestLabel: 'participation',
        needsVerificationNote: 'Attach official participation/ranking document before citing percentage.',
      },
      {
        id: 'rec-smile',
        title: 'Smile Foundation — Participation',
        type: 'achievement',
        date: 'Needs exact date',
        organizer: 'Smile Foundation',
        contribution: 'Document actual volunteer activity/hours (participation, not an award).',
        verificationStatus: 'self-reported',
        readinessCategory: 'leadership-community',
        honestLabel: 'participation',
        needsVerificationNote: 'Attach official participation letter.',
      },
    ],
    studioDrafts: {
      cvNotes: '',
      personalStatement: '',
      sopDraft: '',
      portfolioSummary: '',
      recommendationNotes: '',
      interviewNotes: '',
      examPrepNotes: '',
    },
    weeklyReviews: [],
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

export function mergeMissingDefaults(state: AppState): AppState {
  // Append new default projects (like ASAA or QUANTARA) without overwriting existing user data
  const existingProjIds = new Set(state.projects.map((p) => p.id));
  const missingProjects = INITIAL_STATE.projects.filter((p) => !existingProjIds.has(p.id));
  const mergedProjects = missingProjects.length > 0 ? [...state.projects, ...missingProjects] : state.projects;

  // Merge missing scholarship opportunities & seeded honest Evidence Vault records by ID
  const existingOppIds = new Set((state.scholarships?.opportunities ?? []).map((o) => o.id));
  const missingOpps = INITIAL_STATE.scholarships.opportunities.filter((o) => !existingOppIds.has(o.id));
  const existingRecIds = new Set((state.scholarships?.records ?? []).map((r) => r.id));
  const missingRecs = INITIAL_STATE.scholarships.records.filter((r) => !existingRecIds.has(r.id));

  return {
    ...state,
    projects: mergedProjects.map((p) => {
      if (p.id === 'proj-farmer-buddy' && !p.projectTier) return { ...p, projectTier: 'flagship' as const };
      if ((p.id === 'proj-robotics' || p.id === 'proj-quantara') && !p.projectTier) return { ...p, projectTier: 'core' as const };
      if (p.id === 'proj-asaa' && !p.projectTier) return { ...p, projectTier: 'secondary' as const };
      return p;
    }),
    scholarships: {
      opportunities: [...(state.scholarships?.opportunities ?? []), ...missingOpps],
      records: [...(state.scholarships?.records ?? []), ...missingRecs],
      studioDrafts: {
        ...INITIAL_STATE.scholarships.studioDrafts!,
        ...(state.scholarships?.studioDrafts ?? {}),
      },
      weeklyReviews: Array.isArray(state.scholarships?.weeklyReviews)
        ? state.scholarships.weeklyReviews
        : [],
    },
  };
}

export function createCleanUserState(displayName = ''): AppState {
  const cleanName = displayName.trim();
  return {
    preferences: {
      name: cleanName,
      currentClass: '',
      schoolName: '',
      class10Percentage: '',
      targetPercentage: '',
      academicGoals: '',
      selectedSubjects: [],
      schoolTimings: '08:00 – 14:30',
      schoolStart: '08:00',
      schoolEnd: '14:30',
      hasFixedSchoolHours: true,
      availableStudyHours: 3,
      wakeTime: '06:30',
      sleepTime: '22:30',
      examLabel: '',
      examDate: '',
      projectsSummary: '',
      interests: [],
      subjectDurations: {},
      subjectConfidence: {},
      breakDurationMinutes: 10,
      preferredBreakActivities: 'Water, stretch, short walk',
      entertainmentActivities: '',
      dayType: 'school',
      preferredEnv: 'desk',
      planningMode: 'normal',
      energyLevel: 'medium',
      moodLabel: 'Calm',
      onboardingComplete: false,
      longTermMemories: [],
      workspaceMode: 'general',
      focusGoals: ['exams', 'productivity'],
      scholarshipTargets: '',
    },
    tasks: [],
    timeline: [],
    subjects: [],
    syllabusFiles: [],
    projects: [],
    quantara: {
      ideas: [],
      members: [],
      meetings: [],
      documents: [],
    },
    scholarships: {
      opportunities: [],
      records: [],
      driveFolders: [],
      studioDrafts: {
        cvNotes: '',
        personalStatement: '',
        sopDraft: '',
        portfolioSummary: '',
        recommendationNotes: '',
        interviewNotes: '',
        examPrepNotes: '',
      },
      weeklyReviews: [],
    },
    entertainment: {
      movies: [],
      anime: [],
      leisureNote: '',
      instagramMinutesToday: 0,
      instagramLimitMinutes: 45,
      breakReminderEnabled: true,
    },
    exploreTopics: [
      {
        id: 'topic-scholarships',
        title: 'Scholarships & Goals',
        summary: 'Track deadlines, requirements & certificates',
        detail: 'Save scholarships, target universities, and evidence documents tailored to your goals.',
        tone: 'lavender',
        iconKey: 'scholarships',
        checklist: [],
        note: '',
      },
      {
        id: 'topic-skills',
        title: 'Skills & Portfolio',
        summary: 'Build strengths, certificates & projects',
        detail: 'Keep track of skills you are building and evidence that supports your applications.',
        tone: 'sage',
        iconKey: 'skills',
        checklist: [],
        note: '',
      },
    ],
    brainDumps: [],
    focusHistory: [],
    socialInbox: {
      window1: '18:00',
      window2: '21:00',
      replyRemindersEnabled: false,
      reminders: [],
    },
  };
}

export function applyOnboardingToState(
  base: AppState,
  updatedPrefs: AppState['preferences']
): AppState {
  const existingByName = new Map(
    base.subjects.map((s) => [s.name.trim().toLowerCase(), s])
  );
  const builtSubjects = buildSubjectsFromNames(updatedPrefs.selectedSubjects);
  const mergedSubjects = builtSubjects.map((sub) => {
    const existing = existingByName.get(sub.name.trim().toLowerCase());
    return existing ?? sub;
  });

  const durations: Record<string, number> = { ...(updatedPrefs.subjectDurations ?? {}) };
  mergedSubjects.forEach((s) => {
    if (!durations[s.name]) durations[s.name] = 45;
  });

  const hasSchool = updatedPrefs.hasFixedSchoolHours !== false;
  return {
    ...base,
    preferences: {
      ...updatedPrefs,
      workspaceMode: base.preferences.workspaceMode ?? 'general',
      onboardingComplete: true,
      hasFixedSchoolHours: hasSchool,
      schoolTimings: hasSchool
        ? `${updatedPrefs.schoolStart || '08:00'} – ${updatedPrefs.schoolEnd || '14:30'}`
        : 'Flexible / Self-paced',
      subjectDurations: durations,
    },
    subjects: mergedSubjects,
  };
}

function hydrateStateWithBase(parsed: Partial<AppState>, base: AppState, isOwner: boolean): AppState {
  const rawPrefs = parsed.preferences ?? ({} as Partial<AppState['preferences']>);
  const assembled: AppState = {
    preferences: {
      ...base.preferences,
      ...rawPrefs,
      workspaceMode: isOwner ? 'owner' : 'general',
      interests: Array.isArray(rawPrefs.interests) ? rawPrefs.interests : base.preferences.interests,
      selectedSubjects: Array.isArray(rawPrefs.selectedSubjects)
        ? rawPrefs.selectedSubjects
        : base.preferences.selectedSubjects,
      focusGoals: Array.isArray(rawPrefs.focusGoals)
        ? rawPrefs.focusGoals
        : base.preferences.focusGoals,
      longTermMemories: Array.isArray(rawPrefs.longTermMemories)
        ? rawPrefs.longTermMemories.slice(0, 40)
        : [],
      subjectDurations: {
        ...base.preferences.subjectDurations,
        ...(rawPrefs.subjectDurations ?? {}),
      },
      subjectConfidence: {
        ...base.preferences.subjectConfidence,
        ...(rawPrefs.subjectConfidence ?? {}),
      },
    },
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : base.tasks,
    timeline: Array.isArray(parsed.timeline) ? parsed.timeline : base.timeline,
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : base.subjects,
    syllabusFiles: Array.isArray(parsed.syllabusFiles)
      ? parsed.syllabusFiles
      : base.syllabusFiles,
    projects: Array.isArray(parsed.projects) ? parsed.projects : base.projects,
    quantara: parsed.quantara ?? base.quantara,
    scholarships: parsed.scholarships ?? base.scholarships,
    entertainment: parsed.entertainment ?? base.entertainment,
    exploreTopics: Array.isArray(parsed.exploreTopics)
      ? parsed.exploreTopics
      : base.exploreTopics,
    brainDumps: Array.isArray(parsed.brainDumps) ? parsed.brainDumps : base.brainDumps,
    focusHistory: Array.isArray(parsed.focusHistory)
      ? parsed.focusHistory
      : base.focusHistory,
    socialInbox: {
      ...base.socialInbox,
      ...(parsed.socialInbox ?? {}),
      reminders: Array.isArray(parsed.socialInbox?.reminders)
        ? parsed.socialInbox.reminders
        : [],
    },
  };
  return isOwner ? mergeMissingDefaults(assembled) : assembled;
}

export function loadLocalState(uid?: string | null, email?: string | null): AppState {
  const isOwner = isOwnerEmail(email);
  const base = isOwner ? INITIAL_STATE : createCleanUserState('');
  try {
    if (uid) {
      const scopedRaw = window.localStorage.getItem(getStorageKeyForUser(uid));
      if (scopedRaw) {
        return hydrateStateWithBase(JSON.parse(scopedRaw) as Partial<AppState>, base, isOwner);
      }
      // Only migrate legacy un-scoped key for authorized owner accounts
      if (isOwner) {
        const legacyRaw = window.localStorage.getItem(LEGACY_STORAGE_KEY);
        if (legacyRaw) {
          return hydrateStateWithBase(JSON.parse(legacyRaw) as Partial<AppState>, INITIAL_STATE, true);
        }
      }
      return base;
    }
    // Unauthenticated boot starts clean so nobody sees another account's personal data before sign-in
    const guestRaw = window.localStorage.getItem(getStorageKeyForUser(null));
    if (guestRaw) {
      return hydrateStateWithBase(JSON.parse(guestRaw) as Partial<AppState>, createCleanUserState(''), false);
    }
    return createCleanUserState('');
  } catch {
    return base;
  }
}

export function saveLocalState(state: AppState, uid?: string | null): void {
  try {
    const key = getStorageKeyForUser(uid);
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Gracefully ignore storage quota issues
  }
}
