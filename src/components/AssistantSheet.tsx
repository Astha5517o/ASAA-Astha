import { useEffect, useRef, useState } from 'react';
import {
  Send,
  Mic,
  MicOff,
  Camera,
  MonitorUp,
  ImagePlus,
  Volume2,
  VolumeX,
  ExternalLink,
  Copy,
  Check,
  BookmarkPlus,
  Loader2,
  Radio,
  Square,
  X,
  AlertCircle,
  FileText,
  CalendarDays,
  Clock,
  Brain,
  Moon,
  Trash2,
} from 'lucide-react';
import { AppState, MemoryCategory, ProjectItem } from '../types';
import { buildLiveTimeContext } from '../services/timeContext';
import { BottomSheet } from './BottomSheet';
import { SelectDropdown } from './SelectDropdown';

type AssistantMode = 'chat' | 'project-guide' | 'study-help' | 'decide';

export interface AIAddedTask {
  title: string;
  subject: string;
  durationMinutes: number;
  priority: 'high' | 'medium' | 'low';
  workingDate?: string;
  deadline?: string;
  isDeadlineExplicit?: boolean;
  suggestedTime?: string;
  addToTodaySchedule?: boolean;
  objective?: string;
  whyItMatters?: string;
}

export type AITaskAction =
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
      category: MemoryCategory;
      text: string;
    };

export interface AISearchSource {
  title: string;
  url: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imagePreview?: string;
  addedTasks?: AIAddedTask[];
  taskActions?: AITaskAction[];
  sources?: AISearchSource[];
}

interface AssistantSheetProps {
  open: boolean;
  onClose: () => void;
  state: AppState;
  initialProjectId?: string | null;
  onSaveProjectMemory: (projectId: string, noteText: string) => void;
  onAddTasksFromAI: (tasks: AIAddedTask[]) => void;
  onApplyTaskActionsFromAI: (actions: AITaskAction[]) => void;
  onDeleteLongTermMemory?: (memoryId: string) => void;
  onOpenPlanner: () => void;
}

// Resample Float32 audio from browser sampleRate (e.g. 48000 / 44100) down to 16000 Hz
function downsampleTo16k(input: Float32Array, inputRate: number): Float32Array {
  if (inputRate === 16000) return input;
  const ratio = inputRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < input.length; i++) {
      accum += input[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

// Convert Float32 PCM (-1..1) to 16-bit little-endian PCM base64
function floatToBase64Pcm16(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array<ArrayBuffer> | null {
  if (!base64 || base64.length < 4) return null;
  const binary = atob(base64);
  const samples = Math.floor(binary.length / 2);
  if (samples === 0) return null;
  const bytes = new Uint8Array(samples * 2);
  for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(new ArrayBuffer(samples * 4));
  for (let i = 0; i < samples; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

async function waitForVideoReady(video: HTMLVideoElement, timeoutMs = 4000): Promise<void> {
  if (video.readyState >= 2 && video.videoWidth > 0) return;
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      video.removeEventListener('loadeddata', finish);
      video.removeEventListener('canplay', finish);
      resolve();
    };
    const timer = window.setTimeout(finish, timeoutMs);
    video.addEventListener('loadeddata', finish, { once: true });
    video.addEventListener('canplay', finish, { once: true });
  });
}

function renderVideoFrameToJpeg(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  maxDim = 1024,
  quality = 0.72
): { dataUrl: string; base64: string } | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;
  const ratio = Math.min(1, maxDim / Math.max(vw, vh));
  canvas.width = Math.max(160, Math.round(vw * ratio));
  canvas.height = Math.max(120, Math.round(vh * ratio));
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.split(',')[1] || '';
  return base64.length > 20 ? { dataUrl, base64 } : null;
}

async function resizeImageFileToJpeg(
  file: File,
  maxDim = 1024,
  quality = 0.78
): Promise<{ dataUrl: string; base64: string; mimeType: string }> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  return await new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(160, Math.round(img.width * ratio));
      canvas.height = Math.max(120, Math.round(img.height * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not process image.'));
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const jpegUrl = canvas.toDataURL('image/jpeg', quality);
      const base64 = jpegUrl.split(',')[1] || '';
      resolve({ dataUrl: jpegUrl, base64, mimeType: 'image/jpeg' });
    };
    img.onerror = () => reject(new Error('Unsupported image format.'));
    img.src = dataUrl;
  });
}

function buildProjectSummary(proj: ProjectItem): Record<string, unknown> {
  return {
    id: proj.id,
    name: proj.name,
    objective: proj.objective || '',
    currentStage: proj.currentStage || '',
    nextAction: proj.nextAction || '',
    componentsAndTools: proj.componentsAndTools || '',
    technicalDecisions: proj.technicalDecisions || '',
    technicalNotes: proj.technicalNotes || '',
    completedSteps: proj.cards.filter((c) => c.column === 'done').map((c) => c.title),
    inProgressSteps: proj.cards.filter((c) => c.column === 'doing').map((c) => c.title),
    pendingSteps: proj.cards.filter((c) => c.column === 'todo').map((c) => c.title),
    milestones: proj.milestones.map((m) => ({ title: m.title, done: m.done })),
    recentJournal: (proj.journal || []).slice(0, 6).map((j) => `${j.date}: ${j.text}`),
  };
}

const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function describeActionPill(action: AITaskAction): string {
  switch (action.kind) {
    case 'update-task':
      if (action.done === true) return `Completed task: ${action.title || action.matchTitle || 'Task'}`;
      return `Edited task: ${action.title || action.matchTitle || action.taskId || 'Task'}`;
    case 'delete-task':
      return `Removed task: ${action.matchTitle || action.taskId || 'Task'}`;
    case 'manage-block': {
      const dayLabel =
        action.dayOfWeek !== undefined ? ` (${DAY_SHORT[action.dayOfWeek] || 'Day'})` : '';
      return `${
        action.operation === 'add'
          ? 'Scheduled block'
          : action.operation === 'delete'
            ? 'Removed block'
            : 'Updated block'
      }${dayLabel}: ${action.title || action.matchTitle || 'Session'}${action.time ? ` · ${action.time}` : ''}`;
    }
    case 'set-datesheet':
      return `Saved exam datesheet${action.subjectExams.length > 0 ? ` (${action.subjectExams.length} subjects)` : action.overallExamDate ? ` (${action.overallExamDate})` : ''}`;
    case 'apply-weekly-timetable':
      return `Updated weekly timetable (${action.blocks.length} blocks)`;
    case 'manage-study':
      return `Updated ${action.subjectName}${action.chapterTitle ? ` · ${action.chapterTitle}` : ''}`;
    case 'manage-project':
      return `Updated ${action.projectNameOrId}: ${action.text}`;
    case 'update-preferences':
      return 'Updated today’s energy & mode';
    case 'save-memory':
      return `Saved to memory: ${action.text}`;
  }
}

