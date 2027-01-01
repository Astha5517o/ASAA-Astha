import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Clock,
  Search,
  ExternalLink,
  RefreshCw,
  LogOut,
  Plus,
  CheckCircle2,
  Circle,
  Trash2,
  Loader2,
  ShieldCheck,
  MessageCircle,
} from 'lucide-react';
import {
  InstagramConversation,
  InstagramMessage,
  InstagramStatus,
  SocialInboxState,
} from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';
import { BottomSheet } from '../components/BottomSheet';
import { SelectDropdown } from '../components/SelectDropdown';
import { SocialChatView } from './SocialChatView';

interface SocialInboxScreenProps {
  socialInbox: SocialInboxState;
  onUpdateSocialInbox: (next: SocialInboxState) => void;
  onClose: () => void;
}

const PREVIEW_CONVERSATIONS: InstagramConversation[] = [
  {
    id: 'preview-rohan',
    recipientId: 'preview-rohan',
    username: 'rohan.robotics',
    profilePictureUrl: '/src/assets/images/dm_rohan.png',
    unreadCount: 1,
    updatedAt: new Date(new Date().setHours(19, 12, 0, 0)).toISOString(),
    latestPreview: 'Sent the Onshape wheel mount STL',
    messages: [
      {
        id: 'pm-r1',
        text: 'Hey Astha! Did the rover chassis print finish?',
        fromMe: false,
        createdAt: new Date(new Date().setHours(19, 8, 0, 0)).toISOString(),
      },
      {
        id: 'pm-r2',
        text: 'Yes! Checking tolerances after my Physics block.',
        fromMe: true,
        createdAt: new Date(new Date().setHours(19, 10, 0, 0)).toISOString(),
        deliveryStatus: 'seen',
      },
      {
        id: 'pm-r3',
        text: 'Sent the Onshape wheel mount STL',
        fromMe: false,
        createdAt: new Date(new Date().setHours(19, 12, 0, 0)).toISOString(),
        mediaUrl: '/src/assets/images/project_robotics_1798343660585.jpg',
        mediaType: 'image',
        mediaName: 'Rover wheel mount preview',
        deliveryStatus: 'unread',
      },
    ],
  },
  {
    id: 'preview-meera',
    recipientId: 'preview-meera',
    username: 'meera.quantara',
    profilePictureUrl:
      'https://lh3.googleusercontent.com/aida/ALJJyrDzwtQkfKGLgEY2lDjod8taOhrozpshEfcj2Gmbo06019It5eoXmbsm0UQMZJOMNCWRxUv3NEo57EAjswo_bh8VwoDHYsahKKHEIiXp_86LD75-M9kqwHyWjc1446iqAmA0ohd54_vt2bZUePBurjXeW_z2owNhenLjEgREWqMODKVJjfnBXkGC11M0r0riWPmCtmelddW5Bmul0Qrag9W216x_XKKlUTpbmSGcGbWL_lrQN4SJLA',
    unreadCount: 1,
    updatedAt: new Date(new Date().setHours(17, 40, 0, 0)).toISOString(),
    latestPreview: 'Can you review section 2 tonight?',
    messages: [
      {
        id: 'pm-m1',
        text: 'Shared our QUANTARA draft notes.',
        fromMe: false,
        createdAt: new Date(new Date().setHours(17, 36, 0, 0)).toISOString(),
      },
      {
        id: 'pm-m2',
        text: 'Can you review section 2 tonight?',
        fromMe: false,
        createdAt: new Date(new Date().setHours(17, 40, 0, 0)).toISOString(),
        deliveryStatus: 'unread',
      },
    ],
  },
  {
    id: 'preview-hackclub',
    recipientId: 'preview-hackclub',
    username: 'dev.hackclub',
    profilePictureUrl: '/src/assets/images/dm_hackclub.png',
    unreadCount: 0,
    updatedAt: new Date(new Date().setHours(13, 5, 0, 0)).toISOString(),
    latestPreview: 'Hardware grant form approved!',
    messages: [
      {
        id: 'pm-h1',
        text: 'Hardware grant form approved!',
        fromMe: false,
        createdAt: new Date(new Date().setHours(13, 5, 0, 0)).toISOString(),
      },
    ],
  },
];

