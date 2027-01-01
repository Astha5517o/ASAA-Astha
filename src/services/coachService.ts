import { AppState, DayType, TimelineBlock, UserPreferences } from '../types';
import { getISTDateString, getISTDayOfWeek, getPreferredDuration } from './taskParser';
import { scoreAndPrioritizeTasks } from './priorityEngine';

export interface ScholarshipMilestone {
  id: string;
  label: string;
  opensLabel: string;
  targetYMD: string;
  region: string;
}

export const SCHOLARSHIP_TIMELINE: ScholarshipMilestone[] = [
  {
    id: 'mext-2027',
    label: 'MEXT Japan',
    opensLabel: 'April 2027',
    targetYMD: '2027-04-01',
    region: 'Japan',
  },
  {
    id: 'gks-aizu-2027',
    label: 'GKS Korea & Univ. of Aizu',
    opensLabel: 'September 2027',
    targetYMD: '2027-09-01',
    region: 'South Korea / Japan',
  },
  {
    id: 'sg-tw-cn-2027',
    label: 'Singapore / Taiwan / China',
    opensLabel: 'Nov–Dec 2027',
    targetYMD: '2027-11-01',
    region: 'SG / TW / CN',
  },
];

export const DAILY_SCHOLARSHIP_MICROTASKS: string[] = [
  'Upload 1 certificate or marksheet scan to your scholarship Google Drive folder',
  'Solve 2 MEXT past-paper Mathematics or Physics questions',
  'Learn 10 Hiragana characters and quickly review the previous set',
  'Draft 100 words of your CS Bachelor’s scholarship motivation essay',
  'Verify 1 official eligibility detail for MEXT, GKS, or University of Aizu',
  'Write 1 crisp metric-backed bullet about a project for your scholarship CV',
  'Review 1 sample GKS/MEXT recommendation letter requirement & note gaps',
];

const GENERAL_GOAL_MICROTASKS: string[] = [
  'Organize 1 certificate or achievement note into your Profile vault',
  'Check 1 official deadline or eligibility rule for your target goal',
  'Draft 80–100 words summarizing what motivates your long-term goal',
  'Review 1 past paper question or sample prompt for your target exam/scholarship',
  'Write 1 concrete bullet highlighting a project, skill, or academic win',
];

export interface CoachStatus {
  todayYMD: string;
  inExamWindow: boolean;
  windowLabel: string;
  studySplitLabel: string;
  allowNewCodingBuilds: boolean;
  nextScholarship: ScholarshipMilestone | null;
  daysToNextScholarship: number | null;
  dailyMicroTask: string | null;
}

function diffDaysIST(fromYMD: string, toYMD: string): number {
  const from = new Date(`${fromYMD}T00:00:00+05:30`).getTime();
  const to = new Date(`${toYMD}T00:00:00+05:30`).getTime();
  return Math.max(0, Math.round((to - from) / 86_400_000));
}

function isCodingBuildText(text: string): boolean {
  const lower = text.toLowerCase();
  return /\b(cad|onshape|robot|robotics|farmer buddy|quantara|esp32|wiring|prototype|coding build|new build|pcb|hardware)\b/.test(
    lower
  );
}

function isCoreExamSubject(subject?: string, title?: string): boolean {
  const combined = `${subject ?? ''} ${title ?? ''}`.toLowerCase();
  return /\b(physics|chemistry|math|maths|mathematics|computer science|\bcs\b|python|sql|ncert|pt2|final)\b/.test(
    combined
  );
}

