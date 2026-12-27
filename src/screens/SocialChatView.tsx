import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  X,
  ImagePlus,
  Send,
  Clock,
  ExternalLink,
  Loader2,
} from 'lucide-react';
import { InstagramConversation, InstagramMessage } from '../types';
import { ImageWithFallback } from '../components/ImageWithFallback';

interface SocialChatViewProps {
  conversation: InstagramConversation;
  nextWindowLabel: string;
  hasReminder: boolean;
  isPreview?: boolean;
  onBack: () => void;
  onCloseInbox: () => void;
  onToggleReminder: (username: string, note: string) => void;
  onSendMessage: (
    conversationId: string,
    recipientId: string,
    payload: { text?: string; mediaUrl?: string; mediaType?: 'image' | 'video' }
  ) => Promise<{ ok: boolean; message?: InstagramMessage; error?: string }>;
}

function formatMessageTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function SocialChatView({
  conversation,
  nextWindowLabel,
  hasReminder,
  isPreview = false,
  onBack,
  onCloseInbox,
  onToggleReminder,
  onSendMessage,
}: SocialChatViewProps) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showMediaBox, setShowMediaBox] = useState(false);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversation.messages.length]);

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmedText = text.trim();
    const trimmedMedia = mediaUrl.trim();
    if (!trimmedText && !trimmedMedia) return;
    if (sending) return;

    setSending(true);
    setSendError(null);
    const res = await onSendMessage(conversation.id, conversation.recipientId, {
      text: trimmedText || undefined,
      mediaUrl: trimmedMedia || undefined,
      mediaType: trimmedMedia ? mediaType : undefined,
    });
    setSending(false);

    if (!res.ok) {
      setSendError(res.error || 'Could not send message.');
    } else {
      setText('');
      setMediaUrl('');
      setShowMediaBox(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-on-background flex flex-col">
      <div className="w-full max-w-md md:max-w-2xl mx-auto flex-1 flex flex-col relative">
        {/* Chat Header (matches Stitch social_chat verbatim) */}
        <header className="sticky top-0 z-30 px-page-margin pt-gutter-xl pb-gutter-md bg-surface border-b border-outline flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to Social Inbox"
              className="w-10 h-10 rounded-full bg-background border border-outline flex items-center justify-center text-on-surface shrink-0 hover:bg-surface-lavender transition-colors"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="w-10 h-10 rounded-full overflow-hidden border border-outline shrink-0">
              <ImageWithFallback
                src={conversation.profilePictureUrl || ''}
                alt={conversation.username}
                className="w-full h-full object-cover"
                fallbackLabel={conversation.username.slice(0, 1).toUpperCase()}
                fallbackTone="lavender"
              />
            </div>
            <div className="flex flex-col min-w-0">
              <h1 className="font-title text-[16px] leading-[22px] font-bold text-on-surface truncate">
                @{conversation.username}
              </h1>
              <span className="font-body text-[12px] leading-[16px] text-secondary-text">
                {isPreview ? 'Preview · Connect Meta API to send' : 'Meta Messaging API'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-gutter-xs shrink-0">
            <button
              type="button"
              onClick={() =>
                onToggleReminder(
                  conversation.username,
                  conversation.latestPreview.slice(0, 80)
                )
              }
              aria-label={hasReminder ? 'Remove reply reminder' : 'Set reply reminder'}
              className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${
                hasReminder
                  ? 'bg-primary text-on-primary clay-btn'
                  : 'bg-surface-peach text-on-surface-peach'
              }`}
            >
              <Bell className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onCloseInbox}
              aria-label="Close inbox"
              className="w-10 h-10 rounded-full bg-background border border-outline flex items-center justify-center text-on-surface hover:bg-surface-peach transition-colors"
            >
              <X className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Reply Reminder Pill */}
        {hasReminder && (
          <div className="mx-page-margin mt-gutter-md bg-surface-peach text-on-surface-peach rounded-full px-gutter-lg py-gutter-xs flex items-center justify-center gap-gutter-xs fade-enter">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="font-label text-[12px] font-bold">
              Reminder set for {nextWindowLabel} window
            </span>
          </div>
        )}

        {/* Conversation History */}
        <main className="flex-1 px-page-margin py-gutter-lg pb-32 flex flex-col gap-gutter-md">
          {conversation.messages.length === 0 ? (
            <div className="bg-surface-cream rounded-2xl p-gutter-xl border border-outline text-center">
              <p className="font-body text-[14px] text-secondary-text">
                No messages loaded in this conversation yet.
              </p>
            </div>
          ) : (
            conversation.messages.map((msg) => {
              const isSent = msg.fromMe;
              const statusSuffix = isSent
                ? isPreview
                  ? ' · Preview'
                  : msg.deliveryStatus === 'seen'
                    ? ' · Seen'
                    : msg.deliveryStatus === 'sent'
                      ? ' · Sent'
                      : ''
                : msg.deliveryStatus === 'unread'
                  ? ' · Unread'
                  : '';

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col gap-gutter-xs max-w-[82%] ${
                    isSent ? 'items-end self-end' : 'items-start self-start'
                  }`}
                >
                  <div
                    className={`rounded-2xl p-gutter-md flex flex-col gap-gutter-sm ${
                      isSent
                        ? 'bg-primary text-on-primary rounded-tr-sm clay-btn'
                        : msg.mediaUrl
                          ? 'bg-surface-cream text-on-surface rounded-tl-sm border border-outline clay-card p-gutter-sm'
                          : 'bg-surface text-on-surface rounded-tl-sm border border-outline clay-card'
                    }`}
                  >
                    {msg.mediaUrl && msg.mediaType === 'image' && (
                      <div className="w-56 max-w-full rounded-xl overflow-hidden bg-surface-lavender">
                        <ImageWithFallback
                          src={msg.mediaUrl}
                          alt={msg.mediaName || 'Shared image attachment'}
                          className="w-full max-h-60 object-cover"
                          fallbackLabel="Image"
                          fallbackTone="lavender"
                        />
                      </div>
                    )}
                    {msg.mediaUrl && msg.mediaType === 'video' && (
                      <a
                        href={msg.mediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 font-label text-[12px] font-bold underline ${
                          isSent ? 'text-on-primary' : 'text-primary'
                        }`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open video attachment</span>
                      </a>
                    )}
                    {msg.mediaUrl && msg.mediaType === 'file' && (
                      <a
                        href={msg.mediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex items-center gap-1.5 font-label text-[12px] font-bold underline ${
                          isSent ? 'text-on-primary' : 'text-primary'
                        }`}
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{msg.mediaName || 'Open attachment'}</span>
                      </a>
                    )}
                    {msg.text && (
                      <p className="font-body text-[14px] leading-[20px] whitespace-pre-wrap break-words px-gutter-xs">
                        {msg.text}
                      </p>
                    )}
                  </div>
                  <span className="font-body text-[12px] text-secondary-text tabular-nums px-gutter-xs">
                    {formatMessageTime(msg.createdAt)}
                    {statusSuffix}
                  </span>
                </div>
              );
            })
          )}
          <div ref={threadEndRef} />
        </main>

        {/* Composer Bar */}
        <footer className="fixed bottom-0 left-0 right-0 z-40 bg-surface border-t border-outline">
          <div className="w-full max-w-md md:max-w-2xl mx-auto px-page-margin py-gutter-md flex flex-col gap-gutter-sm">
            {sendError && (
              <p
                role="alert"
                className="rounded-xl bg-surface-peach text-on-surface-peach px-gutter-md py-gutter-xs font-body text-[12px]"
              >
                {sendError}
              </p>
            )}

            {showMediaBox && (
              <div className="bg-surface-cream rounded-2xl p-gutter-md border border-outline flex flex-col gap-gutter-xs fade-enter">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-[12px] font-bold text-on-surface">
                    Attach public HTTPS media link
                  </span>
                  <div className="flex gap-1">
                    {(['image', 'video'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setMediaType(t)}
                        className={`px-2.5 py-0.5 rounded-full font-label text-[11px] font-bold capitalize border ${
                          mediaType === t
                            ? 'bg-primary text-on-primary border-primary'
                            : 'bg-surface text-secondary-text border-outline'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="url"
                  value={mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full rounded-xl bg-surface border border-outline px-gutter-md py-gutter-xs font-body text-[13px] text-on-surface focus:border-primary"
                />
                <span className="font-body text-[11px] text-secondary-text">
                  Meta’s Messaging API accepts public https:// image or video links.
                </span>
              </div>
            )}

            <form onSubmit={handleSend} className="flex items-center gap-gutter-sm">
              <button
                type="button"
                onClick={() => setShowMediaBox((v) => !v)}
                aria-label="Attach image or media link"
                className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                  showMediaBox
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-lavender text-primary'
                }`}
              >
                <ImagePlus className="w-5 h-5" aria-hidden="true" />
              </button>

              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={isPreview ? 'Try a preview reply...' : 'Reply calmly...'}
                aria-label="Message input"
                className="flex-1 min-h-[44px] rounded-full bg-background border border-outline px-gutter-lg py-gutter-sm font-body text-[14px] text-on-surface placeholder:text-secondary-text focus:border-primary focus:outline-none"
              />

              <button
                type="submit"
                disabled={sending || (!text.trim() && !mediaUrl.trim())}
                aria-label="Send message"
                className="w-11 h-11 rounded-full bg-primary text-on-primary clay-btn flex items-center justify-center shrink-0 active:scale-95 transition-transform disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
            </form>
          </div>
        </footer>
      </div>
    </div>
  );
}
