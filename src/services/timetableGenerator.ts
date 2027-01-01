import { AppState, DayType, TimelineBlock } from '../types';
import { getISTDateString, getISTDayOfWeek, getPreferredDuration } from './taskParser';
import { scoreAndPrioritizeTasks } from './priorityEngine';
import { getCoachStatus } from './coachService';

function timeToMin(t: string): number {
  const [h, m] = t.split(':').map(Number);
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

function minToTime(total: number): string {
  const clamped = ((total % (24 * 60)) + 24 * 60) % (24 * 60);
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function subjectToCategory(subject: string): TimelineBlock['category'] {
  const s = subject.toLowerCase();
  if (s.includes('physics')) return 'science';
  if (s.includes('chemistry')) return 'chemistry';
  if (s.includes('robot') || s.includes('farmer') || s.includes('quantara')) return 'robotics';
  return 'study';
}

function sortSubjectsByExamUrgency(state: AppState) {
  const todayStr = getISTDateString();
  return [...state.subjects].sort((a, b) => {
    const da = a.examDate && a.examDate >= todayStr ? a.examDate : '9999-12-31';
    const db = b.examDate && b.examDate >= todayStr ? b.examDate : '9999-12-31';
    if (da !== db) return da.localeCompare(db);
    const remA = a.chapters.filter(
      (c) => c.status !== 'completed' && !c.title.toLowerCase().includes('add pt2 chapters')
    ).length;
    const remB = b.chapters.filter(
      (c) => c.status !== 'completed' && !c.title.toLowerCase().includes('add pt2 chapters')
    ).length;
    return remB - remA;
  });
}

/**
 * Generates an adaptive, non-overloaded daily timetable for a chosen day type.
 * Respects editable school timings (default 07:15-14:30), exact preferred subject
 * durations (NEVER shortens Physics 50m to 25m!), nearest exam dates, uploaded test PDFs, breaks, meals, and guilt-free leisure.
 */
export function generateSmartDayTimetable(
  state: AppState,
  dayOfWeek: number = getISTDayOfWeek(),
  dayType: DayType = state.preferences.dayType ?? 'school',
  rotationOffset = 0
): TimelineBlock[] {
  const prefs = state.preferences;
  const breakMins = prefs.breakDurationMinutes ?? 10;
  const maxStudyBudgetMin = Math.round(
    (dayType === 'school'
      ? prefs.availableStudyHours ?? 4
      : dayType === 'exam'
        ? Math.max(5, prefs.availableStudyHours ?? 5.5)
        : dayType === 'holiday' || dayType === 'weekend'
          ? Math.max(3, (prefs.availableStudyHours ?? 4) * 0.9)
          : 4) * 60
  );

  const schoolStart = prefs.schoolStart || '07:15';
  const schoolEnd = prefs.schoolEnd || '14:30';
  const wakeMin = timeToMin(prefs.wakeTime || '06:00');
  const sleepMin = timeToMin(prefs.sleepTime || '22:30');
  const breakText = prefs.preferredBreakActivities || 'Water, stretch & rest eyes';
  const leisureText = prefs.entertainmentActivities || 'Anime, movie or guilt-free rest';

  const blocks: TimelineBlock[] = [];
  const prefix = `gen-${dayOfWeek}-${Date.now()}-${rotationOffset}`;

  const push = (
    cursor: number,
    title: string,
    category: TimelineBlock['category'],
    durationMinutes: number,
    priority: TimelineBlock['priority'] = 'medium',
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

  const coachStatus = getCoachStatus(getISTDateString(), dayType);
  const isCodingBuild = (subject: string, title: string) =>
    /\b(cad|onshape|robot|robotics|farmer buddy|quantara|esp32|wiring|prototype|coding build|new build|pcb|hardware)\b/i.test(
      `${subject} ${title}`
    );

  // Pick top pending tasks without duplicates (protecting Jan/Mar 2027 exam weeks from new coding builds)
  const rankedPending = scoreAndPrioritizeTasks(state)
    .filter((s) => !s.task.done)
    .filter(
      (s) =>
        !coachStatus.inExamWindow || !isCodingBuild(s.task.subject || '', s.task.title)
    )
    .sort((a, b) => b.score - a.score)
    .map((s) => ({ ...s.task, priority: s.computedPriority }));

  // Build queue honoring exact subject durations (never hardcoded 25!)
  const queue: Array<{
    title: string;
    subject: string;
    durationMinutes: number;
    priority: TimelineBlock['priority'];
    linkedTaskId?: string;
    deadline?: string;
    offlineAlternative: string;
  }> = rotationOffset === 0
    ? rankedPending.slice(0, 5).map((t) => ({
        title: t.title,
        subject: t.subject || 'Study',
        durationMinutes: t.durationMinutes || getPreferredDuration(t.subject || 'Study', prefs),
        priority: t.priority,
        linkedTaskId: t.id,
        deadline: t.deadline,
        offlineAlternative: `Notes / reading review: ${t.title}`,
      }))
    : [];

  // Fill remaining queue slots from nearest-exam syllabus chapters AND uploaded test PDFs
  const orderedSubjects = sortSubjectsByExamUrgency(state);
  if (orderedSubjects.length > 0 && queue.length < 4) {
    for (let i = 0; i < orderedSubjects.length && queue.length < 4; i++) {
      const sub = orderedSubjects[(i + rotationOffset) % orderedSubjects.length];
      const realChapters = sub.chapters.filter(
        (c) => c.status !== 'completed' && !c.title.toLowerCase().includes('add pt2 chapters')
      );
      const papers = [...(sub.testPapers ?? [])].sort((a, b) => {
        const aScore = a.attempts[0]?.percentage ?? -1;
        const bScore = b.attempts[0]?.percentage ?? -1;
        return aScore - bScore;
      });

      const alreadyQueued = queue.some((q) => q.subject === sub.name);
      if (alreadyQueued) continue;

      // Alternate between chapter revision and solving an uploaded test PDF when available
      const pickPaper = papers.length > 0 && (rotationOffset % 2 === 1 || realChapters.length === 0);
      if (pickPaper) {
        const paper = papers[rotationOffset % papers.length];
        queue.push({
          title: `${sub.shortName} Test PDF: ${paper.title}`,
          subject: sub.name,
          durationMinutes: getPreferredDuration(sub.name, prefs),
          priority: 'high',
          deadline: sub.examDate || state.preferences.examDate,
          offlineAlternative: `Solve ${paper.title} on paper under timed mode`,
        });
      } else if (realChapters.length > 0) {
        const realCh = realChapters[rotationOffset % realChapters.length];
        queue.push({
          title: `${sub.shortName}: ${realCh.title}`,
          subject: sub.name,
          durationMinutes: getPreferredDuration(sub.name, prefs),
          priority: realCh.status === 'needs-revision' || Boolean(sub.examDate) ? 'high' : 'medium',
          deadline: sub.examDate || state.preferences.examDate,
          offlineAlternative: `Revise ${realCh.title} summary & formulas on paper`,
        });
      }
    }
  }

  let studyScheduled = 0;

  if (dayType === 'school') {
    let cursor = Math.max(wakeMin, 6 * 60);
    cursor = push(cursor, 'Morning routine & breakfast', 'morning', 45, 'low', { urgent: true });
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

    cursor = sEnd;
    cursor = push(cursor, 'Lunch & unwind', 'meal', 45, 'low', { urgent: true });

    for (const item of queue) {
      if (studyScheduled + item.durationMinutes > maxStudyBudgetMin) continue;
      if (cursor + item.durationMinutes > sleepMin - 90) continue;
      const isLowMode = prefs.planningMode === 'low-energy';
      if (isLowMode && studyScheduled >= 60) break;

      cursor = push(
        cursor,
        item.title,
        subjectToCategory(item.subject),
        item.durationMinutes,
        item.priority,
        {
          linkedTaskId: item.linkedTaskId,
          deadline: item.deadline,
          offlineAlternative: item.offlineAlternative,
          urgent: item.priority === 'high',
        }
      );
      studyScheduled += item.durationMinutes;

      if (cursor + breakMins < sleepMin - 90) {
        cursor = push(cursor, 'Break & reset', 'break', breakMins, 'low', {
          offlineAlternative: breakText,
        });
      }
    }

    if (!coachStatus.inExamWindow && cursor + 25 <= sleepMin - 110) {
      cursor = push(
        cursor,
        `Scholarship (25m): ${coachStatus.dailyMicroTask}`,
        'study',
        25,
        'medium',
        { offlineAlternative: 'Draft 100 words of scholarship essay or practice Hiragana on paper' }
      );
    }

    const restStart = Math.max(cursor + 10, Math.min(19 * 60, sleepMin - 120));
    cursor = push(restStart, 'Mandatory offline rest (no screens)', 'leisure', 45, 'high', {
      urgent: true,
      offlineAlternative: leisureText,
    });

    cursor = Math.max(cursor, 20 * 60);
    if (cursor + 45 <= sleepMin) {
      push(cursor, 'Dinner & family time', 'family', 45, 'low', { urgent: true });
    }
  } else {
    let cursor = Math.max(wakeMin + 30, 8 * 60);
    cursor = push(cursor, 'Slow morning & breakfast', 'morning', 45, 'low', { urgent: true });

    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (studyScheduled + item.durationMinutes > maxStudyBudgetMin) continue;
      if (cursor >= 12 * 60 + 30 && cursor < 14 * 60) {
        cursor = push(13 * 60, 'Lunch & rest', 'meal', 60, 'low', { urgent: true });
      }
      if (cursor + item.durationMinutes > sleepMin - 90) continue;

      cursor = push(
        cursor,
        item.title,
        subjectToCategory(item.subject),
        item.durationMinutes,
        item.priority,
        {
          linkedTaskId: item.linkedTaskId,
          deadline: item.deadline,
          offlineAlternative: item.offlineAlternative,
          urgent: item.priority === 'high',
        }
      );
      studyScheduled += item.durationMinutes;

      if (i < queue.length - 1 && cursor + breakMins < sleepMin - 90) {
        cursor = push(cursor, 'Break & reset', 'break', Math.max(breakMins, 15), 'low', {
          offlineAlternative: breakText,
        });
      }
    }

    if (!blocks.some((b) => b.category === 'meal')) {
      push(13 * 60, 'Lunch & rest', 'meal', 60, 'low', { urgent: true });
    }
    if (!coachStatus.inExamWindow && cursor + 25 <= sleepMin - 110) {
      cursor = push(
        cursor,
        `Scholarship (25m): ${coachStatus.dailyMicroTask}`,
        'study',
        25,
        'medium',
        { offlineAlternative: 'Draft 100 words of scholarship essay or practice Hiragana on paper' }
      );
    }
    const restStart = Math.max(cursor + 15, dayType === 'exam' ? 18 * 60 + 45 : 18 * 60);
    if (restStart < sleepMin - 75) {
      push(restStart, 'Mandatory offline rest (no screens)', 'leisure', 45, 'high', {
        urgent: true,
        offlineAlternative: leisureText,
      });
    }
    push(20 * 60, 'Dinner & family time', 'family', 45, 'low', { urgent: true });
  }

  return blocks.sort((a, b) => a.time.localeCompare(b.time));
}

/**
 * Generates a full 7-day weekly timetable (Mon..Sun) aligned to exam dates,
 * incomplete syllabus chapters, and uploaded test PDFs.
 */
export function generateWeeklyExamTimetable(state: AppState): TimelineBlock[] {
  const baseDayType = state.preferences.dayType ?? 'school';
  const allBlocks: TimelineBlock[] = [];
  for (let dow = 0; dow < 7; dow++) {
    const dayTypeForDow: DayType =
      baseDayType === 'exam'
        ? 'exam'
        : dow === 6
          ? 'weekend'
          : dow === 5 && baseDayType === 'weekend'
            ? 'weekend'
            : baseDayType;
    const dayBlocks = generateSmartDayTimetable(state, dow, dayTypeForDow, dow);
    allBlocks.push(...dayBlocks);
  }
  return allBlocks;
}

/**
 * Reschedules a missed session into a real open slot today (or tomorrow if full)
 * WITHOUT duplicating tasks or piling up overdue guilt.
 */
export function rescheduleMissedBlock(
  timeline: TimelineBlock[],
  blockId: string,
  wakeTime = '06:00',
  sleepTime = '22:30',
  schoolEnd = '14:30',
  dayType: DayType = 'school'
): { updated: TimelineBlock[]; movedToDay: number; newTime: string } {
  const target = timeline.find((b) => b.id === blockId);
  if (!target) return { updated: timeline, movedToDay: getISTDayOfWeek(), newTime: '17:00' };

  const sameDayUsed = timeline
    .filter((b) => b.id !== blockId && !b.movedToTomorrow && b.dayOfWeek === target.dayOfWeek)
    .map((b) => ({ start: timeToMin(b.time), end: timeToMin(b.time) + b.durationMinutes }));

  const minStart =
    dayType === 'school' && target.dayOfWeek < 5
      ? Math.max(timeToMin(schoolEnd) + 30, timeToMin(wakeTime) + 60)
      : timeToMin(wakeTime) + 90;
  const maxEnd = timeToMin(sleepTime) - 45;

  // Try open slots on the SAME day first
  for (let start = minStart; start + target.durationMinutes <= maxEnd; start += 15) {
    const end = start + target.durationMinutes;
    const conflict = sameDayUsed.some((u) => start < u.end + 5 && end > u.start - 5);
    if (!conflict && start !== timeToMin(target.time)) {
      const newTime = minToTime(start);
      return {
        updated: timeline.map((b) =>
          b.id === blockId ? { ...b, time: newTime, missed: false, movedToTomorrow: false } : b
        ),
        movedToDay: target.dayOfWeek,
        newTime,
      };
    }
  }

  // Day is full → calmly move to TOMORROW without duplicating!
  const nextDay = (target.dayOfWeek + 1) % 7;
  const nextDayUsed = timeline
    .filter((b) => b.id !== blockId && !b.movedToTomorrow && b.dayOfWeek === nextDay)
    .map((b) => ({ start: timeToMin(b.time), end: timeToMin(b.time) + b.durationMinutes }));

  let chosen = nextDay < 5 && dayType === 'school' ? timeToMin(schoolEnd) + 45 : 9 * 60 + 30;
  for (let start = chosen; start + target.durationMinutes <= maxEnd; start += 15) {
    const end = start + target.durationMinutes;
    if (!nextDayUsed.some((u) => start < u.end + 5 && end > u.start - 5)) {
      chosen = start;
      break;
    }
  }

  const newTime = minToTime(chosen);
  return {
    updated: timeline.map((b) =>
      b.id === blockId
        ? { ...b, dayOfWeek: nextDay, time: newTime, missed: false, movedToTomorrow: false }
        : b
    ),
    movedToDay: nextDay,
    newTime,
  };
}
