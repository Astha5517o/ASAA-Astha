import { AppState, PriorityLevel, PriorityTask } from '../types';
import { getISTDateString } from './taskParser';

function parseDaysUntil(dateStr: string | undefined, todayYMD: string): number | null {
  if (!dateStr) return null;
  const trimmed = dateStr.trim();
  const today = new Date(`${todayYMD}T00:00:00+05:30`);
  let parsed: Date | null = null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    parsed = new Date(`${trimmed}T00:00:00+05:30`);
  } else if (!/\b\d{4}\b/.test(trimmed)) {
    const currentYear = Number(todayYMD.slice(0, 4)) || today.getFullYear();
    const withYear = new Date(`${trimmed} ${currentYear}`);
    if (!Number.isNaN(withYear.getTime())) {
      const diff = Math.round((withYear.getTime() - today.getTime()) / 86400000);
      parsed = diff < -30 ? new Date(`${trimmed} ${currentYear + 1}`) : withYear;
    }
  } else {
    const tryDate = new Date(trimmed);
    if (!Number.isNaN(tryDate.getTime())) parsed = tryDate;
  }
  if (!parsed || Number.isNaN(parsed.getTime())) return null;
  return Math.round((parsed.getTime() - today.getTime()) / 86400000);
}

export interface ScoredTask {
  task: PriorityTask;
  score: number;
  computedPriority: PriorityLevel;
  reason: string;
}

/**
 * Intelligent automatic priority engine.
 * Considers: exam dates, explicit deadlines, remaining syllabus, chapter difficulty,
 * subject confidence, dependencies, available time/energy. Never treats long = urgent,
 * and caps High priority so not everything feels urgent.
 */
