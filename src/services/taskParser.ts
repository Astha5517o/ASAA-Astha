import { PriorityLevel, PriorityTask, UserPreferences } from '../types';

export const ASAA_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns YYYY-MM-DD in Asia/Kolkata timezone for a Date object (defaults to now).
 */
export function getISTDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ASAA_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

export function addDaysToIST(baseYMD: string, days: number): string {
  const [y, m, d] = baseYMD.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + days);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(
    dt.getUTCDate()
  ).padStart(2, '0')}`;
}

/**
 * 0 = Mon, 6 = Sun in Asia/Kolkata timezone.
 */
export function getISTDayOfWeek(ymd?: string): number {
  const target = ymd ?? getISTDateString();
  const [y, m, d] = target.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const jsDay = dt.getUTCDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function getISTHourNow(): number {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: ASAA_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  }).format(new Date());
  const h = Number(hourStr);
  return Number.isNaN(h) ? new Date().getHours() : h % 24;
}

export function formatFriendlyISTDate(ymd?: string): string {
  try {
    const target = ymd
      ? new Date(`${ymd}T12:00:00+05:30`)
      : new Date();
    const weekday = target.toLocaleDateString('en-US', {
      timeZone: ASAA_TIMEZONE,
      weekday: 'long',
    });
    const monthDay = target.toLocaleDateString('en-US', {
      timeZone: ASAA_TIMEZONE,
      month: 'short',
      day: 'numeric',
    });
    return `${weekday} · ${monthDay}`;
  } catch {
    return getISTDateString();
  }
}

export function formatShortDate(ymd: string): string {
  const today = getISTDateString();
  if (ymd === today) return 'Today';
  if (ymd === addDaysToIST(today, 1)) return 'Tomorrow';
  try {
    return new Date(`${ymd}T12:00:00+05:30`).toLocaleDateString('en-US', {
      timeZone: ASAA_TIMEZONE,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return ymd;
  }
}

const WEEKDAY_MAP: Record<string, number> = {
  monday: 0,
  mon: 0,
  tuesday: 1,
  tue: 1,
  tues: 1,
  wednesday: 2,
  wed: 2,
  thursday: 3,
  thu: 3,
  thur: 3,
  thurs: 3,
  friday: 4,
  fri: 4,
  saturday: 5,
  sat: 5,
  sunday: 6,
  sun: 6,
};

const WORD_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  half: 0.5,
};

const SUBJECT_PATTERNS: { name: string; category: string; regex: RegExp }[] = [
  {
    name: 'Farmer Buddy',
    category: 'Project',
    regex: /\b(farmer\s*buddy|soil\s*sensor|oled|smart\s*agri|agritech)\b/i,
  },
  {
    name: 'Robotics',
    category: 'Project',
    regex: /\b(robot(?:ics)?|rover|chassis|wheel\s*mount|onshape|cad|ultrasonic|mpu\s*6050|esp32)\b/i,
  },
  {
    name: 'QUANTARA',
    category: 'Project',
    regex: /\b(quantara|research\s*collective|innovation\s*collective)\b/i,
  },
  {
    name: 'Physics',
    category: 'Study',
    regex: /\b(physics|phy|newton|kinematics|motion|gravitation|thermodynamics|waves|oscillations|work\s*energy|laws\s*of\s*motion|units\s*and\s*measurements|rotational)\b/i,
  },
  {
    name: 'Chemistry',
    category: 'Study',
    regex: /\b(chemistry|chem|redox|molarity|stoichiometry|thermochem|equilibrium|atomic|structure\s*of\s*atom|periodic|bonding|organic|hydrocarbons)\b/i,
  },
  {
    name: 'Mathematics',
    category: 'Study',
    regex: /\b(mathematics|maths?|calculus|trigonometry|trigonometric|sets|relations|functions|quadratic|complex\s*numbers|matrices|probability|binomial|sequences|limits|straight\s*lines|conic)\b/i,
  },
  {
    name: 'Computer Science',
    category: 'Study',
    regex: /\b(computer\s*science|cs\b|python|boolean|sql|lists|tuples|dictionaries|coding\s*file|cs\s*practical)\b/i,
  },
  {
    name: 'Artificial Intelligence',
    category: 'Study',
    regex: /\b(artificial\s*intelligence|\bai\b|machine\s*learning|ml\b|neural|data\s*science|nlp)\b/i,
  },
  {
    name: 'English',
    category: 'Study',
    regex: /\b(english|eng\b|essay|poem|literature|hornbill|snapshots|grammar|speech|report\s*writing)\b/i,
  },
  {
    name: 'Scholarships',
    category: 'Opportunity',
    regex: /\b(mext|coca|scholarship|hack\s*club|crossroads|fabricate|grant)\b/i,
  },
];

export interface ParsedTaskPreview {
  title: string;
  subject: string;
  category: string;
  durationMinutes: number;
  workingDate: string; // Always set (suggested if not explicitly stated)
  deadline?: string; // ONLY set if explicitly stated in user text
  isDeadlineExplicit: boolean;
  priority: PriorityLevel;
  priorityReason: string;
  suggestedTime: string;
  splitNeeded: boolean;
}

export function getPreferredDuration(subject: string, prefs: UserPreferences): number {
  const map = prefs.subjectDurations ?? {};
  if (map[subject]) return map[subject];
  if (subject === 'Maths' && map['Mathematics']) return map['Mathematics'];
  if (subject === 'AI' && map['Artificial Intelligence']) return map['Artificial Intelligence'];
  if (subject === 'CS' && map['Computer Science']) return map['Computer Science'];
  switch (subject) {
    case 'Physics':
    case 'Chemistry':
    case 'Mathematics':
      return 50;
    case 'Farmer Buddy':
    case 'Robotics':
      return 75;
    case 'QUANTARA':
      return 60;
    case 'English':
      return 40;
    default:
      return 45;
  }
}

export function parseNaturalTask(
  rawInput: string,
  prefs: UserPreferences,
  existingTodayTimes: string[] = []
): ParsedTaskPreview {
  const input = rawInput.trim();
  const lower = input.toLowerCase();
  const todayIST = getISTDateString();
  const todayDow = getISTDayOfWeek(todayIST);
  const hourNow = getISTHourNow();

  // 1. Subject & Category Detection
  let subject = 'Personal';
  let category = 'Personal';
  for (const entry of SUBJECT_PATTERNS) {
    if (entry.regex.test(input)) {
      subject = entry.name;
      category = entry.category;
      break;
    }
  }

  // 2. Duration Detection (NEVER hardcode 25!)
  let durationMinutes = getPreferredDuration(subject, prefs);
  let explicitDuration = false;

  const decimalHrMatch = lower.match(/\b(\d+\.\d+)\s*(?:h|hr|hrs|hour|hours)\b/);
  const hrMinMatch = lower.match(/\b(\d+)\s*(?:hr|hrs|hour|hours)\s*(?:and\s*)?(\d+)?\s*(?:min|mins|minute|minutes)?\b/);
  const halfHrMatch = lower.match(/\b(?:half\s+an?\s+hour|0\.5\s*h(?:r|ours?)?)\b/);
  const intHrMatch = lower.match(/\b(\d+)\s*h\b/);
  const minMatch = lower.match(/\b(\d+)\s*(?:m|min|mins|minute|minutes)\b/);

  if (halfHrMatch) {
    durationMinutes = 30;
    explicitDuration = true;
  } else if (decimalHrMatch) {
    durationMinutes = Math.max(10, Math.min(240, Math.round(Number(decimalHrMatch[1]) * 60)));
    explicitDuration = true;
  } else if (hrMinMatch) {
    const hrs = Number(hrMinMatch[1]) || 0;
    const mins = Number(hrMinMatch[2]) || 0;
    durationMinutes = Math.max(10, Math.min(240, hrs * 60 + mins));
    explicitDuration = true;
  } else if (intHrMatch) {
    durationMinutes = Math.max(10, Math.min(240, Number(intHrMatch[1]) * 60));
    explicitDuration = true;
  } else if (minMatch) {
    durationMinutes = Math.max(10, Math.min(240, Number(minMatch[1])));
    explicitDuration = true;
  }

  // 3. Date & Deadline Detection (Asia/Kolkata)
  let workingDate = todayIST;
  let deadline: string | undefined;
  let isDeadlineExplicit = false;
  let suggestedTime = hourNow >= 19 ? '09:00' : '16:00';

  const hasDeadlineCue = /\b(by|due|before|deadline|submit\s+by|finish\s+by)\b/i.test(input);

  // "in N days" / "in three days"
  const inDaysMatch = lower.match(/\bin\s+(\d+|one|two|three|four|five|six|seven)\s+days?\b/);
  const weekdayMatch = lower.match(
    /\b(?:(next|this|on|by)\s+)?(monday|mon|tuesday|tues?|wednesday|wed|thursday|thurs?|friday|fri|saturday|sat|sunday|sun)\b/i
  );

  if (/\btomorrow\b/i.test(lower)) {
    const tmr = addDaysToIST(todayIST, 1);
    workingDate = tmr;
    if (hasDeadlineCue) {
      deadline = tmr;
      isDeadlineExplicit = true;
    }
    suggestedTime = prefs.dayType === 'school' ? '16:00' : '09:30';
  } else if (/\bthis\s+evening\b|\btonight\b/i.test(lower)) {
    workingDate = todayIST;
    if (hasDeadlineCue) {
      deadline = todayIST;
      isDeadlineExplicit = true;
    }
    suggestedTime = /\btonight\b/i.test(lower) ? '19:30' : '17:30';
  } else if (/\btoday\b|\bthis\s+afternoon\b/i.test(lower)) {
    workingDate = todayIST;
    if (hasDeadlineCue) {
      deadline = todayIST;
      isDeadlineExplicit = true;
    }
    suggestedTime = hourNow < 15 ? '15:30' : '17:00';
  } else if (inDaysMatch) {
    const token = inDaysMatch[1];
    const num = WORD_NUMBERS[token] ?? Number(token);
    if (num && num > 0) {
      const target = addDaysToIST(todayIST, Math.round(num));
      workingDate = hasDeadlineCue ? addDaysToIST(todayIST, Math.max(0, Math.round(num) - 1)) : target;
      if (hasDeadlineCue) {
        deadline = target;
        isDeadlineExplicit = true;
      }
    }
  } else if (/\bthis\s+weekend\b/i.test(lower)) {
    const daysToSat = (5 - todayDow + 7) % 7;
    const sat = addDaysToIST(todayIST, daysToSat === 0 ? 0 : daysToSat);
    workingDate = sat;
    if (hasDeadlineCue) {
      deadline = addDaysToIST(sat, 1);
      isDeadlineExplicit = true;
    }
    suggestedTime = '10:30';
  } else if (/\bthis\s+week\b/i.test(lower)) {
    const daysToEndOfWeek = Math.max(1, 6 - todayDow);
    const endOfWeek = addDaysToIST(todayIST, daysToEndOfWeek);
    workingDate = addDaysToIST(todayIST, 1);
    if (hasDeadlineCue || /\bfinish\b|\bsubmit\b|\bcomplete\b/i.test(lower)) {
      deadline = endOfWeek;
      isDeadlineExplicit = true;
    }
  } else if (weekdayMatch) {
    const mod = (weekdayMatch[1] || '').toLowerCase();
    const targetDow = WEEKDAY_MAP[weekdayMatch[2].toLowerCase()];
    if (targetDow !== undefined) {
      let diff = (targetDow - todayDow + 7) % 7;
      if (diff === 0 || mod === 'next') {
        diff = diff === 0 ? 7 : diff + (mod === 'next' && diff <= 2 ? 7 : 0);
      }
      const target = addDaysToIST(todayIST, diff);
      if (hasDeadlineCue || mod === 'by') {
        deadline = target;
        isDeadlineExplicit = true;
        workingDate = diff >= 2 ? addDaysToIST(todayIST, 1) : todayIST;
      } else {
        workingDate = target;
      }
    }
  } else {
    // No date mentioned → gently suggest today or tomorrow based on current IST time
    workingDate = hourNow >= 21 ? addDaysToIST(todayIST, 1) : todayIST;
  }

  // Pick a clean non-conflicting open slot respecting school hours
  const [schoolEndH, schoolEndM] = (prefs.schoolEnd || '14:30').split(':').map(Number);
  const schoolEndMin = (Number.isNaN(schoolEndH) ? 14 : schoolEndH) * 60 + (Number.isNaN(schoolEndM) ? 30 : schoolEndM);
  const isSchoolDay =
    (prefs.dayType ?? 'school') === 'school' && getISTDayOfWeek(workingDate) < 5;

  const candidateMinutes = isSchoolDay
    ? [Math.max(15 * 60 + 15, schoolEndMin + 45), 16 * 60 + 30, 17 * 60 + 30, 19 * 60 + 15]
    : [9 * 60 + 30, 11 * 60, 15 * 60, 16 * 60 + 45, 19 * 60];

  const used = existingTodayTimes.map((t) => {
    const [h, m] = t.split(':').map(Number);
    return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
  });

  for (const c of candidateMinutes) {
    if (!used.some((u) => Math.abs(u - c) < durationMinutes + 5)) {
      suggestedTime = `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
      break;
    }
  }

  // 4. Clean Title (remove trailing filler phrases while keeping human readability)
  let cleanTitle = input
    .replace(/\bfor\s+(?:\d+(?:\.\d+)?\s*(?:h|hr|hrs|hour|hours|m|min|mins|minute|minutes)(?:\s*(?:and\s*)?\d+\s*(?:m|min|mins|minute|minutes))?|half\s+an?\s+hour)\b/gi, '')
    .replace(/\b(?:tomorrow|today|tonight|this\s+evening|this\s+afternoon|this\s+weekend|this\s+week)\b/gi, '')
    .replace(/\bin\s+(?:\d+|one|two|three|four|five|six|seven)\s+days?\b/gi, '')
    .replace(/\b(?:by|on|next|this)\s+(?:monday|mon|tuesday|tues?|wednesday|wed|thursday|thurs?|friday|fri|saturday|sat|sunday|sun)\b/gi, '')
    .replace(/\s+/g, ' ')
    .replace(/[.,;:\-]+$/g, '')
    .trim();

  if (!cleanTitle) cleanTitle = input;
  // Capitalize first letter gently
  cleanTitle = cleanTitle.charAt(0).toUpperCase() + cleanTitle.slice(1);

  // 5. Preliminary priority (will be dynamically recalculated with full app state too!)
  let priority: PriorityLevel = 'medium';
  const reasons: string[] = [];
  if (deadline) {
    const daysLeft = Math.round(
      (new Date(`${deadline}T00:00:00+05:30`).getTime() -
        new Date(`${todayIST}T00:00:00+05:30`).getTime()) /
        86400000
    );
    if (daysLeft <= 2) {
      priority = 'high';
      reasons.push(`due ${formatShortDate(deadline)}`);
    } else if (daysLeft <= 5) {
      priority = 'medium';
      reasons.push(`due ${formatShortDate(deadline)}`);
    } else {
      priority = 'low';
      reasons.push('flexible deadline');
    }
  } else {
    const conf = prefs.subjectConfidence?.[subject];
    if (conf === 'low') {
      priority = 'high';
      reasons.push('lower confidence subject');
    } else if (category === 'Study') {
      priority = 'medium';
      reasons.push(explicitDuration ? 'planned study block' : 'matches subject preference');
    } else {
      priority = 'medium';
      reasons.push('flexible working date');
    }
  }

  return {
    title: cleanTitle,
    subject,
    category,
    durationMinutes,
    workingDate,
    deadline,
    isDeadlineExplicit,
    priority,
    priorityReason: reasons.join(' · '),
    suggestedTime,
    splitNeeded: durationMinutes > 90,
  };
}

