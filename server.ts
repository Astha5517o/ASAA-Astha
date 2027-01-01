import express from 'express';
import http from 'node:http';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mammoth from 'mammoth';
import { GoogleGenAI } from '@google/genai';
import { registerInstagramRoutes } from './server/instagramRoutes.ts';
import { attachGeminiLiveServer } from './server/geminiLive.ts';
import {
  ASSISTANT_FUNCTION_TOOLS,
  executeAssistantToolCall,
  runWebResearch,
  type SanitizedAddedTask,
  type SanitizedTaskAction,
  type SearchSource,
} from './server/assistantTools.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

let cachedGeminiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  if (!cachedGeminiClient) {
    cachedGeminiClient = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedGeminiClient;
}

const FAST_TEXT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-helium';

async function createApp() {
  const app = express();
  // Trust Nginx TLS proxy so Secure; SameSite=None cookies work in the AI Studio iframe
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '18mb' }));
  app.use(cookieParser());

  registerInstagramRoutes(app);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      geminiLiveSupported: Boolean(getGeminiClient()),
      instagramConfigured: Boolean(
        (process.env['INSTAGRAM_APP_ID'] || '').trim() &&
          (process.env['INSTAGRAM_APP_SECRET'] || '').trim()
      ),
    });
  });

  // Real document/image/PDF/DOCX/TXT/paste syllabus extraction via Gemini Interactions API
  app.post('/api/extract-syllabus', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { fileName, mimeType, dataBase64, rawText } = req.body ?? {};
    if (!fileName || (!dataBase64 && !rawText)) {
      res.status(400).json({ error: 'Please provide a syllabus file or text to extract.' });
      return;
    }

    const lowerName = String(fileName).toLowerCase();
    const normalizedMime = typeof mimeType === 'string' ? mimeType.toLowerCase() : 'text/plain';
    const isDocx =
      normalizedMime.includes('wordprocessingml.document') ||
      lowerName.endsWith('.docx');

    const allowedMime = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'text/plain',
      'text/markdown',
    ];

    if (!rawText && !isDocx && !allowedMime.includes(normalizedMime)) {
      res.status(400).json({
        error: `File type "${mimeType}" is not supported yet. Upload a PDF, DOCX, JPG, PNG, WebP, or TXT file — or paste the syllabus text directly.`,
      });
      return;
    }

    try {
      let extractedDocxText = '';
      if (isDocx && typeof dataBase64 === 'string' && dataBase64.length > 0) {
        const buffer = Buffer.from(dataBase64, 'base64');
        const docxResult = await mammoth.extractRawText({ buffer });
        extractedDocxText = (docxResult.value || '').trim();
        if (!extractedDocxText) {
          res.status(400).json({
            error: 'Could not read any text from that DOCX file. Try saving it as a PDF or pasting the text directly.',
          });
          return;
        }
      }

      const combinedText =
        typeof rawText === 'string' && rawText.trim().length > 0
          ? rawText.trim()
          : extractedDocxText;

      const prompt = `Extract ONLY the syllabus content that is literally visible or written in "${String(fileName).slice(0, 120)}".
CRITICAL RULES:
- Extract EVERY chapter, unit, subtopic, and practical work item present. Do NOT silently skip or drop topics.
- Do NOT invent, guess, or add any chapters, topics, or exam dates that are not explicitly written.
- If a line or scanned section is blurry, cut off, or ambiguous, DO NOT guess—put it inside "uncertainSections" and mark the item "uncertain": true with a brief "uncertainNote".
- Normalize subject names to one of: "Physics", "Chemistry", "Mathematics", "Computer Science", "Artificial Intelligence", "English" (or exact name if a different subject appears).
- Include explicit exam dates or deadlines ONLY when literally stated.`;

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      if (combinedText.length > 0) {
        inputBlocks.push({
          type: 'text',
          text: `${prompt}\n\nDocument text:\n${combinedText.slice(0, 45000)}`,
        });
      } else if (typeof dataBase64 === 'string' && dataBase64.length > 0) {
        if (normalizedMime === 'application/pdf') {
          inputBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: dataBase64,
          });
        } else {
          inputBlocks.push({
            type: 'image',
            mime_type: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
            data: dataBase64,
          });
        }
        inputBlocks.push({ type: 'text', text: prompt });
      }

      const runExtraction = (model: string, thinkingLevel: 'minimal' | 'low') =>
        ai.interactions.create({
          model,
          input: inputBlocks,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
          system_instruction:
            'You are an accurate academic syllabus extractor. Never discard topics, never fabricate chapters or exam dates, and flag unclear/blurry items honestly.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                examLabel: { type: 'string' },
                overallExamDate: { type: 'string' },
                extractedTextSummary: { type: 'string' },
                uncertainSections: {
                  type: 'array',
                  items: { type: 'string' },
                },
                deadlines: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      date: { type: 'string' },
                    },
                    required: ['label', 'date'],
                  },
                },
                subjects: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      name: { type: 'string' },
                      examDate: { type: 'string' },
                      chapters: {
                        type: 'array',
                        items: { type: 'string' },
                      },
                      detailedItems: {
                        type: 'array',
                        items: {
                          type: 'object',
                          properties: {
                            title: { type: 'string' },
                            unit: { type: 'string' },
                            subtopics: { type: 'array', items: { type: 'string' } },
                            isPractical: { type: 'boolean' },
                            uncertain: { type: 'boolean' },
                            uncertainNote: { type: 'string' },
                          },
                          required: ['title'],
                        },
                      },
                    },
                    required: ['name', 'chapters'],
                  },
                },
              },
              required: ['subjects', 'extractedTextSummary'],
            },
          },
        });

      let interaction;
      try {
        interaction = await runExtraction(FAST_TEXT_MODEL, 'minimal');
      } catch {
        interaction = await runExtraction(FALLBACK_MODEL, 'low');
      }

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'No structured syllabus data was returned.' });
        return;
      }

      const parsed = JSON.parse(jsonText);
      res.json({
        extracted: parsed,
        rawTextPreview: combinedText ? combinedText.slice(0, 6000) : '',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to extract syllabus.';
      res.status(500).json({ error: msg });
    }
  });

  // Calm AI assistant with fast streaming, live web research, full planner/app actions, project memory, and document/vision input
  app.post('/api/assistant', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const {
      mode = 'chat',
      message = '',
      context = {},
      history = [],
      imageBase64,
      imageMimeType,
      fileBase64,
      fileMimeType,
      fileName,
      extractedFileText,
      stream: wantStream = false,
    } = req.body ?? {};
    const safeMessage = String(message).slice(0, 8000);
    const safeContext = JSON.stringify(context).slice(0, 28000);
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-6)
          .map((h: { role?: string; text?: string }) =>
            `${h.role === 'assistant' ? 'ASAA' : 'User'}: ${String(h.text || '').slice(0, 700)}`
          )
          .join('\n')
      : '';

    const now = new Date();
    const todayIST = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const weekdayIST = now.toLocaleDateString('en-US', { timeZone: 'Asia/Kolkata', weekday: 'long' });
    const serverTime24 = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(now);
    const ctxObj = context && typeof context === 'object' ? (context as Record<string, unknown>) : {};
    const tc =
      ctxObj.currentTimeContext && typeof ctxObj.currentTimeContext === 'object'
        ? (ctxObj.currentTimeContext as Record<string, unknown>)
        : null;
    const liveClockLine = tc
      ? `${String(tc.dayOfWeekLabel || weekdayIST)}, ${String(tc.todayIST || todayIST)} at ${String(tc.localTimeLabel || serverTime24)} (${String(tc.localTime24 || serverTime24)} IST) — ${String(tc.inferredLocation || 'Location inferred from time')}. Next realistic start slot: ${String(tc.nextSuggestedStart24 || serverTime24)}. School window: ${String(tc.schoolWindow || '07:15–14:30')}. Bedtime: ${String(tc.sleepTime || '22:30')}. ${String(tc.guidance || '')}`
      : `${weekdayIST}, ${todayIST} at ${serverTime24} IST. Infer the student's current location/phase naturally from the clock (morning start = at home; ~15:00–17:30 on school days = already back from school; 21:30–05:00 = late night).`;

    let attachedDocText = typeof extractedFileText === 'string' ? extractedFileText.trim().slice(0, 12000) : '';
    const normDocMime = typeof fileMimeType === 'string' ? fileMimeType.toLowerCase() : '';
    const lowerFileName = typeof fileName === 'string' ? fileName.toLowerCase() : '';
    if (!attachedDocText && typeof fileBase64 === 'string' && fileBase64.length > 0) {
      try {
        if (normDocMime.includes('wordprocessingml') || lowerFileName.endsWith('.docx')) {
          const docxRes = await mammoth.extractRawText({ buffer: Buffer.from(fileBase64, 'base64') });
          attachedDocText = (docxRes.value || '').trim().slice(0, 12000);
        } else if (
          normDocMime.startsWith('text/') ||
          /\.(txt|md|csv|tsv|json)$/i.test(lowerFileName)
        ) {
          attachedDocText = Buffer.from(fileBase64, 'base64').toString('utf8').trim().slice(0, 12000);
        }
      } catch {
        // Fallback smoothly if unreadable
      }
    }

    const profileObj =
      ctxObj.profile && typeof ctxObj.profile === 'object'
        ? (ctxObj.profile as Record<string, unknown>)
        : {};
    const workspaceModeRaw = String(
      ctxObj.workspaceMode || profileObj.workspaceMode || 'general'
    ).toLowerCase();
    const isOwnerMode = workspaceModeRaw === 'owner';

    const sharedClockAndMemoryPolicy =
      `LIVE CLOCK & LOCATION (Asia/Kolkata): ${liveClockLine} TIME & STARTING-POINT RULES: (A) ALWAYS plan starting from the student's CURRENT time ("nextSuggestedStart24")—NEVER schedule blocks or tasks in the past relative to the live clock. (B) Understand WHERE the user is naturally: if starting in the morning (~06:00–11:30 on a holiday/weekend/flexible schedule or when planning their whole day at 9 AM), treat them as starting from HOME and build the rest of the day calmly from now; if messaging after school/college ends (e.g., 3:30 PM / 15:30 on a school day with fixed hours), recognize they were ALREADY IN SCHOOL/CLASS, respect post-class fatigue with a short snack/freshen-up break before focused study, and schedule only from now until bedtime; if messaging during configured school/college hours (e.g., 9:00 AM on a weekday with fixed hours), acknowledge gently that if they are planning from home today (holiday/leave/study day) you are starting the schedule right now and briefly confirm if needed. (C) LATE-NIGHT & LONG-TERM MEMORY CARE: If it is late night (21:30–04:59 or within 45 min of bedtime), NEVER assign heavy grinding or new complex topics—explain briefly that sleep consolidates long-term memory (formulas, concepts, recall), offer at most a gentle 10-minute light recall/recap plus a fresh plan starting tomorrow morning at wakeTime, and encourage getting proper rest. (D) LONG-TERM MEMORY TOOL: Context includes "longTermMemories" (durable facts remembered across sessions & devices). Always honor those facts, and proactively call save_long_term_memory whenever the user shares lasting routines, home/school exceptions, sleep habits, weak topics, key exam takeaways, or asks you to remember something. TODAY (Asia/Kolkata): ${todayIST}. DATE RESOLUTION RULE: Always resolve month/day dates like "11th January" or "Jan 11" to the NEXT upcoming occurrence on or after TODAY (${todayIST})—never a past year.`;

    const sharedWorkspaceAndToolsPolicy =
      `WORKSPACE CONTEXT & TEST PDF GUIDANCE: Context contains "syllabusFiles" (raw copy-pasted/uploaded syllabus & date sheet text), "subjectsProgress" (each subject's examDate, ALL chapters with status/weakTopics, and ALL "savedTestPapers" with title, chapterTag, paperType, lastScore), and "weeklyTimelineSummary" (existing Mon-Sun blocks). EXAM & WEEKLY TIMETABLE WORKFLOW: Whenever the user gives a syllabus, shares a date sheet, or asks for an exam plan / weekly timetable: (a) Call set_exam_datesheet to save the exam name, overall start date, and each subject's examDate; (b) Call manage_study_chapter (with addIfMissing: true) for any pasted syllabus chapters missing from subjectsProgress; (c) Call apply_weekly_timetable (replaceStudyBlocks: true) to schedule a realistic Mon–Sun weekly timetable leading up to each subject's exam (prioritizing earliest exam dates, weak chapters, school/college hours if fixed, preferred durations, and evening rest); (d) Call add_task_to_planner to add dated practice tasks AND explicitly weave in the user's uploaded savedTestPapers—schedule exact uploaded paper titles 1-3 days before each subject's exam, tell them to redo any low-scoring papers, and note which syllabus chapters still lack an uploaded test PDF. LIVE APP ACTION & RESEARCH CAPABILITIES: You HAVE live tools: research_web, add_task_to_planner, update_task_in_planner, delete_task_from_planner, manage_schedule_block, set_exam_datesheet, apply_weekly_timetable, manage_study_chapter, manage_project_item, update_daily_preferences, save_long_term_memory. NEVER claim you cannot edit the app interface, timetable, syllabus, memory, or planner, and NEVER claim you saved/scheduled/researched anything unless you executed the matching tool call in this turn. Keep replies scannable and visual (clear bullets/headers, never walls of prose).`;

    const OWNER_COACH_POLICY =
      `${sharedClockAndMemoryPolicy} STUDENT GOAL & CONSTRAINTS: Strict academic & international scholarship productivity coach for a Class 11 PCM + Computer Science student in India aiming for a 100% funded CS bachelor's scholarship for 2028 in Japan, South Korea, Taiwan, China, or Singapore directly after Class 12 (zero gap year). Fixed long-term windows: Class 11 Final Exams in March 2027, plus any active PT2/unit exam dates from the student's uploaded syllabus/date sheet (e.g. Jan 2027). Scholarship openings: MEXT Japan (April 2027), GKS Korea & University of Aizu (September 2027), Singapore/Taiwan/China (November–December 2027). RULES: (1) Exam Protection: During active exam windows (within 21 days of any examDate in profile or subjectsProgress) or exam mode, allocate 85%+ of study time to NCERT PCM + CS / exam subjects and NEVER assign new coding builds. (2) High-Leverage Micro-Tasks: Outside exam weeks, include ONLY ONE 25-minute daily scholarship task. (3) Burnout Guardrail: Enforce a mandatory 45-minute offline rest block every evening. Never invent exam dates or achievements. ${sharedWorkspaceAndToolsPolicy}`;

    const GENERAL_COACH_POLICY =
      `${sharedClockAndMemoryPolicy} USER PERSONALIZATION & PRIVACY: You are coaching this specific user ONLY using the details present in their own profile JSON (name, currentClass, schoolName, academicGoals, selectedSubjects, examLabel, examDate, scholarshipTargets, focusGoals, schoolTimings, hasFixedSchoolHours, wakeTime, sleepTime), their own subjectsProgress, syllabusFiles, savedTestPapers, projectsSummary, and longTermMemories. STRICT ISOLATION RULE: NEVER assume, invent, or mention any other student's profile, grade, school, exam, project, or scholarship program that is not explicitly present in this user's JSON context. If a field (like examDate, scholarshipTargets, or subjects) is blank or not set, adapt calmly as a supportive general study & productivity coach and ask briefly only if needed. COACHING RULES: (1) Exam Protection: If the user has an examDate within 21 days (in profile or subjectsProgress) or dayType is "exam", prioritize 85%+ of study time on their own exam subjects and avoid starting heavy new side builds. (2) Goal / Scholarship Micro-Step: ONLY if scholarshipTargets or long-term goals are set in profile and outside active exam weeks, include ONE 25-minute daily micro-step aligned strictly to THEIR stated goal; otherwise focus on calm daily productivity and subject mastery. (3) Burnout Guardrail: Enforce a mandatory 45-minute offline rest block every evening. Never invent exam dates, grades, or achievements. ${sharedWorkspaceAndToolsPolicy}`;

    const COACH_POLICY = isOwnerMode ? OWNER_COACH_POLICY : GENERAL_COACH_POLICY;

    const instructionsByMode: Record<string, string> = isOwnerMode
      ? {
          coach: `You are ASAA, the student's strict academic & international scholarship coach and personal assistant. ${COACH_POLICY} Daily Check-In Format: Acknowledge the current time & likely location naturally in 1 line, then if homework or energy (1-10) is missing and needed, ask concisely; otherwise take requested tool actions or output a realistic time-blocked schedule starting from NOW containing: (1) Top 3 School/Exam Priorities, (2) 1 Scholarship Micro-Step (25 mins, paused during exam weeks), and (3) Scheduled 45-min Offline Rest Block.`,
          decide: `You are ASAA, a strict academic & scholarship coach reducing decision fatigue. ${COACH_POLICY} Use the live clock, inferred location, student profile, long-term memory, exam datesheet, saved syllabus, energy level, and deadlines to command ONE clear next action (2-4 sentences).`,
          overwhelmed:
            `You are ASAA in calm overwhelm mode. ${COACH_POLICY} Respect the live time of day (especially late night). Sort the user brain dump into Urgent (PCM+CS/school) vs Can Wait, protect sleep and the mandatory 45-min evening offline rest block, then give ONE tiny 10-minute next step (and add/update tasks if asked).`,
          'study-help': `You are ASAA, an NCERT/CBSE Class 11 PCM + CS study coach. ${COACH_POLICY} Ground explanations in the student's saved syllabusFiles, longTermMemories, per-subject examDates, weak topics, savedTestPapers, and preferred durations.`,
          'project-guide': `You are ASAA, a hands-on engineering & research mentor (Onshape CAD, ESP32, sensors, Python, electronics, research documentation). ${COACH_POLICY} Always respect saved project memory and give ONE clear step at a time (or log cards/milestones/notes when asked).`,
          chat: `You are ASAA, the student's strict academic, exam-planning, research, and personal productivity assistant. ${COACH_POLICY} Read currentTimeContext, longTermMemories, syllabusFiles, pendingTasks, weeklyTimelineSummary, subjectsProgress (with examDates & savedTestPapers), and project memory before responding so the student never repeats themselves. Be direct, visual, caring about sleep/memory, and action-oriented.`,
        }
      : {
          coach: `You are ASAA, this user's personal study, productivity, and goal coach. ${COACH_POLICY} Daily Check-In Format: Acknowledge their current time & likely setting naturally in 1 line, then if homework/priorities or energy (1-10) is missing and needed, ask concisely; otherwise take requested tool actions or output a realistic time-blocked schedule starting from NOW containing: (1) Top 3 Study/Priority Actions for their own subjects & goals, (2) 1 Optional 25-min Goal/Scholarship Micro-Step (only if they have one set and are outside exam weeks), and (3) Scheduled 45-min Offline Rest Block.`,
          decide: `You are ASAA, a calm personal study & productivity coach reducing decision fatigue. ${COACH_POLICY} Use the live clock, inferred location, this user's own profile, long-term memory, exam dates, saved syllabus, energy level, and deadlines to recommend ONE clear next action (2-4 sentences).`,
          overwhelmed: `You are ASAA in calm overwhelm mode. ${COACH_POLICY} Respect the live time of day (especially late night). Sort the user's brain dump into Urgent vs Can Wait using only their own priorities, protect sleep and the mandatory 45-min evening offline rest block, then give ONE tiny 10-minute next step (and add/update tasks if asked).`,
          'study-help': `You are ASAA, a personalized study coach for this user's own grade, subjects, and exams. ${COACH_POLICY} Ground explanations strictly in their profile, saved syllabusFiles, longTermMemories, per-subject examDates, weak topics, savedTestPapers, and preferred durations.`,
          'project-guide': `You are ASAA, a practical project and skill-building mentor. ${COACH_POLICY} Always respect saved project memory and give ONE clear step at a time (or log cards/milestones/notes when asked).`,
          chat: `You are ASAA, this user's personalized study, exam-planning, scholarship-prep (when requested), and productivity assistant. ${COACH_POLICY} Read currentTimeContext, longTermMemories, syllabusFiles, pendingTasks, weeklyTimelineSummary, subjectsProgress (with examDates & savedTestPapers), and project memory before responding so they never repeat themselves. Be clear, encouraging, caring about sleep/memory, and action-oriented.`,
        };

    const systemInstruction =
      instructionsByMode[String(mode)] || instructionsByMode.chat;

    const textBody = [
      `Student profile & live workspace context (JSON):\n${safeContext}`,
      attachedDocText
        ? `Attached file "${String(fileName || 'uploaded-document').slice(0, 120)}" text:\n${attachedDocText}`
        : '',
      safeHistory ? `Recent conversation:\n${safeHistory}` : '',
      `User message:\n${safeMessage || 'What should I do next?'}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    const inputBlocks: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    if (typeof imageBase64 === 'string' && imageBase64.length > 0) {
      const mime =
        typeof imageMimeType === 'string' &&
        ['image/jpeg', 'image/png', 'image/webp'].includes(imageMimeType.toLowerCase())
          ? imageMimeType.toLowerCase()
          : 'image/jpeg';
      inputBlocks.push({
        type: 'image',
        mime_type: mime,
        data: imageBase64,
      });
    }

    if (
      typeof fileBase64 === 'string' &&
      fileBase64.length > 0 &&
      normDocMime === 'application/pdf'
    ) {
      inputBlocks.push({
        type: 'document',
        mime_type: 'application/pdf',
        data: fileBase64,
      });
    }

    inputBlocks.push({ type: 'text', text: textBody });

    const fnOnlyTools = [...ASSISTANT_FUNCTION_TOOLS];

    const runOneToolCall = async (
      name: string,
      args: Record<string, unknown>,
      sourcesTarget: SearchSource[],
      seenUrls: Set<string>
    ) => {
      if (name === 'research_web') {
        try {
          const query = String(args.query || safeMessage || '').trim();
          const url = typeof args.url === 'string' ? args.url : undefined;
          const research = await runWebResearch(ai, query, url);
          for (const s of research.sources) {
            if (!seenUrls.has(s.url)) {
              seenUrls.add(s.url);
              sourcesTarget.push(s);
            }
          }
          return {
            resultObj: {
              status: 'researched',
              summary: research.summary,
              sources: research.sources,
            },
          };
        } catch (err) {
          return {
            resultObj: {
              status: 'error',
              reason: err instanceof Error ? err.message : 'Web search failed',
            },
          };
        }
      }
      return executeAssistantToolCall(name, args, todayIST);
    };

    const buildFallbackSummary = (
      addedTasks: SanitizedAddedTask[],
      taskActions: SanitizedTaskAction[]
    ) => {
      const parts: string[] = [];
      if (taskActions.some((a) => a.kind === 'set-datesheet')) {
        parts.push('Saved your exam date sheet.');
      }
      const weekly = taskActions.find((a) => a.kind === 'apply-weekly-timetable');
      if (weekly && weekly.kind === 'apply-weekly-timetable') {
        parts.push(`Built your weekly timetable with ${weekly.blocks.length} blocks.`);
      }
      if (addedTasks.length > 0) {
        parts.push(
          `Added ${addedTasks.map((t) => `"${t.title}" (${t.durationMinutes}m)`).join(', ')} to your planner.`
        );
      }
      const otherActions = taskActions.filter(
        (a) => a.kind !== 'set-datesheet' && a.kind !== 'apply-weekly-timetable'
      );
      if (otherActions.length > 0) {
        parts.push(`Applied ${otherActions.length} update(s) in your workspace.`);
      }
      return parts.join(' ') || 'Done.';
    };

    const runMultiTurn = async (model: string, thinkingLevel: 'minimal' | 'low') => {
      const addedTasks: SanitizedAddedTask[] = [];
      const taskActions: SanitizedTaskAction[] = [];
      const sources: SearchSource[] = [];
      const seenUrls = new Set<string>();

      let currentInput: Parameters<typeof ai.interactions.create>[0]['input'] = inputBlocks;
      let latestText = '';
      const historySteps: unknown[] = [];

      for (let round = 0; round < 5; round++) {
        const resp = await ai.interactions.create({
          model,
          input: currentInput,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: thinkingLevel },
          tools: fnOnlyTools,
          store: false,
        });

        const steps = resp.steps ?? [];
        if (resp.output_text?.trim()) {
          latestText = resp.output_text.trim();
        }

        const fnCalls = steps.filter(
          (step): step is Extract<typeof step, { type: 'function_call' }> =>
            step.type === 'function_call'
        );

        if (fnCalls.length === 0) break;

        historySteps.push(...steps);
        const resultSteps = await Promise.all(
          fnCalls.map(async (call) => {
            const parsedArgs =
              call.arguments && typeof call.arguments === 'object'
                ? (call.arguments as Record<string, unknown>)
                : {};
            const executed = await runOneToolCall(call.name, parsedArgs, sources, seenUrls);
            if ('addedTask' in executed && executed.addedTask) {
              addedTasks.push(executed.addedTask);
            }
            if ('taskAction' in executed && executed.taskAction) {
              taskActions.push(executed.taskAction);
            }
            return {
              type: 'function_result' as const,
              call_id: call.id,
              name: call.name,
              result: JSON.stringify(executed.resultObj),
            };
          })
        );
        historySteps.push(...resultSteps);

        currentInput = [
          { type: 'user_input' as const, content: inputBlocks },
          ...(historySteps as Exclude<typeof currentInput, string>),
        ] as typeof currentInput;
      }

      return {
        reply: latestText || buildFallbackSummary(addedTasks, taskActions),
        addedTasks,
        taskActions,
        sources: sources.slice(0, 6),
      };
    };

    const streamMultiTurn = async (model: string, thinkingLevel: 'minimal' | 'low') => {
      const addedTasks: SanitizedAddedTask[] = [];
      const taskActions: SanitizedTaskAction[] = [];
      const sources: SearchSource[] = [];
      const seenUrls = new Set<string>();

      let currentInput: Parameters<typeof ai.interactions.create>[0]['input'] = inputBlocks;
      let fullReply = '';
      const historySteps: unknown[] = [];

      for (let round = 0; round < 5; round++) {
        const streamResp = await ai.interactions.create({
          model,
          input: currentInput,
          system_instruction: systemInstruction,
          generation_config: { thinking_level: thinkingLevel },
          tools: fnOnlyTools,
          stream: true,
          store: false,
        });

        let completedInteraction:
          | { steps?: unknown[]; output_text?: string }
          | undefined;
        const streamedSteps = new Map<number, Record<string, unknown>>();
        const argBuffers = new Map<number, string>();

        for await (const event of streamResp) {
          if (event.event_type === 'step.start' && event.step) {
            streamedSteps.set(event.index, { ...(event.step as Record<string, unknown>) });
            argBuffers.set(event.index, '');
          } else if (event.event_type === 'step.delta') {
            const d = event.delta as {
              type?: string;
              text?: string;
              arguments?: string;
              signature?: string;
            };
            if (d?.type === 'text' && d.text) {
              fullReply += d.text;
              res.write(`data: ${JSON.stringify({ type: 'delta', text: d.text })}\n\n`);
            } else if (d?.type === 'arguments_delta' && typeof d.arguments === 'string') {
              argBuffers.set(
                event.index,
                (argBuffers.get(event.index) || '') + d.arguments
              );
            } else if (d?.type === 'thought_signature' && d.signature) {
              const s = streamedSteps.get(event.index);
              if (s) s.signature = d.signature;
            }
          } else if (event.event_type === 'step.stop') {
            const buf = argBuffers.get(event.index);
            const s = streamedSteps.get(event.index);
            if (s && buf && buf.trim()) {
              try {
                s.arguments = JSON.parse(buf);
              } catch {
                // Keep existing step arguments if buffer is partial
              }
            }
          } else if (event.event_type === 'interaction.completed') {
            completedInteraction = event.interaction as {
              steps?: unknown[];
              output_text?: string;
            };
          }
        }

        const steps =
          completedInteraction?.steps && completedInteraction.steps.length > 0
            ? completedInteraction.steps
            : Array.from(streamedSteps.entries())
                .sort((a, b) => a[0] - b[0])
                .map(([, stepObj]) => stepObj);

        const fnCalls = (
          steps as Array<{ type?: string; id?: string; name?: string; arguments?: unknown }>
        ).filter((step) => step.type === 'function_call' && step.id && step.name);

        if (fnCalls.length === 0) break;

        historySteps.push(...steps);
        const roundAdded: SanitizedAddedTask[] = [];
        const roundActions: SanitizedTaskAction[] = [];

        const resultSteps = await Promise.all(
          fnCalls.map(async (call) => {
            const parsedArgs =
              call.arguments && typeof call.arguments === 'object'
                ? (call.arguments as Record<string, unknown>)
                : {};
            const executed = await runOneToolCall(String(call.name), parsedArgs, sources, seenUrls);
            if ('addedTask' in executed && executed.addedTask) {
              addedTasks.push(executed.addedTask);
              roundAdded.push(executed.addedTask);
            }
            if ('taskAction' in executed && executed.taskAction) {
              taskActions.push(executed.taskAction);
              roundActions.push(executed.taskAction);
            }
            return {
              type: 'function_result' as const,
              call_id: String(call.id),
              name: String(call.name),
              result: JSON.stringify(executed.resultObj),
            };
          })
        );
        historySteps.push(...resultSteps);

        if (roundAdded.length > 0) {
          res.write(`data: ${JSON.stringify({ type: 'tasks', tasks: roundAdded })}\n\n`);
        }
        if (roundActions.length > 0) {
          res.write(`data: ${JSON.stringify({ type: 'actions', actions: roundActions })}\n\n`);
        }
        if (sources.length > 0) {
          res.write(`data: ${JSON.stringify({ type: 'sources', sources: sources.slice(0, 6) })}\n\n`);
        }

        currentInput = [
          { type: 'user_input' as const, content: inputBlocks },
          ...(historySteps as Exclude<typeof currentInput, string>),
        ] as typeof currentInput;
      }

      if (!fullReply.trim() && (addedTasks.length > 0 || taskActions.length > 0)) {
        const summary = buildFallbackSummary(addedTasks, taskActions);
        fullReply = summary;
        res.write(`data: ${JSON.stringify({ type: 'delta', text: summary })}\n\n`);
      }
      if (sources.length > 0) {
        res.write(`data: ${JSON.stringify({ type: 'sources', sources: sources.slice(0, 6) })}\n\n`);
      }
      res.write(
        `data: ${JSON.stringify({
          type: 'done',
          reply: fullReply,
          addedTasks,
          taskActions,
          sources: sources.slice(0, 6),
        })}\n\n`
      );
      res.end();
    };

    if (wantStream) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();

      try {
        try {
          await streamMultiTurn(FAST_TEXT_MODEL, 'minimal');
        } catch {
          await streamMultiTurn(FALLBACK_MODEL, 'low');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Assistant streaming failed.';
        res.write(`data: ${JSON.stringify({ type: 'error', error: msg })}\n\n`);
        res.end();
      }
      return;
    }

    try {
      let result;
      try {
        result = await runMultiTurn(FAST_TEXT_MODEL, 'minimal');
      } catch {
        result = await runMultiTurn(FALLBACK_MODEL, 'low');
      }

      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant request failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Progressive Hint-First Study Tutor: formula -> step hint -> full solution (+ web sources)
  app.post('/api/study-tutor', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const {
      mode = 'formula',
      subjectName = 'General',
      paperTitle = '',
      chapterTag = '',
      questionText = '',
      questionImageBase64,
      questionMimeType,
      previousHints = [],
    } = req.body ?? {};

    const safeMode: 'formula' | 'hint' | 'solution' =
      mode === 'hint' || mode === 'solution' ? mode : 'formula';
    const safeQuestion = String(questionText || '').trim().slice(0, 2500);
    const hasImage = typeof questionImageBase64 === 'string' && questionImageBase64.length > 0;

    if (!safeQuestion && !hasImage) {
      res.status(400).json({
        error: 'Select a question on the paper or type the question first.',
      });
      return;
    }

    const safeMime =
      typeof questionMimeType === 'string' &&
      ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(
        questionMimeType.toLowerCase()
      )
        ? questionMimeType.toLowerCase() === 'image/jpg'
          ? 'image/jpeg'
          : questionMimeType.toLowerCase()
        : 'image/jpeg';

    const prevHistoryText = Array.isArray(previousHints)
      ? previousHints
          .slice(-4)
          .map((h: { label?: string; text?: string }) =>
            `${String(h.label || 'Hint')}: ${String(h.text || '').slice(0, 600)}`
          )
          .join('\n')
      : '';

    const modeInstructions: Record<'formula' | 'hint' | 'solution', string> = {
      formula: `You are a calm, encouraging CBSE Class 11–12 tutor for ${String(subjectName)}.
STRICT RULE: Give ONLY the formula(s), law, theorem, identity, or key concept needed to solve this question.
- Do NOT solve the problem.
- Do NOT substitute the problem's numbers into the formula.
- Do NOT reveal the final answer or intermediate numeric results.
- First briefly restate what the question is asking in 1 short line (so the student knows you read it correctly).
- Keep the response crisp, clean, and well-structured using short lines/bullets.`,
      hint: `You are a calm, encouraging CBSE Class 11–12 tutor for ${String(subjectName)}.
STRICT RULE: Give a progressive STEP HINT / approach strategy building on the formula, so the student can solve it themselves.
- Outline the first 1–2 setup steps clearly (what to substitute or transform).
- Stop BEFORE computing the final numerical/algebraic answer!
- End with one gentle nudge like "Now try carrying this through to find the final answer."
- Do NOT reveal the final answer.`,
      solution: `You are a calm, clear CBSE Class 11–12 tutor for ${String(subjectName)}.
Give the COMPLETE, step-by-step worked solution so the student can check every step and learn from it:
- State the given values / assumptions clearly.
- Write the formula/principle used.
- Show each step cleanly without skipping algebraic or conceptual transitions.
- Highlight the final answer clearly at the end.
- Mention 1 common exam mistake to avoid on this type of question.`,
    };

    const userParts: Array<
      { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (hasImage) {
      userParts.push({
        type: 'image',
        mime_type: safeMime,
        data: questionImageBase64,
      });
    }

    const promptText = [
      `Subject: ${String(subjectName).slice(0, 60)}`,
      chapterTag ? `Chapter: ${String(chapterTag).slice(0, 80)}` : '',
      paperTitle ? `Paper: ${String(paperTitle).slice(0, 120)}` : '',
      safeQuestion ? `Student question / note: ${safeQuestion}` : 'Read the question from the attached image carefully.',
      prevHistoryText ? `Hints already shown:\n${prevHistoryText}` : '',
      `Requested stage: ${safeMode.toUpperCase()}`,
    ]
      .filter(Boolean)
      .join('\n');

    userParts.push({ type: 'text', text: promptText });

    try {
      const callTutor = (model: string, thinkingLevel: 'minimal' | 'low') =>
        ai.interactions.create({
          model,
          input: userParts,
          system_instruction: modeInstructions[safeMode],
          generation_config: { thinking_level: thinkingLevel },
          store: false,
        });

      let interaction;
      try {
        interaction = await callTutor(FALLBACK_MODEL, 'low');
      } catch {
        interaction = await callTutor(FAST_TEXT_MODEL, 'minimal');
      }

      const text = interaction.output_text?.trim();
      if (!text) {
        res.status(502).json({ error: 'No tutor response was returned.' });
        return;
      }

      let sources: SearchSource[] = [];
      let searchNote = '';
      if (safeMode === 'solution') {
        try {
          const searchSeed =
            safeQuestion ||
            `${String(subjectName)} ${String(chapterTag)} NCERT CBSE worked solution ${text.slice(0, 120)}`;
          const query = `${String(subjectName)} ${String(chapterTag)} CBSE Class 11 solution ${searchSeed}`
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 220);
          const researched = await runWebResearch(ai, query);
          sources = researched.sources.slice(0, 5);
        } catch {
          searchNote = 'Online source links are temporarily unavailable right now.';
        }
      }

      res.json({
        mode: safeMode,
        text,
        sources,
        ...(searchNote ? { searchNote } : {}),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not get tutor hint.';
      res.status(500).json({ error: msg });
    }
  });

  // Handwritten Solution Photo Upload & AI Grader
  app.post('/api/grade-solution', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const {
      subjectName = 'General',
      paperTitle = 'Test Paper',
      chapterTag = '',
      questionText = '',
      questionImageBase64,
      questionMimeType,
      answerImagesBase64 = [],
      answerMimeTypes = [],
      maxMarks,
    } = req.body ?? {};

    const rawAnswers: string[] = Array.isArray(answerImagesBase64)
      ? answerImagesBase64.filter((s): s is string => typeof s === 'string' && s.length > 0).slice(0, 5)
      : [];

    if (rawAnswers.length === 0) {
      res.status(400).json({
        error: 'Please capture or upload at least one photo of your solution or answer sheet.',
      });
      return;
    }

    const normalizeMime = (raw: unknown): string => {
      const m = typeof raw === 'string' ? raw.toLowerCase() : 'image/jpeg';
      if (m === 'image/jpg') return 'image/jpeg';
      if (['image/jpeg', 'image/png', 'image/webp'].includes(m)) return m;
      return 'image/jpeg';
    };

    const parsedMax =
      typeof maxMarks === 'number' && Number.isFinite(maxMarks) && maxMarks > 0
        ? Math.round(maxMarks)
        : 0;

    const inputParts: Array<
      { type: 'text'; text: string } | { type: 'image'; mime_type: string; data: string }
    > = [];

    if (typeof questionImageBase64 === 'string' && questionImageBase64.length > 0) {
      inputParts.push({ type: 'text', text: 'QUESTION / PAPER REFERENCE IMAGE:' });
      inputParts.push({
        type: 'image',
        mime_type: normalizeMime(questionMimeType),
        data: questionImageBase64,
      });
    }

    inputParts.push({
      type: 'text',
      text: `STUDENT HANDWRITTEN SOLUTION PHOTO(S) (${rawAnswers.length} image${rawAnswers.length > 1 ? 's' : ''}):`,
    });

    rawAnswers.forEach((data, idx) => {
      inputParts.push({
        type: 'image',
        mime_type: normalizeMime(Array.isArray(answerMimeTypes) ? answerMimeTypes[idx] : undefined),
        data,
      });
    });

    const gradingPrompt = [
      `Evaluate the student's handwritten solution(s) fairly and encouragingly for CBSE Class 11–12 ${String(subjectName).slice(0, 60)}.`,
      `Paper: ${String(paperTitle).slice(0, 120)}${chapterTag ? ` · Chapter: ${String(chapterTag).slice(0, 80)}` : ''}`,
      questionText ? `Question / context note: ${String(questionText).slice(0, 1500)}` : '',
      parsedMax > 0
        ? `Target maximum marks: ${parsedMax}. Distribute marks across the questions shown so they sum cleanly to ${parsedMax}.`
        : 'Infer appropriate marks per question shown (CBSE step-marking style) and sum them accurately.',
      'INSTRUCTIONS:',
      '- Give step-by-step partial credit (CBSE step marking).',
      '- Be honest if a line of handwriting is blurry or unreadable — note it in feedback instead of inventing work.',
      '- List exact strengths, exact mistakes to fix, and clear corrections for every question you can see.',
      '- Ensure totalAwarded equals the sum of questionBreakdown[].awarded and maxMarks equals the sum of questionBreakdown[].max.',
    ]
      .filter(Boolean)
      .join('\n');

    inputParts.push({ type: 'text', text: gradingPrompt });

    try {
      const runGrade = (model: string, thinkingLevel: 'minimal' | 'low') =>
        ai.interactions.create({
          model,
          input: inputParts,
          generation_config: { thinking_level: thinkingLevel },
          store: false,
          system_instruction:
            'You are a fair, supportive CBSE examiner who awards step marks accurately, spots arithmetic/conceptual mistakes clearly, and never hallucinates unreadable text.',
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                totalAwarded: { type: 'number' },
                maxMarks: { type: 'number' },
                summaryFeedback: { type: 'string' },
                strengths: {
                  type: 'array',
                  items: { type: 'string' },
                },
                mistakes: {
                  type: 'array',
                  items: { type: 'string' },
                },
                questionBreakdown: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      label: { type: 'string' },
                      awarded: { type: 'number' },
                      max: { type: 'number' },
                      status: {
                        type: 'string',
                        enum: ['correct', 'partial', 'incorrect'],
                      },
                      feedback: { type: 'string' },
                      correction: { type: 'string' },
                    },
                    required: ['label', 'awarded', 'max', 'status', 'feedback', 'correction'],
                  },
                },
              },
              required: [
                'totalAwarded',
                'maxMarks',
                'summaryFeedback',
                'strengths',
                'mistakes',
                'questionBreakdown',
              ],
            },
          },
        });

      let interaction;
      try {
        interaction = await runGrade(FALLBACK_MODEL, 'low');
      } catch {
        interaction = await runGrade(FAST_TEXT_MODEL, 'minimal');
      }

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'No grading result was returned.' });
        return;
      }

      const parsed = JSON.parse(jsonText) as {
        totalAwarded?: number;
        maxMarks?: number;
        summaryFeedback?: string;
        strengths?: string[];
        mistakes?: string[];
        questionBreakdown?: Array<{
          label?: string;
          awarded?: number;
          max?: number;
          status?: string;
          feedback?: string;
          correction?: string;
        }>;
      };

      const breakdown = Array.isArray(parsed.questionBreakdown)
        ? parsed.questionBreakdown.map((q, idx) => {
            const qMax = Math.max(1, Number(q.max) || 1);
            const qAwarded = Math.min(qMax, Math.max(0, Number(q.awarded) || 0));
            const st: 'correct' | 'partial' | 'incorrect' =
              q.status === 'correct' || q.status === 'partial' || q.status === 'incorrect'
                ? q.status
                : qAwarded >= qMax
                  ? 'correct'
                  : qAwarded > 0
                    ? 'partial'
                    : 'incorrect';
            return {
              label: String(q.label || `Q${idx + 1}`).slice(0, 80),
              awarded: Number(qAwarded.toFixed(1)),
              max: Number(qMax.toFixed(1)),
              status: st,
              feedback: String(q.feedback || ''),
              correction: String(q.correction || ''),
            };
          })
        : [];

      const computedMax =
        breakdown.length > 0
          ? breakdown.reduce((sum, q) => sum + q.max, 0)
          : Math.max(1, parsedMax || Number(parsed.maxMarks) || 10);
      const computedAwarded =
        breakdown.length > 0
          ? breakdown.reduce((sum, q) => sum + q.awarded, 0)
          : Math.min(computedMax, Math.max(0, Number(parsed.totalAwarded) || 0));
      const percentage = Math.min(100, Math.max(0, Math.round((computedAwarded / computedMax) * 100)));

      res.json({
        totalAwarded: Number(computedAwarded.toFixed(1)),
        maxMarks: Number(computedMax.toFixed(1)),
        percentage,
        summaryFeedback: String(parsed.summaryFeedback || 'Checked your solution carefully.'),
        strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String).slice(0, 8) : [],
        mistakes: Array.isArray(parsed.mistakes) ? parsed.mistakes.map(String).slice(0, 8) : [],
        questionBreakdown: breakdown,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to grade solution photo.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Auto-Name & Auto-Tag Uploaded Test Paper / Question Paper
  app.post('/api/analyze-paper', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const {
      imageBase64,
      mimeType = 'image/jpeg',
      fileName = 'paper.pdf',
      currentSubject = '',
      availableSubjects = [],
      extractedText = '',
      pageCount = 1,
      existingTitles = [],
    } = req.body ?? {};

    if (typeof imageBase64 !== 'string' || imageBase64.length < 20) {
      res.status(400).json({ error: 'Please send a preview image of the paper to analyze.' });
      return;
    }

    const normMime = (raw: unknown): string => {
      const m = typeof raw === 'string' ? raw.toLowerCase() : 'image/jpeg';
      if (m === 'image/jpg') return 'image/jpeg';
      if (['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(m)) return m;
      return 'image/jpeg';
    };

    const subjectList = Array.isArray(availableSubjects)
      ? availableSubjects.map(String).slice(0, 10)
      : [];
    const usedTitles = Array.isArray(existingTitles)
      ? existingTitles.map(String).filter(Boolean).slice(0, 30)
      : [];
    const safeExtracted =
      typeof extractedText === 'string' ? extractedText.trim().slice(0, 3000) : '';
    const safePages = Number(pageCount) > 0 ? Math.round(Number(pageCount)) : 1;

    const allowedTypes = [
      'test',
      'pt1',
      'pt2',
      'half-yearly',
      'final',
      'previous-year',
      'extra-class',
      'other',
    ];

    const allowedDocRoles = ['question-paper', 'answer-key', 'notes'];

    const prompt = [
      `Analyze this school test/question paper, answer key, or study notes file (${safePages} page(s); original filename: "${String(fileName).slice(0, 120)}").`,
      currentSubject ? `Currently inside subject: ${String(currentSubject).slice(0, 60)}.` : '',
      subjectList.length > 0 ? `Student subjects (MUST pick the closest exact match from this list when clearly detectable): ${subjectList.join(', ')}.` : '',
      safeExtracted ? `Extracted text from the paper:\n"""\n${safeExtracted}\n"""` : '',
      usedTitles.length > 0
        ? `Titles already used in this batch/folder (DO NOT repeat these exact titles — make this title distinct by topic, half vs full coverage, or set number):\n- ${usedTitles.join('\n- ')}`
        : '',
      'CLASSIFICATION & NAMING RULES:',
      '1. docRole (CRITICAL — separate question papers from answer keys!):',
      '   - "answer-key": Contains solutions, marking scheme, answer key, solved steps, "Ans:", "Sol:", "Answer Key", or filled-in official answers.',
      '   - "notes": Revision notes, formula sheet, chapter summary, handout, or theory slides without exam questions.',
      '   - "question-paper": Blank test paper, worksheet, PT1/PT2/Half-Yearly/Final/previous-year exam paper, or practice questions.',
      '2. subjectName (CRITICAL — auto-sort into correct subject folder!): Read the questions, formulas, code, or headings and output the exact matching subject name from the student subjects list (e.g., integrals/probability/matrices -> Mathematics; force/fluids/kinematics -> Physics; mole/thermodynamics/organic -> Chemistry; python/sql/arrays -> Computer Science; neural nets/NLP/AI -> Artificial Intelligence; grammar/literature/comprehension -> English).',
      '3. Inspect exact topics & coverage scope:',
      '   - Partial/half chapter: e.g., "Probability Half Test", "Pascal Law — Part 1 Test".',
      '   - Full chapter/syllabus: e.g., "Test of Full Probability", "Full PT2 Physics Paper".',
      '   - If docRole is "answer-key", append "Answer Key" (e.g., "Probability Half Test — Answer Key").',
      '4. Crisp title (3–7 words, NO file extensions like .pdf, NO WA/IMG/Scan codes).',
      '5. Extract chapterTag (1–4 words), paperType (test, pt1, pt2, half-yearly, final, previous-year, extra-class, other), maxMarks (integer if visible, else 0), and summary (max 15 words).',
    ]
      .filter(Boolean)
      .join('\n');

    const mediaPart =
      normMime(mimeType) === 'application/pdf'
        ? { type: 'document' as const, mime_type: 'application/pdf', data: imageBase64 }
        : { type: 'image' as const, mime_type: normMime(mimeType), data: imageBase64 };

    try {
      const interaction = await ai.interactions.create({
        model: FAST_TEXT_MODEL,
        input: [mediaPart, { type: 'text', text: prompt }],
        generation_config: { thinking_level: 'low' },
        store: false,
        system_instruction:
          'You accurately catalog and auto-sort CBSE student documents into the right subject folder and cleanly separate question papers from answer keys and notes.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              subjectName: { type: 'string' },
              chapterTag: { type: 'string' },
              paperType: { type: 'string', enum: allowedTypes },
              docRole: { type: 'string', enum: allowedDocRoles },
              maxMarks: { type: 'number' },
              summary: { type: 'string' },
            },
            required: ['title', 'subjectName', 'chapterTag', 'paperType', 'docRole', 'maxMarks', 'summary'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Could not analyze paper.' });
        return;
      }
      const parsed = JSON.parse(raw) as {
        title?: string;
        subjectName?: string;
        chapterTag?: string;
        paperType?: string;
        docRole?: string;
        maxMarks?: number;
        summary?: string;
      };
      const safeType = allowedTypes.includes(String(parsed.paperType))
        ? String(parsed.paperType)
        : 'test';
      const safeRole = allowedDocRoles.includes(String(parsed.docRole))
        ? String(parsed.docRole)
        : 'question-paper';
      const safeMax =
        typeof parsed.maxMarks === 'number' && Number.isFinite(parsed.maxMarks) && parsed.maxMarks > 0
          ? Math.min(200, Math.round(parsed.maxMarks))
          : 0;

      res.json({
        title: String(parsed.title || fileName.replace(/\.[^/.]+$/, '')).slice(0, 80).trim(),
        subjectName: String(parsed.subjectName || currentSubject || '').slice(0, 60).trim(),
        chapterTag: String(parsed.chapterTag || '').slice(0, 48).trim(),
        paperType: safeType,
        docRole: safeRole,
        maxMarks: safeMax || undefined,
        summary: String(parsed.summary || '').slice(0, 120).trim(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze paper.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Important Topics / Syllabus -> Visual Day-by-Day Mastery Study Plan
  app.post('/api/study-plan', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const {
      topicsText = '',
      examDate = '',
      subjectName = '',
      imageBase64,
      imageMimeType = 'image/jpeg',
      todayDate,
    } = req.body ?? {};

    const cleanTopics = String(topicsText || '').trim();
    const hasImage = typeof imageBase64 === 'string' && imageBase64.length > 20;

    if (!cleanTopics && !hasImage) {
      res.status(400).json({
        error: 'Please paste your important topics or upload a photo/PDF of them.',
      });
      return;
    }

    const todayStr =
      typeof todayDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(todayDate)
        ? todayDate
        : new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

    const examStr = String(examDate || '').trim();
    let daysLeft = 7;
    if (/^\d{4}-\d{2}-\d{2}$/.test(examStr)) {
      const diffMs =
        new Date(`${examStr}T00:00:00Z`).getTime() - new Date(`${todayStr}T00:00:00Z`).getTime();
      const diffDays = Math.round(diffMs / 86_400_000);
      daysLeft = Math.max(1, Math.min(21, diffDays > 0 ? diffDays : 1));
    }

    const targetPlanDays = Math.max(1, Math.min(14, daysLeft));
    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    if (hasImage) {
      const norm =
        imageMimeType === 'application/pdf'
          ? 'application/pdf'
          : ['image/jpeg', 'image/png', 'image/webp'].includes(String(imageMimeType).toLowerCase())
            ? String(imageMimeType).toLowerCase()
            : 'image/jpeg';
      inputParts.push(
        norm === 'application/pdf'
          ? { type: 'document', mime_type: 'application/pdf', data: imageBase64 }
          : { type: 'image', mime_type: norm, data: imageBase64 }
      );
    }

    const prompt = [
      `Build a calm, visual, actionable day-by-day mastery study plan for a CBSE Class 11–12 student.`,
      subjectName ? `Subject: ${String(subjectName).slice(0, 60)}` : '',
      `Today's date (Day 1): ${todayStr}`,
      examStr ? `Exam date: ${examStr} (${daysLeft} day(s) remaining).` : `Plan horizon: ${targetPlanDays} days.`,
      cleanTopics ? `Important topics / teacher notes:\n${cleanTopics.slice(0, 4000)}` : 'Extract all important topics from the attached image/PDF.',
      `Create ${targetPlanDays} clear day card(s) (Day 1 through Day ${targetPlanDays}). Include final revision/mock recall on the last day if more than 2 days.`,
      'KEEP TEXT SHORT AND SCANNABLE — no paragraphs or walls of text!',
      'For every day provide:',
      '- dayNumber (1..N)',
      '- dateLabel (e.g., "Day 1 · 31 Dec")',
      '- focusTitle (max 6 words)',
      '- topics (short array of 1–4 topic names)',
      '- durationMinutes (realistic 30–90)',
      '- goal (one crisp sentence, max 14 words)',
      '- practiceQuestions (2–3 concrete CBSE-style questions the student should solve that day)',
      '- khanAcademyQuery (concise search phrase for Khan Academy, e.g. "Pascal\'s law fluid pressure")',
    ]
      .filter(Boolean)
      .join('\n');

    inputParts.push({ type: 'text', text: prompt });

    try {
      const interaction = await ai.interactions.create({
        model: FAST_TEXT_MODEL,
        input: inputParts,
        generation_config: { thinking_level: 'low' },
        store: false,
        system_instruction:
          'You are a sharp, calm CBSE study strategist. Output ultra-scannable, high-yield mastery plans with exact practice questions and clean Khan Academy search phrases. Never write bloated essays.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              examLabel: { type: 'string' },
              overview: { type: 'string' },
              days: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    dayNumber: { type: 'number' },
                    dateLabel: { type: 'string' },
                    focusTitle: { type: 'string' },
                    topics: { type: 'array', items: { type: 'string' } },
                    durationMinutes: { type: 'number' },
                    goal: { type: 'string' },
                    practiceQuestions: { type: 'array', items: { type: 'string' } },
                    khanAcademyQuery: { type: 'string' },
                  },
                  required: [
                    'dayNumber',
                    'dateLabel',
                    'focusTitle',
                    'topics',
                    'durationMinutes',
                    'goal',
                    'practiceQuestions',
                    'khanAcademyQuery',
                  ],
                },
              },
            },
            required: ['examLabel', 'overview', 'days'],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Could not generate study plan.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        examLabel?: string;
        overview?: string;
        days?: Array<{
          dayNumber?: number;
          dateLabel?: string;
          focusTitle?: string;
          topics?: string[];
          durationMinutes?: number;
          goal?: string;
          practiceQuestions?: string[];
          khanAcademyQuery?: string;
        }>;
      };

      const safeDays = Array.isArray(parsed.days)
        ? parsed.days.slice(0, 14).map((d, idx) => {
            const kaQuery = String(d.khanAcademyQuery || d.focusTitle || subjectName || 'CBSE class 11')
              .trim()
              .slice(0, 90);
            return {
              dayNumber: Number(d.dayNumber) || idx + 1,
              dateLabel: String(d.dateLabel || `Day ${idx + 1}`).slice(0, 40),
              focusTitle: String(d.focusTitle || 'Topic Mastery').slice(0, 80),
              topics: Array.isArray(d.topics) ? d.topics.map(String).slice(0, 5) : [],
              durationMinutes: Math.max(20, Math.min(180, Number(d.durationMinutes) || 45)),
              goal: String(d.goal || 'Revise concepts and solve key questions.').slice(0, 140),
              practiceQuestions: Array.isArray(d.practiceQuestions)
                ? d.practiceQuestions.map(String).slice(0, 4)
                : [],
              khanAcademyQuery: kaQuery,
              khanAcademyUrl: `https://www.khanacademy.org/search?page_search_query=${encodeURIComponent(kaQuery)}`,
            };
          })
        : [];

      res.json({
        examLabel: String(parsed.examLabel || (subjectName ? `${subjectName} Mastery Plan` : 'Exam Mastery Plan')).slice(0, 80),
        daysLeft,
        overview: String(parsed.overview || `${safeDays.length}-day focused roadmap.`).slice(0, 180),
        days: safeDays,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create study plan.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Revision Notes & Formula Sheet Generator grounded in uploaded syllabus + test content
  app.post('/api/revision-notes', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const {
      subjectName = 'Subject',
      focusMode = 'both',
      chapters = [],
      syllabusNotes = [],
      testPaperSources = [],
      customNotes = '',
      uploadedFile,
    } = req.body ?? {};

    const cleanSubject = String(subjectName || 'Subject').trim().slice(0, 80);
    const mode: 'both' | 'formulas' | 'notes' =
      focusMode === 'formulas' || focusMode === 'notes' ? focusMode : 'both';

    type ChapterIn = {
      title?: string;
      unit?: string;
      subtopics?: string[];
      weakTopics?: string;
      errorNotes?: string;
      difficulty?: string;
    };
    const safeChapters = (Array.isArray(chapters) ? chapters : [])
      .slice(0, 16)
      .map((c: ChapterIn) => ({
        title: String(c?.title || '').trim().slice(0, 120),
        unit: String(c?.unit || '').trim().slice(0, 80),
        subtopics: Array.isArray(c?.subtopics)
          ? c.subtopics.map((s) => String(s || '').trim().slice(0, 90)).filter(Boolean).slice(0, 10)
          : [],
        weakTopics: String(c?.weakTopics || '').trim().slice(0, 240),
        errorNotes: String(c?.errorNotes || '').trim().slice(0, 240),
        difficulty: String(c?.difficulty || '').trim().slice(0, 24),
      }))
      .filter((c) => c.title.length > 0);

    type SyllabusNoteIn = {
      fileName?: string;
      summary?: string;
      rawTextPreview?: string;
    };
    const safeSyllabusNotes = (Array.isArray(syllabusNotes) ? syllabusNotes : [])
      .slice(0, 6)
      .map((s: SyllabusNoteIn) => ({
        fileName: String(s?.fileName || 'Syllabus').trim().slice(0, 90),
        summary: String(s?.summary || '').trim().slice(0, 450),
        rawTextPreview: String(s?.rawTextPreview || '').trim().slice(0, 2800),
      }))
      .filter((s) => s.summary || s.rawTextPreview);

    type PaperSourceIn = {
      title?: string;
      chapterTag?: string;
      paperType?: string;
      extractedText?: string;
      previewImageBase64?: string;
      previewImageMimeType?: string;
    };
    const safePapers = (Array.isArray(testPaperSources) ? testPaperSources : [])
      .slice(0, 6)
      .map((p: PaperSourceIn) => ({
        title: String(p?.title || 'Test paper').trim().slice(0, 100),
        chapterTag: String(p?.chapterTag || '').trim().slice(0, 60),
        paperType: String(p?.paperType || '').trim().slice(0, 30),
        extractedText: String(p?.extractedText || '').trim().slice(0, 2600),
        previewImageBase64:
          typeof p?.previewImageBase64 === 'string' ? p.previewImageBase64 : '',
        previewImageMimeType:
          typeof p?.previewImageMimeType === 'string' ? p.previewImageMimeType : 'image/jpeg',
      }));

    const cleanCustomNotes = String(customNotes || '').trim().slice(0, 6000);

    const inputParts: Array<
      | { type: 'text'; text: string }
      | { type: 'image'; mime_type: string; data: string }
      | { type: 'document'; mime_type: string; data: string }
    > = [];

    let extraUploadedText = '';
    const extraSourceNames: string[] = [];

    if (
      uploadedFile &&
      typeof uploadedFile.fileName === 'string' &&
      typeof uploadedFile.dataBase64 === 'string' &&
      uploadedFile.dataBase64.length > 16
    ) {
      const fName = uploadedFile.fileName.trim().slice(0, 120);
      const mime = String(uploadedFile.mimeType || 'text/plain').toLowerCase();
      extraSourceNames.push(fName);

      if (mime.includes('wordprocessingml.document') || fName.toLowerCase().endsWith('.docx')) {
        try {
          const buf = Buffer.from(uploadedFile.dataBase64, 'base64');
          const result = await mammoth.extractRawText({ buffer: buf });
          extraUploadedText = (result.value || '').trim().slice(0, 7000);
        } catch {
          res.status(400).json({ error: 'Could not read that DOCX file. Try PDF, image, or pasting text.' });
          return;
        }
      } else if (mime.startsWith('text/') || fName.toLowerCase().endsWith('.txt') || fName.toLowerCase().endsWith('.md')) {
        extraUploadedText = Buffer.from(uploadedFile.dataBase64, 'base64')
          .toString('utf8')
          .trim()
          .slice(0, 7000);
      } else if (mime === 'application/pdf' || fName.toLowerCase().endsWith('.pdf')) {
        inputParts.push({
          type: 'document',
          mime_type: 'application/pdf',
          data: uploadedFile.dataBase64,
        });
      } else if (['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(mime)) {
        inputParts.push({
          type: 'image',
          mime_type: mime === 'image/jpg' ? 'image/jpeg' : mime,
          data: uploadedFile.dataBase64,
        });
      }
    }

    // Attach up to 2 paper preview images so AI can see formulas/diagrams in scanned question papers
    let attachedPaperImages = 0;
    for (const paper of safePapers) {
      if (paper.previewImageBase64 && paper.previewImageBase64.length > 40 && attachedPaperImages < 2) {
        const imgMime = ['image/jpeg', 'image/png', 'image/webp'].includes(
          paper.previewImageMimeType.toLowerCase()
        )
          ? paper.previewImageMimeType.toLowerCase()
          : 'image/jpeg';
        inputParts.push({
          type: 'image',
          mime_type: imgMime,
          data: paper.previewImageBase64,
        });
        attachedPaperImages += 1;
      }
    }

    const hasAnySource =
      safeChapters.length > 0 ||
      safeSyllabusNotes.length > 0 ||
      safePapers.length > 0 ||
      cleanCustomNotes.length > 0 ||
      extraUploadedText.length > 0 ||
      inputParts.length > 0;

    if (!hasAnySource) {
      res.status(400).json({
        error: 'Select at least one chapter, syllabus, test paper, or paste notes to generate from.',
      });
      return;
    }

    const contextBlocks: string[] = [
      `Subject: ${cleanSubject}`,
      `Requested Mode: ${
        mode === 'formulas'
          ? 'FORMULA SHEET PRIORITY (comprehensive formulas, constants, SI units, conditions + brief key notes)'
          : mode === 'notes'
            ? 'REVISION NOTES PRIORITY (crisp high-yield exam concepts, definitions, mechanisms, steps + essential formulas)'
            : 'BALANCED REVISION NOTES + FORMULA SHEET (rich formula sheet AND crisp high-yield revision notes)'
      }`,
    ];

    if (safeChapters.length > 0) {
      contextBlocks.push(
        'Selected Syllabus Chapters:\n' +
          safeChapters
            .map((c, idx) => {
              const bits = [
                `${idx + 1}. ${c.title}${c.unit ? ` (Unit: ${c.unit})` : ''}`,
                c.subtopics.length > 0 ? `   Subtopics: ${c.subtopics.join(', ')}` : '',
                c.weakTopics ? `   Student Weak Areas: ${c.weakTopics}` : '',
                c.errorNotes ? `   Past Mistake Notes: ${c.errorNotes}` : '',
              ].filter(Boolean);
              return bits.join('\n');
            })
            .join('\n')
      );
    }

    if (safeSyllabusNotes.length > 0) {
      contextBlocks.push(
        'Uploaded Syllabus Content:\n' +
          safeSyllabusNotes
            .map(
              (s) =>
                `[${s.fileName}]\nSummary: ${s.summary}\n${
                  s.rawTextPreview ? `Details: ${s.rawTextPreview}` : ''
                }`
            )
            .join('\n---\n')
      );
    }

    if (safePapers.length > 0) {
      contextBlocks.push(
        'Uploaded Test Papers / Question Papers Selected by Student:\n' +
          safePapers
            .map(
              (p) =>
                `• ${p.title} (${p.paperType || 'test'}${p.chapterTag ? `, Chapter: ${p.chapterTag}` : ''})\n${
                  p.extractedText
                    ? `Extracted Questions/Text:\n${p.extractedText}`
                    : 'See attached paper image preview.'
                }`
            )
            .join('\n---\n')
      );
    }

    if (extraUploadedText) {
      contextBlocks.push(`Uploaded Extra Notes File (${extraSourceNames[0] || 'Attachment'}):\n${extraUploadedText}`);
    }

    if (cleanCustomNotes) {
      contextBlocks.push(`Student's Pasted Notes / Teacher Important Topics:\n${cleanCustomNotes}`);
    }

    const prompt = [
      contextBlocks.join('\n\n'),
      '',
      'TASK:',
      'Create an accurate, zero-bloat, exam-ready Revision Notes & Formula Sheet tailored strictly to the chapters, syllabus, and uploaded test content above.',
      'Rules:',
      '1. MATH & FORMULA FORMATTING (CRITICAL): Write all formulas cleanly with standard Unicode math symbols and subscripts/superscripts (e.g., "v² = u² + 2as", "F = G(m₁m₂) / r²", "P = P₀ + ρgh", "η = F / (6πrv)", "P(A|B) = P(A ∩ B) / P(B)", "ΔG = ΔH − TΔS"). NEVER output raw LaTeX like \\frac, \\sqrt, \\theta, or $...$ delimiters!',
      '2. Formulas array: include all key equations, laws, identities, constants, or key definitions/syntax (for CS/AI/English include key syntax/methods/structures if applicable). Give clear `variables` (symbols + SI units where relevant) and crisp `whenToUse`. Aim for 6–14 entries in both/formulas mode, 2–5 essential ones in notes mode.',
      '3. keyConcepts array: organize into 3–7 clean topic sections. Keep each bullet ultra-crisp (1–2 lines, high-yield exam phrasing, keywords bolded nowhere—just clean plain text), plus an optional `examTip` grounded in the uploaded tests/weak topics.',
      '4. commonMistakes array: list 2–5 classic exam traps or student mistakes specifically tied to these chapters / uploaded test questions, each with a direct `fix`.',
      '5. quickSelfCheck array: list 3–4 rapid recall questions (with concise answers) directly testing the selected chapters & paper style.',
    ].join('\n');

    inputParts.push({ type: 'text', text: prompt });

    const responseSchema = {
      type: 'object',
      properties: {
        title: { type: 'string' },
        summary: { type: 'string' },
        formulas: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              formula: { type: 'string' },
              variables: { type: 'string' },
              whenToUse: { type: 'string' },
              chapter: { type: 'string' },
            },
            required: ['name', 'formula', 'variables', 'whenToUse', 'chapter'],
          },
        },
        keyConcepts: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              heading: { type: 'string' },
              chapter: { type: 'string' },
              bullets: { type: 'array', items: { type: 'string' } },
              examTip: { type: 'string' },
            },
            required: ['heading', 'chapter', 'bullets', 'examTip'],
          },
        },
        commonMistakes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              trap: { type: 'string' },
              fix: { type: 'string' },
            },
            required: ['trap', 'fix'],
          },
        },
        quickSelfCheck: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              answer: { type: 'string' },
            },
            required: ['question', 'answer'],
          },
        },
      },
      required: ['title', 'summary', 'formulas', 'keyConcepts', 'commonMistakes', 'quickSelfCheck'],
    };

    const callNotesModel = async (modelName: string) =>
      ai.interactions.create({
        model: modelName,
        input: inputParts,
        generation_config: { thinking_level: 'low' },
        store: false,
        system_instruction:
          'You create crystal-clear, ultra-scannable CBSE Class 11-12 revision notes and formula sheets grounded strictly in the student’s uploaded syllabus, chapters, and test papers. Output clean Unicode math (no raw LaTeX backslashes or dollar signs) and concise exam-ready phrasing.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: responseSchema,
        },
      });

    try {
      let interaction;
      try {
        interaction = await callNotesModel(FAST_TEXT_MODEL);
      } catch (primaryErr) {
        console.warn('Revision notes primary model retry:', primaryErr);
        interaction = await callNotesModel(FALLBACK_MODEL);
      }

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Could not generate revision notes.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        title?: string;
        summary?: string;
        formulas?: Array<{
          name?: string;
          formula?: string;
          variables?: string;
          whenToUse?: string;
          chapter?: string;
        }>;
        keyConcepts?: Array<{
          heading?: string;
          chapter?: string;
          bullets?: string[];
          examTip?: string;
        }>;
        commonMistakes?: Array<{ trap?: string; fix?: string }>;
        quickSelfCheck?: Array<{ question?: string; answer?: string }>;
      };

      const cleanFormulaStr = (s: string) =>
        s.replace(/\$\$/g, '').replace(/\$/g, '').trim();

      const safeFormulas = Array.isArray(parsed.formulas)
        ? parsed.formulas
            .slice(0, 18)
            .map((f) => ({
              name: String(f?.name || 'Formula').trim().slice(0, 90),
              formula: cleanFormulaStr(String(f?.formula || '')).slice(0, 180),
              variables: cleanFormulaStr(String(f?.variables || '')).slice(0, 200),
              whenToUse: String(f?.whenToUse || '').trim().slice(0, 160),
              chapter: String(f?.chapter || '').trim().slice(0, 80),
            }))
            .filter((f) => f.formula.length > 0)
        : [];

      const safeConcepts = Array.isArray(parsed.keyConcepts)
        ? parsed.keyConcepts
            .slice(0, 10)
            .map((k) => ({
              heading: String(k?.heading || 'Key Concept').trim().slice(0, 100),
              chapter: String(k?.chapter || '').trim().slice(0, 80),
              bullets: Array.isArray(k?.bullets)
                ? k.bullets
                    .map((b) => cleanFormulaStr(String(b || '')).slice(0, 220))
                    .filter(Boolean)
                    .slice(0, 7)
                : [],
              examTip: String(k?.examTip || '').trim().slice(0, 180) || undefined,
            }))
            .filter((k) => k.bullets.length > 0)
        : [];

      const safeMistakes = Array.isArray(parsed.commonMistakes)
        ? parsed.commonMistakes
            .slice(0, 6)
            .map((m) => ({
              trap: String(m?.trap || '').trim().slice(0, 180),
              fix: String(m?.fix || '').trim().slice(0, 180),
            }))
            .filter((m) => m.trap && m.fix)
        : [];

      const safeSelfCheck = Array.isArray(parsed.quickSelfCheck)
        ? parsed.quickSelfCheck
            .slice(0, 5)
            .map((q) => ({
              question: cleanFormulaStr(String(q?.question || '')).slice(0, 220),
              answer: cleanFormulaStr(String(q?.answer || '')).slice(0, 260),
            }))
            .filter((q) => q.question && q.answer)
        : [];

      const sourcesUsed: string[] = [
        ...safeSyllabusNotes.map((s) => s.fileName),
        ...safePapers.map((p) => p.title),
        ...extraSourceNames,
      ].slice(0, 10);

      res.json({
        title: String(
          parsed.title ||
            `${cleanSubject} ${mode === 'formulas' ? 'Formula Sheet' : 'Revision & Formula Sheet'}`
        )
          .trim()
          .slice(0, 100),
        summary: String(
          parsed.summary ||
            `High-yield exam sheet covering ${safeChapters.length || 'selected'} topic(s).`
        )
          .trim()
          .slice(0, 240),
        chaptersCovered: safeChapters.map((c) => c.title),
        sourcesUsed,
        formulas: safeFormulas,
        keyConcepts: safeConcepts,
        commonMistakes: safeMistakes,
        quickSelfCheck: safeSelfCheck,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate revision notes.';
      res.status(500).json({ error: msg });
    }
  });

  // Helper to pull grounded web citations from an Interaction (both url_citation annotations and google_search_result steps)
  const extractGroundedUrls = (interaction: unknown): Array<{ title: string; url: string }> => {
    const out: Array<{ title: string; url: string }> = [];
    const seen = new Set<string>();
    const pushUrl = (rawUrl: string, rawTitle?: unknown) => {
      const url = rawUrl.trim();
      if (!url.startsWith('http') || seen.has(url)) return;
      seen.add(url);
      let fallbackTitle = 'Web';
      try {
        fallbackTitle = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        fallbackTitle = 'Web';
      }
      const title =
        typeof rawTitle === 'string' && rawTitle.trim() ? rawTitle.trim().slice(0, 100) : fallbackTitle;
      out.push({ title, url });
    };
    const steps = (interaction as { steps?: Array<Record<string, unknown>> })?.steps ?? [];
    for (const step of steps) {
      if (step.type === 'google_search_result' && Array.isArray(step.result)) {
        for (const item of step.result as Array<Record<string, unknown>>) {
          if (typeof item?.url === 'string') {
            pushUrl(item.url, item.title);
          }
        }
      }
      if (step.type === 'model_output' && Array.isArray(step.content)) {
        for (const block of step.content as Array<Record<string, unknown>>) {
          if (block.type === 'text' && Array.isArray(block.annotations)) {
            for (const ann of block.annotations as Array<Record<string, unknown>>) {
              if (ann.type === 'url_citation' && typeof ann.url === 'string') {
                pushUrl(ann.url, ann.title);
              }
            }
          }
        }
      }
    }
    return out;
  };

  // Helper to run Google Search grounding with model fallback and graceful degradation on quota limits
  const runGroundedSearch = async (
    ai: GoogleGenAI,
    prompt: string,
    maxChars = 5000,
    maxCitations = 14
  ): Promise<{ text: string; citations: Array<{ title: string; url: string }>; grounded: boolean }> => {
    try {
      const resp = await ai.interactions.create({
        model: FALLBACK_MODEL,
        input: prompt,
        tools: [{ type: 'google_search' }],
        store: false,
      });
      return {
        text: (resp.output_text || '').trim().slice(0, maxChars),
        citations: extractGroundedUrls(resp).slice(0, maxCitations),
        grounded: true,
      };
    } catch {
      try {
        const resp = await ai.interactions.create({
          model: FAST_TEXT_MODEL,
          input: prompt,
          tools: [{ type: 'google_search' }],
          store: false,
        });
        return {
          text: (resp.output_text || '').trim().slice(0, maxChars),
          citations: extractGroundedUrls(resp).slice(0, maxCitations),
          grounded: true,
        };
      } catch {
        return { text: '', citations: [], grounded: false };
      }
    }
  };

  // AI Teacher's Important Topics Lab -> Web Study Resources + Browsed PYQs/Papers + Practice Questions
  app.post('/api/topic-resources', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const { subjectName = '', topicsText = '', studentClass = 'Class 11' } = req.body ?? {};
    const cleanTopics = String(topicsText || '').trim().slice(0, 4000);
    const cleanSubject = String(subjectName || '').trim().slice(0, 60);
    if (!cleanTopics) {
      res.status(400).json({ error: 'Paste the important topics from your teacher first.' });
      return;
    }

    try {
      // Step 1: Live Google Search to collect real study links + online sample/PYQ papers
      const searchResult = await runGroundedSearch(
        ai,
        [
          `Find the best free study resources (Khan Academy, NCERT, LibreTexts, GeeksforGeeks, YouTube tutorials, Physics/Chemistry/Maths concept guides) AND downloadable/viewable CBSE ${studentClass} practice question papers / PYQs / important questions for these teacher-flagged topics${cleanSubject ? ` in ${cleanSubject}` : ''}:`,
          cleanTopics,
          'Return concise notes listing the best study guides, sample/question paper pages, and key formulas/concepts to master.',
        ].join('\n\n'),
        5000,
        16
      );

      const webSummary = searchResult.text;
      const citations = searchResult.citations;

      // Step 2: Synthesize crisp, visual JSON strictly grounded in those real search citations
      const structPrompt = [
        `Student Class: ${studentClass}${cleanSubject ? ` | Subject: ${cleanSubject}` : ''}`,
        `Teacher's Important Topics:\n${cleanTopics}`,
        webSummary ? `\nGrounded Web Research:\n${webSummary}` : '',
        citations.length > 0
          ? `\nVerified URLs from Google Search (ONLY link to URLs from this list or Khan Academy/NCERT official search URLs):\n${citations
              .map((c, i) => `${i + 1}. ${c.title} — ${c.url}`)
              .join('\n')}`
          : '',
        '',
        'Return compact JSON with:',
        '- subjectDetected: string',
        '- topics: array of 2-8 concise items { name, keyIdea (max 16 words), keyFormula (clean Unicode math like P = P₀ + ρgh, NO LaTeX backslashes), masteryTip (max 14 words), khanQuery }',
        '- studyResources: array of 3-7 best learning links { title, source (e.g., Khan Academy, NCERT, GeeksforGeeks), topicTag, url, kind ("lesson" | "video" | "notes") } — prefer exact URLs from the Verified URLs list above.',
        '- browsedPapers: array of 2-6 online question papers / PYQs / important question sets { title, source, url, examLevel } — prefer exact URLs from Verified URLs list above.',
        '- practiceQuestions: array of 5-7 CBSE exam-style questions covering the teacher topics { question, marks (1-5), difficulty ("easy" | "medium" | "hard"), topic, hint (1 sentence), answer (concise step-by-step with Unicode math) }.',
      ].join('\n');

      const structInteraction = await ai.interactions.create({
        model: FAST_TEXT_MODEL,
        input: structPrompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        system_instruction:
          'You turn teacher-flagged exam topics into a crisp, zero-bloat mastery kit with verified study links, online question papers, and exam-ready CBSE practice questions. Use clean Unicode math (never raw LaTeX).',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              subjectDetected: { type: 'string' },
              topics: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    keyIdea: { type: 'string' },
                    keyFormula: { type: 'string' },
                    masteryTip: { type: 'string' },
                    khanQuery: { type: 'string' },
                  },
                  required: ['name', 'keyIdea', 'keyFormula', 'masteryTip', 'khanQuery'],
                },
              },
              studyResources: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    source: { type: 'string' },
                    topicTag: { type: 'string' },
                    url: { type: 'string' },
                    kind: { type: 'string', enum: ['lesson', 'video', 'notes'] },
                  },
                  required: ['title', 'source', 'topicTag', 'url', 'kind'],
                },
              },
              browsedPapers: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    source: { type: 'string' },
                    url: { type: 'string' },
                    examLevel: { type: 'string' },
                  },
                  required: ['title', 'source', 'url', 'examLevel'],
                },
              },
              practiceQuestions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    question: { type: 'string' },
                    marks: { type: 'number' },
                    difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                    topic: { type: 'string' },
                    hint: { type: 'string' },
                    answer: { type: 'string' },
                  },
                  required: ['question', 'marks', 'difficulty', 'topic', 'hint', 'answer'],
                },
              },
            },
            required: ['subjectDetected', 'topics', 'studyResources', 'browsedPapers', 'practiceQuestions'],
          },
        },
      });

      const raw = structInteraction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Could not organize study resources.' });
        return;
      }

      const parsed = JSON.parse(raw) as {
        subjectDetected?: string;
        topics?: Array<{
          name?: string;
          keyIdea?: string;
          keyFormula?: string;
          masteryTip?: string;
          khanQuery?: string;
        }>;
        studyResources?: Array<{
          title?: string;
          source?: string;
          topicTag?: string;
          url?: string;
          kind?: string;
        }>;
        browsedPapers?: Array<{
          title?: string;
          source?: string;
          url?: string;
          examLevel?: string;
        }>;
        practiceQuestions?: Array<{
          question?: string;
          marks?: number;
          difficulty?: string;
          topic?: string;
          hint?: string;
          answer?: string;
        }>;
      };

      const safeTopics = (Array.isArray(parsed.topics) ? parsed.topics : []).slice(0, 8).map((t) => {
        const kq = String(t?.khanQuery || t?.name || cleanSubject).trim().slice(0, 90);
        return {
          name: String(t?.name || 'Topic').trim().slice(0, 80),
          keyIdea: String(t?.keyIdea || '').trim().slice(0, 140),
          keyFormula: String(t?.keyFormula || '').replace(/\$/g, '').trim().slice(0, 120),
          masteryTip: String(t?.masteryTip || '').trim().slice(0, 140),
          khanUrl: `https://www.khanacademy.org/search?page_search_query=${encodeURIComponent(kq)}`,
        };
      });

      const allowedUrlSet = new Set(citations.map((c) => c.url));
      const cleanSafeUrl = (u: string): string => {
        const trimmed = u.trim();
        if (allowedUrlSet.has(trimmed)) return trimmed;
        if (/^https:\/\/(www\.)?khanacademy\.org\//i.test(trimmed)) return trimmed;
        if (/^https:\/\/ncert\.nic\.in\//i.test(trimmed)) return trimmed;
        return '';
      };

      let studyResources = (Array.isArray(parsed.studyResources) ? parsed.studyResources : [])
        .map((r) => ({
          title: String(r?.title || 'Study Guide').trim().slice(0, 100),
          source: String(r?.source || 'Web').trim().slice(0, 40),
          topicTag: String(r?.topicTag || cleanSubject).trim().slice(0, 50),
          url: cleanSafeUrl(String(r?.url || '')),
          kind: r?.kind === 'video' || r?.kind === 'notes' ? r.kind : 'lesson',
        }))
        .filter((r) => r.url.length > 0)
        .slice(0, 7);

      // Ensure grounded citations appear even if model reworded URLs
      if (studyResources.length < 2 && citations.length > 0) {
        citations.slice(0, 4).forEach((c) => {
          if (!studyResources.some((s) => s.url === c.url)) {
            let host = 'Web';
            try {
              host = new URL(c.url).hostname.replace(/^www\./, '');
            } catch {
              host = 'Web';
            }
            studyResources.push({
              title: c.title,
              source: host,
              topicTag: cleanSubject || 'Topics',
              url: c.url,
              kind: c.url.includes('youtube.com') || c.url.includes('youtu.be') ? 'video' : 'lesson',
            });
          }
        });
      }

      const browsedPapers = (Array.isArray(parsed.browsedPapers) ? parsed.browsedPapers : [])
        .map((p) => ({
          title: String(p?.title || 'Practice Paper').trim().slice(0, 100),
          source: String(p?.source || 'Online').trim().slice(0, 40),
          url: cleanSafeUrl(String(p?.url || '')),
          examLevel: String(p?.examLevel || studentClass).trim().slice(0, 40),
        }))
        .filter((p) => p.url.length > 0)
        .slice(0, 6);

      const practiceQuestions = (Array.isArray(parsed.practiceQuestions) ? parsed.practiceQuestions : [])
        .slice(0, 8)
        .map((q) => ({
          question: String(q?.question || '').replace(/\$/g, '').trim().slice(0, 280),
          marks: Math.max(1, Math.min(8, Math.round(Number(q?.marks) || 3))),
          difficulty: q?.difficulty === 'easy' || q?.difficulty === 'hard' ? q.difficulty : 'medium',
          topic: String(q?.topic || '').trim().slice(0, 60),
          hint: String(q?.hint || '').replace(/\$/g, '').trim().slice(0, 200),
          answer: String(q?.answer || '').replace(/\$/g, '').trim().slice(0, 420),
        }))
        .filter((q) => q.question.length > 0);

      res.json({
        subjectDetected: String(parsed.subjectDetected || cleanSubject || 'Study').slice(0, 60),
        topics: safeTopics,
        studyResources,
        browsedPapers,
        practiceQuestions,
        citations,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch topic resources.';
      res.status(500).json({ error: msg });
    }
  });

  // AI Certificate Extractor & Auto-Sorter (Academic vs Extracurricular + Grade 9th/10th/11th/12th)
  app.post('/api/analyze-certificate', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const { dataBase64, mimeType = 'image/jpeg', fileName = 'certificate.pdf' } = req.body ?? {};
    if (typeof dataBase64 !== 'string' || dataBase64.length < 20) {
      res.status(400).json({ error: 'Please upload a certificate PDF or image.' });
      return;
    }

    const lowerMime = String(mimeType).toLowerCase();
    const isPdf = lowerMime === 'application/pdf' || String(fileName).toLowerCase().endsWith('.pdf');
    const mediaPart = isPdf
      ? { type: 'document' as const, mime_type: 'application/pdf', data: dataBase64 }
      : {
          type: 'image' as const,
          mime_type: ['image/jpeg', 'image/png', 'image/webp'].includes(lowerMime)
            ? lowerMime
            : 'image/jpeg',
          data: dataBase64,
        };

    const allowedCats = ['academic', 'extracurricular', 'competition', 'leadership', 'research', 'language', 'other'];
    const allowedGrades = ['9th', '10th', '11th', '12th', 'other'];
    const allowedHonest = ['winner', 'selection', 'participation', 'certificate', 'hours', 'project'];
    const allowedReadiness = [
      'academic-excellence',
      'scientific-achievements',
      'innovation-projects',
      'leadership-community',
      'research-curiosity',
      'communication-interview',
      'language-exam',
      'application-docs',
    ];

    try {
      const interaction = await ai.interactions.create({
        model: FAST_TEXT_MODEL,
        input: [
          mediaPart,
          {
            type: 'text',
            text: [
              `Read this student certificate, transcript, award, or proof document (filename: "${String(fileName).slice(0, 120)}").`,
              'Extract structured details accurately WITHOUT exaggerating (e.g., never label participation as winner):',
              '- title: crisp certificate/award name (4-10 words)',
              '- organizer: issuing school, university, olympiad, or organization',
              '- date: date or year printed on document (e.g., "May 2025" or "2026")',
              '- certCategory: academic (marksheets, transcripts, academic honors), extracurricular (clubs, volunteering, sports, arts, hackathons), competition (olympiads, science fairs, quizzes, awards), leadership (captain, organizer, club lead), research (papers, internships, science projects), language (IELTS, TOEFL, JLPT, TOPIK, HSK, English certs), or other',
              '- academicGrade: infer grade/class if printed (9th, 10th, 11th, 12th) or estimate from year if explicitly mentioned as Class IX/X/XI/XII, else "other"',
              '- honestLabel: winner | selection | participation | certificate | hours | project',
              '- readinessCategory: best matching international scholarship pillar',
              '- skillsExtracted: 2-4 real skills demonstrated by this document (e.g., ["Python", "Robotics", "Public Speaking"])',
              '- summary: crisp 1-sentence factual summary (max 18 words)',
            ].join('\n'),
          },
        ],
        generation_config: { thinking_level: 'low' },
        store: false,
        system_instruction:
          'You accurately catalog student certificates and academic transcripts for international scholarship portfolios. Be strictly honest about achievement level.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              organizer: { type: 'string' },
              date: { type: 'string' },
              certCategory: { type: 'string', enum: allowedCats },
              academicGrade: { type: 'string', enum: allowedGrades },
              honestLabel: { type: 'string', enum: allowedHonest },
              readinessCategory: { type: 'string', enum: allowedReadiness },
              skillsExtracted: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
            },
            required: [
              'title',
              'organizer',
              'date',
              'certCategory',
              'academicGrade',
              'honestLabel',
              'readinessCategory',
              'skillsExtracted',
              'summary',
            ],
          },
        },
      });

      const raw = interaction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Could not extract certificate details.' });
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      res.json({
        title: String(parsed.title || fileName.replace(/\.[^/.]+$/, '')).trim().slice(0, 90),
        organizer: String(parsed.organizer || '').trim().slice(0, 80),
        date: String(parsed.date || '').trim().slice(0, 32),
        certCategory: allowedCats.includes(String(parsed.certCategory))
          ? String(parsed.certCategory)
          : 'other',
        academicGrade: allowedGrades.includes(String(parsed.academicGrade))
          ? String(parsed.academicGrade)
          : 'other',
        honestLabel: allowedHonest.includes(String(parsed.honestLabel))
          ? String(parsed.honestLabel)
          : 'certificate',
        readinessCategory: allowedReadiness.includes(String(parsed.readinessCategory))
          ? String(parsed.readinessCategory)
          : 'application-docs',
        skillsExtracted: Array.isArray(parsed.skillsExtracted)
          ? parsed.skillsExtracted.map((s) => String(s || '').trim().slice(0, 32)).filter(Boolean).slice(0, 5)
          : [],
        summary: String(parsed.summary || '').trim().slice(0, 140),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to analyze certificate.';
      res.status(500).json({ error: msg });
    }
  });

  // Live International Scholarship Document Requirements Checker (Google Search grounded)
  app.post('/api/scholarship-requirements', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
      return;
    }

    const { scholarships = ['MEXT Japan', 'GKS Korea', 'Stipendium Hungaricum', 'CSC China'] } =
      req.body ?? {};
    const names = (Array.isArray(scholarships) ? scholarships : [])
      .map((s) => String(s || '').trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 6);
    const listLabel = names.length > 0 ? names.join(', ') : 'MEXT Japan, GKS Korea, Stipendium Hungaricum';

    try {
      const searchResult = await runGroundedSearch(
        ai,
        `Check official undergraduate document requirements for Indian high school / CBSE students applying to these international scholarships: ${listLabel}. Focus on required documents (transcripts 9th-12th, passport, LORs, SOP/study plan, language certificates like IELTS/JLPT/TOPIK, health/medical form, financial docs, apostille/attestation notes, age/exam requirements).`,
        4500,
        12
      );

      const webText = searchResult.text;
      const citations = searchResult.citations;

      const structInteraction = await ai.interactions.create({
        model: FAST_TEXT_MODEL,
        input: [
          `Target Scholarships: ${listLabel}`,
          `Grounded Official Research:\n${webText}`,
          citations.length > 0
            ? `\nCitations:\n${citations.map((c, i) => `${i + 1}. ${c.title} — ${c.url}`).join('\n')}`
            : '',
          'Produce a concise checklist of 8-12 essential documents an Indian Class 11 student should prepare now.',
          'For each item return: label (short doc name), category ("academic"|"identity"|"language"|"essays"|"extracurricular"|"recommendation"|"financial"|"medical"), requiredFor (e.g. "MEXT, GKS, Most"), notes (1 crisp sentence of practical requirement/attestation detail), sourceUrl (exact URL from Citations if matching, else "").',
        ].join('\n\n'),
        generation_config: { thinking_level: 'low' },
        store: false,
        system_instruction:
          'You synthesize verified international scholarship document requirements for Indian CBSE high-school applicants clearly and concisely without exaggerating.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string' },
                    category: {
                      type: 'string',
                      enum: [
                        'academic',
                        'identity',
                        'language',
                        'essays',
                        'extracurricular',
                        'recommendation',
                        'financial',
                        'medical',
                      ],
                    },
                    requiredFor: { type: 'string' },
                    notes: { type: 'string' },
                    sourceUrl: { type: 'string' },
                  },
                  required: ['label', 'category', 'requiredFor', 'notes', 'sourceUrl'],
                },
              },
            },
            required: ['summary', 'items'],
          },
        },
      });

      const raw = structInteraction.output_text?.trim();
      if (!raw) {
        res.status(502).json({ error: 'Could not organize scholarship requirements.' });
        return;
      }
      const parsed = JSON.parse(raw) as {
        summary?: string;
        items?: Array<{
          label?: string;
          category?: string;
          requiredFor?: string;
          notes?: string;
          sourceUrl?: string;
        }>;
      };
      const allowedUrls = new Set(citations.map((c) => c.url));
      const allowedCats = [
        'academic',
        'identity',
        'language',
        'essays',
        'extracurricular',
        'recommendation',
        'financial',
        'medical',
      ];
      res.json({
        summary: String(parsed.summary || '').trim().slice(0, 220),
        items: (Array.isArray(parsed.items) ? parsed.items : [])
          .slice(0, 14)
          .map((item, idx) => ({
            id: `sdoc-${Date.now()}-${idx}`,
            label: String(item?.label || 'Document').trim().slice(0, 90),
            category: allowedCats.includes(String(item?.category))
              ? String(item?.category)
              : 'academic',
            requiredFor: String(item?.requiredFor || 'Most scholarships').trim().slice(0, 60),
            status: 'missing',
            notes: String(item?.notes || '').trim().slice(0, 180),
            sourceUrl: allowedUrls.has(String(item?.sourceUrl || '').trim())
              ? String(item?.sourceUrl).trim()
              : '',
          })),
        citations,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to check scholarship requirements.';
      res.status(500).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    // HMR is disabled in this preview environment; skip the dead WebSocket connect in @vite/client.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR disabled in preview: skipping WebSocket connect */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(code);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found. Run npm run build first.');
      }
    });
  }

  const server = http.createServer(app);
  attachGeminiLiveServer(server);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`ASAA server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start ASAA server:', err);
  process.exit(1);
});
