import {
  AppState,
  PriorityTask,
  StudyChapter,
  StudySubject,
} from '../types';

export interface NextRecommendation {
  title: string;
  reason: string;
  subject: string;
  durationMinutes: number;
  objective: string;
  linkedTaskId?: string;
}

export function getNextTaskRecommendation(state: AppState): NextRecommendation {
  const { tasks, timeline, preferences, subjects } = state;
  const hour = new Date().getHours();
  const pendingTasks = tasks.filter((t) => !t.done);
  const energy = preferences.energyLevel;
  const mode = preferences.planningMode;

  if (pendingTasks.length === 0) {
    const rev = getRevisionRecommendations(subjects)[0];
    if (rev) {
      return {
        title: `${rev.subjectName}: ${rev.chapter.title}`,
        reason: rev.reason,
        subject: rev.subjectName,
        durationMinutes: energy === 'low' ? 15 : 25,
        objective: rev.chapter.objective || 'Calm revision session',
      };
    }
    return {
      title: 'Calm break & plan reset',
      reason: 'All priority tasks for today are done. Take a breather.',
      subject: 'Wellness',
      durationMinutes: 15,
      objective: 'Drink water, stretch, and rest your eyes',
    };
  }

  // Score each pending task gently based on priority, deadline, duration, energy, mode, and time of day
  const scored = pendingTasks.map((task) => {
    let score = 0;
    if (task.priority === 'high') score += 30;
    if (task.priority === 'medium') score += 18;
    if (task.priority === 'low') score += 8;

    if (task.deadline) {
      score += 22;
    }

    if (energy === 'low' || mode === 'low-energy') {
      score += task.durationMinutes <= 25 ? 20 : -5;
    } else if (energy === 'high' && hour >= 7 && hour <= 12) {
      if (task.subject === 'Physics' || task.subject === 'Maths' || task.subject === 'Chemistry') {
        score += 14;
      }
    }

    if (mode === 'busy-noisy') {
      if (task.category === 'Study' || task.subject === 'Chemistry' || task.subject === 'English') {
        score += 12;
      }
    }

    if (hour >= 15 && hour <= 18 && task.category === 'Project') {
      score += 12;
    }

    const onTodaySchedule = timeline.some(
      (b) => !b.done && !b.movedToTomorrow && b.linkedTaskId === task.id
    );
    if (onTodaySchedule) score += 10;

    return { task, score };
  });

  scored.sort((a, b) => b.score - a.score);
  const top: PriorityTask = scored[0].task;

  const reasons: string[] = [];
  if (top.priority === 'high') reasons.push('high priority');
  if (top.deadline) reasons.push(`due ${top.deadline}`);
  if (energy === 'low' || mode === 'low-energy') reasons.push('gentle short session');
  else if (mode === 'busy-noisy') reasons.push('fits a busy home');
  else reasons.push('best fit for right now');

  return {
    title: top.title,
    reason: reasons.join(' · '),
    subject: top.subject || 'Focus',
    durationMinutes: energy === 'low' ? Math.min(20, top.durationMinutes || 20) : (top.durationMinutes || 25),
    objective: top.objective || `Make calm progress on ${top.title}`,
    linkedTaskId: top.id,
  };
}

export interface RevisionSuggestion {
  subjectId: string;
  subjectName: string;
  chapter: StudyChapter;
  urgencyScore: number;
  reason: string;
}

export function getRevisionRecommendations(subjects: StudySubject[]): RevisionSuggestion[] {
  const list: RevisionSuggestion[] = [];
  for (const subject of subjects) {
    for (const ch of subject.chapters) {
      if (ch.title.toLowerCase().includes('add pt2 chapters')) continue;
      let score = 0;
      const reasons: string[] = [];
      if (ch.status === 'needs-revision') {
        score += 45;
        reasons.push('Marked needs revision');
      } else if (ch.status === 'learning') {
        score += 30;
        reasons.push('Currently learning');
      } else if (ch.status === 'practising') {
        score += 25;
        reasons.push('Active practice');
      } else if (ch.status === 'not-started') {
        score += 20;
        reasons.push('Not started yet');
      } else {
        score += 5;
      }

      if (ch.mistakesCount > 0) {
        score += Math.min(25, ch.mistakesCount * 6);
        reasons.push(`${ch.mistakesCount} mistake${ch.mistakesCount > 1 ? 's' : ''} logged`);
      }
      if (ch.difficulty === 'hard') {
        score += 15;
        reasons.push('Challenging topic');
      }
      if (ch.status !== 'completed' && !ch.lastRevisedAt) {
        score += 8;
      }

      if (ch.status !== 'completed' || ch.mistakesCount > 0) {
        list.push({
          subjectId: subject.id,
          subjectName: subject.name,
          chapter: ch,
          urgencyScore: score,
          reason: reasons.slice(0, 2).join(' · ') || 'Scheduled check-in',
        });
      }
    }
  }
  return list.sort((a, b) => b.urgencyScore - a.urgencyScore).slice(0, 5);
}

export function suggestAlternativeTime(
  existingTimes: string[],
  wakeTime = '06:00',
  sleepTime = '22:30'
): string {
  const usedMinutes = existingTimes.map((t) => {
    const [h, m] = t.split(':').map(Number);
    return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
  });
  const [wh] = wakeTime.split(':').map(Number);
  const [sh] = sleepTime.split(':').map(Number);
  const start = Math.max(8, (Number.isNaN(wh) ? 6 : wh) + 1) * 60;
  const end = Math.min(21, (Number.isNaN(sh) ? 22 : sh) - 1) * 60;

  // Prefer calm open slots with buffer around meals & breaks
  const candidates = [10 * 60 + 45, 11 * 60 + 30, 15 * 60 + 15, 16 * 60 + 45, 17 * 60 + 30, 19 * 60 + 15];
  for (const c of candidates) {
    if (c < start || c > end) continue;
    const conflict = usedMinutes.some((u) => Math.abs(u - c) < 40);
    if (!conflict) {
      return `${String(Math.floor(c / 60)).padStart(2, '0')}:${String(c % 60).padStart(2, '0')}`;
    }
  }
  return '19:15';
}