/**
 * Splits a task >90 min into balanced sessions while preserving exact total time.
 */
export function buildTasksFromPreview(
  preview: ParsedTaskPreview,
  taskIdBase = `task-${Date.now()}`
): PriorityTask[] {
  if (preview.durationMinutes <= 90) {
    return [
      {
        id: taskIdBase,
        title: preview.title,
        subject: preview.subject,
        category: preview.category,
        priority: preview.priority,
        priorityReason: preview.priorityReason,
        done: false,
        durationMinutes: preview.durationMinutes,
        workingDate: preview.workingDate,
        deadline: preview.deadline,
        isDeadlineExplicit: preview.isDeadlineExplicit,
        suggestedTime: preview.suggestedTime,
        objective: `Focus calmly for ${preview.durationMinutes} min on ${preview.title}`,
      },
    ];
  }

  const totalParts = Math.ceil(preview.durationMinutes / 60);
  const baseDur = Math.floor(preview.durationMinutes / totalParts);
  const remainder = preview.durationMinutes - baseDur * totalParts;
  const tasks: PriorityTask[] = [];
  for (let i = 0; i < totalParts; i++) {
    const mins = baseDur + (i < remainder ? 1 : 0);
    tasks.push({
      id: `${taskIdBase}-p${i + 1}`,
      title: `${preview.title} (${i + 1}/${totalParts})`,
      subject: preview.subject,
      category: preview.category,
      priority: preview.priority,
      priorityReason: preview.priorityReason,
      done: false,
      durationMinutes: mins,
      workingDate: addDaysToIST(preview.workingDate, i),
      deadline: preview.deadline,
      isDeadlineExplicit: preview.isDeadlineExplicit,
      splitGroupId: taskIdBase,
      partIndex: i + 1,
      totalParts,
      dependsOnTaskId: i > 0 ? `${taskIdBase}-p${i}` : undefined,
      suggestedTime: preview.suggestedTime,
      objective: `Part ${i + 1} of ${totalParts} (${mins} min of ${preview.durationMinutes} min total)`,
    });
  }
  return tasks;
}