export function getCoachStatus(
  ymd: string = getISTDateString(),
  dayType: DayType = 'school',
  preferences?: Partial<UserPreferences>
): CoachStatus {
  const isOwner = preferences?.workspaceMode === 'owner';

  if (isOwner) {
    const monthPrefix = ymd.slice(0, 7); // YYYY-MM
    const isPT2Month = monthPrefix === '2027-01';
    const isFinalsMonth = monthPrefix === '2027-03';
    const inExamWindow = isPT2Month || isFinalsMonth || dayType === 'exam';

    const windowLabel = isPT2Month
      ? 'PT2 Exam Protection (Jan 2027)'
      : isFinalsMonth
        ? 'Class 11 Finals Protection (Mar 2027)'
        : dayType === 'exam'
          ? 'Exam Protection Mode'
          : 'Balanced Prep Window';

    const studySplitLabel = inExamWindow
      ? '85%+ NCERT PCM + CS · No new coding builds'
      : 'School PCM+CS + 1× 25m scholarship step';

    const nextScholarship =
      SCHOLARSHIP_TIMELINE.find((m) => m.targetYMD >= ymd) ??
      SCHOLARSHIP_TIMELINE[SCHOLARSHIP_TIMELINE.length - 1];

    const daysToNextScholarship = diffDaysIST(ymd, nextScholarship.targetYMD);

    const daySeed = Number(ymd.replace(/-/g, '')) || 0;
    const dailyMicroTask =
      DAILY_SCHOLARSHIP_MICROTASKS[daySeed % DAILY_SCHOLARSHIP_MICROTASKS.length];

    return {
      todayYMD: ymd,
      inExamWindow,
      windowLabel,
      studySplitLabel,
      allowNewCodingBuilds: !inExamWindow,
      nextScholarship,
      daysToNextScholarship,
      dailyMicroTask,
    };
  }

  // General personalized user mode: zero owner-specific exam or scholarship dates
  const userExamDate = preferences?.examDate?.trim() || '';
  const hasIsoExam = /^\d{4}-\d{2}-\d{2}$/.test(userExamDate);
  const daysToExam = hasIsoExam ? diffDaysIST(ymd, userExamDate) : null;
  const inExamWindow = dayType === 'exam' || (daysToExam !== null && daysToExam <= 21);
  const examName = preferences?.examLabel?.trim() || 'Upcoming Exam';
  const hasTargetGoal = Boolean(preferences?.scholarshipTargets?.trim());

  const windowLabel = inExamWindow
    ? `${examName} Protection Mode`
    : 'Balanced Study Window';

  const studySplitLabel = inExamWindow
    ? '85%+ focus on your exam subjects · Light load'
    : hasTargetGoal
      ? 'Core study + 1× 25m goal micro-step'
      : 'Core study + daily 45m offline rest';

  const daySeed = Number(ymd.replace(/-/g, '')) || 0;
  const dailyMicroTask = hasTargetGoal
    ? GENERAL_GOAL_MICROTASKS[daySeed % GENERAL_GOAL_MICROTASKS.length]
    : null;

  return {
    todayYMD: ymd,
    inExamWindow,
    windowLabel,
    studySplitLabel,
    allowNewCodingBuilds: !inExamWindow,
    nextScholarship:
      hasIsoExam && daysToExam !== null
        ? {
            id: 'user-exam',
            label: examName,
            opensLabel: userExamDate,
            targetYMD: userExamDate,
            region: '',
          }
        : null,
    daysToNextScholarship: daysToExam,
    dailyMicroTask,
  };
}

function timeToMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

