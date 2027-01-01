import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Columns2,
  Crop,
  ExternalLink,
  FileUp,
  History,
  ImagePlus,
  Lightbulb,
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  RotateCw,
  Rows2,
  Sparkles,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  StudySubject,
  TestAttemptRecord,
  TestPaperRecord,
  TestPaperType,
  TestQuestionGrade,
} from '../types';
import { getVaultFile, saveVaultFile } from '../services/testVaultDB';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const PAPER_TYPE_LABELS: Record<TestPaperType, string> = {
  test: 'Test',
  pt1: 'PT1',
  pt2: 'PT2',
  'half-yearly': 'Half-Yearly',
  final: 'Final',
  'previous-year': 'Prev Year',
  'extra-class': 'Extra Class',
  other: 'Paper',
};

type LayoutMode = 'auto' | 'portrait' | 'landscape';
type FitMode = 'width' | 'page' | 'manual';

interface TutorEntry {
  mode: 'formula' | 'hint' | 'solution';
  shortLabel: string;
  text: string;
  sources: { title: string; url: string }[];
  searchNote?: string;
}

interface AnswerPhoto {
  id: string;
  dataUrl: string;
  base64: string;
  mimeType: string;
  name: string;
}

interface SelectionRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TestPracticeModalProps {
  subject: StudySubject;
  paper: TestPaperRecord;
  nextPaper: TestPaperRecord | null;
  userId?: string | null;
  onClose: () => void;
  onSelectNextPaper: () => void;
  onRecordAttempt: (attempt: TestAttemptRecord) => void;
  onUpdatePageCount?: (pageCount: number) => void;
  onUpdateCloudSync?: (synced: boolean, chunkCount: number) => void;
}

function formatTimer(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function ScoreRing({
  percentage,
  awarded,
  max,
  size = 96,
}: {
  percentage: number;
  awarded: number;
  max: number;
  size?: number;
}) {
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percentage));
  const offset = circ - (clamped / 100) * circ;
  const strokeColor =
    clamped >= 75 ? 'var(--color-success, #3B8F63)' : clamped >= 45 ? 'var(--color-warning, #C87B2F)' : 'var(--color-error, #C24B4B)';

  return (
    <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth={stroke}
          className="text-outline/50"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={offset}
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-headline text-[20px] font-bold text-on-surface tabular-nums leading-none">
          {clamped}%
        </span>
        <span className="font-mono text-[10px] font-bold text-secondary-text tabular-nums mt-0.5">
          {awarded}/{max}
        </span>
      </div>
    </div>
  );
}

async function compressImageFile(file: File): Promise<{
  dataUrl: string;
  base64: string;
  mimeType: string;
}> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 1600;
        let { width, height } = img;
        if (width > maxSide || height > maxSide) {
          const scale = maxSide / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas unavailable.');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const base64 = dataUrl.split(',')[1] || '';
        resolve({ dataUrl, base64, mimeType: 'image/jpeg' });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Could not process photo.'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not read that image.'));
    };
    img.src = objectUrl;
  });
}