export function AssistantSheet({
  open,
  onClose,
  state,
  initialProjectId = null,
  onSaveProjectMemory,
  onAddTasksFromAI,
  onApplyTaskActionsFromAI,
  onDeleteLongTermMemory,
  onOpenPlanner,
}: AssistantSheetProps) {
  const [contextKey, setContextKey] = useState<string>(initialProjectId || 'general');
  const [mode, setMode] = useState<AssistantMode>(initialProjectId ? 'project-guide' : 'chat');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showUploadHint, setShowUploadHint] = useState(false);
  const [copiedContext, setCopiedContext] = useState(false);
  const [savedMsgId, setSavedMsgId] = useState<string | null>(null);

  // Attached snapshot (from Screen Share, Camera, or File Upload)
  const [attachedImage, setAttachedImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    source: 'screen' | 'camera' | 'upload';
  } | null>(null);
  const [attachedDocument, setAttachedDocument] = useState<{
    name: string;
    mimeType: string;
    base64?: string;
    rawText?: string;
    sizeLabel: string;
  } | null>(null);

  // Live continuous screen/camera share state
  const [liveShareSource, setLiveShareSource] = useState<'screen' | 'camera' | null>(null);
  const liveShareStreamRef = useRef<MediaStream | null>(null);
  const liveShareVideoRef = useRef<HTMLVideoElement | null>(null);
  const liveShareIntervalRef = useRef<number | null>(null);
  const liveShareCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // File picker fallback for mobile / iframe environments where getDisplayMedia is blocked
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Browser SpeechRecognition + SpeechSynthesis
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Gemini 4 Live WebSocket mode
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const [liveMessage, setLiveMessage] = useState<string | null>(null);
  const liveStatusRef = useRef<'idle' | 'connecting' | 'live' | 'error'>('idle');
  const liveWsRef = useRef<WebSocket | null>(null);
  const liveMicStreamRef = useRef<MediaStream | null>(null);
  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const liveOutCtxRef = useRef<AudioContext | null>(null);
  const liveSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const liveProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const liveGainRef = useRef<GainNode | null>(null);
  const liveActiveSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const livePlayHeadRef = useRef<number>(0);
  const userClosingLiveRef = useRef<boolean>(false);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const onAddTasksRef = useRef(onAddTasksFromAI);
  const onApplyActionsRef = useRef(onApplyTaskActionsFromAI);

  useEffect(() => {
    onAddTasksRef.current = onAddTasksFromAI;
    onApplyActionsRef.current = onApplyTaskActionsFromAI;
  }, [onAddTasksFromAI, onApplyTaskActionsFromAI]);

  useEffect(() => {
    liveStatusRef.current = liveStatus;
  }, [liveStatus]);

  const [clockTick, setClockTick] = useState(0);
  const [memoryOpen, setMemoryOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    setClockTick((t) => t + 1);
    const id = window.setInterval(() => setClockTick((t) => t + 1), 30000);
    return () => window.clearInterval(id);
  }, [open]);

  const liveTimeCtx = buildLiveTimeContext(state.preferences, new Date(clockTick >= 0 ? Date.now() : Date.now()));
  const longTermMemories = state.preferences.longTermMemories ?? [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, loading]);

  const selectedProject =
    contextKey !== 'general' && contextKey !== 'study'
      ? state.projects.find((p) => p.id === contextKey) ?? null
      : null;

  const stopLiveShare = () => {
    if (liveShareIntervalRef.current !== null) {
      window.clearInterval(liveShareIntervalRef.current);
      liveShareIntervalRef.current = null;
    }
    liveShareStreamRef.current?.getTracks().forEach((t) => {
      t.onended = null;
      t.stop();
    });
    liveShareStreamRef.current = null;
    if (liveShareVideoRef.current) {
      liveShareVideoRef.current.srcObject = null;
    }
    setLiveShareSource(null);
  };

  const stopQueuedAudio = () => {
    liveActiveSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    liveActiveSourcesRef.current.clear();
    if (liveOutCtxRef.current) {
      livePlayHeadRef.current = liveOutCtxRef.current.currentTime;
    } else {
      livePlayHeadRef.current = 0;
    }
  };

  const stopLiveSession = (keepError = false) => {
    userClosingLiveRef.current = true;
    stopLiveShare();
    stopQueuedAudio();

    try {
      liveProcessorRef.current?.disconnect();
      if (liveProcessorRef.current) liveProcessorRef.current.onaudioprocess = null;
    } catch {
      // ignore
    }
    liveProcessorRef.current = null;

    try {
      liveGainRef.current?.disconnect();
    } catch {
      // ignore
    }
    liveGainRef.current = null;

    try {
      liveSourceRef.current?.disconnect();
    } catch {
      // ignore
    }
    liveSourceRef.current = null;

    const ws = liveWsRef.current;
    liveWsRef.current = null;
    if (ws) {
      ws.onopen = null;
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        // ignore
      }
    }

    liveMicStreamRef.current?.getTracks().forEach((t) => t.stop());
    liveMicStreamRef.current = null;

    liveAudioCtxRef.current?.close().catch(() => {});
    liveAudioCtxRef.current = null;
    liveOutCtxRef.current?.close().catch(() => {});
    liveOutCtxRef.current = null;
    livePlayHeadRef.current = 0;

    if (!keepError) {
      setLiveStatus('idle');
    }
  };

  useEffect(() => {
    if (open) {
      if (initialProjectId) {
        setContextKey(initialProjectId);
        setMode('project-guide');
      }
      setError(null);
    } else {
      stopLiveSession(false);
      setLiveMessage(null);
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        setListening(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialProjectId]);

  useEffect(() => {
    return () => {
      stopLiveSession(false);
      recognitionRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-attach live preview stream element once rendered
  useEffect(() => {
    if (liveShareSource && liveShareVideoRef.current && liveShareStreamRef.current) {
      liveShareVideoRef.current.srcObject = liveShareStreamRef.current;
      liveShareVideoRef.current.play().catch(() => {});
    }
  }, [liveShareSource]);

  const buildFullContext = () => {
    const istDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const [y, m, d] = istDate.split('-').map(Number);
    const utcDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const todayDow = utcDow === 0 ? 6 : utcDow - 1;

    const activeTasks = [
      ...state.tasks.filter((t) => !t.done).slice(0, 20),
      ...state.tasks.filter((t) => t.done).slice(0, 5),
    ];

    const freshTimeCtx = buildLiveTimeContext(state.preferences);
    return {
      todayIST: istDate,
      currentTimeContext: {
        todayIST: freshTimeCtx.todayIST,
        dayOfWeekLabel: freshTimeCtx.dayOfWeekLabel,
        localTime24: freshTimeCtx.localTime24,
        localTimeLabel: freshTimeCtx.localTimeLabel,
        effectiveDayType: freshTimeCtx.effectiveDayType,
        phase: freshTimeCtx.phase,
        inferredLocation: freshTimeCtx.inferredLocation,
        isLateNight: freshTimeCtx.isLateNight,
        isPostSchool: freshTimeCtx.isPostSchool,
        isMorningStart: freshTimeCtx.isMorningStart,
        minutesUntilSleep: freshTimeCtx.minutesUntilSleep,
        nextSuggestedStart24: freshTimeCtx.nextSuggestedStart24,
        schoolWindow: freshTimeCtx.schoolWindow,
        wakeTime: freshTimeCtx.wakeTime,
        sleepTime: freshTimeCtx.sleepTime,
        guidance: freshTimeCtx.guidance,
      },
      longTermMemories: (state.preferences.longTermMemories ?? []).slice(0, 30).map((m) => ({
        category: m.category,
        text: m.text,
        createdAt: m.createdAt,
      })),
      workspaceMode: state.preferences.workspaceMode ?? 'general',
      profile: {
        workspaceMode: state.preferences.workspaceMode ?? 'general',
        name: state.preferences.name,
        currentClass: state.preferences.currentClass,
        schoolName: state.preferences.schoolName || '',
        academicGoals: state.preferences.academicGoals,
        selectedSubjects: state.preferences.selectedSubjects,
        focusGoals: state.preferences.focusGoals ?? [],
        scholarshipTargets: state.preferences.scholarshipTargets || '',
        examLabel: state.preferences.examLabel,
        examDate: state.preferences.examDate || 'Not set',
        hasFixedSchoolHours: state.preferences.hasFixedSchoolHours !== false,
        schoolTimings:
          state.preferences.hasFixedSchoolHours === false
            ? 'Flexible / Self-paced'
            : `${state.preferences.schoolStart || '08:00'}–${state.preferences.schoolEnd || '14:30'}`,
        wakeTime: state.preferences.wakeTime || '06:30',
        sleepTime: state.preferences.sleepTime || '22:30',
        availableStudyHours: state.preferences.availableStudyHours,
        subjectDurations: state.preferences.subjectDurations,
        subjectConfidence: state.preferences.subjectConfidence,
        interests: state.preferences.interests,
        planningMode: state.preferences.planningMode,
        energy: state.preferences.energyLevel,
        mood: state.preferences.moodLabel,
        dayType: state.preferences.dayType,
      },
      pendingTasks: activeTasks.map((t) => ({
        id: t.id,
        title: t.title,
        subject: t.subject || 'General',
        durationMinutes: t.durationMinutes,
        priority: t.priority,
        done: t.done,
        workingDate: t.workingDate || null,
        deadline: t.deadline || null,
        suggestedTime: t.suggestedTime || null,
        objective: t.objective || null,
      })),
      todayTimeline: state.timeline
        .filter((b) => b.dayOfWeek === todayDow && !b.movedToTomorrow)
        .sort((a, b) => a.time.localeCompare(b.time))
        .slice(0, 20)
        .map((b) => ({
          id: b.id,
          time: b.time,
          title: b.title,
          category: b.category,
          priority: b.priority,
          durationMinutes: b.durationMinutes,
          done: b.done,
          linkedTaskId: b.linkedTaskId || null,
        })),
      weeklyTimelineSummary: DAY_SHORT.map((dayLabel, idx) => ({
        dayOfWeek: idx,
        dayLabel,
        blocks: state.timeline
          .filter((b) => b.dayOfWeek === idx && !b.movedToTomorrow)
          .sort((a, b) => a.time.localeCompare(b.time))
          .slice(0, 14)
          .map((b) => ({
            id: b.id,
            time: b.time,
            title: b.title,
            category: b.category,
            durationMinutes: b.durationMinutes,
            done: b.done,
          })),
      })),
      syllabusFiles: (state.syllabusFiles ?? []).slice(0, 5).map((f) => ({
        id: f.id,
        name: f.name,
        uploadedAt: f.uploadedAt,
        chapterCount: f.chapterCount,
        extractedSummary: f.extractedSummary || '',
        rawTextPreview: (f.rawTextPreview || '').slice(0, 2200),
      })),
      projectsSummary: state.projects.map((p) => ({
        id: p.id,
        name: p.name,
        currentStage: p.currentStage || '',
        nextAction: p.nextAction || '',
      })),
      activeProject: selectedProject ? buildProjectSummary(selectedProject) : null,
      subjectsProgress: state.subjects.map((s) => ({
        id: s.id,
        name: s.name,
        examDate: s.examDate || null,
        chapters: s.chapters
          .filter((c) => !c.title.toLowerCase().includes('add pt2 chapters'))
          .slice(0, 40)
          .map((c) => ({
            id: c.id,
            title: c.title,
            status: c.status,
            weakTopics: c.weakTopics || '',
            testScoreNote: c.testScoreNote || '',
          })),
        savedTestPapers: (s.testPapers ?? []).slice(0, 30).map((p) => ({
          id: p.id,
          title: p.title,
          chapterTag: p.chapterTag || '',
          paperType: p.paperType,
          pageCount: p.pageCount || null,
          cloudSynced: Boolean(p.cloudSynced),
          lastScore: p.attempts[0] ? `${p.attempts[0].awardedMarks}/${p.attempts[0].maxMarks}` : null,
        })),
      })),
      driveFolders: (state.scholarships.driveFolders ?? []).slice(0, 12).map((f) => ({
        name: f.name,
        category: f.category,
        url: f.url,
      })),
    };
  };

  const startLiveFrameLoop = (source: 'screen' | 'camera', stream: MediaStream) => {
    stopLiveShare();
    liveShareStreamRef.current = stream;
    setLiveShareSource(source);

    const videoTrack = stream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        stopLiveShare();
      };
    }

    if (!liveShareCanvasRef.current) {
      liveShareCanvasRef.current = document.createElement('canvas');
    }

    const sendCurrentFrame = () => {
      const ws = liveWsRef.current;
      const vid = liveShareVideoRef.current;
      const canvas = liveShareCanvasRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN || !vid || !canvas) return;
      if (vid.readyState < 2 || !vid.videoWidth) return;
      const frame = renderVideoFrameToJpeg(vid, canvas, 1024, 0.72);
      if (frame) {
        ws.send(JSON.stringify({ type: 'video', image: frame.base64 }));
      }
    };

    // Send first crisp frame as soon as video is ready, then 1 FPS (Live API max recommended rate)
    window.setTimeout(sendCurrentFrame, 450);
    liveShareIntervalRef.current = window.setInterval(sendCurrentFrame, 1000);
  };

  const startLiveSession = async () => {
    if (liveStatus === 'live' || liveStatus === 'connecting') {
      stopLiveSession(false);
      setLiveMessage(null);
      return;
    }

    setError(null);
    setShowUploadHint(false);
    setLiveStatus('connecting');
    setLiveMessage('Connecting to Gemini Live voice...');
    userClosingLiveRef.current = false;

    // Create & unlock AudioContexts synchronously inside the tap gesture (required for mobile Safari/Chrome!)
    let outCtx: AudioContext | null = null;
    let inCtx: AudioContext | null = null;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio is not supported in this browser.');
      }
      outCtx = new AudioCtx({ sampleRate: 24000 });
      inCtx = new AudioCtx({ sampleRate: 16000 });
      liveOutCtxRef.current = outCtx;
      liveAudioCtxRef.current = inCtx;
      livePlayHeadRef.current = outCtx.currentTime;
      outCtx.resume().catch(() => {});
      inCtx.resume().catch(() => {});
    } catch (err) {
      stopLiveSession(true);
      setLiveStatus('error');
      setLiveMessage(err instanceof Error ? err.message : 'Audio could not be initialized.');
      return;
    }

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error(
          'Microphone access is blocked or unavailable in this browser/frame. Open in a normal browser tab or use voice dictation.'
        );
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      liveMicStreamRef.current = stream;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/api/live`);
      liveWsRef.current = ws;

      ws.onopen = () => {
        const ctxJson = JSON.stringify(buildFullContext()).slice(0, 6500);
        ws.send(
          JSON.stringify({
            type: 'start',
            systemInstruction: `You are ASAA, a calm step-by-step live voice mentor and personal planner assistant. Use this student & project memory:\n${ctxJson}\nYou can research via Google Search and directly add, edit, reschedule, complete, or delete tasks and timetable blocks using your function tools whenever the student asks aloud. When the user shares their screen or camera, inspect it closely and guide their exact next click or fix.`,
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.type === 'ready') {
            setLiveStatus('live');
            setLiveMessage('Live voice connected. Speak naturally — tap Share Screen or Camera anytime!');
            inCtx?.resume().catch(() => {});
            outCtx?.resume().catch(() => {});

            if (inCtx && !liveProcessorRef.current) {
              const source = inCtx.createMediaStreamSource(stream);
              const processor = inCtx.createScriptProcessor(4096, 1, 1);
              const zeroGain = inCtx.createGain();
              zeroGain.gain.value = 0;

              liveSourceRef.current = source;
              liveProcessorRef.current = processor;
              liveGainRef.current = zeroGain;

              const actualRate = inCtx.sampleRate;
              processor.onaudioprocess = (e) => {
                if (ws.readyState !== WebSocket.OPEN) return;
                const raw = e.inputBuffer.getChannelData(0);
                const resampled = downsampleTo16k(raw, actualRate);
                const pcm = floatToBase64Pcm16(resampled);
                ws.send(JSON.stringify({ type: 'audio', audio: pcm }));
              };

              source.connect(processor);
              processor.connect(zeroGain);
              zeroGain.connect(inCtx.destination);
            }

            // If user already started a screen/camera stream before Live finished connecting, resume sending frames
            if (liveShareStreamRef.current && liveShareSource && liveShareIntervalRef.current === null) {
              startLiveFrameLoop(liveShareSource, liveShareStreamRef.current);
            }
          } else if (msg.type === 'tasks' && Array.isArray(msg.tasks) && msg.tasks.length > 0) {
            onAddTasksRef.current(msg.tasks);
            setMessages((prev) => [
              ...prev,
              {
                id: `live-tasks-${Date.now()}`,
                role: 'assistant',
                text: `Added ${msg.tasks.map((t: AIAddedTask) => `"${t.title}"`).join(', ')} to your planner.`,
                addedTasks: msg.tasks,
              },
            ]);
          } else if (msg.type === 'actions' && Array.isArray(msg.actions) && msg.actions.length > 0) {
            onApplyActionsRef.current(msg.actions);
            setMessages((prev) => [
              ...prev,
              {
                id: `live-act-${Date.now()}`,
                role: 'assistant',
                text: msg.actions.map(describeActionPill).join(' · '),
                taskActions: msg.actions,
              },
            ]);
          } else if (msg.type === 'audio' && msg.data && liveOutCtxRef.current) {
            const floatData = base64Pcm16ToFloat32(msg.data);
            if (!floatData) return;
            const ctx = liveOutCtxRef.current;
            if (ctx.state === 'suspended') {
              ctx.resume().catch(() => {});
            }
            const buffer = ctx.createBuffer(1, floatData.length, 24000);
            buffer.copyToChannel(floatData, 0);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            liveActiveSourcesRef.current.add(src);
            src.onended = () => {
              liveActiveSourcesRef.current.delete(src);
            };
            const now = ctx.currentTime;
            const startAt = Math.max(now, livePlayHeadRef.current);
            src.start(startAt);
            livePlayHeadRef.current = startAt + buffer.duration;
          } else if (msg.type === 'interrupted') {
            stopQueuedAudio();
          } else if (msg.type === 'outputTranscript' && msg.text) {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'assistant' && last.id.startsWith('live-a-')) {
                return [...prev.slice(0, -1), { ...last, text: last.text + msg.text }];
              }
              return [...prev, { id: `live-a-${Date.now()}`, role: 'assistant', text: msg.text }];
            });
          } else if (msg.type === 'inputTranscript' && msg.text) {
            setMessages((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'user' && last.id.startsWith('live-u-')) {
                return [...prev.slice(0, -1), { ...last, text: last.text + msg.text }];
              }
              return [...prev, { id: `live-u-${Date.now()}`, role: 'user', text: msg.text }];
            });
          } else if (msg.type === 'error') {
            setLiveStatus('error');
            setLiveMessage(msg.message || 'Live voice unavailable right now.');
            stopLiveSession(true);
          } else if (msg.type === 'closed' && !userClosingLiveRef.current) {
            const detail = msg.reason ? ` (${msg.reason})` : '';
            setLiveStatus('error');
            setLiveMessage(`Live session ended${detail}. Tap Live Voice to reconnect.`);
            stopLiveSession(true);
          }
        } catch {
          // ignore malformed frame
        }
      };

      ws.onerror = () => {
        setLiveStatus('error');
        setLiveMessage(
          'Live voice WebSocket could not connect. Check your connection or try voice dictation.'
        );
        stopLiveSession(true);
      };

      ws.onclose = () => {
        if (!userClosingLiveRef.current && liveStatusRef.current !== 'error') {
          setLiveStatus('idle');
          setLiveMessage('Live voice disconnected. Tap Live Voice to start again.');
        }
      };
    } catch (err) {
      stopLiveSession(true);
      setLiveStatus('error');
      setLiveMessage(
        err instanceof Error
          ? err.message
          : 'Could not start live voice. You can still type, use dictation, or upload a screenshot.'
      );
    }
  };

  const captureFromMedia = async (source: 'screen' | 'camera') => {
    setError(null);
    setShowUploadHint(false);

    // If user clicks active live share button again, toggle it off
    if (liveShareSource === source) {
      stopLiveShare();
      return;
    }

    try {
      let stream: MediaStream;
      if (source === 'screen') {
        if (!navigator.mediaDevices?.getDisplayMedia) {
          setShowUploadHint(true);
          setError(
            'Live screen sharing is not supported on this device or browser frame. Upload a screenshot instead — ASAA will read it in ~1 second!'
          );
          return;
        }
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 2, max: 5 } },
          audio: false,
        });
      } else {
        if (!navigator.mediaDevices?.getUserMedia) {
          setShowUploadHint(true);
          setError('Camera is not available here. You can upload a photo instead.');
          return;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
      }

      // Continuous live streaming mode when Live Voice is active!
      if (liveStatusRef.current === 'live' && liveWsRef.current?.readyState === WebSocket.OPEN) {
        startLiveFrameLoop(source, stream);
        setLiveMessage(
          source === 'screen'
            ? 'Live screen sharing is ON (sending 1 frame/sec). Ask ASAA what you want help with!'
            : 'Live camera sharing is ON (sending 1 frame/sec). Point at your circuit or notebook!'
        );
        return;
      }

      // Single crisp snapshot mode for fast chat inspection
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      await waitForVideoReady(video, 4000);
      await new Promise((r) => window.setTimeout(r, 120));

      const canvas = document.createElement('canvas');
      const frame = renderVideoFrameToJpeg(video, canvas, 1024, 0.78);
      stream.getTracks().forEach((t) => t.stop());

      if (!frame) {
        setShowUploadHint(true);
        setError('Could not capture a visible frame. Try uploading a screenshot instead.');
        return;
      }

      setAttachedImage({
        dataUrl: frame.dataUrl,
        base64: frame.base64,
        mimeType: 'image/jpeg',
        source,
      });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'AbortError' || name === 'NotAllowedError' || name === 'SecurityError') {
        setShowUploadHint(true);
        setError(
          source === 'screen'
            ? 'Screen share was cancelled or blocked by this frame. Tap Upload Screenshot (or open in a full tab) to share what you are working on.'
            : 'Camera permission was denied. You can upload a photo instead.'
        );
      } else {
        setShowUploadHint(true);
        setError(
          err instanceof Error
            ? err.message
            : 'Could not access screen/camera here. Upload a screenshot instead.'
        );
      }
    }
  };

  const handleUploadFile = async (file: File | null | undefined) => {
    if (!file) return;
    setError(null);
    setShowUploadHint(false);
    const lowerName = file.name.toLowerCase();
    const isImage = file.type.startsWith('image/');

    if (!isImage) {
      if (file.size > 9 * 1024 * 1024) {
        setError('Please pick a syllabus or date sheet file under 9 MB.');
        return;
      }
      const sizeLabel =
        file.size >= 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`;
      try {
        if (file.type.startsWith('text/') || /\.(txt|md|csv|tsv|json)$/i.test(lowerName)) {
          const rawText = (await file.text()).slice(0, 12000);
          setAttachedImage(null);
          setAttachedDocument({
            name: file.name,
            mimeType: file.type || 'text/plain',
            rawText,
            sizeLabel,
          });
          return;
        }
        const isPdfOrDocx =
          file.type === 'application/pdf' ||
          lowerName.endsWith('.pdf') ||
          file.type.includes('wordprocessingml') ||
          lowerName.endsWith('.docx');
        if (!isPdfOrDocx) {
          setError('Attach an image, PDF, DOCX, TXT, or CSV file—or paste the text directly.');
          return;
        }
        const base64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => {
            const raw = String(reader.result || '');
            resolve(raw.includes(',') ? raw.split(',')[1] || '' : raw);
          };
          reader.onerror = () => reject(new Error('Could not read the selected file.'));
          reader.readAsDataURL(file);
        });
        setAttachedImage(null);
        setAttachedDocument({
          name: file.name,
          mimeType:
            lowerName.endsWith('.pdf') || file.type === 'application/pdf'
              ? 'application/pdf'
              : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          base64,
          sizeLabel,
        });
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not load that file.');
      }
      return;
    }

    try {
      const resized = await resizeImageFileToJpeg(file, 1024, 0.78);
      // If Live Voice is open, also send the screenshot right into the live session!
      if (liveStatusRef.current === 'live' && liveWsRef.current?.readyState === WebSocket.OPEN) {
        liveWsRef.current.send(JSON.stringify({ type: 'video', image: resized.base64 }));
        liveWsRef.current.send(
          JSON.stringify({
            type: 'text',
            text: 'I just shared a screenshot. Please tell me what you see and give me the single next step.',
          })
        );
        setMessages((prev) => [
          ...prev,
          {
            id: `u-img-${Date.now()}`,
            role: 'user',
            text: 'Shared screenshot with live mentor',
            imagePreview: resized.dataUrl,
          },
        ]);
        return;
      }
      setAttachedDocument(null);
      setAttachedImage({ ...resized, source: 'upload' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load that image.');
    }
  };

  const toggleVoiceInput = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      };
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      setError('Voice dictation is not supported in this browser. You can type below.');
      return;
    }
    const rec = new Rec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || '';
      if (text) setInputText((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const speakText = (reply: string) => {
    if (speakReplies && reply && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(reply);
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    }
  };

  const handleSend = async (customPrompt?: string) => {
    const text = (customPrompt ?? inputText).trim();
    if (!text && !attachedImage && !attachedDocument) return;
    setError(null);

    // If Live Voice session is active and no document upload, forward straight into the live session!
    if (
      liveStatusRef.current === 'live' &&
      liveWsRef.current?.readyState === WebSocket.OPEN &&
      !attachedDocument
    ) {
      const imgToSend = attachedImage;
      setInputText('');
      setAttachedImage(null);
      if (imgToSend?.base64) {
        liveWsRef.current.send(JSON.stringify({ type: 'video', image: imgToSend.base64 }));
      }
      if (text) {
        liveWsRef.current.send(JSON.stringify({ type: 'text', text }));
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `u-live-${Date.now()}`,
          role: 'user',
          text: text || 'Check this shared image and guide my next step.',
          imagePreview: imgToSend?.dataUrl,
        },
      ]);
      return;
    }

    setLoading(true);
    const defaultAttachmentPrompt = attachedDocument
      ? `Analyze "${attachedDocument.name}" (syllabus or date sheet), save exam dates and syllabus chapters, build my Mon-Sun weekly timetable, and schedule tasks referencing my uploaded test PDFs.`
      : `Check this ${
          attachedImage?.source === 'screen'
            ? 'screen'
            : attachedImage?.source === 'camera'
            ? 'camera'
            : 'uploaded'
        } image and guide me (if this is a syllabus or date sheet, save the dates/chapters and build my weekly timetable & study plan).`;
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: text || defaultAttachmentPrompt,
      imagePreview: attachedImage?.dataUrl,
    };
    const imgToSend = attachedImage;
    const docToSend = attachedDocument;
    const assistantMsgId = `a-${Date.now()}`;
    const historySnapshot = messages.slice(-6).map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    setAttachedImage(null);
    setAttachedDocument(null);

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          message: userMsg.text,
          context: buildFullContext(),
          history: historySnapshot,
          imageBase64: imgToSend?.base64,
          imageMimeType: imgToSend?.mimeType,
          fileBase64: docToSend?.base64,
          fileMimeType: docToSend?.mimeType,
          fileName: docToSend?.name,
          extractedFileText: docToSend?.rawText,
          stream: true,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: 'Could not reach ASAA assistant.' }));
        setError(errData.error || 'Could not reach ASAA assistant.');
        return;
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let createdBubble = false;
        let newlyAddedTasks: AIAddedTask[] = [];
        let appliedActions: AITaskAction[] = [];
        let foundSources: AISearchSource[] = [];

        const syncBubble = () => {
          const patch = {
            text: accumulated,
            addedTasks: newlyAddedTasks.length > 0 ? newlyAddedTasks : undefined,
            taskActions: appliedActions.length > 0 ? appliedActions : undefined,
            sources: foundSources.length > 0 ? foundSources : undefined,
          };
          if (!createdBubble) {
            createdBubble = true;
            setMessages((prev) => [
              ...prev,
              { id: assistantMsgId, role: 'assistant', ...patch },
            ]);
          } else {
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantMsgId ? { ...m, ...patch } : m))
            );
          }
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const events = buffer.split('\n\n');
          buffer = events.pop() || '';

          for (const rawEvent of events) {
            const line = rawEvent
              .split('\n')
              .find((l) => l.startsWith('data:'));
            if (!line) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr) continue;
            try {
              const payload = JSON.parse(jsonStr);
              if (payload.type === 'tasks' && Array.isArray(payload.tasks) && payload.tasks.length > 0) {
                newlyAddedTasks = [...newlyAddedTasks, ...payload.tasks];
                onAddTasksFromAI(payload.tasks);
                syncBubble();
              } else if (payload.type === 'actions' && Array.isArray(payload.actions) && payload.actions.length > 0) {
                appliedActions = [...appliedActions, ...payload.actions];
                onApplyTaskActionsFromAI(payload.actions);
                syncBubble();
              } else if (payload.type === 'sources' && Array.isArray(payload.sources) && payload.sources.length > 0) {
                foundSources = payload.sources;
                syncBubble();
              } else if (payload.type === 'delta' && payload.text) {
                accumulated += payload.text;
                syncBubble();
              } else if (payload.type === 'error') {
                setError(payload.error || 'Assistant streaming failed.');
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }

        if (
          !createdBubble &&
          (accumulated || newlyAddedTasks.length > 0 || appliedActions.length > 0)
        ) {
          syncBubble();
        }
        speakText(accumulated);
      } else {
        const data = await res.json();
        const reply = data.reply || 'Start with one small step right now.';
        const added: AIAddedTask[] = Array.isArray(data.addedTasks) ? data.addedTasks : [];
        const actions: AITaskAction[] = Array.isArray(data.taskActions) ? data.taskActions : [];
        const sources: AISearchSource[] = Array.isArray(data.sources) ? data.sources : [];
        if (added.length > 0) {
          onAddTasksFromAI(added);
        }
        if (actions.length > 0) {
          onApplyTaskActionsFromAI(actions);
        }
        setMessages((prev) => [
          ...prev,
          {
            id: assistantMsgId,
            role: 'assistant',
            text: reply,
            addedTasks: added.length > 0 ? added : undefined,
            taskActions: actions.length > 0 ? actions : undefined,
            sources: sources.length > 0 ? sources : undefined,
          },
        ]);
        speakText(reply);
      }
    } catch {
      setError('Network error while talking to ASAA assistant.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyContext = async () => {
    const summary = buildFullContext();
    const formatted = [
      `ASAA Student Context (${state.preferences.name})`,
      `Class: ${state.preferences.currentClass || 'Class 11 CBSE'}`,
      `School timings: ${state.preferences.schoolStart || '07:15'}–${state.preferences.schoolEnd || '14:30'}`,
      selectedProject ? `\nActive Project:\n${JSON.stringify(buildProjectSummary(selectedProject), null, 2)}` : '',
      `\nCurrent Pending Tasks:\n${summary.pendingTasks.map((t) => `- ${t.title} (${t.durationMinutes}m, ${t.priority})`).join('\n')}`,
      `\nPlease guide me one clear step at a time without restarting from scratch.`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedContext(true);
      window.setTimeout(() => setCopiedContext(false), 2500);
    } catch {
      setError('Could not copy automatically. Please copy from your project notes.');
    }
  };

  return (
    <BottomSheet open={open} onClose={onClose} title="ASAA AI Assistant" maxWidthClass="max-w-2xl" tall>
      <div className="flex flex-col gap-gutter-sm">
        {/* Hidden image / syllabus / date-sheet picker */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,.pdf,.docx,.txt,.md,.csv,.tsv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            handleUploadFile(f);
          }}
        />

        {/* Context & Mode Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="min-w-[168px]">
              <SelectDropdown
                size="sm"
                ariaLabel="Assistant context"
                value={contextKey}
                onChange={(v) => {
                  setContextKey(v);
                  if (v === 'study') setMode('study-help');
                  else if (v !== 'general') setMode('project-guide');
                  else setMode('chat');
                }}
                options={[
                  { value: 'general', label: 'General companion' },
                  { value: 'study', label: 'Study & syllabus' },
                  ...state.projects.map((p) => ({
                    value: p.id,
                    label: `Project: ${p.name}`,
                  })),
                ]}
                className="rounded-full border-outline-strong bg-surface-lavender text-primary"
              />
            </div>

            <button
              type="button"
              onClick={startLiveSession}
              className={`inline-flex items-center gap-1 px-3 py-1 rounded-full font-label text-[11px] font-bold border transition-colors ${
                liveStatus === 'live'
                  ? 'bg-error text-surface border-error'
                  : liveStatus === 'error'
                  ? 'bg-surface-peach text-on-surface-peach border-outline-strong'
                  : 'bg-surface-cream text-on-surface border-outline hover:border-outline-strong'
              }`}
            >
              {liveStatus === 'live' ? (
                <>
                  <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                  <span>Stop Live</span>
                </>
              ) : liveStatus === 'connecting' ? (
                <>
                  <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                  <span>Connecting...</span>
                </>
              ) : (
                <>
                  <Radio className="w-3 h-3 text-primary" aria-hidden="true" />
                  <span>{liveStatus === 'error' ? 'Retry Live' : 'Live Voice'}</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSpeakReplies((s) => !s)}
              aria-label={speakReplies ? 'Mute spoken replies' : 'Read replies aloud'}
              className={`w-8 h-8 rounded-full border flex items-center justify-center ${
                speakReplies
                  ? 'bg-surface-sage text-success border-outline-strong'
                  : 'bg-surface text-secondary-text border-outline'
              }`}
            >
              {speakReplies ? (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={handleCopyContext}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-background border border-outline font-label text-[11px] font-bold text-secondary-text hover:text-primary"
              title="Copy your ASAA profile & project memory"
            >
              {copiedContext ? (
                <Check className="w-3 h-3 text-success" aria-hidden="true" />
              ) : (
                <Copy className="w-3 h-3" aria-hidden="true" />
              )}
              <span>{copiedContext ? 'Copied' : 'Copy context'}</span>
            </button>
            <a
              href="https://gemini.google.com/app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-surface-lavender text-primary font-label text-[11px] font-bold hover:opacity-90"
            >
              <span>Gemini</span>
              <ExternalLink className="w-3 h-3" aria-hidden="true" />
            </a>
          </div>
        </div>

        {/* Live Voice status banner */}
        {liveMessage && (
          <div
            className={`rounded-xl px-3 py-2 text-[12px] font-body flex items-start gap-2 ${
              liveStatus === 'live'
                ? 'bg-surface-sage text-on-surface-sage'
                : 'bg-surface-peach text-on-surface-peach'
            }`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{liveMessage}</span>
          </div>
        )}

        {/* Active Live Screen / Camera Preview */}
        {liveShareSource && (
          <div className="flex items-center gap-3 bg-surface-lavender rounded-xl p-2 border border-outline-strong">
            <video
              ref={liveShareVideoRef}
              autoPlay
              muted
              playsInline
              className="w-24 h-14 rounded-lg object-cover bg-background border border-outline shrink-0"
            />
            <div className="flex-1 min-w-0">
              <p className="font-label text-[12px] font-bold text-primary">
                {liveShareSource === 'screen' ? 'Live screen sharing' : 'Live camera sharing'}
              </p>
              <p className="font-body text-[11px] text-secondary-text">
                Streaming 1 frame/sec to ASAA Live Voice.
              </p>
            </div>
            <button
              type="button"
              onClick={stopLiveShare}
              className="px-3 py-1.5 rounded-full bg-surface border border-outline font-label text-[11px] font-bold text-on-surface hover:bg-surface-peach"
            >
              Stop share
            </button>
          </div>
        )}

        {/* Live Clock, Location Inference & Long-Term Memory Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-background border border-outline">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                liveTimeCtx.isLateNight
                  ? 'bg-surface-lavender text-primary'
                  : liveTimeCtx.isPostSchool
                    ? 'bg-surface-cream text-warning'
                    : 'bg-surface-sage text-on-surface-sage'
              }`}
            >
              {liveTimeCtx.isLateNight ? (
                <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <span className="block font-label text-[12px] font-bold text-on-surface truncate tabular-nums">
                {liveTimeCtx.localTimeLabel} · {liveTimeCtx.shortBadgeLabel}
              </span>
              <span className="block font-body text-[11px] text-secondary-text truncate">
                {liveTimeCtx.isLateNight
                  ? 'Protecting sleep for long-term memory'
                  : liveTimeCtx.isPostSchool
                    ? `School ended ${state.preferences.schoolEnd || '14:30'} · Start from ${liveTimeCtx.nextSuggestedStart24}`
                    : `Plans from ${liveTimeCtx.nextSuggestedStart24} onward`}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMemoryOpen((v) => !v)}
            className={`min-h-[32px] px-2.5 rounded-full font-label text-[11px] font-bold inline-flex items-center gap-1 border transition-colors shrink-0 cursor-pointer ${
              memoryOpen
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface text-primary border-outline hover:border-outline-strong'
            }`}
          >
            <Brain className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Memory ({longTermMemories.length})</span>
          </button>
        </div>

        {memoryOpen && (
          <div className="rounded-2xl bg-surface-lavender/40 border border-outline p-3 flex flex-col gap-2 fade-enter">
            <div className="flex items-center justify-between gap-2">
              <span className="font-label text-[12px] font-bold text-on-surface">
                Saved Long-Term Memory
              </span>
              <span className="font-body text-[11px] text-secondary-text">
                Synced to your account
              </span>
            </div>
            {longTermMemories.length === 0 ? (
              <p className="font-body text-[12px] text-secondary-text">
                ASAA automatically remembers routines, weak topics, sleep habits, and anything you ask it to remember.
              </p>
            ) : (
              <div className="flex flex-col gap-1.5 max-h-[160px] overflow-y-auto pr-0.5">
                {longTermMemories.map((mem) => (
                  <div
                    key={mem.id}
                    className="rounded-xl bg-surface border border-outline px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <span className="block font-label text-[10px] font-bold uppercase tracking-wider text-primary">
                        {mem.category.replace('-', ' ')} · {mem.createdAt}
                      </span>
                      <p className="font-body text-[12.5px] text-on-surface leading-snug">
                        {mem.text}
                      </p>
                    </div>
                    {onDeleteLongTermMemory && (
                      <button
                        type="button"
                        onClick={() => onDeleteLongTermMemory(mem.id)}
                        aria-label="Forget memory"
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-secondary-text hover:text-error shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Messages area */}
        <div className="flex-1 min-h-[200px] max-h-[46vh] overflow-y-auto bg-background rounded-2xl p-gutter-md border border-outline flex flex-col gap-gutter-sm">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center gap-2 py-6">
              <p className="font-title text-[15px] font-bold text-on-surface">
                {selectedProject
                  ? `Loaded memory for ${selectedProject.name}`
                  : 'ASAA knows your routine & goals'}
              </p>
              <p className="font-body text-[12px] text-secondary-text max-w-sm">
                {state.preferences.workspaceMode === 'owner'
                  ? 'Fast instant chat, live voice mentoring, and screen/camera/screenshot guidance for Onshape, circuits, coding, and studies.'
                  : 'Fast instant chat, live voice planning, exam timetables, notes, and screenshot/camera study help personalized to your goals.'}
              </p>
              <div className="flex flex-wrap justify-center gap-1.5 pt-2">
                <button
                  type="button"
                  onClick={() =>
                    handleSend(
                      'Read my saved syllabus, date sheet, and uploaded test PDFs, then build my daily tasks and 7-day weekly timetable for my upcoming exams.'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary text-on-primary font-label text-[11px] font-bold"
                >
                  <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Exam plan &amp; weekly timetable</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSend(
                      selectedProject
                        ? `Where did I leave off in ${selectedProject.name}, and what is the single next step?`
                        : 'What is the one most useful task I should do right now?'
                    )
                  }
                  className="px-3 py-1.5 rounded-full bg-surface-lavender text-primary font-label text-[11px] font-bold"
                >
                  {selectedProject ? 'Next build step' : 'What should I do next?'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleSend(
                      liveTimeCtx.isLateNight
                        ? 'It is late night right now. Give me a gentle 10-minute recall for long-term memory and plan tomorrow morning fresh from wake time.'
                        : `Plan the rest of my day starting right now (${liveTimeCtx.localTimeLabel}), considering where I am and my energy.`
                    )
                  }
                  className="px-3 py-1.5 rounded-full bg-surface-cream text-on-surface border border-outline font-label text-[11px] font-bold"
                >
                  {liveTimeCtx.isLateNight ? 'Late-night recap & tomorrow' : 'Plan my day from now'}
                </button>
              </div>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col gap-1 max-w-[88%] ${
                  m.role === 'user' ? 'self-end items-end' : 'self-start items-start'
                }`}
              >
                {m.imagePreview && (
                  <img
                    src={m.imagePreview}
                    alt="Attached snapshot"
                    className="w-40 rounded-xl border border-outline object-cover"
                  />
                )}
                <div
                  className={`rounded-2xl px-3.5 py-2.5 font-body text-[13px] leading-[19px] whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface border border-outline text-on-surface'
                  }`}
                >
                  {m.text}
                </div>
                {m.addedTasks && m.addedTasks.length > 0 && (
                  <div className="flex flex-col gap-1 w-full">
                    {m.addedTasks.map((t, idx) => (
                      <div
                        key={`${m.id}-task-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface-sage text-on-surface-sage px-3 py-1.5 text-[11px] font-label font-bold"
                      >
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          <Check className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            Added: {t.title} · {t.durationMinutes}m
                            {t.suggestedTime ? ` · ${t.suggestedTime}` : ''}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPlanner();
                          }}
                          className="text-primary hover:underline shrink-0"
                        >
                          Planner
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {m.taskActions && m.taskActions.length > 0 && (
                  <div className="flex flex-col gap-1 w-full">
                    {m.taskActions.map((act, idx) => (
                      <div
                        key={`${m.id}-act-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl bg-surface-lavender text-primary px-3 py-1.5 text-[11px] font-label font-bold"
                      >
                        <span className="inline-flex items-center gap-1 min-w-0 truncate">
                          <Check className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                          <span className="truncate">{describeActionPill(act)}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            onOpenPlanner();
                          }}
                          className="text-primary hover:underline shrink-0"
                        >
                          Planner
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {m.sources && m.sources.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {m.sources.map((src, idx) => (
                      <a
                        key={`${m.id}-src-${idx}`}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-full bg-background border border-outline px-2.5 py-0.5 font-label text-[10px] font-bold text-primary hover:border-outline-strong max-w-[220px] truncate"
                      >
                        <span className="truncate">{src.title}</span>
                        <ExternalLink className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                )}
                {m.role === 'assistant' && selectedProject && (
                  <button
                    type="button"
                    onClick={() => {
                      onSaveProjectMemory(selectedProject.id, m.text.slice(0, 400));
                      setSavedMsgId(m.id);
                      window.setTimeout(() => setSavedMsgId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 font-label text-[11px] font-bold text-primary hover:underline px-1"
                  >
                    {savedMsgId === m.id ? (
                      <>
                        <Check className="w-3 h-3 text-success" aria-hidden="true" />
                        <span>Saved to {selectedProject.name} memory</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3 h-3" aria-hidden="true" />
                        <span>Save to {selectedProject.name} memory</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            ))
          )}
          {loading && messages[messages.length - 1]?.role !== 'assistant' && (
            <div className="self-start inline-flex items-center gap-2 bg-surface border border-outline rounded-2xl px-3 py-2 text-[12px] text-secondary-text">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
              <span>Replying...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {error && (
          <div className="bg-surface-peach text-on-surface-peach rounded-xl px-3 py-2 text-[12px] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-start gap-2 flex-1 min-w-[200px]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{error}</span>
            </div>
            {showUploadHint && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-1 rounded-full bg-surface text-primary border border-outline-strong font-label text-[11px] font-bold shrink-0"
              >
                Upload screenshot
              </button>
            )}
          </div>
        )}

        {/* Attached snapshot or document preview */}
        {attachedImage && (
          <div className="flex items-center gap-2 bg-surface-lavender rounded-xl p-2 border border-outline-strong">
            <img
              src={attachedImage.dataUrl}
              alt="Ready to send"
              className="w-14 h-10 object-cover rounded-lg border border-outline"
            />
            <span className="font-label text-[11px] font-bold text-primary flex-1">
              {attachedImage.source === 'screen'
                ? 'Screen snapshot attached'
                : attachedImage.source === 'camera'
                ? 'Camera photo attached'
                : 'Image / date sheet attached'}
            </span>
            <button
              type="button"
              onClick={() => setAttachedImage(null)}
              aria-label="Remove snapshot"
              className="w-7 h-7 rounded-full bg-surface text-secondary-text flex items-center justify-center"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {attachedDocument && (
          <div className="flex items-center gap-2.5 bg-surface-lavender rounded-xl p-2.5 border border-outline-strong">
            <div className="w-9 h-9 rounded-lg bg-surface flex items-center justify-center text-primary shrink-0">
              <FileText className="w-4 h-4" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-label text-[12px] font-bold text-primary truncate">
                {attachedDocument.name}
              </p>
              <p className="font-body text-[11px] text-secondary-text">
                {attachedDocument.sizeLabel} · Ready to analyze &amp; plan
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAttachedDocument(null)}
              aria-label="Remove attached file"
              className="w-7 h-7 rounded-full bg-surface text-secondary-text flex items-center justify-center shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Input & Capture bar */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => captureFromMedia('screen')}
            title={
              liveStatus === 'live'
                ? 'Stream your screen live to ASAA'
                : 'Capture screen snapshot (Onshape, code, notes)'
            }
            aria-label="Share screen"
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              liveShareSource === 'screen'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface border-outline text-primary hover:bg-surface-lavender'
            }`}
          >
            <MonitorUp className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => captureFromMedia('camera')}
            title={
              liveStatus === 'live'
                ? 'Stream your camera live to ASAA'
                : 'Capture camera photo (breadboard, rover, notebook)'
            }
            aria-label="Capture camera photo"
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
              liveShareSource === 'camera'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface border-outline text-primary hover:bg-surface-lavender'
            }`}
          >
            <Camera className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Attach screenshot, syllabus PDF, or date sheet"
            aria-label="Attach screenshot, PDF, or date sheet"
            className="w-10 h-10 rounded-full bg-surface border border-outline text-primary flex items-center justify-center hover:bg-surface-lavender shrink-0"
          >
            <ImagePlus className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={toggleVoiceInput}
            aria-label={listening ? 'Stop dictation' : 'Voice dictation'}
            className={`w-10 h-10 rounded-full border flex items-center justify-center shrink-0 ${
              listening
                ? 'bg-error text-surface border-error'
                : 'bg-surface border-outline text-primary hover:bg-surface-lavender'
            }`}
          >
            {listening ? (
              <MicOff className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Mic className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={
              liveStatus === 'live'
                ? 'Speaking live — or type here...'
                : selectedProject
                ? `Ask about ${selectedProject.name}...`
                : 'Paste syllabus/datesheet or ask ASAA...'
            }
            className="flex-1 min-w-0 rounded-full border border-outline bg-background px-4 py-2.5 font-body text-[13px] text-on-surface"
          />

          <button
            type="button"
            disabled={loading || (!inputText.trim() && !attachedImage && !attachedDocument)}
            onClick={() => handleSend()}
            aria-label="Send message"
            className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center clay-btn disabled:opacity-40 shrink-0"
          >
            <Send className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}
