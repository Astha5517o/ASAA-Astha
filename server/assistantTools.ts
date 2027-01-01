import { GoogleGenAI } from '@google/genai';

export interface SanitizedAddedTask {
  title: string;
  subject: string;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'low';
  workingDate: string;
  deadline?: string;
  isDeadlineExplicit: boolean;
  suggestedTime?: string;
  addToTodaySchedule: boolean;
  objective?: string;
  whyItMatters?: string;
}

export interface SearchSource {
  title: string;
  url: string;
}

export type SanitizedTaskAction =
  | {
      kind: 'update-task';
      taskId?: string;
      matchTitle?: string;
      title?: string;
      subject?: string;
      durationMinutes?: number;
      priority?: 'high' | 'medium' | 'low';
      done?: boolean;
      workingDate?: string;
      deadline?: string;
      suggestedTime?: string;
      objective?: string;
      whyItMatters?: string;
    }
  | {
      kind: 'delete-task';
      taskId?: string;
      matchTitle?: string;
    }
  | {
      kind: 'manage-block';
      operation: 'add' | 'update' | 'delete';
      dayOfWeek?: number;
      blockId?: string;
      matchTitle?: string;
      title?: string;
      time?: string;
      durationMinutes?: number;
      done?: boolean;
      priority?: 'high' | 'medium' | 'low';
      category?: string;
    }
  | {
      kind: 'manage-study';
      subjectName: string;
      chapterTitle?: string;
      chapterId?: string;
      status?: 'not-started' | 'learning' | 'practising' | 'needs-revision' | 'completed';
      weakTopics?: string;
      testScoreNote?: string;
      errorNotes?: string;
      examDate?: string;
      subtopics?: string[];
      addIfMissing?: boolean;
    }
  | {
      kind: 'set-datesheet';
      examLabel?: string;
      overallExamDate?: string;
      subjectExams: Array<{
        subjectName: string;
        examDate: string;
      }>;
    }
  | {
      kind: 'apply-weekly-timetable';
      replaceStudyBlocks: boolean;
      blocks: Array<{
        dayOfWeek: number;
        time: string;
        title: string;
        durationMinutes: number;
        category: string;
        priority: 'high' | 'medium' | 'low';
        linkedPaperTitle?: string;
      }>;
    }
  | {
      kind: 'manage-project';
      projectNameOrId: string;
      operation: 'add-card' | 'add-milestone' | 'toggle-milestone' | 'add-journal';
      text: string;
      area?: string;
    }
  | {
      kind: 'update-preferences';
      energyLevel?: 'low' | 'medium' | 'high';
      planningMode?: 'normal' | 'low-energy' | 'busy-noisy';
      dayType?: 'school' | 'holiday' | 'exam' | 'weekend';
    }
  | {
      kind: 'save-memory';
      category: 'routine' | 'weak-topic' | 'exam-tip' | 'sleep-energy' | 'goal' | 'note';
      text: string;
    };

