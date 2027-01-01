import { UserPreferences } from '../types';
import { ASAA_TIMEZONE } from './taskParser';

export type DayPhase =
  | 'early-morning'
  | 'morning-home'
  | 'school-window'
  | 'post-school'
  | 'evening'
  | 'late-night';

export interface LiveTimeContext {
  todayIST: string;
  dayOfWeekLabel: string;
  isWeekend: boolean;
  localTime24: string;
  localTimeLabel: string;
  currentMinutes: number;
  effectiveDayType: 'school' | 'holiday' | 'exam' | 'weekend';
  phase: DayPhase;
  inferredLocation: string;
  shortBadgeLabel: string;
  isMorningStart: boolean;
  isDuringSchoolHours: boolean;
  isPostSchool: boolean;
  isLateNight: boolean;
  minutesUntilSleep: number;
  nextSuggestedStart24: string;
  schoolWindow: string;
  sleepTime: string;
  wakeTime: string;
  guidance: string;
}

function parseClockMinutes(clock: string | undefined, fallbackMin: number): number {
  if (!clock) return fallbackMin;
  const m = String(clock).trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return fallbackMin;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59) {
    return fallbackMin;
  }
  return h * 60 + min;
}

function formatMinutes24(totalMin: number): string {
  const clamped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function formatMinutes12(totalMin: number): string {
  const clamped = ((Math.round(totalMin) % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function roundUpTo15(totalMin: number): number {
  return Math.ceil(totalMin / 15) * 15;
}

/**
 * Computes real-time clock, likely student location, day phase, sleep countdown,
 * and scheduling guidance in Asia/Kolkata from the user's current device clock.
 */
export function buildLiveTimeContext(
  prefs: Pick<
    UserPreferences,
    'schoolStart' | 'schoolEnd' | 'wakeTime' | 'sleepTime' | 'dayType' | 'hasFixedSchoolHours'
  >,
  now: Date = new Date()
): LiveTimeContext {
  const todayIST = now.toLocaleDateString('en-CA', { timeZone: ASAA_TIMEZONE });
  const dayOfWeekLabel = now.toLocaleDateString('en-US', {
    timeZone: ASAA_TIMEZONE,
    weekday: 'long',
  });
  const isWeekend = dayOfWeekLabel === 'Saturday' || dayOfWeekLabel === 'Sunday';

  const hmParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: ASAA_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const rawHour = Number(hmParts.find((p) => p.type === 'hour')?.value ?? '9');
  const rawMin = Number(hmParts.find((p) => p.type === 'minute')?.value ?? '0');
  const hour = rawHour === 24 ? 0 : rawHour;
  const currentMinutes = hour * 60 + rawMin;

  const hasSchoolHours = prefs.hasFixedSchoolHours !== false;
  const schoolStartStr = prefs.schoolStart || '07:15';
  const schoolEndStr = prefs.schoolEnd || '14:30';
  const wakeTimeStr = prefs.wakeTime || '06:00';
  const sleepTimeStr = prefs.sleepTime || '22:30';

  const schoolStartMin = parseClockMinutes(schoolStartStr, 7 * 60 + 15);
  const schoolEndMin = parseClockMinutes(schoolEndStr, 14 * 60 + 30);
  const sleepMin = parseClockMinutes(sleepTimeStr, 22 * 60 + 30);

  // Respect explicit holiday/exam/weekend settings; otherwise auto-detect Sat/Sun as weekend
  const effectiveDayType: LiveTimeContext['effectiveDayType'] =
    !hasSchoolHours
      ? 'holiday'
      : prefs.dayType === 'holiday'
        ? 'holiday'
        : prefs.dayType === 'exam'
          ? 'exam'
          : isWeekend
            ? 'weekend'
            : 'school';

  // Minutes until bedtime (handles sleep after midnight like 00:30 or late-night past bedtime)
  let minutesUntilSleep = sleepMin - currentMinutes;
  if (sleepMin < 6 * 60 && currentMinutes >= 12 * 60) {
    minutesUntilSleep = sleepMin + 1440 - currentMinutes;
  } else if (currentMinutes >= 21 * 60 + 30 && sleepMin >= 18 * 60 && currentMinutes > sleepMin) {
    minutesUntilSleep = sleepMin - currentMinutes; // negative = past bedtime
  }

  const isLateNight =
    currentMinutes >= 21 * 60 + 30 ||
    currentMinutes < 5 * 60 ||
    (minutesUntilSleep <= 45 && currentMinutes >= 20 * 60);

  const isSchoolDay = effectiveDayType === 'school';
  const isDuringSchoolHours =
    isSchoolDay && currentMinutes >= schoolStartMin && currentMinutes < schoolEndMin;
  const isPostSchool =
    isSchoolDay && currentMinutes >= schoolEndMin && currentMinutes < 17 * 60 + 30;
  const isMorningStart =
    !isLateNight && currentMinutes >= 5 * 60 && currentMinutes < 12 * 60;

  let phase: DayPhase;
  let inferredLocation: string;
  let shortBadgeLabel: string;
  let nextSuggestedStart24: string;
  let guidance: string;

  if (isLateNight) {
    phase = 'late-night';
    inferredLocation = 'At home · Late night (sleep & long-term memory care)';
    shortBadgeLabel = 'Late night · Rest care';
    nextSuggestedStart24 = wakeTimeStr;
    guidance = `It is late night (${formatMinutes12(currentMinutes)}). Sleep is critical for consolidating long-term memory (formulas, derivations, recall). Do NOT assign heavy new study or long grinds now. Offer at most a gentle 10-minute light recall/recap (or save notes to long-term memory), remind the student kindly to sleep, and prepare a fresh, realistic plan starting tomorrow at ${wakeTimeStr}.`;
  } else if (currentMinutes >= 5 * 60 && currentMinutes < schoolStartMin && isSchoolDay) {
    phase = 'early-morning';
    inferredLocation = `At home · Before school (${schoolStartStr})`;
    shortBadgeLabel = 'At home · Before school';
    nextSuggestedStart24 = formatMinutes24(roundUpTo15(currentMinutes + 10));
    guidance = `It is early morning before school starts (${schoolStartStr}). Student is at home getting ready. Only suggest a short light warm-up (formula glance or homework check) before school, then plan the main study blocks after school ends at ${schoolEndStr}.`;
  } else if (isMorningStart && !isSchoolDay) {
    phase = 'morning-home';
    inferredLocation = `At home · ${effectiveDayType === 'exam' ? 'Exam prep day' : effectiveDayType === 'weekend' ? 'Weekend' : 'Holiday'} morning`;
    shortBadgeLabel = 'At home · Morning start';
    nextSuggestedStart24 = formatMinutes24(roundUpTo15(currentMinutes + 15));
    guidance = `It is morning (${formatMinutes12(currentMinutes)}) on a ${effectiveDayType} day. The student is starting their day at home—build a full, calm, realistic plan starting from ${nextSuggestedStart24} onward (never schedule anything before ${formatMinutes24(currentMinutes)}).`;
  } else if (isDuringSchoolHours) {
    phase = 'school-window';
    inferredLocation = `Scheduled school window (${schoolStartStr}–${schoolEndStr}) — likely at home if planning a full day`;
    shortBadgeLabel = 'Day start · Check home/school';
    nextSuggestedStart24 = formatMinutes24(roundUpTo15(currentMinutes + 15));
    guidance = `Clock is ${formatMinutes12(currentMinutes)}, which overlaps the configured school window (${schoolStartStr}–${schoolEndStr}). Because the student is actively messaging to plan their day right now, assume they may be starting their day at home (holiday, leave, or self-study day) rather than stuck in class—start the plan cleanly from ${nextSuggestedStart24} onward (never before now) and add one brief line asking if they're at home today so you can adapt future days if needed.`;
  } else if (isPostSchool) {
    phase = 'post-school';
    inferredLocation = `At home · Just back from school (ended ${schoolEndStr})`;
    shortBadgeLabel = 'Post-school · Back home';
    // Give at least a 25-min freshen-up/snack buffer after school or 15 min from now
    const bufferStart = Math.max(roundUpTo15(currentMinutes + 15), Math.min(currentMinutes + 30, schoolEndMin + 45));
    nextSuggestedStart24 = formatMinutes24(roundUpTo15(bufferStart));
    guidance = `It is ${formatMinutes12(currentMinutes)} — school (${schoolStartStr}–${schoolEndStr}) has ALREADY ended! Understand the student was at school and just came home (or is settling in). Account for post-school fatigue: start with a short snack/freshen-up break before focused study around ${nextSuggestedStart24}, keep blocks realistic until bedtime (${sleepTimeStr}), and include the mandatory 45-min evening offline rest block.`;
  } else if (currentMinutes >= schoolEndMin && currentMinutes < 17 * 60 + 30 && !isSchoolDay) {
    phase = 'evening';
    inferredLocation = `At home · Afternoon (${effectiveDayType})`;
    shortBadgeLabel = 'At home · Afternoon';
    nextSuggestedStart24 = formatMinutes24(roundUpTo15(currentMinutes + 15));
    guidance = `It is ${formatMinutes12(currentMinutes)} on a ${effectiveDayType} day. Plan only the remaining afternoon and evening starting from ${nextSuggestedStart24} until bedtime (${sleepTimeStr}), including a 45-min offline rest block.`;
  } else {
    phase = 'evening';
    inferredLocation = isSchoolDay
      ? 'At home · Evening after school'
      : `At home · Evening (${effectiveDayType})`;
    shortBadgeLabel = 'At home · Evening';
    nextSuggestedStart24 = formatMinutes24(roundUpTo15(currentMinutes + 10));
    guidance = `It is ${formatMinutes12(currentMinutes)} in the evening. ${
      isSchoolDay ? 'School is already done for today. ' : ''
    }Schedule ONLY remaining high-impact priorities from ${nextSuggestedStart24} until bedtime (${sleepTimeStr}), protect dinner and a 45-min offline rest block, and do not overload the student.`;
  }

  return {
    todayIST,
    dayOfWeekLabel,
    isWeekend,
    localTime24: formatMinutes24(currentMinutes),
    localTimeLabel: formatMinutes12(currentMinutes),
    currentMinutes,
    effectiveDayType,
    phase,
    inferredLocation,
    shortBadgeLabel,
    isMorningStart,
    isDuringSchoolHours,
    isPostSchool,
    isLateNight,
    minutesUntilSleep,
    nextSuggestedStart24,
    schoolWindow: `${schoolStartStr}–${schoolEndStr}`,
    sleepTime: sleepTimeStr,
    wakeTime: wakeTimeStr,
    guidance,
  };
}