export function scoreAndPrioritizeTasks(state: AppState): ScoredTask[] {
  const { tasks, subjects, preferences } = state;
  const today = getISTDateString();
  const pendingIds = new Set(tasks.filter((t) => !t.done).map((t) => t.id));
  const examDaysAway = parseDaysUntil(preferences.examDate, today);

  const scored: ScoredTask[] = tasks.map((task) => {
    if (task.done) {
      return { task, score: -1, computedPriority: task.priority, reason: 'Completed' };
    }

    let score = 15;
    const reasons: string[] = [];

    // 1. Explicit deadline proximity (strongest real urgency signal)
    const dueDays = parseDaysUntil(task.deadline, today);
    if (task.isDeadlineExplicit && dueDays !== null) {
      if (dueDays <= 0) {
        score += 55;
        reasons.push('due today');
      } else if (dueDays === 1) {
        score += 45;
        reasons.push('due tomorrow');
      } else if (dueDays <= 3) {
        score += 34;
        reasons.push(`due in ${dueDays}d`);
      } else if (dueDays <= 7) {
        score += 20;
        reasons.push(`due in ${dueDays}d`);
      } else {
        score += 5;
      }
    } else if (task.deadline) {
      score += 22;
      reasons.push(`due ${task.deadline}`);
    }

    // 2. Subject exam date & remaining syllabus
    const matchingSubject = subjects.find(
      (s) =>
        s.name.toLowerCase() === (task.subject || '').toLowerCase() ||
        s.shortName.toLowerCase() === (task.subject || '').toLowerCase()
    );

    if (matchingSubject) {
      const subExamDays = parseDaysUntil(matchingSubject.examDate, today) ?? examDaysAway;
      if (subExamDays !== null && subExamDays >= 0 && subExamDays <= 14) {
        score += Math.max(8, 28 - subExamDays * 1.5);
        reasons.push(`exam in ${subExamDays}d`);
      }

      const realChapters = matchingSubject.chapters.filter(
        (c) => !c.title.toLowerCase().includes('add pt2 chapters')
      );
      if (realChapters.length > 0) {
        const incomplete = realChapters.filter((c) => c.status !== 'completed').length;
        const ratio = incomplete / realChapters.length;
        if (ratio >= 0.7) {
          score += 12;
          reasons.push('large remaining syllabus');
        } else if (ratio >= 0.4) {
          score += 6;
        }
      }

      if (task.linkedChapterId) {
        const ch = matchingSubject.chapters.find((c) => c.id === task.linkedChapterId);
        if (ch?.difficulty === 'hard') {
          score += 10;
          reasons.push('challenging chapter');
        }
        if (ch && (ch.status === 'needs-revision' || ch.mistakesCount > 0)) {
          score += 12;
          reasons.push('needs revision');
        }
      }
    }

    // 3. Confidence level (lower confidence raises priority gently)
    const conf =
      (task.subject && preferences.subjectConfidence?.[task.subject]) ||
      (matchingSubject && preferences.subjectConfidence?.[matchingSubject.name]);
    if (conf === 'low') {
      score += 14;
      reasons.push('focus subject');
    } else if (conf === 'medium') {
      score += 5;
    }

    // 4. Dependencies (if another pending task depends on this one, boost it; if blocked, lower slightly)
    const blocksOther = tasks.some((other) => !other.done && other.dependsOnTaskId === task.id);
    if (blocksOther) {
      score += 16;
      reasons.push('unblocks next step');
    }
    if (task.dependsOnTaskId && pendingIds.has(task.dependsOnTaskId)) {
      score -= 18;
      reasons.push('waiting on earlier step');
    }

    // 5. Working date relevance (gentle nudge, NOT treated as a deadline)
    const workDays = parseDaysUntil(task.workingDate, today);
    if (workDays !== null) {
      if (workDays === 0) score += 8;
      else if (workDays === 1) score += 4;
      else if (workDays > 3) score -= 6;
    }

    // 6. OS priority guardrails: academics & weak PCM first, Farmer Buddy flagship, Robotics/ASAA only when under control
    const subjLower = (task.subject || '').toLowerCase();
    const titleLower = task.title.toLowerCase();
    const isPCM = /physics|chemistry|math/.test(subjLower) || /physics|chemistry|math|ncert/.test(titleLower);
    const isCSAI = /computer science|\bcs\b|artificial intelligence|\bai\b/.test(subjLower);
    const isFarmerBuddy = /farmer buddy/.test(subjLower) || /farmer buddy/.test(titleLower);
    const isSecondaryBuild = /robotics|asaa/.test(subjLower) || /robot|asaa/.test(titleLower);

    if (isPCM) {
      score += 10;
      reasons.push('core PCM priority');
    } else if (isCSAI) {
      score += 6;
      reasons.push('CS/AI schoolwork');
    } else if (isFarmerBuddy) {
      score += 4;
      reasons.push('flagship project milestone');
    } else if (isSecondaryBuild) {
      const hasUrgentAcademic = tasks.some(
        (other) =>
          !other.done &&
          /physics|chemistry|math/.test((other.subject || '').toLowerCase()) &&
          other.isDeadlineExplicit
      );
      if (hasUrgentAcademic || preferences.dayType === 'exam') {
        score -= 12;
        reasons.push('after core academics');
      }
    }

    // 7. Energy & adaptive mode alignment (never confuses long task with urgent task!)
    if (preferences.energyLevel === 'low' || preferences.planningMode === 'low-energy') {
      if (task.durationMinutes <= 45) score += 8;
    } else if (preferences.planningMode === 'busy-noisy') {
      const text = `${task.title} ${task.subject || ''}`.toLowerCase();
      if (/read|note|flashcard|plan|english|doc|revision|chemistry/.test(text)) {
        score += 10;
        reasons.push('noisy-home friendly');
      }
    }

    // Note: intentionally NO duration boost — long tasks are NOT automatically urgent.

    return {
      task,
      score,
      computedPriority: 'medium' as PriorityLevel,
      reason: reasons.slice(0, 2).join(' · ') || 'Balanced schedule priority',
    };
  });

  // Sort pending by score desc to assign High / Medium / Low sensibly (prevent all-High!)
  const pendingScored = scored
    .filter((s) => !s.task.done)
    .sort((a, b) => b.score - a.score);

  const highCap = Math.max(1, Math.min(3, Math.ceil(pendingScored.length * 0.35)));
  pendingScored.forEach((entry, idx) => {
    if (entry.score >= 52 || (idx < highCap && entry.score >= 38)) {
      entry.computedPriority = 'high';
    } else if (entry.score >= 22) {
      entry.computedPriority = 'medium';
    } else {
      entry.computedPriority = 'low';
    }
  });

  return scored;
}

export function recalculateAllTaskPriorities(state: AppState): PriorityTask[] {
  const results = scoreAndPrioritizeTasks(state);
  const byId = new Map(results.map((r) => [r.task.id, r]));
  return state.tasks.map((task) => {
    const r = byId.get(task.id);
    if (!r || task.done) return task;
    return {
      ...task,
      priority: r.computedPriority,
      priorityReason: r.reason,
    };
  });
}