export const ASSISTANT_FUNCTION_TOOLS = [
  {
    type: 'function' as const,
    name: 'research_web',
    description:
      'Search the web in real time using Google Search (and optionally read a specific URL) to research scholarships, official deadlines, syllabus topics, technical engineering/coding questions, ESP32/CAD steps, or general questions. Call this BEFORE creating research-based tasks when factual/up-to-date verification is needed.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Clear web search query or research question.',
        },
        url: {
          type: 'string',
          description: 'Optional specific HTTPS URL to read and summarize.',
        },
      },
      required: ['query'],
    },
  },
  {
    type: 'function' as const,
    name: 'add_task_to_planner',
    description:
      'Add one concrete study, homework, scholarship, project, test-paper practice, research follow-up, or personal task directly into the student\'s ASAA to-do list/planner (and optionally today\'s timetable). Call this once per task whenever the user asks to add, create, schedule, remind, or save a task—or when building an exam study plan with uploaded test PDFs.',
    parameters: {
      type: 'object',
      properties: {
        title: {
          type: 'string',
          description: 'Clear actionable task title (e.g., "Practice Physics paper: PT1 Gravitation" or "Call Anita about notes").',
        },
        subject: {
          type: 'string',
          description:
            'Subject or area: Physics, Chemistry, Mathematics, Computer Science, Artificial Intelligence, English, Robotics, Farmer Buddy, QUANTARA, Scholarship, Research, or Personal.',
        },
        durationMinutes: {
          type: 'number',
          description:
            'Estimated duration in minutes (5-240). Respect preferences (~45-60m PCM, ~25m daily scholarship micro-task, ~60-90m CAD/project, ~15-30m quick personal item).',
        },
        priority: {
          type: 'string',
          enum: ['high', 'medium', 'low'],
          description: 'Task priority level.',
        },
        workingDate: {
          type: 'string',
          description: 'Optional working date as YYYY-MM-DD in Asia/Kolkata timezone.',
        },
        deadline: {
          type: 'string',
          description: 'Actual deadline or exam date YYYY-MM-DD ONLY if explicitly stated by the user, in their uploaded date sheet, or verified online.',
        },
        suggestedTime: {
          type: 'string',
          description: 'Optional 24-hour HH:MM slot (e.g. "18:30") if a time was asked for.',
        },
        addToTodaySchedule: {
          type: 'boolean',
          description: 'True if the task should also be placed onto today\'s timetable.',
        },
        objective: {
          type: 'string',
          description: 'Optional specific outcome, chapter focus, or uploaded test PDF to solve.',
        },
        whyItMatters: {
          type: 'string',
          description: 'Optional short reason why this task matters.',
        },
      },
      required: ['title', 'subject', 'durationMinutes'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_task_in_planner',
    description:
      'Edit, rename, reschedule, reprioritize, change duration, mark completed/incomplete, or update notes on an EXISTING task in the ASAA planner. Identify the task using its exact id from context ("taskId") or its title ("matchTitle").',
    parameters: {
      type: 'object',
      properties: {
        taskId: {
          type: 'string',
          description: 'Exact task id from pendingTasks context if available.',
        },
        matchTitle: {
          type: 'string',
          description: 'Existing task title (or key phrase) to match if taskId is omitted.',
        },
        title: { type: 'string', description: 'New task title.' },
        subject: { type: 'string', description: 'New subject or area.' },
        durationMinutes: { type: 'number', description: 'Updated duration in minutes.' },
        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        done: { type: 'boolean', description: 'Set true to mark task completed, false to reopen.' },
        workingDate: { type: 'string', description: 'New YYYY-MM-DD working date.' },
        deadline: {
          type: 'string',
          description: 'New YYYY-MM-DD deadline, or empty string "" to remove deadline.',
        },
        suggestedTime: { type: 'string', description: 'Updated 24h HH:MM time slot.' },
        objective: { type: 'string', description: 'Updated task objective or notes.' },
        whyItMatters: { type: 'string', description: 'Updated rationale.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'delete_task_from_planner',
    description:
      'Delete or remove an existing task from the student\'s ASAA planner/to-do list using taskId or matchTitle.',
    parameters: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: 'Exact task id from context.' },
        matchTitle: { type: 'string', description: 'Existing task title to match and remove.' },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'manage_schedule_block',
    description:
      'Add, edit/reschedule/mark done, or delete a single time block on My Day timetable for today or a specific dayOfWeek (0=Mon..6=Sun). For building a full week schedule, prefer apply_weekly_timetable.',
    parameters: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          enum: ['add', 'update', 'delete'],
          description: 'Whether to add a new block, update an existing block, or delete a block.',
        },
        dayOfWeek: {
          type: 'number',
          description: 'Optional weekday index: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun. Defaults to today.',
        },
        blockId: { type: 'string', description: 'Exact block id from todayTimeline or weeklyTimeline context (for update/delete).' },
        matchTitle: { type: 'string', description: 'Block title to match (for update/delete).' },
        title: { type: 'string', description: 'Block title (required for add, optional for update).' },
        time: { type: 'string', description: '24-hour HH:MM start time (e.g., "19:00").' },
        durationMinutes: { type: 'number', description: 'Duration in minutes.' },
        done: { type: 'boolean', description: 'Mark block completed or not.' },
        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
        category: {
          type: 'string',
          enum: ['study', 'science', 'chemistry', 'robotics', 'break', 'walk', 'meal', 'family', 'leisure', 'custom'],
        },
      },
      required: ['operation'],
    },
  },
  {
    type: 'function' as const,
    name: 'set_exam_datesheet',
    description:
      'Save the student\'s exam name, overall exam start date, and per-subject exam dates from a pasted or uploaded date sheet into their Study & Profile state.',
    parameters: {
      type: 'object',
      properties: {
        examLabel: {
          type: 'string',
          description: 'Short exam window label, e.g. "PT2 Exams" or "January Exams".',
        },
        overallExamDate: {
          type: 'string',
          description: 'First exam date in YYYY-MM-DD format (e.g. "2027-01-11").',
        },
        subjectExams: {
          type: 'array',
          description: 'Per-subject exam dates from the date sheet.',
          items: {
            type: 'object',
            properties: {
              subjectName: {
                type: 'string',
                description: 'Subject name (Physics, Chemistry, Mathematics, Computer Science, Artificial Intelligence, English, etc.).',
              },
              examDate: {
                type: 'string',
                description: 'Exam date as YYYY-MM-DD (or short date label if exact year unclear).',
              },
            },
            required: ['subjectName', 'examDate'],
          },
        },
      },
      required: ['subjectExams'],
    },
  },
  {
    type: 'function' as const,
    name: 'apply_weekly_timetable',
    description:
      'Build or replace the student\'s 7-day weekly timetable (Mon=0 through Sun=6) in My Day based on their syllabus chapters, exam datesheet, school timings, and uploaded test PDFs. Schedule specific uploaded test PDF names in pre-exam slots.',
    parameters: {
      type: 'object',
      properties: {
        replaceStudyBlocks: {
          type: 'boolean',
          description: 'Set true to replace uncompleted study blocks on the scheduled days cleanly without duplicating old study blocks (keeps completed blocks and routine meals/breaks).',
        },
        blocks: {
          type: 'array',
          description: 'Time blocks across Mon (0) to Sun (6). Aim for realistic non-overlapping blocks respecting school hours and mandatory 45m evening rest.',
          items: {
            type: 'object',
            properties: {
              dayOfWeek: {
                type: 'number',
                description: '0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun.',
              },
              time: {
                type: 'string',
                description: '24-hour HH:MM start time (e.g. "16:00").',
              },
              title: {
                type: 'string',
                description: 'Actionable block title, referencing specific chapters or uploaded test paper names (e.g. "Maths: Solve Probability Test PDF").',
              },
              durationMinutes: {
                type: 'number',
                description: 'Duration in minutes (15-180). Respect preferred subject durations (~45-60m).',
              },
              category: {
                type: 'string',
                enum: ['study', 'science', 'chemistry', 'robotics', 'break', 'walk', 'meal', 'family', 'leisure', 'custom'],
              },
              priority: {
                type: 'string',
                enum: ['high', 'medium', 'low'],
              },
              linkedPaperTitle: {
                type: 'string',
                description: 'Optional exact title of an uploaded test PDF from savedTestPapers to practice in this block.',
              },
            },
            required: ['dayOfWeek', 'time', 'title', 'durationMinutes', 'category', 'priority'],
          },
        },
      },
      required: ['replaceStudyBlocks', 'blocks'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_study_chapter',
    description:
      'Update a chapter\'s progress status, weak topics, subtopics, test score note, or error notes in the Study & Syllabus tracker—or add chapters parsed from a user\'s pasted/uploaded syllabus.',
    parameters: {
      type: 'object',
      properties: {
        subjectName: {
          type: 'string',
          description: 'Subject name: Physics, Chemistry, Mathematics, Computer Science, Artificial Intelligence, or English.',
        },
        chapterId: { type: 'string', description: 'Chapter id from context if known.' },
        chapterTitle: { type: 'string', description: 'Chapter title to update or add.' },
        status: {
          type: 'string',
          enum: ['not-started', 'learning', 'practising', 'needs-revision', 'completed'],
        },
        weakTopics: { type: 'string', description: 'Comma-separated weak subtopics to practice.' },
        subtopics: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional subtopics from the syllabus.',
        },
        examDate: {
          type: 'string',
          description: 'Optional YYYY-MM-DD exam date for this subject.',
        },
        testScoreNote: { type: 'string', description: 'Optional test score note.' },
        errorNotes: { type: 'string', description: 'Optional mistake log note.' },
        addIfMissing: { type: 'boolean', description: 'Set true to add this chapter if not already listed.' },
      },
      required: ['subjectName'],
    },
  },
  {
    type: 'function' as const,
    name: 'manage_project_item',
    description:
      'Add a Kanban card, add or toggle a milestone, or save a journal note on one of the student\'s projects (Farmer Buddy, Robotics, QUANTARA, ASAA).',
    parameters: {
      type: 'object',
      properties: {
        projectNameOrId: {
          type: 'string',
          description: 'Project id or name (e.g., "Farmer Buddy", "Robotics", "QUANTARA", "ASAA").',
        },
        operation: {
          type: 'string',
          enum: ['add-card', 'add-milestone', 'toggle-milestone', 'add-journal'],
        },
        text: {
          type: 'string',
          description: 'Card title, milestone title, or journal note text.',
        },
        area: {
          type: 'string',
          description: 'Optional area tag for Kanban cards (e.g., CAD, Firmware, Hardware, Docs).',
        },
      },
      required: ['projectNameOrId', 'operation', 'text'],
    },
  },
  {
    type: 'function' as const,
    name: 'update_daily_preferences',
    description:
      'Update the student\'s current energy level, planning mode (normal / low-energy / busy-noisy), or day type (school / holiday / exam / weekend).',
    parameters: {
      type: 'object',
      properties: {
        energyLevel: { type: 'string', enum: ['low', 'medium', 'high'] },
        planningMode: { type: 'string', enum: ['normal', 'low-energy', 'busy-noisy'] },
        dayType: { type: 'string', enum: ['school', 'holiday', 'exam', 'weekend'] },
      },
    },
  },
  {
    type: 'function' as const,
    name: 'save_long_term_memory',
    description:
      'Save a durable, helpful fact to the student\'s long-term memory (synced across devices) so ASAA remembers it in future day plans, late-night check-ins, and study sessions. Use whenever the student shares routines (e.g., stays home certain days, wakes at 9 AM), recurring weak topics/mistakes, sleep habits, exam tips, or explicit "remember this" notes.',
    parameters: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          enum: ['routine', 'weak-topic', 'exam-tip', 'sleep-energy', 'goal', 'note'],
          description: 'Type of memory to store.',
        },
        text: {
          type: 'string',
          description: 'Concise 1-sentence factual memory (max 180 chars).',
        },
      },
      required: ['category', 'text'],
    },
  },
];