function isTrustedOAuthOrigin(origin: string): boolean {
  return origin === window.location.origin;
}

function formatListTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const now = new Date();
  const isToday = date.toDateString() === now.toDateString();
  if (isToday) {
    return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function parseWindowMinutes(label: string): number | null {
  const match = label.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  const mer = match[3].toUpperCase();
  if (h < 1 || h > 12 || m < 0 || m > 59) return null;
  if (mer === 'PM' && h !== 12) h += 12;
  if (mer === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

export function SocialInboxScreen({
  socialInbox,
  onUpdateSocialInbox,
  onClose,
}: SocialInboxScreenProps) {
  const [status, setStatus] = useState<InstagramStatus>({
    configured: false,
    connected: false,
    eligible: false,
    reason: null,
    profile: null,
  });
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [metaSheetOpen, setMetaSheetOpen] = useState(false);

  const [liveConversations, setLiveConversations] = useState<InstagramConversation[]>([]);
  const [previewConversations, setPreviewConversations] =
    useState<InstagramConversation[]>(PREVIEW_CONVERSATIONS);
  const [loadingConvs, setLoadingConvs] = useState(false);
  const [convsError, setConvsError] = useState<string | null>(null);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'unread'>('all');

  // Schedule modal state
  const [windowsOpen, setWindowsOpen] = useState(false);
  const [draftWin1, setDraftWin1] = useState(socialInbox.window1);
  const [draftWin2, setDraftWin2] = useState(socialInbox.window2);
  const [draftRemindersOn, setDraftRemindersOn] = useState(socialInbox.replyRemindersEnabled);

  // Manual reply reminder form (inside collapsible / below list)
  const [remindersExpanded, setRemindersExpanded] = useState(false);
  const [remUser, setRemUser] = useState('');
  const [remNote, setRemNote] = useState('');
  const [remWindow, setRemWindow] = useState(socialInbox.window1);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const isLiveConnected = status.connected && status.eligible;
  const activeList = isLiveConnected ? liveConversations : previewConversations;

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchConversations = useCallback(async () => {
    setLoadingConvs(true);
    setConvsError(null);
    try {
      const resp = await fetch('/api/instagram/conversations', {
        credentials: 'include',
      });
      const data = (await resp.json()) as {
        conversations?: InstagramConversation[];
        error?: string;
        eligible?: boolean;
      };
      if (!resp.ok) {
        if (data.eligible === false) {
          setStatus((prev) => ({
            ...prev,
            eligible: false,
            reason: data.error || prev.reason,
          }));
        }
        setLiveConversations([]);
        setConvsError(data.error || 'Could not load conversations.');
      } else {
        setLiveConversations(Array.isArray(data.conversations) ? data.conversations : []);
      }
    } catch {
      setConvsError('Network error while checking messages.');
    } finally {
      setLoadingConvs(false);
    }
  }, []);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const resp = await fetch('/api/instagram/status', { credentials: 'include' });
      if (!resp.ok) throw new Error('Status check failed');
      const data = (await resp.json()) as InstagramStatus;
      setStatus(data);
      if (data.connected && data.eligible) {
        await fetchConversations();
      } else {
        setLiveConversations([]);
      }
    } catch {
      setStatus({
        configured: false,
        connected: false,
        eligible: false,
        reason: 'Could not reach ASAA server to verify Meta connection status.',
        profile: null,
      });
    } finally {
      setLoadingStatus(false);
    }
  }, [fetchConversations]);

  useEffect(() => {
    fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;

      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(null);
        setMetaSheetOpen(false);
        fetchStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setAuthError(event.data.error || 'Instagram connection cancelled.');
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [fetchStatus, stopPolling]);

  const handleConnect = async () => {
    setAuthError(null);
    setConnecting(true);
    try {
      const resp = await fetch('/api/instagram/auth/url', { credentials: 'include' });
      const data = (await resp.json()) as { url?: string; error?: string };
      if (!resp.ok || !data.url) {
        setConnecting(false);
        setAuthError(data.error || 'Meta OAuth credentials are not configured yet.');
        return;
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=600,height=700');
      if (!popup) {
        setConnecting(false);
        setAuthError('Please allow popups for this site to connect with Meta.');
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        await fetchStatus();
      }, 500);
    } catch {
      setConnecting(false);
      setAuthError('Could not start Meta OAuth flow.');
    }
  };

  const handleDisconnect = async () => {
    try {
      await fetch('/api/instagram/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch {
      // Clear UI state regardless
    }
    setLiveConversations([]);
    setActiveConvId(null);
    setMetaSheetOpen(false);
    await fetchStatus();
  };

  const handleSendMessage = async (
    conversationId: string,
    recipientId: string,
    payload: { text?: string; mediaUrl?: string; mediaType?: 'image' | 'video' }
  ): Promise<{ ok: boolean; message?: InstagramMessage; error?: string }> => {
    if (!isLiveConnected) {
      // Honest local preview reply — never claims to send to Instagram
      const previewMsg: InstagramMessage = {
        id: `preview-sent-${Date.now()}`,
        text: payload.text || '',
        fromMe: true,
        createdAt: new Date().toISOString(),
        mediaUrl: payload.mediaUrl,
        mediaType: payload.mediaType,
        deliveryStatus: 'sent',
      };
      setPreviewConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                unreadCount: 0,
                updatedAt: previewMsg.createdAt,
                latestPreview:
                  previewMsg.text ||
                  (previewMsg.mediaType === 'image' ? 'Sent an image' : 'Sent media'),
                messages: [...c.messages, previewMsg],
              }
            : c
        )
      );
      return { ok: true, message: previewMsg };
    }

    try {
      const resp = await fetch('/api/instagram/messages', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientId, ...payload }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        messageId?: string;
        createdAt?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || 'Failed to send reply.' };
      }

      const newMsg: InstagramMessage = {
        id: data.messageId || `sent-${Date.now()}`,
        text: payload.text || '',
        fromMe: true,
        createdAt: data.createdAt || new Date().toISOString(),
        mediaUrl: payload.mediaUrl,
        mediaType: payload.mediaType,
        deliveryStatus: 'sent',
      };

      setLiveConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId
            ? {
                ...c,
                unreadCount: 0,
                updatedAt: newMsg.createdAt,
                latestPreview:
                  newMsg.text || (newMsg.mediaType === 'image' ? 'Sent an image' : 'Sent media'),
                messages: [...c.messages, newMsg],
              }
            : c
        )
      );
      return { ok: true, message: newMsg };
    } catch {
      return { ok: false, error: 'Network error while sending reply.' };
    }
  };

  const windowStatus = useMemo(() => {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const w1 = parseWindowMinutes(socialInbox.window1);
    const w2 = parseWindowMinutes(socialInbox.window2);

    const inWindow =
      (w1 !== null && Math.abs(nowMins - w1) <= 20) ||
      (w2 !== null && Math.abs(nowMins - w2) <= 20);

    let nextLabel = socialInbox.window1;
    if (w1 !== null && w2 !== null) {
      const sorted = [
        { label: socialInbox.window1, mins: w1 },
        { label: socialInbox.window2, mins: w2 },
      ].sort((a, b) => a.mins - b.mins);
      const upcoming = sorted.find((w) => w.mins >= nowMins - 20);
      nextLabel = upcoming ? upcoming.label : sorted[0].label;
    }

    return { inWindow, nextLabel };
  }, [socialInbox.window1, socialInbox.window2]);

  const toggleConversationReminder = (username: string, note: string) => {
    const clean = username.replace(/^@/, '').trim();
    const exists = socialInbox.reminders.find(
      (r) => !r.done && r.username.toLowerCase() === clean.toLowerCase()
    );
    if (exists) {
      onUpdateSocialInbox({
        ...socialInbox,
        reminders: socialInbox.reminders.filter((r) => r.id !== exists.id),
      });
    } else {
      onUpdateSocialInbox({
        ...socialInbox,
        reminders: [
          {
            id: `rem-${Date.now()}`,
            username: clean,
            note,
            windowLabel: windowStatus.nextLabel,
            done: false,
            createdAt: new Date().toISOString(),
          },
          ...socialInbox.reminders,
        ],
      });
    }
  };

  const handleAddManualReminder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = remUser.replace(/^@/, '').trim();
    if (!cleanUser) return;
    onUpdateSocialInbox({
      ...socialInbox,
      reminders: [
        {
          id: `rem-${Date.now()}`,
          username: cleanUser,
          note: remNote.trim() || 'Reply during checking window',
          windowLabel: remWindow,
          done: false,
          createdAt: new Date().toISOString(),
        },
        ...socialInbox.reminders,
      ],
    });
    setRemUser('');
    setRemNote('');
  };

  const handleSaveWindows = () => {
    const w1 = draftWin1.trim() || '1:00 PM';
    const w2 = draftWin2.trim() || '7:00 PM';
    onUpdateSocialInbox({
      ...socialInbox,
      window1: w1,
      window2: w2,
      replyRemindersEnabled: draftRemindersOn,
    });
    setRemWindow(w1);
    setWindowsOpen(false);
  };

  const totalUnread = activeList.reduce((sum, c) => sum + (c.unreadCount > 0 ? 1 : 0), 0);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeList.filter((conv) => {
      const matchFilter = filter === 'all' || conv.unreadCount > 0;
      const matchSearch =
        !q ||
        conv.username.toLowerCase().includes(q) ||
        conv.latestPreview.toLowerCase().includes(q);
      return matchFilter && matchSearch;
    });
  }, [activeList, filter, searchQuery]);

  const activeConversation = activeList.find((c) => c.id === activeConvId) ?? null;

  if (activeConversation) {
    const hasReminder = socialInbox.reminders.some(
      (r) =>
        !r.done && r.username.toLowerCase() === activeConversation.username.toLowerCase()
    );
    return (
      <SocialChatView
        conversation={activeConversation}
        nextWindowLabel={windowStatus.nextLabel}
        hasReminder={hasReminder}
        isPreview={!isLiveConnected}
        onBack={() => setActiveConvId(null)}
        onCloseInbox={onClose}
        onToggleReminder={toggleConversationReminder}
        onSendMessage={handleSendMessage}
      />
    );
  }

  const callbackUrl = `${window.location.origin}/auth/callback`;
  const pendingReminders = socialInbox.reminders.filter((r) => !r.done);

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col">
      <div className="w-full max-w-md md:max-w-lg mx-auto flex-1 flex flex-col pb-12">
        {/* Quiet Utility Header (Exact Match to Screenshot) */}
        <header className="px-page-margin pt-gutter-xl pb-gutter-md flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <h1 className="font-headline text-[24px] leading-[30px] tracking-[-0.2px] font-bold text-on-surface truncate">
              Social Inbox
            </h1>
            <span className="px-gutter-md py-gutter-xs rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold tabular-nums shrink-0">
              {totalUnread} unread
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[38px] rounded-full bg-surface text-on-surface border border-outline shadow-sm hover:bg-surface-peach transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span className="font-label text-[12px] font-bold">Close</span>
          </button>
        </header>

        <main className="px-page-margin flex flex-col gap-gutter-md">
          {/* Compact Connection Status Card (Exact Screenshot Proportions — Always Honest!) */}
          <section
            aria-label="Instagram connection status"
            className="bg-surface-cream rounded-2xl p-gutter-md border border-outline clay-card flex flex-col gap-gutter-sm"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    loadingStatus
                      ? 'bg-outline-strong'
                      : isLiveConnected
                        ? 'bg-success'
                        : 'bg-warning'
                  }`}
                />
                <span className="font-title text-[16px] leading-[22px] font-bold text-on-surface truncate">
                  {loadingStatus
                    ? 'Checking Meta API...'
                    : status.connected && status.profile
                      ? status.eligible
                        ? `@${status.profile.username} · Connected`
                        : `@${status.profile.username} · Not eligible`
                      : 'Not connected · Preview'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setMetaSheetOpen(true)}
                className="px-gutter-sm py-gutter-xs rounded-full bg-surface text-secondary-text border border-outline font-label text-[12px] font-bold shrink-0 hover:bg-surface-lavender hover:text-primary transition-colors"
              >
                Meta API
              </button>
            </div>

            <p className="font-body text-[12px] text-secondary-text inline-flex items-center gap-1.5">
              {isLiveConnected ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                  <span>Official Meta OAuth · DMs only · No password stored</span>
                </>
              ) : (
                <span>
                  Official Meta OAuth · DMs only · Tap Meta API to connect
                </span>
              )}
            </p>
          </section>

          {/* Scheduled Check-In Windows Card (Exact Screenshot Match) */}
          <section
            aria-label="Inbox schedule"
            className="bg-surface rounded-2xl p-gutter-md border border-outline clay-card flex items-center justify-between gap-gutter-sm"
          >
            <div className="flex items-center gap-gutter-sm min-w-0">
              <span className="w-9 h-9 rounded-full bg-surface-lavender text-primary flex items-center justify-center shrink-0">
                <Clock className="w-4 h-4" aria-hidden="true" />
              </span>
              <div className="flex flex-col min-w-0">
                <span className="font-label text-[12px] font-bold text-on-surface tabular-nums truncate">
                  Windows: {socialInbox.window1} · {socialInbox.window2}
                </span>
                <span className="font-body text-[12px] text-secondary-text">
                  {socialInbox.replyRemindersEnabled ? 'Reply reminders on' : 'Reply reminders off'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                setDraftWin1(socialInbox.window1);
                setDraftWin2(socialInbox.window2);
                setDraftRemindersOn(socialInbox.replyRemindersEnabled);
                setWindowsOpen(true);
              }}
              className="px-gutter-md py-gutter-xs rounded-full bg-surface-lavender text-primary font-label text-[12px] font-bold shrink-0"
            >
              Edit
            </button>
          </section>

          {/* Search & Filter (Exact Screenshot Match) */}
          <section aria-label="Search and filter messages" className="flex flex-col gap-gutter-sm">
            <div className="relative">
              <Search
                className="w-4 h-4 text-secondary-text absolute left-gutter-md top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search messages"
                aria-label="Search messages"
                className="w-full min-h-[46px] pl-10 pr-gutter-md py-gutter-sm rounded-full bg-surface border border-outline font-body text-[14px] text-on-surface placeholder:text-secondary-text focus:border-primary focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setFilter('all')}
                  className={`px-gutter-lg py-gutter-xs rounded-full font-label text-[12px] font-bold transition-colors ${
                    filter === 'all'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface text-secondary-text border border-outline'
                  }`}
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setFilter('unread')}
                  className={`px-gutter-lg py-gutter-xs rounded-full font-label text-[12px] font-bold transition-colors ${
                    filter === 'unread'
                      ? 'bg-primary text-on-primary'
                      : 'bg-surface text-secondary-text border border-outline'
                  }`}
                >
                  Unread
                </button>
              </div>

              {isLiveConnected ? (
                <button
                  type="button"
                  onClick={fetchConversations}
                  aria-label="Refresh messages"
                  className="inline-flex items-center gap-1 font-body text-[11px] text-secondary-text hover:text-primary"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingConvs ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Refresh</span>
                </button>
              ) : (
                <span className="font-body text-[11px] text-secondary-text">
                  Sample preview
                </span>
              )}
            </div>
          </section>

          {/* DM Conversation Cards (Exact Screenshot Match!) */}
          <section aria-label="Conversations" className="flex flex-col gap-gutter-sm">
            {convsError && isLiveConnected && (
              <div className="bg-surface-peach text-on-surface-peach rounded-2xl p-gutter-md font-body text-[13px]">
                {convsError}
              </div>
            )}

            {loadingConvs && isLiveConnected ? (
              <div className="bg-surface rounded-2xl p-gutter-xl border border-outline flex items-center justify-center gap-2 text-secondary-text font-body text-[14px]">
                <Loader2 className="w-4 h-4 animate-spin text-primary" aria-hidden="true" />
                <span>Loading DMs...</span>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="bg-surface-cream rounded-2xl p-gutter-xl border border-outline text-center flex flex-col items-center gap-gutter-xs">
                <MessageCircle className="w-5 h-5 text-primary" aria-hidden="true" />
                <p className="font-body text-[14px] text-secondary-text">
                  {filter === 'unread' ? 'No unread messages.' : 'No matching conversations.'}
                </p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isUnread = conv.unreadCount > 0;
                const reminded = socialInbox.reminders.some(
                  (r) => !r.done && r.username.toLowerCase() === conv.username.toLowerCase()
                );

                return (
                  <div
                    key={conv.id}
                    className={`rounded-2xl p-gutter-md border flex items-center gap-gutter-md transition-colors ${
                      isUnread
                        ? 'bg-surface border-outline-strong clay-card hover:bg-surface-cream'
                        : 'bg-surface-cream border-outline hover:bg-surface'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveConvId(conv.id)}
                      className="flex-1 min-w-0 flex items-center gap-gutter-md text-left"
                    >
                      <div className="w-12 h-12 rounded-full overflow-hidden border border-outline shrink-0">
                        <ImageWithFallback
                          src={conv.profilePictureUrl || ''}
                          alt={conv.username}
                          className="w-full h-full object-cover"
                          fallbackLabel={conv.username.slice(0, 1).toUpperCase()}
                          fallbackTone={isUnread ? 'lavender' : 'peach'}
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <span className="font-title text-[16px] leading-[22px] font-bold text-on-surface truncate">
                            @{conv.username}
                          </span>
                          <span
                            className={`font-body text-[12px] tabular-nums shrink-0 ${
                              isUnread ? 'text-primary' : 'text-secondary-text'
                            }`}
                          >
                            {formatListTime(conv.updatedAt)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-gutter-sm">
                          <span
                            className={`font-body text-[14px] truncate ${
                              isUnread ? 'text-on-surface' : 'text-secondary-text'
                            }`}
                          >
                            {conv.latestPreview}
                          </span>
                          {isUnread ? (
                            <span
                              className="w-2.5 h-2.5 rounded-full bg-primary shrink-0"
                              aria-label="Unread"
                            />
                          ) : (
                            <span
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleConversationReminder(
                                  conv.username,
                                  conv.latestPreview.slice(0, 80)
                                );
                              }}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  toggleConversationReminder(
                                    conv.username,
                                    conv.latestPreview.slice(0, 80)
                                  );
                                }
                              }}
                              className={`px-gutter-sm py-gutter-xs rounded-full font-label text-[12px] font-bold shrink-0 ${
                                reminded
                                  ? 'bg-primary text-on-primary'
                                  : 'bg-surface-peach text-on-surface-peach'
                              }`}
                            >
                              {reminded ? 'Saved' : 'Remind'}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  </div>
                );
              })
            )}
          </section>

          {/* Compact Reply Reminders Drawer Toggle (keeps inbox minimal like screenshot) */}
          <section className="pt-gutter-xs">
            <button
              type="button"
              onClick={() => setRemindersExpanded((v) => !v)}
              className="w-full py-gutter-sm px-gutter-md rounded-2xl bg-surface-cream/70 border border-outline flex items-center justify-between font-label text-[12px] font-bold text-secondary-text hover:text-on-surface transition-colors"
            >
              <span>
                Reply reminders {pendingReminders.length > 0 ? `(${pendingReminders.length})` : ''}
              </span>
              <span>{remindersExpanded ? 'Hide' : 'Manage'}</span>
            </button>

            {remindersExpanded && (
              <div className="mt-gutter-sm flex flex-col gap-gutter-sm fade-enter">
                {socialInbox.reminders.map((rem) => (
                  <div
                    key={rem.id}
                    className={`rounded-2xl p-gutter-md border flex items-center gap-gutter-sm ${
                      rem.done ? 'bg-surface-sage/60 border-outline' : 'bg-surface border-outline'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSocialInbox({
                          ...socialInbox,
                          reminders: socialInbox.reminders.map((r) =>
                            r.id === rem.id ? { ...r, done: !r.done } : r
                          ),
                        })
                      }
                      aria-label={rem.done ? 'Mark pending' : 'Mark replied'}
                      className="shrink-0"
                    >
                      {rem.done ? (
                        <CheckCircle2 className="w-5 h-5 text-success" aria-hidden="true" />
                      ) : (
                        <Circle className="w-5 h-5 text-secondary-text" aria-hidden="true" />
                      )}
                    </button>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`font-title text-[14px] font-bold truncate ${
                          rem.done ? 'line-through text-secondary-text' : 'text-on-surface'
                        }`}
                      >
                        @{rem.username}
                      </p>
                      <p className="font-body text-[12px] text-secondary-text truncate">
                        {rem.note}
                      </p>
                    </div>
                    <span className="px-gutter-sm py-0.5 rounded-full bg-surface-peach text-on-surface-peach font-label text-[11px] font-bold tabular-nums shrink-0">
                      {rem.windowLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSocialInbox({
                          ...socialInbox,
                          reminders: socialInbox.reminders.filter((r) => r.id !== rem.id),
                        })
                      }
                      aria-label="Delete reminder"
                      className="text-secondary-text hover:text-error shrink-0"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}

                <form
                  onSubmit={handleAddManualReminder}
                  className="bg-surface-cream rounded-2xl p-gutter-md border border-outline flex flex-col gap-gutter-xs"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                    <input
                      type="text"
                      value={remUser}
                      onChange={(e) => setRemUser(e.target.value)}
                      placeholder="@username"
                      className="rounded-xl border border-outline bg-surface px-gutter-md py-gutter-xs font-body text-[13px] min-h-[40px]"
                    />
                    <SelectDropdown
                      ariaLabel="Checking window"
                      value={remWindow}
                      onChange={(v) => setRemWindow(v)}
                      options={[
                        { value: socialInbox.window1, label: `${socialInbox.window1} window` },
                        { value: socialInbox.window2, label: `${socialInbox.window2} window` },
                      ]}
                      className="bg-surface min-h-[40px]"
                    />
                  </div>
                  <div className="flex items-center gap-gutter-xs">
                    <input
                      type="text"
                      value={remNote}
                      onChange={(e) => setRemNote(e.target.value)}
                      placeholder="Short note (optional)"
                      className="flex-1 rounded-xl border border-outline bg-surface px-gutter-md py-gutter-xs font-body text-[13px] min-h-[40px]"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-gutter-md rounded-full bg-primary text-on-primary font-label text-[12px] font-bold inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Add</span>
                    </button>
                  </div>
                </form>
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Bottom Sheet: Official Meta API Connection & Eligibility Details */}
      <BottomSheet
        open={metaSheetOpen}
        onClose={() => setMetaSheetOpen(false)}
        title="Meta Messaging API"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          {isLiveConnected && status.profile ? (
            <div className="bg-surface-sage text-on-surface-sage rounded-2xl p-gutter-md flex flex-col gap-gutter-xs">
              <p className="font-title text-[15px] font-bold">
                Connected as @{status.profile.username}
              </p>
              <p className="font-body text-[13px]">
                Using official Meta OAuth (DMs only). No password is stored.
              </p>
            </div>
          ) : (
            <div className="bg-surface-peach text-on-surface-peach rounded-2xl p-gutter-md flex flex-col gap-gutter-sm">
              <p className="font-body text-[13px] leading-[19px]">
                {status.connected && !status.eligible
                  ? status.reason ||
                    'Private and personal Instagram accounts aren’t eligible for Meta’s official Messaging API. Only a public Creator or Business account can sync live DMs.'
                  : status.configured
                    ? 'Sign in with Meta OAuth to sync DMs from a public Creator or Business account. Private and personal accounts are not supported by Meta’s API.'
                    : 'Live Meta API credentials (INSTAGRAM_APP_ID & INSTAGRAM_APP_SECRET) aren’t configured yet. Note: Meta only supports public Creator or Business accounts—private accounts cannot connect officially. The threads shown behind this sheet are sample previews only.'}
              </p>
              <p className="font-body text-[12px] opacity-90">
                ASAA will never ask for your Instagram password or use unofficial scraping. For a private account, use Open Instagram DMs directly below along with your checking windows and reply reminders.
              </p>
            </div>
          )}

          {!status.configured && !status.connected && (
            <div className="bg-background rounded-xl p-gutter-md border border-outline flex flex-col gap-1">
              <span className="font-label text-[11px] font-bold text-secondary-text">
                OAuth Redirect URI
              </span>
              <span className="font-mono text-[11px] text-on-surface break-all">
                {callbackUrl}
              </span>
            </div>
          )}

          {authError && (
            <p role="alert" className="font-body text-[12px] font-bold text-error">
              {authError}
            </p>
          )}

          <div className="flex flex-col gap-gutter-sm">
            {!status.connected && status.configured && (
              <button
                type="button"
                onClick={handleConnect}
                disabled={connecting}
                className="w-full min-h-[46px] rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {connecting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{connecting ? 'Connecting...' : 'Connect with Meta'}</span>
              </button>
            )}

            <a
              href="https://www.instagram.com/direct/inbox/"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full min-h-[46px] rounded-full bg-surface text-on-surface border border-outline font-label text-[13px] font-bold flex items-center justify-center gap-2 hover:bg-surface-lavender transition-colors"
            >
              <span>Open Instagram DMs directly</span>
              <ExternalLink className="w-4 h-4 text-primary" aria-hidden="true" />
            </a>

            {status.connected && (
              <button
                type="button"
                onClick={handleDisconnect}
                className="w-full min-h-[44px] rounded-full bg-background text-secondary-text border border-outline font-label text-[13px] font-bold flex items-center justify-center gap-2 hover:text-error"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Disconnect Instagram</span>
              </button>
            )}
          </div>
        </div>
      </BottomSheet>

      {/* Bottom Sheet: Edit Checking Windows & Reply Reminders (Exact Stitch Match) */}
      <BottomSheet
        open={windowsOpen}
        onClose={() => setWindowsOpen(false)}
        title="Inbox windows"
        maxWidthClass="max-w-md"
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="grid grid-cols-2 gap-gutter-md">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Window 1
              </span>
              <input
                type="text"
                value={draftWin1}
                onChange={(e) => setDraftWin1(e.target.value)}
                placeholder="1:00 PM"
                className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-mono text-[14px] text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-[12px] font-bold text-secondary-text">
                Window 2
              </span>
              <input
                type="text"
                value={draftWin2}
                onChange={(e) => setDraftWin2(e.target.value)}
                placeholder="7:00 PM"
                className="rounded-xl border border-outline bg-background px-gutter-md py-gutter-sm font-mono text-[14px] text-on-surface"
              />
            </label>
          </div>

          <label className="flex items-center justify-between p-gutter-md rounded-xl bg-background border border-outline cursor-pointer">
            <span className="font-title text-[16px] font-bold text-on-surface">
              Reply reminders
            </span>
            <input
              type="checkbox"
              checked={draftRemindersOn}
              onChange={(e) => setDraftRemindersOn(e.target.checked)}
              className="w-5 h-5 rounded text-primary focus:ring-primary accent-[#5C569B]"
            />
          </label>

          <button
            type="button"
            onClick={handleSaveWindows}
            className="w-full min-h-[48px] py-gutter-md rounded-full bg-primary text-on-primary font-label text-[14px] font-bold clay-btn"
          >
            Save schedule
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