function deriveOutcomeFields(
  task: PriorityTask,
  reason: string,
  state: AppState
): Pick<PriorityTask, 'whyItMatters' | 'expectedOutcome' | 'evidenceToSave'> {
  const subj = (task.subject || task.category || '').toLowerCase();
  const title = task.title.toLowerCase();

  if (task.whyItMatters && task.expectedOutcome && task.evidenceToSave) {
    return {
      whyItMatters: task.whyItMatters,
      expectedOutcome: task.expectedOutcome,
      evidenceToSave: task.evidenceToSave,
    };
  }

  if (/physics|chemistry|math/.test(subj) || /physics|chemistry|math|ncert/.test(title)) {
    const conf = state.preferences.subjectConfidence?.[task.subject || ''];
    return {
      whyItMatters:
        task.whyItMatters ||
        (conf === 'low'
          ? `${task.subject || 'PCM'} is currently a weaker subject and drives your 95%+ CBSE goal.`
          : `Core CBSE PCM foundation needed for Class 11 exams and scholarship tests (${reason}).`),
      expectedOutcome:
        task.expectedOutcome ||
        task.objective ||
        'Complete active recall + solve practice questions without peeking at solutions.',
      evidenceToSave:
        task.evidenceToSave || 'Log practiced count, mistakes noted, or test score in Study.',
    };
  }

  if (/computer science|\bcs\b|artificial intelligence|\bai\b/.test(subj)) {
    return {
      whyItMatters:
        task.whyItMatters || 'Protects your Class 11 CS/AI grade and underpins your CS bachelor’s goal.',
      expectedOutcome:
        task.expectedOutcome || task.objective || 'Run or write working code/notes for the topic.',
      evidenceToSave: task.evidenceToSave || 'Save working notebook/code or mark chapter practice count.',
    };
  }

  if (/farmer buddy/.test(subj) || /farmer buddy/.test(title)) {
    return {
      whyItMatters:
        task.whyItMatters || 'Your flagship technical project for scholarship portfolios and interviews.',
      expectedOutcome:
        task.expectedOutcome || task.objective || 'Complete one testable milestone or log real sensor data.',
      evidenceToSave:
        task.evidenceToSave || 'Commit update to GitHub, save test readings, or attach photo/video to Evidence Vault.',
    };
  }

  if (/scholarship|mext|gks|cgs|taiwan|essay|cv|sop|certificate/.test(`${subj} ${title}`)) {
    return {
      whyItMatters:
        task.whyItMatters || 'Moves your verified 2028 fully funded scholarship application forward.',
      expectedOutcome:
        task.expectedOutcome || task.objective || 'Verify one official rule or finish one documented requirement.',
      evidenceToSave:
        task.evidenceToSave || 'Upload verified PDF/link to Evidence Vault with verification date.',
    };
  }

  if (/robot|quantara|asaa/.test(`${subj} ${title}`)) {
    return {
      whyItMatters:
        task.whyItMatters || 'Secondary/core build kept focused once priority academics are on track.',
      expectedOutcome:
        task.expectedOutcome || task.objective || 'Finish one measurable step without exceeding the planned block.',
      evidenceToSave:
        task.evidenceToSave || 'Add brief test log, CAD snapshot, or milestone update to Projects.',
    };
  }

  return {
    whyItMatters: task.whyItMatters || `Supports steady weekly progress (${reason}).`,
    expectedOutcome:
      task.expectedOutcome || task.objective || 'Complete the task cleanly within its planned window.',
    evidenceToSave: task.evidenceToSave || 'Mark done and jot one takeaway or artifact if worth keeping.',
  };
}

export function getTopPriorities(state: AppState, limit = 5): PriorityTask[] {
  const scored = scoreAndPrioritizeTasks(state)
    .filter((s) => !s.task.done)
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit));
  return scored.map((s) => {
    const outcomes = deriveOutcomeFields(s.task, s.reason, state);
    return {
      ...s.task,
      priority: s.computedPriority,
      priorityReason: s.reason,
      ...outcomes,
    };
  });
}

export function getTopThreePriorities(state: AppState): PriorityTask[] {
  return getTopPriorities(state, 3);
}