export async function runWebResearch(
  ai: GoogleGenAI,
  query: string,
  url?: string
): Promise<{ summary: string; sources: SearchSource[] }> {
  const safeQuery = query.trim().slice(0, 600);
  const safeUrl = url && /^https?:\/\/\S+$/i.test(url.trim()) ? url.trim() : '';
  const tools: Array<{ type: 'google_search' } | { type: 'url_context' }> = safeUrl
    ? [{ type: 'google_search' }, { type: 'url_context' }]
    : [{ type: 'google_search' }];

  const prompt = safeUrl
    ? `Research this query thoroughly using the provided URL and Google Search. Give concise factual bullets (dates, eligibility, requirements, steps): "${safeQuery}" URL: ${safeUrl}`
    : `Search the web and give concise factual findings (official dates, requirements, facts, key takeaways) for: "${safeQuery}"`;

  let resp;
  try {
    resp = await ai.interactions.create({
      model: 'gemini-helium',
      input: prompt,
      tools,
      store: false,
    });
  } catch {
    resp = await ai.interactions.create({
      model: 'gemini-3.5-flash-lite',
      input: prompt,
      tools: [{ type: 'google_search' }],
      store: false,
    });
  }

  const sources: SearchSource[] = [];
  const seen = new Set<string>();
  for (const rawStep of resp.steps ?? []) {
    if (!rawStep || typeof rawStep !== 'object') continue;
    const step = rawStep as { type?: string; result?: unknown };
    if (step.type === 'google_search_result' && Array.isArray(step.result)) {
      for (const item of step.result) {
        if (item && typeof item === 'object') {
          const rec = item as { url?: unknown; title?: unknown };
          const link = typeof rec.url === 'string' ? rec.url.trim() : '';
          if (link && !seen.has(link)) {
            seen.add(link);
            sources.push({
              url: link,
              title: typeof rec.title === 'string' && rec.title.trim() ? rec.title.trim() : link,
            });
          }
        }
      }
    }
  }

  return {
    summary: resp.output_text?.trim() || 'No detailed summary returned.',
    sources: sources.slice(0, 6),
  };
}