function minToTime(total: number): string {
  const clamped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(
    2,
    '0'
  )}`;
}

export interface MorningCoachPlan {
  status: CoachStatus;
  energyScore: number;
  homework: string;
  topThreePriorities: { title: string; durationMinutes: number; reason: string }[];
  scholarshipMicroStep: { title: string; durationMinutes: 25 } | null;
  offlineRestBlock: { time: string; durationMinutes: 45; title: string };
  blocks: TimelineBlock[];
}

export function buildMorningCoachSchedule(
  state: AppState,
  homeworkRaw: string,
  energyScore: number,
  dayOfWeek: number = getISTDayOfWeek()
): MorningCoachPlan {
  const clampedEnergy = Math.max(1, Math.min(10, Math.round(energyScore || 6)));
  const homework = homeworkRaw.trim();
  const prefs = state.preferences;
  const isOwner = prefs.workspaceMode === 'owner';
  const dayType: DayType = prefs.dayType ?? 'school';
  const status = getCoachStatus(getISTDateString(), dayType, prefs);

  const scaleFactor = clampedEnergy <= 3 ? 0.75 : clampedEnergy <= 6 ? 1 : 1.0;
  const durationFor = (subject: string, fallback: number): number => {
    const base = getPreferredDuration(subject, prefs) || fallback;
    if (clampedEnergy <= 3) return Math.max(30, Math.round((base * scaleFactor) / 5) * 5);
    return base;
  };

  // Pick top 3 school/exam priorities
  const priorities: { title: string; durationMinutes: number; reason: string; linkedTaskId?: string }[] = [];

  if (homework.length > 0) {
    const parts = homework
      .split(/[\n,;]+/)
      .map((p) => p.trim())
      .filter(Boolean);
    for (const part of parts.slice(0, 2)) {
      if (status.inExamWindow && isCodingBuildText(part)) continue;
      priorities.push({
        title: `${isOwner ? 'School HW' : 'Priority'}: ${part.slice(0, 60)}`,
        durationMinutes: clampedEnergy <= 3 ? 35 : 45,
        reason: 'Reported in morning check-in',
      });
    }
  }

  const ranked = scoreAndPrioritizeTasks(state).filter((s) => !s.task.done);
  for (const s of ranked) {
    if (priorities.length >= 3) break;
    if (status.inExamWindow && isCodingBuildText(`${s.task.subject ?? ''} ${s.task.title}`)) {
      continue;
    }
    if (isOwner && status.inExamWindow && !isCoreExamSubject(s.task.subject, s.task.title)) {
      continue;
    }
    if (priorities.some((p) => p.title.toLowerCase().includes(s.task.title.toLowerCase()))) continue;
    priorities.push({
      title: s.task.title,
      durationMinutes:
        clampedEnergy <= 3
          ? Math.max(30, Math.round((s.task.durationMinutes * 0.75) / 5) * 5)
          : s.task.durationMinutes,
      reason: s.reason || 'High-impact priority',
      linkedTaskId: s.task.id,
    });
  }

  const defaultCoreSubjects = isOwner
    ? ['Physics', 'Mathematics', 'Chemistry', 'Computer Science']
    : (prefs.selectedSubjects?.length
        ? prefs.selectedSubjects
        : state.subjects.map((s) => s.name));
  for (const subName of defaultCoreSubjects) {
    if (priorities.length >= 3) break;
    const subjectObj = state.subjects.find((s) => s.name === subName);
    const ch = subjectObj?.chapters.find(
      (c) => c.status !== 'completed' && !c.title.toLowerCase().includes('add pt2 chapters')
    );
    const title = ch
      ? `${isOwner ? 'NCERT ' : ''}${subName}: ${ch.title}`
      : `${subName}: Practice & key concepts`;
    if (priorities.some((p) => p.title.toLowerCase().includes(subName.toLowerCase()))) continue;
    priorities.push({
      title,
      durationMinutes: durationFor(subName, 50),
      reason: status.inExamWindow ? 'Exam protection priority' : 'Core subject focus',
    });
  }

  const scholarshipMicroStep =
    status.inExamWindow || !status.dailyMicroTask
      ? null
      : {
          title: `${isOwner ? 'Scholarship' : 'Goal step'} (25m): ${status.dailyMicroTask}`,
          durationMinutes: 25 as const,
        };

  const hasFixedSchool = prefs.hasFixedSchoolHours !== false;
  const wakeMin = timeToMin(prefs.wakeTime || '06:30');
  const sleepMin = timeToMin(prefs.sleepTime || '22:30');
  const schoolStart = prefs.schoolStart || '07:15';
  const schoolEnd = prefs.schoolEnd || '14:30';
  const breakMins = prefs.breakDurationMinutes ?? 10;

  const blocks: TimelineBlock[] = [];
  const prefix = `coach-${dayOfWeek}-${Date.now()}`;
  const push = (
    cursor: number,
    title: string,
    category: TimelineBlock['category'],
    durationMinutes: number,
    priority: TimelineBlock['priority'],
    extra: Partial<TimelineBlock> = {}
  ): number => {
    blocks.push({
      id: `${prefix}-${blocks.length}`,
      time: minToTime(cursor),
      dayOfWeek,
      title,
      category,
      priority,
      durationMinutes,
      done: false,
      ...extra,
    });
    return cursor + durationMinutes;
  };

  let cursor =
    hasFixedSchool && dayType === 'school'
      ? Math.max(wakeMin, 6 * 60)
      : Math.max(wakeMin + 30, 8 * 60);
  if (hasFixedSchool && dayType === 'school') {
    cursor = push(cursor, 'Morning routine & check-in', 'morning', 45, 'low', { urgent: true });
    const sStart = timeToMin(schoolStart);
    const sEnd = timeToMin(schoolEnd);
    blocks.push({
      id: `${prefix}-school`,
      time: minToTime(sStart),
      dayOfWeek,
      title: `School (${schoolStart}–${schoolEnd})`,
      category: 'morning',
      priority: 'high',
      durationMinutes: Math.max(180, sEnd - sStart),
      done: false,
      urgent: true,
    });
    cursor = push(sEnd, 'Lunch & reset', 'meal', 45, 'low', { urgent: true });
  } else {
    cursor = push(cursor, 'Slow morning & breakfast', 'morning', 45, 'low', { urgent: true });
  }

  for (let i = 0; i < priorities.length; i++) {
    const p = priorities[i];
    const cat: TimelineBlock['category'] = p.title.toLowerCase().includes('physics')
      ? 'science'
      : p.title.toLowerCase().includes('chem')
        ? 'chemistry'
        : 'study';
    cursor = push(cursor, p.title, cat, p.durationMinutes, i === 0 ? 'high' : 'medium', {
      linkedTaskId: p.linkedTaskId,
      urgent: i === 0,
      offlineAlternative: `Read NCERT notes / work problems on paper: ${p.title}`,
    });
    if (cursor + breakMins < sleepMin - 120) {
      cursor = push(cursor, 'Break & water', 'break', breakMins, 'low', {
        offlineAlternative: 'Step away from desk, water & stretch',
      });
    }
  }

  if (scholarshipMicroStep && cursor + 25 <= sleepMin - 105) {
    cursor = push(cursor, scholarshipMicroStep.title, 'study', 25, 'medium', {
      urgent: false,
      offlineAlternative: 'Draft 100 words of essay or review Hiragana on paper',
    });
  }

  // Mandatory 45-minute offline rest block every evening (burnout guardrail!)
  const restStart = Math.max(cursor + 10, Math.min(19 * 60, sleepMin - 120));
  const restTimeStr = minToTime(restStart);
  push(
    restStart,
    'Mandatory offline rest (no screens)',
    'leisure',
    45,
    'high',
    {
      urgent: true,
      offlineAlternative: 'Walk, stretch, music, or quiet screen-free rest',
    }
  );

  const dinnerStart = Math.max(restStart + 45, 20 * 60);
  if (dinnerStart + 45 <= sleepMin) {
    push(dinnerStart, 'Dinner & family time', 'family', 45, 'low', { urgent: true });
  }

  return {
    status,
    energyScore: clampedEnergy,
    homework,
    topThreePriorities: priorities.map(({ title, durationMinutes, reason }) => ({
      title,
      durationMinutes,
      reason,
    })),
    scholarshipMicroStep,
    offlineRestBlock: {
      time: restTimeStr,
      durationMinutes: 45,
      title: 'Mandatory offline rest (no screens)',
    },
    blocks: blocks.sort((a, b) => a.time.localeCompare(b.time)),
  };
}
