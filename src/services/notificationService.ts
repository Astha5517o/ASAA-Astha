import { TimelineBlock } from '../types';
import { getISTDateString, getISTDayOfWeek } from './taskParser';

const ALERT_PREF_KEY = 'asaa_alerts_enabled_v1';
const SENT_ALERTS_KEY = 'asaa_sent_block_alerts_v1';

export type AlertSoundKind = 'timer-done' | 'break-done' | 'schedule-alert';

export function areAlertsEnabled(): boolean {
  try {
    const val = window.localStorage.getItem(ALERT_PREF_KEY);
    return val === null ? true : val === 'true';
  } catch {
    return true;
  }
}

export function setAlertsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(ALERT_PREF_KEY, String(enabled));
  } catch {
    // ignore storage quota errors
  }
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<
  NotificationPermission | 'unsupported'
> {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  try {
    if (Notification.permission === 'granted') return 'granted';
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

let sharedAlertCtx: AudioContext | null = null;

export function unlockAlertAudio(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAlertCtx) sharedAlertCtx = new AudioCtx();
    if (sharedAlertCtx.state === 'suspended') {
      sharedAlertCtx.resume().catch(() => {});
    }
  } catch {
    // ignore
  }
}

export function playAlertChime(kind: AlertSoundKind = 'timer-done'): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAlertCtx) sharedAlertCtx = new AudioCtx();
    const ctx = sharedAlertCtx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes =
      kind === 'timer-done'
        ? [523.25, 659.25, 783.99] // C5-E5-G5 gentle rising chime
        : kind === 'break-done'
          ? [587.33, 493.88, 659.25] // D5-B4-E5 soft wake
          : [440, 554.37]; // A4-C#5 subtle nudge

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.16, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.58);
    });
  } catch {
    // Web Audio unavailable
  }

  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(kind === 'schedule-alert' ? [120, 60, 120] : [200, 100, 200, 100, 260]);
    }
  } catch {
    // ignore
  }
}

export async function sendAppNotification(
  title: string,
  body: string,
  soundKind: AlertSoundKind = 'timer-done'
): Promise<void> {
  if (!areAlertsEnabled()) return;
  playAlertChime(soundKind);

  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const options: NotificationOptions = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: `asaa-${soundKind}`,
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, options);
        return;
      }
    }
    new Notification(title, options);
  } catch {
    // Fall back silently when browser blocks background notification API
  }
}

function getSentAlertsSet(todayYMD: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(SENT_ALERTS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as { date?: string; keys?: string[] };
    if (parsed.date !== todayYMD || !Array.isArray(parsed.keys)) return new Set();
    return new Set(parsed.keys);
  } catch {
    return new Set();
  }
}

function saveSentAlertsSet(todayYMD: string, keys: Set<string>): void {
  try {
    window.localStorage.setItem(
      SENT_ALERTS_KEY,
      JSON.stringify({ date: todayYMD, keys: Array.from(keys).slice(-120) })
    );
  } catch {
    // ignore
  }
}

/**
 * Checks today's IST timeline blocks and triggers at-most-once gentle alerts
 * 5 minutes before start and right at start time.
 */
export function checkDueScheduleAlerts(
  timeline: TimelineBlock[],
  onInAppToast: (message: string) => void
): void {
  if (!areAlertsEnabled()) return;
  const now = new Date();
  const istTimeStr = now.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const [nowH, nowM] = istTimeStr.split(':').map(Number);
  if (Number.isNaN(nowH) || Number.isNaN(nowM)) return;
  const nowMin = nowH * 60 + nowM;
  const todayYMD = getISTDateString(now);
  const todayDow = getISTDayOfWeek(todayYMD);
  const sent = getSentAlertsSet(todayYMD);
  let changed = false;

  for (const block of timeline) {
    if (block.dayOfWeek !== todayDow || block.done || block.movedToTomorrow) continue;
    if (block.category === 'morning' && block.title.toLowerCase().startsWith('school (')) continue;
    const [bh, bm] = block.time.split(':').map(Number);
    if (Number.isNaN(bh) || Number.isNaN(bm)) continue;
    const startMin = bh * 60 + bm;
    const diff = startMin - nowMin;

    // 5-minute heads-up alert
    if (diff === 5) {
      const key = `${block.id}-5m`;
      if (!sent.has(key)) {
        sent.add(key);
        changed = true;
        const msg = `Starts in 5 min: ${block.title} (${block.durationMinutes}m)`;
        onInAppToast(msg);
        sendAppNotification('ASAA · Upcoming session', msg, 'schedule-alert');
      }
    }

    // Start-time alert
    if (diff === 0) {
      const key = `${block.id}-now`;
      if (!sent.has(key)) {
        sent.add(key);
        changed = true;
        const msg = `Time for: ${block.title} (${block.durationMinutes}m)`;
        onInAppToast(msg);
        sendAppNotification('ASAA · Session starting now', msg, 'schedule-alert');
      }
    }
  }

  if (changed) {
    saveSentAlertsSet(todayYMD, sent);
  }
}