function cleanPriority(val: unknown): 'high' | 'medium' | 'low' | undefined {
  if (typeof val !== 'string') return undefined;
  const p = val.toLowerCase().trim();
  if (p === 'high' || p === 'medium' || p === 'low') return p;
  return undefined;
}

function cleanDuration(val: unknown): number | undefined {
  if (val === undefined || val === null) return undefined;
  const n = Number(val);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(5, Math.min(240, Math.round(n)));
}

function cleanDate(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : undefined;
}

function cleanTime(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const s = val.trim();
  const m = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return undefined;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return undefined;
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function executeAssistantToolCall(
  name: string,
  args: Record<string, unknown>,
  todayIST: string
): {
  addedTask?: SanitizedAddedTask;
  taskAction?: SanitizedTaskAction;
  resultObj: Record<string, unknown>;
} {
  if (name === 'add_task_to_planner') {
    const title = String(args.title || '').trim().slice(0, 140);
    if (!title) {
      return { resultObj: { status: 'error', reason: 'Missing task title' } };
    }
    const durationMinutes = cleanDuration(args.durationMinutes) ?? 45;
    const priority = cleanPriority(args.priority) ?? 'medium';
    const workingDate = cleanDate(args.workingDate) ?? todayIST;
    const deadline = cleanDate(args.deadline);
    const suggestedTime = cleanTime(args.suggestedTime);
    const objective =
      typeof args.objective === 'string' && args.objective.trim()
        ? args.objective.trim().slice(0, 280)
        : undefined;
    const whyItMatters =
      typeof args.whyItMatters === 'string' && args.whyItMatters.trim()
        ? args.whyItMatters.trim().slice(0, 240)
        : undefined;

    const addedTask: SanitizedAddedTask = {
      title,
      subject: String(args.subject || 'Personal').trim().slice(0, 60) || 'Personal',
      durationMinutes,
      priority,
      workingDate,
      deadline,
      isDeadlineExplicit: Boolean(deadline),
      suggestedTime,
      addToTodaySchedule: Boolean(args.addToTodaySchedule || suggestedTime),
      objective,
      whyItMatters,
    };
    return {
      addedTask,
      resultObj: { status: 'added', task: addedTask },
    };
  }

  if (name === 'update_task_in_planner') {
    const taskId = typeof args.taskId === 'string' && args.taskId.trim() ? args.taskId.trim() : undefined;
    const matchTitle =
      typeof args.matchTitle === 'string' && args.matchTitle.trim() ? args.matchTitle.trim().slice(0, 140) : undefined;
    if (!taskId && !matchTitle) {
      return { resultObj: { status: 'error', reason: 'Provide taskId or matchTitle to update a task.' } };
    }
    const action: SanitizedTaskAction = {
      kind: 'update-task',
      taskId,
      matchTitle,
      title: typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 140) : undefined,
      subject: typeof args.subject === 'string' && args.subject.trim() ? args.subject.trim().slice(0, 60) : undefined,
      durationMinutes: cleanDuration(args.durationMinutes),
      priority: cleanPriority(args.priority),
      done: typeof args.done === 'boolean' ? args.done : undefined,
      workingDate: cleanDate(args.workingDate),
      deadline: args.deadline === '' ? '' : cleanDate(args.deadline),
      suggestedTime: cleanTime(args.suggestedTime),
      objective: typeof args.objective === 'string' ? args.objective.trim().slice(0, 280) : undefined,
      whyItMatters: typeof args.whyItMatters === 'string' ? args.whyItMatters.trim().slice(0, 240) : undefined,
    };
    return {
      taskAction: action,
      resultObj: { status: 'updated', action },
    };
  }

  if (name === 'delete_task_from_planner') {
    const taskId = typeof args.taskId === 'string' && args.taskId.trim() ? args.taskId.trim() : undefined;
    const matchTitle =
      typeof args.matchTitle === 'string' && args.matchTitle.trim() ? args.matchTitle.trim().slice(0, 140) : undefined;
    if (!taskId && !matchTitle) {
      return { resultObj: { status: 'error', reason: 'Provide taskId or matchTitle to delete a task.' } };
    }
    const action: SanitizedTaskAction = { kind: 'delete-task', taskId, matchTitle };
    return {
      taskAction: action,
      resultObj: { status: 'deleted', action },
    };
  }

  if (name === 'manage_schedule_block') {
    const rawOp = String(args.operation || '').toLowerCase();
    const operation =
      rawOp === 'add' || rawOp === 'update' || rawOp === 'delete' ? rawOp : 'update';
    const blockId = typeof args.blockId === 'string' && args.blockId.trim() ? args.blockId.trim() : undefined;
    const matchTitle =
      typeof args.matchTitle === 'string' && args.matchTitle.trim() ? args.matchTitle.trim().slice(0, 140) : undefined;
    const title = typeof args.title === 'string' && args.title.trim() ? args.title.trim().slice(0, 140) : undefined;
    const rawDow = args.dayOfWeek;
    const dayOfWeek =
      rawDow !== undefined && rawDow !== null && Number.isFinite(Number(rawDow))
        ? Math.max(0, Math.min(6, Math.round(Number(rawDow))))
        : undefined;
    if (operation === 'add' && !title) {
      return { resultObj: { status: 'error', reason: 'Block title is required when adding a block.' } };
    }
    if (operation !== 'add' && !blockId && !matchTitle) {
      return { resultObj: { status: 'error', reason: 'Provide blockId or matchTitle to update/delete a block.' } };
    }
    const action: SanitizedTaskAction = {
      kind: 'manage-block',
      operation,
      dayOfWeek,
      blockId,
      matchTitle,
      title,
      time: cleanTime(args.time),
      durationMinutes: cleanDuration(args.durationMinutes),
      done: typeof args.done === 'boolean' ? args.done : undefined,
      priority: cleanPriority(args.priority),
      category: typeof args.category === 'string' ? args.category.trim().slice(0, 30) : undefined,
    };
    return {
      taskAction: action,
      resultObj: { status: `block_${operation}`, action },
    };
  }

  if (name === 'set_exam_datesheet') {
    const examLabel =
      typeof args.examLabel === 'string' && args.examLabel.trim()
        ? args.examLabel.trim().slice(0, 80)
        : undefined;
    const overallExamDate =
      typeof args.overallExamDate === 'string' && args.overallExamDate.trim()
        ? (cleanDate(args.overallExamDate) ?? args.overallExamDate.trim().slice(0, 40))
        : undefined;
    const rawExams = Array.isArray(args.subjectExams) ? args.subjectExams : [];
    const subjectExams = rawExams
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as { subjectName?: unknown; examDate?: unknown };
        const subjectName = typeof rec.subjectName === 'string' ? rec.subjectName.trim().slice(0, 60) : '';
        const rawD = typeof rec.examDate === 'string' ? rec.examDate.trim() : '';
        const examDate = cleanDate(rawD) ?? rawD.slice(0, 40);
        if (!subjectName || !examDate) return null;
        return { subjectName, examDate };
      })
      .filter((x): x is { subjectName: string; examDate: string } => Boolean(x))
      .slice(0, 12);

    if (!examLabel && !overallExamDate && subjectExams.length === 0) {
      return { resultObj: { status: 'error', reason: 'Provide examLabel, overallExamDate, or subjectExams.' } };
    }
    const action: SanitizedTaskAction = {
      kind: 'set-datesheet',
      examLabel,
      overallExamDate,
      subjectExams,
    };
    return {
      taskAction: action,
      resultObj: { status: 'datesheet_saved', count: subjectExams.length, action },
    };
  }

  if (name === 'apply_weekly_timetable') {
    const rawBlocks = Array.isArray(args.blocks) ? args.blocks : [];
    const blocks = rawBlocks
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const rec = item as {
          dayOfWeek?: unknown;
          time?: unknown;
          title?: unknown;
          durationMinutes?: unknown;
          category?: unknown;
          priority?: unknown;
          linkedPaperTitle?: unknown;
        };
        const dowNum = Number(rec.dayOfWeek);
        if (!Number.isFinite(dowNum)) return null;
        const dayOfWeek = Math.max(0, Math.min(6, Math.round(dowNum)));
        const time = cleanTime(rec.time) ?? '16:00';
        const title = typeof rec.title === 'string' ? rec.title.trim().slice(0, 140) : '';
        if (!title) return null;
        const durationMinutes = cleanDuration(rec.durationMinutes) ?? 45;
        const category =
          typeof rec.category === 'string' && rec.category.trim()
            ? rec.category.trim().slice(0, 30)
            : 'study';
        const priority = cleanPriority(rec.priority) ?? 'medium';
        const linkedPaperTitle =
          typeof rec.linkedPaperTitle === 'string' && rec.linkedPaperTitle.trim()
            ? rec.linkedPaperTitle.trim().slice(0, 120)
            : undefined;
        return { dayOfWeek, time, title, durationMinutes, category, priority, linkedPaperTitle };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .slice(0, 70);

    if (blocks.length === 0) {
      return { resultObj: { status: 'error', reason: 'Provide at least one valid weekly block.' } };
    }
    const action: SanitizedTaskAction = {
      kind: 'apply-weekly-timetable',
      replaceStudyBlocks: args.replaceStudyBlocks !== false,
      blocks,
    };
    return {
      taskAction: action,
      resultObj: { status: 'weekly_timetable_applied', blockCount: blocks.length, action },
    };
  }

  if (name === 'manage_study_chapter') {
    const subjectName = String(args.subjectName || '').trim().slice(0, 60);
    if (!subjectName) {
      return { resultObj: { status: 'error', reason: 'Missing subjectName' } };
    }
    const rawStatus = String(args.status || '').trim();
    const status =
      rawStatus === 'not-started' ||
      rawStatus === 'learning' ||
      rawStatus === 'practising' ||
      rawStatus === 'needs-revision' ||
      rawStatus === 'completed'
        ? rawStatus
        : undefined;
    const subtopics = Array.isArray(args.subtopics)
      ? args.subtopics
          .filter((s): s is string => typeof s === 'string' && Boolean(s.trim()))
          .map((s) => s.trim().slice(0, 80))
          .slice(0, 15)
      : undefined;
    const examDate =
      typeof args.examDate === 'string' && args.examDate.trim()
        ? (cleanDate(args.examDate) ?? args.examDate.trim().slice(0, 40))
        : undefined;
    const action: SanitizedTaskAction = {
      kind: 'manage-study',
      subjectName,
      chapterId: typeof args.chapterId === 'string' ? args.chapterId.trim() : undefined,
      chapterTitle: typeof args.chapterTitle === 'string' ? args.chapterTitle.trim().slice(0, 140) : undefined,
      status,
      weakTopics: typeof args.weakTopics === 'string' ? args.weakTopics.trim().slice(0, 200) : undefined,
      testScoreNote: typeof args.testScoreNote === 'string' ? args.testScoreNote.trim().slice(0, 140) : undefined,
      errorNotes: typeof args.errorNotes === 'string' ? args.errorNotes.trim().slice(0, 240) : undefined,
      examDate,
      subtopics: subtopics && subtopics.length > 0 ? subtopics : undefined,
      addIfMissing: Boolean(args.addIfMissing),
    };
    return {
      taskAction: action,
      resultObj: { status: 'study_updated', action },
    };
  }

  if (name === 'manage_project_item') {
    const projectNameOrId = String(args.projectNameOrId || '').trim().slice(0, 80);
    const text = String(args.text || '').trim().slice(0, 350);
    const rawOp = String(args.operation || 'add-journal');
    const operation =
      rawOp === 'add-card' ||
      rawOp === 'add-milestone' ||
      rawOp === 'toggle-milestone' ||
      rawOp === 'add-journal'
        ? rawOp
        : 'add-journal';
    if (!projectNameOrId || !text) {
      return { resultObj: { status: 'error', reason: 'Provide projectNameOrId and text.' } };
    }
    const action: SanitizedTaskAction = {
      kind: 'manage-project',
      projectNameOrId,
      operation,
      text,
      area: typeof args.area === 'string' ? args.area.trim().slice(0, 40) : undefined,
    };
    return {
      taskAction: action,
      resultObj: { status: 'project_updated', action },
    };
  }

  if (name === 'update_daily_preferences') {
    const rawEnergy = String(args.energyLevel || '').toLowerCase();
    const rawMode = String(args.planningMode || '').toLowerCase();
    const rawDay = String(args.dayType || '').toLowerCase();
    const action: SanitizedTaskAction = {
      kind: 'update-preferences',
      energyLevel:
        rawEnergy === 'low' || rawEnergy === 'medium' || rawEnergy === 'high' ? rawEnergy : undefined,
      planningMode:
        rawMode === 'normal' || rawMode === 'low-energy' || rawMode === 'busy-noisy'
          ? rawMode
          : undefined,
      dayType:
        rawDay === 'school' || rawDay === 'holiday' || rawDay === 'exam' || rawDay === 'weekend'
          ? rawDay
          : undefined,
    };
    return {
      taskAction: action,
      resultObj: { status: 'preferences_updated', action },
    };
  }

  if (name === 'save_long_term_memory') {
    const rawCat = String(args.category || 'note').toLowerCase().trim();
    const category: 'routine' | 'weak-topic' | 'exam-tip' | 'sleep-energy' | 'goal' | 'note' =
      rawCat === 'routine' ||
      rawCat === 'weak-topic' ||
      rawCat === 'exam-tip' ||
      rawCat === 'sleep-energy' ||
      rawCat === 'goal'
        ? rawCat
        : 'note';
    const text = String(args.text || '').trim().slice(0, 220);
    if (!text) {
      return { resultObj: { status: 'error', reason: 'Memory text cannot be empty.' } };
    }
    const action: SanitizedTaskAction = {
      kind: 'save-memory',
      category,
      text,
    };
    return {
      taskAction: action,
      resultObj: { status: 'memory_saved', action },
    };
  }

  return { resultObj: { status: 'error', reason: `Unknown tool: ${name}` } };
}