export function TestPracticeModal({
  subject,
  paper,
  nextPaper,
  userId,
  onClose,
  onSelectNextPaper,
  onRecordAttempt,
  onUpdatePageCount,
  onUpdateCloudSync,
}: TestPracticeModalProps) {
  const viewerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<pdfjsLib.RenderTask | null>(null);
  const loadingTaskRef = useRef<pdfjsLib.PDFDocumentLoadingTask | null>(null);
  const pdfDocRef = useRef<pdfjsLib.PDFDocumentProxy | null>(null);
  const imgElementRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [loadingFile, setLoadingFile] = useState(true);
  const [missingBlob, setMissingBlob] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileKind, setFileKind] = useState<'pdf' | 'image' | null>(null);

  const [numPages, setNumPages] = useState(paper.pageCount || 1);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fitMode, setFitMode] = useState<FitMode>('width');
  const [rotation, setRotation] = useState<number>(0);
  const [renderingPage, setRenderingPage] = useState(false);
  const [canvasCssSize, setCanvasCssSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [containerSize, setContainerSize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [reloadTick, setReloadTick] = useState(0);

  // Orientation & Layout Switch (Portrait <-> Landscape)
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('auto');
  const [viewportIsLandscape, setViewportIsLandscape] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth > window.innerHeight && window.innerWidth >= 560 : true
  );

  // Calm elapsed timer
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [timerRunning, setTimerRunning] = useState(true);

  // Drag-to-select question cropping
  const [selectMode, setSelectMode] = useState(false);
  const [selectionRect, setSelectionRect] = useState<SelectionRect | null>(null);
  const [croppedQuestionUrl, setCroppedQuestionUrl] = useState<string | null>(null);
  const [croppedQuestionBase64, setCroppedQuestionBase64] = useState<string | null>(null);

  // Drawer tabs: null | 'tutor' | 'grade' | 'history'
  const [drawerTab, setDrawerTab] = useState<'tutor' | 'grade' | 'history' | null>(null);

  // Hint-First Tutor state
  const [questionText, setQuestionText] = useState('');
  const [tutorEntries, setTutorEntries] = useState<TutorEntry[]>([]);
  const [openHintMode, setOpenHintMode] = useState<'formula' | 'hint' | 'solution' | null>(null);
  const [tutorLoading, setTutorLoading] = useState<'formula' | 'hint' | 'solution' | null>(null);
  const [tutorError, setTutorError] = useState<string | null>(null);

  // Photo Grader state
  const [answerPhotos, setAnswerPhotos] = useState<AnswerPhoto[]>([]);
  const [gradeMaxMarks, setGradeMaxMarks] = useState<string>(
    paper.maxMarks ? String(paper.maxMarks) : ''
  );
  const [includeCropInGrade, setIncludeCropInGrade] = useState(true);
  const [grading, setGrading] = useState(false);
  const [gradeError, setGradeError] = useState<string | null>(null);
  const [latestGrade, setLatestGrade] = useState<TestAttemptRecord | null>(null);
  const [selectedQuestionIdx, setSelectedQuestionIdx] = useState<number>(0);

  const isLandscapeLayout =
    layoutMode === 'landscape' ? true : layoutMode === 'portrait' ? false : viewportIsLandscape;

  // Watch window orientation / resize
  useEffect(() => {
    const updateOrientation = () => {
      setViewportIsLandscape(window.innerWidth > window.innerHeight && window.innerWidth >= 560);
    };
    updateOrientation();
    window.addEventListener('resize', updateOrientation);
    window.addEventListener('orientationchange', updateOrientation);
    return () => {
      window.removeEventListener('resize', updateOrientation);
      window.removeEventListener('orientationchange', updateOrientation);
    };
  }, []);

  // Watch viewer container size so rotating phone or toggling panel auto-refits page cleanly
  useEffect(() => {
    const el = viewerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.floor(entry.contentRect.width);
        const h = Math.floor(entry.contentRect.height);
        setContainerSize((prev) =>
          Math.abs(prev.w - w) > 8 || Math.abs(prev.h - h) > 8 ? { w, h } : prev
        );
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Reset per-paper state when switching to Next Test
  useEffect(() => {
    setPageNumber(1);
    setNumPages(paper.pageCount || 1);
    setFitMode(isLandscapeLayout ? 'page' : 'width');
    setRotation(0);
    setZoom(1);
    setElapsedSeconds(0);
    setTimerRunning(true);
    setSelectMode(false);
    setSelectionRect(null);
    setCroppedQuestionUrl(null);
    setCroppedQuestionBase64(null);
    setQuestionText('');
    setTutorEntries([]);
    setOpenHintMode(null);
    setTutorError(null);
    setAnswerPhotos([]);
    setGradeMaxMarks(paper.maxMarks ? String(paper.maxMarks) : '');
    setGradeError(null);
    setLatestGrade(null);
    setSelectedQuestionIdx(0);
    setDrawerTab(null);
  }, [paper.id]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectMode) setSelectMode(false);
        else if (drawerTab) setDrawerTab(null);
        else onClose();
      } else if (!drawerTab && e.key === 'ArrowRight' && pageNumber < numPages) {
        setPageNumber((p) => Math.min(numPages, p + 1));
      } else if (!drawerTab && e.key === 'ArrowLeft' && pageNumber > 1) {
        setPageNumber((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectMode, drawerTab, pageNumber, numPages, onClose]);

  // Timer tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Load PDF or image from IndexedDB
  useEffect(() => {
    let cancelled = false;
    const cleanup = () => {
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
      if (pdfDocRef.current) {
        pdfDocRef.current.cleanup?.();
        pdfDocRef.current = null;
      }
      if (loadingTaskRef.current) {
        loadingTaskRef.current.destroy().catch(() => {});
        loadingTaskRef.current = null;
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      imgElementRef.current = null;
    };

    const load = async () => {
      cleanup();
      setLoadingFile(true);
      setMissingBlob(false);
      setFileError(null);
      setFileKind(null);

      const stored = await getVaultFile(paper.id, userId);
      if (cancelled) return;
      if (!stored || !stored.blob) {
        setMissingBlob(true);
        setLoadingFile(false);
        return;
      }

      const lowerName = (stored.fileName || paper.fileName).toLowerCase();
      const isPdf =
        stored.mimeType === 'application/pdf' ||
        paper.mimeType === 'application/pdf' ||
        lowerName.endsWith('.pdf');

      try {
        if (isPdf) {
          const buf = await stored.blob.arrayBuffer();
          if (cancelled) return;
          const task = pdfjsLib.getDocument({ data: buf });
          loadingTaskRef.current = task;
          const doc = await task.promise;
          if (cancelled) {
            doc.cleanup?.();
            task.destroy().catch(() => {});
            return;
          }
          pdfDocRef.current = doc;
          setNumPages(doc.numPages);
          setFileKind('pdf');
          if (doc.numPages !== paper.pageCount) {
            onUpdatePageCount?.(doc.numPages);
          }
        } else {
          const url = URL.createObjectURL(stored.blob);
          objectUrlRef.current = url;
          const img = new Image();
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error('Could not open image.'));
            img.src = url;
          });
          if (cancelled) return;
          imgElementRef.current = img;
          setNumPages(1);
          setFileKind('image');
        }
      } catch (err) {
        if (!cancelled) {
          setFileError(err instanceof Error ? err.message : 'Could not open this paper.');
        }
      } finally {
        if (!cancelled) setLoadingFile(false);
      }
    };

    load();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, [paper.id, reloadTick, userId]);

  // Render active page / rotated image onto high-DPI canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = viewerRef.current;
    if (!canvas || !container || !fileKind) return;

    let cancelled = false;
    const render = async () => {
      setRenderingPage(true);
      try {
        const padX = isLandscapeLayout ? 24 : 18;
        const padY = isLandscapeLayout ? 24 : 20;
        const availW = Math.max(220, (containerSize.w || container.clientWidth) - padX);
        const availH = Math.max(220, (containerSize.h || container.clientHeight) - padY);
        const dpr = Math.min(2.5, window.devicePixelRatio || 1.5);

        if (fileKind === 'pdf' && pdfDocRef.current) {
          if (renderTaskRef.current) {
            try {
              renderTaskRef.current.cancel();
            } catch {
              // ignore
            }
          }
          const page = await pdfDocRef.current.getPage(pageNumber);
          if (cancelled) return;
          const baseViewport = page.getViewport({ scale: 1, rotation });

          let targetScale = zoom;
          if (fitMode === 'width') {
            targetScale = Math.min(2.4, Math.max(0.45, availW / baseViewport.width));
          } else if (fitMode === 'page') {
            targetScale = Math.min(
              2.4,
              Math.max(0.35, Math.min(availW / baseViewport.width, availH / baseViewport.height))
            );
          }

          const cssViewport = page.getViewport({ scale: targetScale, rotation });
          const renderViewport = page.getViewport({ scale: targetScale * dpr, rotation });

          canvas.width = Math.floor(renderViewport.width);
          canvas.height = Math.floor(renderViewport.height);
          canvas.style.width = `${Math.floor(cssViewport.width)}px`;
          canvas.style.height = `${Math.floor(cssViewport.height)}px`;
          setCanvasCssSize({
            w: Math.floor(cssViewport.width),
            h: Math.floor(cssViewport.height),
          });

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          const task = page.render({
            canvasContext: ctx,
            viewport: renderViewport,
            canvas,
          });
          renderTaskRef.current = task;
          await task.promise;
          renderTaskRef.current = null;
          if (fitMode !== 'manual') {
            setZoom(Number(targetScale.toFixed(2)));
          }
        } else if (fileKind === 'image' && imgElementRef.current) {
          const img = imgElementRef.current;
          const swapped = rotation === 90 || rotation === 270;
          const natW = swapped ? img.naturalHeight : img.naturalWidth;
          const natH = swapped ? img.naturalWidth : img.naturalHeight;

          let targetScale = zoom;
          if (fitMode === 'width') {
            targetScale = Math.min(2.2, Math.max(0.25, availW / natW));
          } else if (fitMode === 'page') {
            targetScale = Math.min(2.2, Math.max(0.25, Math.min(availW / natW, availH / natH)));
          }

          const cssW = Math.floor(natW * targetScale);
          const cssH = Math.floor(natH * targetScale);
          canvas.width = Math.floor(cssW * dpr);
          canvas.height = Math.floor(cssH * dpr);
          canvas.style.width = `${cssW}px`;
          canvas.style.height = `${cssH}px`;
          setCanvasCssSize({ w: cssW, h: cssH });

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.save();
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((rotation * Math.PI) / 180);
          const drawW = swapped ? canvas.height : canvas.width;
          const drawH = swapped ? canvas.width : canvas.height;
          ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
          ctx.restore();
          if (fitMode !== 'manual') {
            setZoom(Number(targetScale.toFixed(2)));
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (!msg.includes('Rendering cancelled')) {
          setFileError('Could not render page.');
        }
      } finally {
        if (!cancelled) setRenderingPage(false);
      }
    };

    render();
    return () => {
      cancelled = true;
    };
  }, [fileKind, pageNumber, zoom, fitMode, rotation, containerSize.w, containerSize.h, isLandscapeLayout]);

  // Drag-to-select question cropping (mouse + touch)
  const getRelativePoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectMode) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getRelativePoint(e);
    dragStartRef.current = pt;
    setSelectionRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectMode || !dragStartRef.current) return;
    const pt = getRelativePoint(e);
    const start = dragStartRef.current;
    setSelectionRect({
      x: Math.min(start.x, pt.x),
      y: Math.min(start.y, pt.y),
      w: Math.abs(pt.x - start.x),
      h: Math.abs(pt.y - start.y),
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!selectMode || !dragStartRef.current) return;
    dragStartRef.current = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    if (!selectionRect || selectionRect.w < 20 || selectionRect.h < 18) {
      setSelectionRect(null);
      return;
    }

    const srcCanvas = canvasRef.current;
    if (!srcCanvas || canvasCssSize.w <= 0 || canvasCssSize.h <= 0) return;

    const scaleX = srcCanvas.width / canvasCssSize.w;
    const scaleY = srcCanvas.height / canvasCssSize.h;
    const sx = Math.floor(selectionRect.x * scaleX);
    const sy = Math.floor(selectionRect.y * scaleY);
    const sw = Math.max(10, Math.floor(selectionRect.w * scaleX));
    const sh = Math.max(10, Math.floor(selectionRect.h * scaleY));

    const cropCanvas = document.createElement('canvas');
    cropCanvas.width = sw;
    cropCanvas.height = sh;
    const ctx = cropCanvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, sw, sh);
      ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const dataUrl = cropCanvas.toDataURL('image/jpeg', 0.88);
      setCroppedQuestionUrl(dataUrl);
      setCroppedQuestionBase64(dataUrl.split(',')[1] || '');
      setTutorEntries([]);
      setOpenHintMode(null);
      setTutorError(null);
      setSelectMode(false);
      setDrawerTab('tutor');
    }
    setSelectionRect(null);
  };

  const handleToggleLayout = () => {
    if (isLandscapeLayout) {
      setLayoutMode('portrait');
      setFitMode('width');
    } else {
      setLayoutMode('landscape');
      setFitMode('page');
    }
  };

  const handleToggleFit = () => {
    setFitMode((prev) => (prev === 'page' ? 'width' : 'page'));
  };

  const handleRotatePage = () => {
    setRotation((r) => (r + 90) % 360);
    setFitMode((prev) => (prev === 'manual' ? 'page' : prev));
  };

  const handleReattachFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    try {
      const res = await saveVaultFile(
        paper.id,
        file,
        file.type || paper.mimeType,
        file.name,
        userId
      );
      if (res.synced) {
        onUpdateCloudSync?.(true, res.chunkCount);
      }
      setReloadTick((t) => t + 1);
    } catch {
      setFileError('Could not save file.');
    }
  };

  const handleAskTutor = async (mode: 'formula' | 'hint' | 'solution') => {
    if (!croppedQuestionBase64 && !questionText.trim()) {
      setTutorError('Crop a question or type it first.');
      return;
    }
    // If already loaded, just toggle open
    const existing = tutorEntries.find((item) => item.mode === mode);
    if (existing) {
      setOpenHintMode((curr) => (curr === mode ? null : mode));
      return;
    }
    setTutorLoading(mode);
    setTutorError(null);
    try {
      const res = await fetch('/api/study-tutor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          subjectName: subject.name,
          paperTitle: paper.title,
          chapterTag: paper.chapterTag || '',
          questionText: questionText.trim(),
          questionImageBase64: croppedQuestionBase64 || undefined,
          questionMimeType: 'image/jpeg',
          previousHints: tutorEntries.map((entry) => ({
            label: entry.shortLabel,
            text: entry.text,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTutorError(data.error || 'Could not load hint.');
        return;
      }
      const shortLabel =
        mode === 'formula' ? 'Formula' : mode === 'hint' ? 'Hint' : 'Solution';
      setTutorEntries((prev) => [
        ...prev.filter((item) => item.mode !== mode),
        {
          mode,
          shortLabel,
          text: String(data.text || ''),
          sources: Array.isArray(data.sources) ? data.sources : [],
          searchNote: typeof data.searchNote === 'string' ? data.searchNote : undefined,
        },
      ]);
      setOpenHintMode(mode);
    } catch {
      setTutorError('Network error.');
    } finally {
      setTutorLoading(null);
    }
  };

  const handleAddAnswerPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (!files.length) return;
    setGradeError(null);

    const remaining = Math.max(0, 5 - answerPhotos.length);
    const loaded: AnswerPhoto[] = [];
    for (const file of files.slice(0, remaining)) {
      try {
        const compressed = await compressImageFile(file);
        loaded.push({
          id: `ans-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          ...compressed,
        });
      } catch {
        setGradeError('Use JPG, PNG, or WebP photos.');
      }
    }
    if (loaded.length > 0) {
      setAnswerPhotos((prev) => [...prev, ...loaded]);
      setLatestGrade(null);
    }
  };

  const handleGradeAnswers = async () => {
    if (answerPhotos.length === 0) {
      setGradeError('Add a photo of your answers first.');
      return;
    }
    setGrading(true);
    setGradeError(null);
    try {
      const parsedMax = Number(gradeMaxMarks);
      const res = await fetch('/api/grade-solution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subjectName: subject.name,
          paperTitle: paper.title,
          chapterTag: paper.chapterTag || '',
          questionText: questionText.trim(),
          questionImageBase64:
            includeCropInGrade && croppedQuestionBase64 ? croppedQuestionBase64 : undefined,
          questionMimeType: 'image/jpeg',
          answerImagesBase64: answerPhotos.map((p) => p.base64),
          answerMimeTypes: answerPhotos.map((p) => p.mimeType),
          maxMarks: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setGradeError(data.error || 'Could not grade photo.');
        return;
      }
      const attempt: TestAttemptRecord = {
        id: `att-${Date.now()}`,
        date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        awardedMarks: Number(data.totalAwarded) || 0,
        maxMarks: Number(data.maxMarks) || 10,
        percentage: Number(data.percentage) || 0,
        summaryFeedback: String(data.summaryFeedback || ''),
        strengths: Array.isArray(data.strengths) ? data.strengths : [],
        mistakes: Array.isArray(data.mistakes) ? data.mistakes : [],
        questionBreakdown: Array.isArray(data.questionBreakdown)
          ? (data.questionBreakdown as TestQuestionGrade[])
          : [],
        photoCount: answerPhotos.length,
        timeSpentSeconds: elapsedSeconds,
      };
      setLatestGrade(attempt);
      setSelectedQuestionIdx(0);
      setTimerRunning(false);
      onRecordAttempt(attempt);
    } catch {
      setGradeError('Network error.');
    } finally {
      setGrading(false);
    }
  };

  const handleZoomOut = () => {
    setFitMode('manual');
    setZoom((z) => Math.max(0.4, Number((z - 0.15).toFixed(2))));
  };

  const handleZoomIn = () => {
    setFitMode('manual');
    setZoom((z) => Math.min(3, Number((z + 0.15).toFixed(2))));
  };

  const hasFormula = tutorEntries.some((e) => e.mode === 'formula');
  const hasHint = tutorEntries.some((e) => e.mode === 'hint');
  const hasSolution = tutorEntries.some((e) => e.mode === 'solution');
  const activeStepCount = Number(hasFormula) + Number(hasHint) + Number(hasSolution);

  const selectedGradeItem = useMemo(() => {
    if (!latestGrade || !latestGrade.questionBreakdown.length) return null;
    return latestGrade.questionBreakdown[selectedQuestionIdx] ?? latestGrade.questionBreakdown[0];
  }, [latestGrade, selectedQuestionIdx]);

  const maxHistoryScore = useMemo(() => {
    return paper.attempts.reduce((m, a) => Math.max(m, a.percentage || 0), 100);
  }, [paper.attempts]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[80] h-[100dvh] bg-background flex flex-col">
      {/* Slim Minimal Header */}
      <header className="h-13 shrink-0 px-2.5 sm:px-4 bg-surface border-b border-outline flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Back"
            className="w-9 h-9 rounded-full bg-background border border-outline flex items-center justify-center text-on-surface hover:bg-surface-lavender shrink-0 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h1 className="font-title text-[14px] font-bold text-on-surface truncate leading-tight">
              {paper.title}
            </h1>
            <p className="font-body text-[11px] text-secondary-text truncate">
              {subject.shortName} · {PAPER_TYPE_LABELS[paper.paperType]}
              {paper.chapterTag ? ` · ${paper.chapterTag}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Interactive Timer Toggle */}
          <button
            type="button"
            onClick={() => setTimerRunning((r) => !r)}
            title={timerRunning ? 'Pause timer' : 'Resume timer'}
            className="h-8 px-2.5 rounded-full bg-background border border-outline inline-flex items-center gap-1.5 text-on-surface hover:border-primary/40 transition-colors"
          >
            <Clock className="w-3.5 h-3.5 text-secondary-text" />
            <span className="font-mono text-[11px] font-bold tabular-nums">
              {formatTimer(elapsedSeconds)}
            </span>
            {timerRunning ? (
              <Pause className="w-3 h-3 text-secondary-text" />
            ) : (
              <Play className="w-3 h-3 text-primary fill-current" />
            )}
          </button>

          {/* Explicit Portrait / Landscape Layout Switch */}
          <button
            type="button"
            onClick={handleToggleLayout}
            title={isLandscapeLayout ? 'Switch to Portrait view' : 'Switch to Landscape split view'}
            className="h-8 px-2.5 rounded-full bg-surface-academic text-on-surface-academic border border-outline inline-flex items-center gap-1.5 font-label text-[11px] font-bold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
          >
            {isLandscapeLayout ? (
              <>
                <Rows2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Portrait</span>
              </>
            ) : (
              <>
                <Columns2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Landscape</span>
              </>
            )}
          </button>

          {/* Rotate 90° */}
          <button
            type="button"
            onClick={handleRotatePage}
            aria-label="Rotate page"
            title="Rotate 90°"
            className="w-8 h-8 rounded-full bg-background border border-outline flex items-center justify-center text-on-surface hover:text-primary hover:border-primary/40 transition-colors shrink-0"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          {nextPaper && (
            <button
              type="button"
              onClick={onSelectNextPaper}
              aria-label="Next test"
              className="h-8 px-2.5 rounded-full bg-surface-lavender text-primary font-label text-[11px] font-bold inline-flex items-center gap-1 hover:opacity-90 whitespace-nowrap shrink-0"
            >
              <span className="hidden sm:inline">Next</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </header>

      {/* Orientation-Adaptive Workspace */}
      <div
        className={`flex-1 min-h-0 flex relative overflow-hidden ${
          isLandscapeLayout ? 'flex-row' : 'flex-col'
        }`}
      >
        {/* Paper Canvas Viewport */}
        <div
          ref={viewerRef}
          className={`flex-1 min-h-0 min-w-0 overflow-auto bg-background/85 p-2.5 sm:p-4 flex flex-col items-center ${
            selectMode ? 'cursor-crosshair select-none touch-none' : ''
          }`}
        >
          {selectMode && (
            <div className="sticky top-0 z-20 mb-2 px-3 py-1.5 rounded-full bg-primary text-on-primary font-label text-[12px] font-bold clay-btn flex items-center gap-2 whitespace-nowrap">
              <Crop className="w-3.5 h-3.5" />
              <span>Drag over a question</span>
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectionRect(null);
                }}
                aria-label="Cancel crop"
                className="rounded-full p-0.5 hover:bg-white/20"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {loadingFile ? (
            <div className="my-auto flex flex-col items-center gap-2 text-secondary-text">
              <Loader2 className="w-7 h-7 text-primary animate-spin" />
              <span className="font-label text-[12px]">Loading...</span>
            </div>
          ) : missingBlob ? (
            <div className="my-auto max-w-sm w-full bg-surface border border-outline rounded-2xl p-5 text-center flex flex-col items-center gap-3 clay-card">
              <FileUp className="w-8 h-8 text-primary" />
              <p className="font-title text-[15px] font-bold text-on-surface truncate max-w-full">
                {paper.title || paper.fileName}
              </p>
              <p className="font-body text-[12px] text-secondary-text leading-relaxed">
                {userId
                  ? 'Could not download this file from cloud storage yet. Tap Retry if it was uploaded from another device, or re-attach the file once to sync it.'
                  : 'Sign in with the same email you uploaded from, or re-attach the file below.'}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {userId && (
                  <button
                    type="button"
                    onClick={() => setReloadTick((t) => t + 1)}
                    className="px-4 py-2 rounded-full bg-surface-lavender text-primary font-label text-[12.5px] font-bold hover:opacity-90"
                  >
                    Retry cloud download
                  </button>
                )}
                <label className="px-5 py-2 rounded-full bg-primary text-on-primary font-label text-[12.5px] font-bold cursor-pointer clay-btn">
                  Re-attach file
                  <input
                    type="file"
                    accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={handleReattachFile}
                  />
                </label>
              </div>
            </div>
          ) : fileError ? (
            <div className="my-auto max-w-xs w-full bg-surface-peach text-on-surface-peach rounded-2xl p-4 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span className="font-body text-[13px]">{fileError}</span>
            </div>
          ) : (
            <div
              className="relative shadow-md rounded-xl bg-white border border-outline overflow-hidden shrink-0 my-auto transition-transform duration-150"
              style={{
                width: canvasCssSize.w > 0 ? canvasCssSize.w : undefined,
                height: canvasCssSize.h > 0 ? canvasCssSize.h : undefined,
              }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            >
              <canvas ref={canvasRef} className="block" />
              {renderingPage && (
                <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-surface/90 border border-outline flex items-center justify-center">
                  <Loader2 className="w-3.5 h-3.5 text-primary animate-spin" />
                </div>
              )}
              {selectionRect && (
                <div
                  className="absolute border-2 border-primary bg-primary/15 pointer-events-none rounded-md"
                  style={{
                    left: selectionRect.x,
                    top: selectionRect.y,
                    width: selectionRect.w,
                    height: selectionRect.h,
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Interactive Side Panel (Landscape) / Bottom Sheet (Portrait) */}
        {drawerTab && (
          <aside
            className={`shrink-0 bg-surface flex flex-col overflow-hidden z-30 shadow-lg ${
              isLandscapeLayout
                ? 'w-[310px] sm:w-[340px] lg:w-[390px] border-l border-outline h-full'
                : 'w-full max-h-[54vh] border-t border-outline rounded-t-3xl'
            }`}
          >
            {/* Drag Handle on Portrait */}
            {!isLandscapeLayout && (
              <div className="w-10 h-1 rounded-full bg-outline mx-auto mt-2 shrink-0" />
            )}

            {/* Clean Icon Segmented Switcher */}
            <div className="px-3 py-2 border-b border-outline flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-background">
                <button
                  type="button"
                  onClick={() => setDrawerTab('tutor')}
                  className={`h-8 px-3 rounded-lg font-label text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    drawerTab === 'tutor'
                      ? 'bg-surface-lavender text-primary'
                      : 'text-secondary-text hover:text-on-surface'
                  }`}
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>Hint</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('grade')}
                  className={`h-8 px-3 rounded-lg font-label text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    drawerTab === 'grade'
                      ? 'bg-surface-sage text-on-surface-sage'
                      : 'text-secondary-text hover:text-on-surface'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>Grade</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerTab('history')}
                  className={`h-8 px-3 rounded-lg font-label text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    drawerTab === 'history'
                      ? 'bg-surface-academic text-on-surface-academic'
                      : 'text-secondary-text hover:text-on-surface'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>{paper.attempts.length}</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setDrawerTab(null)}
                aria-label="Close panel"
                className="w-8 h-8 rounded-full flex items-center justify-center text-secondary-text hover:bg-background"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Panel Body */}
            <div className="flex-1 overflow-y-auto p-3.5 flex flex-col gap-3">
              {/* TAB 1: VISUAL HINT STEPPER */}
              {drawerTab === 'tutor' && (
                <>
                  {/* Crop Preview OR Interactive Visual Crop Card */}
                  {croppedQuestionUrl ? (
                    <div className="relative rounded-2xl bg-background border border-outline p-2">
                      <img
                        src={croppedQuestionUrl}
                        alt="Cropped question"
                        className="w-full max-h-32 object-contain rounded-xl bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCroppedQuestionUrl(null);
                          setCroppedQuestionBase64(null);
                          setTutorEntries([]);
                          setOpenHintMode(null);
                          setTutorError(null);
                        }}
                        aria-label="Clear crop"
                        className="absolute top-3 right-3 w-7 h-7 rounded-full bg-surface border border-outline flex items-center justify-center text-secondary-text hover:text-error"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectMode(true);
                        if (!isLandscapeLayout) setDrawerTab(null);
                      }}
                      className="w-full rounded-2xl bg-surface-lavender/50 hover:bg-surface-lavender/80 border border-dashed border-primary/40 p-4 flex items-center gap-3.5 text-left transition-colors"
                    >
                      {/* Clean mini crop illustration */}
                      <div className="w-14 h-14 rounded-xl bg-white border border-outline relative shrink-0 flex items-center justify-center">
                        <div className="w-9 h-1.5 rounded-full bg-outline/60 absolute top-2.5 left-2.5" />
                        <div className="w-6 h-1.5 rounded-full bg-outline/60 absolute top-5 left-2.5" />
                        <div className="w-10 h-5 rounded border-2 border-primary bg-primary/15 absolute bottom-2 left-2 flex items-center justify-center">
                          <Crop className="w-3 h-3 text-primary" />
                        </div>
                      </div>
                      <div className="min-w-0">
                        <span className="block font-title text-[14px] font-bold text-primary">
                          Crop a question
                        </span>
                        <span className="block font-body text-[12px] text-secondary-text">
                          Drag a box on the page
                        </span>
                      </div>
                    </button>
                  )}

                  {/* Compact Optional Question Input */}
                  <input
                    type="text"
                    value={questionText}
                    onChange={(e) => setQuestionText(e.target.value)}
                    placeholder="Or type question..."
                    className="w-full h-10 rounded-xl border border-outline bg-background px-3 font-body text-[12.5px] text-on-surface"
                  />

                  {/* Visual 3-Step Progressive Stepper */}
                  <div className="relative pt-1">
                    <div className="h-1 bg-outline/60 rounded-full overflow-hidden mb-2.5 mx-6">
                      <div
                        className="h-full bg-primary rounded-full transition-all duration-300"
                        style={{ width: `${(activeStepCount / 3) * 100}%` }}
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          {
                            mode: 'formula' as const,
                            label: 'Formula',
                            Icon: BookOpen,
                            done: hasFormula,
                            activeTone: 'bg-surface-academic border-primary/40 text-on-surface-academic',
                          },
                          {
                            mode: 'hint' as const,
                            label: 'Hint',
                            Icon: Lightbulb,
                            done: hasHint,
                            activeTone: 'bg-surface-peach border-warning/40 text-on-surface-peach',
                          },
                          {
                            mode: 'solution' as const,
                            label: 'Solution',
                            Icon: Sparkles,
                            done: hasSolution,
                            activeTone: 'bg-surface-sage border-success/40 text-on-surface-sage',
                          },
                        ] as const
                      ).map(({ mode, label, Icon, done, activeTone }) => {
                        const isOpen = openHintMode === mode;
                        const isLoading = tutorLoading === mode;
                        return (
                          <button
                            key={mode}
                            type="button"
                            disabled={Boolean(tutorLoading)}
                            onClick={() => handleAskTutor(mode)}
                            className={`min-h-[68px] rounded-2xl border p-2 flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.97] disabled:opacity-50 ${
                              isOpen
                                ? `${activeTone} ring-2 ring-primary/30`
                                : done
                                  ? activeTone
                                  : 'bg-background border-outline text-on-surface hover:bg-surface-lavender/40'
                            }`}
                          >
                            {isLoading ? (
                              <Loader2 className="w-5 h-5 text-primary animate-spin" />
                            ) : done ? (
                              <span className="w-6 h-6 rounded-full bg-surface flex items-center justify-center">
                                <Check className="w-3.5 h-3.5 text-success" />
                              </span>
                            ) : (
                              <Icon className="w-5 h-5 text-primary" />
                            )}
                            <span className="font-label text-[11px] font-bold whitespace-nowrap">
                              {label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {tutorError && (
                    <div className="rounded-xl bg-surface-peach text-on-surface-peach px-3 py-2 text-[12px] font-body flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{tutorError}</span>
                    </div>
                  )}

                  {/* Collapsible Hint Cards */}
                  {tutorEntries.length > 0 && (
                    <div className="flex flex-col gap-2">
                      {tutorEntries.map((entry) => {
                        const isOpen = openHintMode === entry.mode;
                        return (
                          <div
                            key={entry.mode}
                            className={`rounded-2xl border border-outline overflow-hidden ${
                              entry.mode === 'formula'
                                ? 'bg-surface-academic/50'
                                : entry.mode === 'hint'
                                  ? 'bg-surface-cream'
                                  : 'bg-surface-sage/45'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => setOpenHintMode(isOpen ? null : entry.mode)}
                              className="w-full px-3.5 py-2.5 flex items-center justify-between text-left"
                            >
                              <span className="font-label text-[12px] font-bold text-on-surface">
                                {entry.shortLabel}
                              </span>
                              {isOpen ? (
                                <ChevronUp className="w-4 h-4 text-secondary-text" />
                              ) : (
                                <ChevronDown className="w-4 h-4 text-secondary-text" />
                              )}
                            </button>
                            {isOpen && (
                              <div className="px-3.5 pb-3.5 flex flex-col gap-2.5">
                                <div className="font-body text-[12.5px] leading-relaxed text-on-surface whitespace-pre-wrap">
                                  {entry.text}
                                </div>
                                {entry.sources.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-outline/60">
                                    {entry.sources.map((src) => (
                                      <a
                                        key={src.url}
                                        href={src.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface border border-outline text-[11px] font-label font-bold text-primary hover:bg-surface-lavender max-w-full"
                                      >
                                        <ExternalLink className="w-3 h-3 shrink-0" />
                                        <span className="truncate max-w-[160px]">{src.title}</span>
                                      </a>
                                    ))}
                                  </div>
                                )}
                                {entry.searchNote && (
                                  <span className="font-body text-[11px] text-secondary-text">
                                    {entry.searchNote}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* TAB 2: VISUAL PHOTO GRADER */}
              {drawerTab === 'grade' && (
                <>
                  {/* Big Tactile Camera / Gallery Tiles */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="min-h-[82px] rounded-2xl bg-surface-lavender text-primary border border-outline flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:opacity-90 active:scale-[0.98] transition-transform">
                      <Camera className="w-6 h-6" />
                      <span className="font-label text-[12px] font-bold">Camera</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="hidden"
                        onChange={handleAddAnswerPhotos}
                      />
                    </label>
                    <label className="min-h-[82px] rounded-2xl bg-background text-on-surface border border-outline flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:bg-surface-cream active:scale-[0.98] transition-transform">
                      <ImagePlus className="w-6 h-6 text-primary" />
                      <span className="font-label text-[12px] font-bold">Photos</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        multiple
                        className="hidden"
                        onChange={handleAddAnswerPhotos}
                      />
                    </label>
                  </div>

                  {/* Photo Thumbnail Strip */}
                  {answerPhotos.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {answerPhotos.map((photo) => (
                        <div
                          key={photo.id}
                          className="relative rounded-xl overflow-hidden border border-outline bg-white w-16 h-20 shrink-0"
                        >
                          <img
                            src={photo.dataUrl}
                            alt={photo.name}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setAnswerPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                            }
                            aria-label="Remove"
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-surface text-error flex items-center justify-center border border-outline"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                      {answerPhotos.length < 5 && (
                        <label className="w-16 h-20 rounded-xl border border-dashed border-outline-strong bg-background flex items-center justify-center text-secondary-text cursor-pointer shrink-0 hover:bg-surface-lavender/30">
                          <Plus className="w-5 h-5" />
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            multiple
                            className="hidden"
                            onChange={handleAddAnswerPhotos}
                          />
                        </label>
                      )}
                    </div>
                  )}

                  {/* Compact Marks Row + Check Button */}
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={gradeMaxMarks}
                      onChange={(e) => setGradeMaxMarks(e.target.value)}
                      placeholder="Max marks"
                      aria-label="Maximum marks"
                      className="w-24 h-11 rounded-xl border border-outline bg-background px-3 font-mono text-[12px] tabular-nums"
                    />
                    <button
                      type="button"
                      disabled={grading || answerPhotos.length === 0}
                      onClick={handleGradeAnswers}
                      className="flex-1 h-11 rounded-full bg-primary text-on-primary font-label text-[13px] font-bold clay-btn disabled:opacity-45 inline-flex items-center justify-center gap-2"
                    >
                      {grading ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Checking...</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Check marks</span>
                        </>
                      )}
                    </button>
                  </div>

                  {croppedQuestionBase64 && (
                    <button
                      type="button"
                      onClick={() => setIncludeCropInGrade((v) => !v)}
                      className={`self-start h-7 px-2.5 rounded-lg border font-label text-[11px] font-bold inline-flex items-center gap-1.5 transition-colors ${
                        includeCropInGrade
                          ? 'bg-surface-lavender border-primary/40 text-primary'
                          : 'bg-background border-outline text-secondary-text'
                      }`}
                    >
                      <Check className={`w-3 h-3 ${includeCropInGrade ? 'opacity-100' : 'opacity-20'}`} />
                      <span>Match cropped Q</span>
                    </button>
                  )}

                  {gradeError && (
                    <div className="rounded-xl bg-surface-peach text-on-surface-peach px-3 py-2 text-[12px] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{gradeError}</span>
                    </div>
                  )}

                  {/* Visual Score Ring + Interactive Question Tiles */}
                  {latestGrade && (
                    <div className="rounded-2xl bg-surface-sage/40 border border-outline p-3.5 flex flex-col gap-3">
                      <div className="flex items-center gap-3.5">
                        <ScoreRing
                          percentage={latestGrade.percentage}
                          awarded={latestGrade.awardedMarks}
                          max={latestGrade.maxMarks}
                          size={88}
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block font-title text-[15px] font-bold text-on-surface">
                            {latestGrade.percentage >= 80
                              ? 'Strong work!'
                              : latestGrade.percentage >= 50
                                ? 'Good progress'
                                : 'Keep practicing'}
                          </span>
                          <p className="font-body text-[12px] text-secondary-text line-clamp-3 mt-0.5">
                            {latestGrade.summaryFeedback}
                          </p>
                        </div>
                      </div>

                      {/* Clickable Q-Tiles — tap any tile to inspect fix */}
                      {latestGrade.questionBreakdown.length > 0 && (
                        <>
                          <div className="flex flex-wrap gap-1.5">
                            {latestGrade.questionBreakdown.map((q, idx) => {
                              const isSel = idx === selectedQuestionIdx;
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() => setSelectedQuestionIdx(idx)}
                                  className={`h-9 px-3 rounded-xl border font-mono text-[11px] font-bold tabular-nums inline-flex items-center gap-1.5 transition-all ${
                                    q.status === 'correct'
                                      ? 'bg-surface-sage text-success border-success/30'
                                      : q.status === 'partial'
                                        ? 'bg-surface-peach text-warning border-warning/30'
                                        : 'bg-surface-peach text-error border-error/30'
                                  } ${isSel ? 'ring-2 ring-primary/40 scale-[1.03]' : ''}`}
                                >
                                  <span>{q.label}</span>
                                  <span>
                                    {q.awarded}/{q.max}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          {selectedGradeItem && (
                            <div className="rounded-xl bg-surface border border-outline p-3 flex flex-col gap-1.5">
                              <div className="flex items-center justify-between">
                                <span className="font-title text-[13px] font-bold text-on-surface">
                                  {selectedGradeItem.label}
                                </span>
                                <span className="font-mono text-[11px] font-bold text-secondary-text tabular-nums">
                                  {selectedGradeItem.awarded}/{selectedGradeItem.max}
                                </span>
                              </div>
                              <p className="font-body text-[12px] text-secondary-text">
                                {selectedGradeItem.feedback}
                              </p>
                              {selectedGradeItem.correction && selectedGradeItem.status !== 'correct' && (
                                <p className="font-body text-[12px] text-on-surface bg-background rounded-lg p-2 border border-outline">
                                  <strong className="text-primary">Fix:</strong>{' '}
                                  {selectedGradeItem.correction}
                                </p>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {nextPaper && (
                        <button
                          type="button"
                          onClick={onSelectNextPaper}
                          className="w-full h-11 rounded-full bg-primary text-on-primary font-label text-[12px] font-bold clay-btn inline-flex items-center justify-center gap-1.5"
                        >
                          <span>Next: {nextPaper.title}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}

              {/* TAB 3: VISUAL SCORE HISTORY */}
              {drawerTab === 'history' && (
                <div className="flex flex-col gap-3">
                  {paper.attempts.length === 0 ? (
                    <div className="rounded-2xl bg-background border border-outline p-6 text-center text-secondary-text font-body text-[12.5px]">
                      No attempts yet.
                    </div>
                  ) : (
                    <>
                      {/* Mini visual bar chart */}
                      <div className="rounded-2xl bg-background border border-outline p-3 flex items-end gap-2 h-28">
                        {[...paper.attempts]
                          .slice(0, 8)
                          .reverse()
                          .map((att) => {
                            const hPct = Math.max(12, Math.round((att.percentage / maxHistoryScore) * 100));
                            return (
                              <div key={att.id} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                                <span className="font-mono text-[10px] font-bold text-secondary-text tabular-nums">
                                  {att.percentage}%
                                </span>
                                <div
                                  className={`w-full max-w-[34px] rounded-t-lg transition-all duration-300 ${
                                    att.percentage >= 75
                                      ? 'bg-success/80'
                                      : att.percentage >= 45
                                        ? 'bg-warning/80'
                                        : 'bg-error/75'
                                  }`}
                                  style={{ height: `${hPct}%` }}
                                />
                                <span className="font-body text-[9px] text-secondary-text truncate max-w-full">
                                  {att.date}
                                </span>
                              </div>
                            );
                          })}
                      </div>

                      <div className="flex flex-col gap-2">
                        {paper.attempts.map((att) => (
                          <div
                            key={att.id}
                            className="rounded-xl bg-background border border-outline px-3.5 py-2.5 flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <span className="block font-title text-[13px] font-bold text-on-surface tabular-nums">
                                {att.awardedMarks} / {att.maxMarks}
                              </span>
                              <span className="block font-body text-[11px] text-secondary-text">
                                {att.date}
                                {att.timeSpentSeconds
                                  ? ` · ${Math.max(1, Math.round(att.timeSpentSeconds / 60))}m`
                                  : ''}
                              </span>
                            </div>
                            <span className="font-mono text-[13px] font-bold text-primary tabular-nums">
                              {att.percentage}%
                            </span>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Thumb-Friendly Bottom Control Bar */}
      <footer className="h-14 shrink-0 px-2 sm:px-4 bg-surface border-t border-outline flex items-center justify-between gap-1.5 overflow-x-auto">
        {/* Page Stepper */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            disabled={pageNumber <= 1}
            onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="w-10 h-10 rounded-xl bg-background border border-outline flex items-center justify-center text-on-surface disabled:opacity-35"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-mono text-[12px] font-bold text-on-surface tabular-nums px-1.5 whitespace-nowrap">
            {pageNumber}/{numPages}
          </span>
          <button
            type="button"
            disabled={pageNumber >= numPages}
            onClick={() => setPageNumber((p) => Math.min(numPages, p + 1))}
            aria-label="Next page"
            className="w-10 h-10 rounded-xl bg-background border border-outline flex items-center justify-center text-on-surface disabled:opacity-35"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Zoom + Fit Toggle */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleZoomOut}
            aria-label="Zoom out"
            className="w-9 h-9 rounded-xl bg-background border border-outline flex items-center justify-center text-on-surface"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleFit}
            title={fitMode === 'page' ? 'Fit width' : 'Fit whole page'}
            className="h-9 px-2.5 rounded-xl bg-background border border-outline font-mono text-[11px] font-bold text-primary inline-flex items-center gap-1 whitespace-nowrap"
          >
            {fitMode === 'page' ? (
              <Maximize2 className="w-3.5 h-3.5" />
            ) : (
              <Minimize2 className="w-3.5 h-3.5" />
            )}
            <span>{Math.round(zoom * 100)}%</span>
          </button>
          <button
            type="button"
            onClick={handleZoomIn}
            aria-label="Zoom in"
            className="w-9 h-9 rounded-xl bg-background border border-outline flex items-center justify-center text-on-surface"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* 3 Visual Action Triggers: Crop · Hint · Grade */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={loadingFile || missingBlob}
            onClick={() => setSelectMode((v) => !v)}
            className={`h-10 px-3 rounded-xl border font-label text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 transition-colors ${
              selectMode
                ? 'bg-primary text-on-primary border-primary clay-btn'
                : 'bg-surface-lavender text-primary border-outline'
            }`}
          >
            <Crop className="w-4 h-4" />
            <span>Crop</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab(drawerTab === 'tutor' ? null : 'tutor')}
            className={`h-10 px-3 rounded-xl border font-label text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              drawerTab === 'tutor'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-background text-on-surface border-outline'
            }`}
          >
            <Lightbulb className="w-4 h-4 text-warning" />
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={() => setDrawerTab(drawerTab === 'grade' ? null : 'grade')}
            className={`h-10 px-3 rounded-xl border font-label text-[12px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              drawerTab === 'grade'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-sage text-on-surface-sage border-outline'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Grade</span>
          </button>
        </div>
      </footer>
    </div>,
    document.body
  );
}
