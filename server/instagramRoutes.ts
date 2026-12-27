import crypto from 'node:crypto';
import type { Express } from 'express';
import {
  IG_SESSION_COOKIE_NAME,
  IG_STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteInstagramSession,
  getInstagramSession,
  getRedirectUri,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveInstagramSession,
  updateInstagramSessionEligibility,
} from './oauthHelpers.ts';

const INSTAGRAM_AUTHORIZE_URL = 'https://www.instagram.com/oauth/authorize';
const INSTAGRAM_TOKEN_URL = 'https://api.instagram.com/oauth/access_token';
const INSTAGRAM_GRAPH_BASE = 'https://graph.instagram.com';
const INSTAGRAM_SCOPES = 'instagram_business_basic,instagram_business_manage_messages';

function getApiVersion(): string {
  const v = process.env['INSTAGRAM_API_VERSION'] || 'v21.0';
  return /^v\d+\.\d+$/.test(v) ? v : 'v21.0';
}

function getInstagramCredentials(): { appId: string; appSecret: string } | null {
  const appId = (process.env['INSTAGRAM_APP_ID'] || '').trim();
  const appSecret = (process.env['INSTAGRAM_APP_SECRET'] || '').trim();
  if (!appId || !appSecret) return null;
  return { appId, appSecret };
}

function isSafeHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

interface GraphAttachment {
  id?: string;
  mime_type?: string;
  name?: string;
  image_data?: { url?: string; preview_url?: string };
  video_data?: { url?: string; preview_url?: string };
  file_url?: string;
}

interface GraphMessage {
  id: string;
  message?: string;
  created_time?: string;
  from?: { id?: string; username?: string };
  to?: { data?: Array<{ id?: string; username?: string }> };
  attachments?: { data?: GraphAttachment[] };
}

interface GraphConversation {
  id: string;
  updated_time?: string;
  unread_count?: number;
  participants?: {
    data?: Array<{ id?: string; username?: string; profile_pic?: string }>;
  };
  messages?: { data?: GraphMessage[] };
}

export function registerInstagramRoutes(app: Express): void {
  // 1. Provide official Instagram OAuth authorization URL (popup opens provider URL directly)
  app.get('/api/instagram/auth/url', (_req, res) => {
    const creds = getInstagramCredentials();
    if (!creds) {
      res.status(400).json({
        configured: false,
        error:
          'Meta API credentials (INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET) are not set in Settings > Secrets.',
      });
      return;
    }

    const { state, nonce } = createOAuthState();
    res.cookie(IG_STATE_COOKIE_NAME, nonce, {
      ...STATE_COOKIE_BASE,
      maxAge: 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: creds.appId,
      redirect_uri: getRedirectUri('/auth/callback'),
      response_type: 'code',
      scope: INSTAGRAM_SCOPES,
      state,
      enable_fb_login: '0',
      force_authentication: '1',
    });

    res.json({ url: `${INSTAGRAM_AUTHORIZE_URL}?${params.toString()}` });
  });

  // 2. OAuth callback handler (registered with and without trailing slash)
  app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorDesc =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const stateNonce = req.cookies?.[IG_STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(IG_STATE_COOKIE_NAME, STATE_COOKIE_BASE);

    if (error || !code || !consumeOAuthState(state, stateNonce)) {
      res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, errorDesc || error || 'Invalid OAuth state.'));
      return;
    }

    const creds = getInstagramCredentials();
    if (!creds) {
      res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Meta app credentials missing on server.'));
      return;
    }

    try {
      // Exchange authorization code for short-lived token server-side
      const tokenResp = await fetch(INSTAGRAM_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: creds.appId,
          client_secret: creds.appSecret,
          grant_type: 'authorization_code',
          redirect_uri: getRedirectUri('/auth/callback'),
          code,
        }),
      });

      const tokenText = await tokenResp.text();
      let tokenData: { access_token?: string; user_id?: string | number; error_message?: string } = {};
      try {
        tokenData = JSON.parse(tokenText);
      } catch {
        throw new Error('Unexpected response from Meta token endpoint.');
      }

      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_message || 'Token exchange failed.');
      }

      const accessToken = tokenData.access_token;
      const version = getApiVersion();

      // Verify profile and account eligibility using official Graph API
      const meUrl = `${INSTAGRAM_GRAPH_BASE}/${version}/me?fields=id,username,profile_picture_url,account_type`;
      const meResp = await fetch(meUrl, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const meJson = (await meResp.json()) as {
        id?: string;
        username?: string;
        profile_picture_url?: string;
        account_type?: string;
        error?: { message?: string };
      };

      if (!meResp.ok || !meJson.id) {
        throw new Error(meJson.error?.message || 'Could not read Instagram profile.');
      }

      const accountType = (meJson.account_type || '').toUpperCase();
      const isBusinessOrCreator =
        accountType === 'BUSINESS' ||
        accountType === 'MEDIA_CREATOR' ||
        accountType === 'CREATOR';

      const sessionId = crypto.randomBytes(32).toString('hex');
      saveInstagramSession(sessionId, {
        accessToken,
        profile: {
          id: meJson.id,
          username: meJson.username || 'instagram_user',
          profilePictureUrl: meJson.profile_picture_url,
          accountType: meJson.account_type,
        },
        eligible: isBusinessOrCreator,
        eligibilityReason: isBusinessOrCreator
          ? undefined
          : 'Personal Instagram accounts are not eligible for Meta’s official Messaging API. Switch to a Business or Creator account to sync DMs here.',
      });

      res.cookie(IG_SESSION_COOKIE_NAME, sessionId, {
        ...BASE_COOKIE_OPTIONS,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });

      res.type('html').send(renderOAuthCallbackHtml(true));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Token exchange failed.';
      // Never return 502/503/504 from /auth/callback (Nginx intercepts them with warmup.html)
      res.status(500).type('html').send(renderOAuthCallbackHtml(false, msg));
    }
  });

  // 3. Honest live connection & eligibility status
  app.get('/api/instagram/status', (req, res) => {
    const creds = getInstagramCredentials();
    const sid = req.cookies?.[IG_SESSION_COOKIE_NAME] as string | undefined;
    const session = getInstagramSession(sid);

    if (!session) {
      res.json({
        configured: Boolean(creds),
        connected: false,
        eligible: false,
        reason: creds
          ? 'Not connected yet. Sign in with Meta OAuth to check messaging eligibility.'
          : 'Official Meta API credentials aren’t configured yet. Add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET in Settings > Secrets, or use the safe DM link and reply reminders below.',
        profile: null,
      });
      return;
    }

    res.json({
      configured: Boolean(creds),
      connected: true,
      eligible: session.eligible,
      reason: session.eligibilityReason || null,
      profile: session.profile,
    });
  });

  // 4. Fetch real DM conversations from official Graph API
  app.get('/api/instagram/conversations', async (req, res) => {
    const sid = req.cookies?.[IG_SESSION_COOKIE_NAME] as string | undefined;
    const session = getInstagramSession(sid);

    if (!session) {
      res.status(401).json({ error: 'Not connected to Instagram.' });
      return;
    }

    if (!session.eligible) {
      res.status(403).json({
        eligible: false,
        error:
          session.eligibilityReason ||
          'This account is not eligible for Meta’s official Messaging API.',
      });
      return;
    }

    const version = getApiVersion();
    const fields =
      'id,updated_time,unread_count,participants,messages.limit(20){id,message,from,to,created_time,attachments}';
    const url = `${INSTAGRAM_GRAPH_BASE}/${version}/me/conversations?platform=instagram&fields=${encodeURIComponent(fields)}`;

    try {
      const apiResp = await fetch(url, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      const data = (await apiResp.json()) as {
        data?: GraphConversation[];
        error?: { message?: string; code?: number };
      };

      if (!apiResp.ok) {
        const msg = data.error?.message || 'Unable to load conversations from Meta API.';
        // Detect permission/eligibility errors honestly
        if (apiResp.status === 400 || apiResp.status === 403) {
          if (sid) {
            const lower = msg.toLowerCase();
            if (
              lower.includes('permission') ||
              lower.includes('messaging') ||
              lower.includes('professional') ||
              lower.includes('capability')
            ) {
              updateInstagramSessionEligibility(sid, false, msg);
            }
          }
        }
        res.status(400).json({ error: msg, eligible: false });
        return;
      }

      const myId = session.profile.id;
      const myUsername = session.profile.username.toLowerCase();

      const conversations = (data.data || []).map((conv) => {
        const participants = conv.participants?.data || [];
        const peer =
          participants.find(
            (p) => p.id !== myId && (p.username || '').toLowerCase() !== myUsername
          ) || participants[0];

        const rawMsgs = [...(conv.messages?.data || [])].reverse();
        const messages = rawMsgs.map((m) => {
          const fromMe =
            m.from?.id === myId || (m.from?.username || '').toLowerCase() === myUsername;
          const firstAtt = m.attachments?.data?.[0];
          const rawMediaUrl =
            firstAtt?.image_data?.url ||
            firstAtt?.image_data?.preview_url ||
            firstAtt?.video_data?.url ||
            firstAtt?.video_data?.preview_url ||
            firstAtt?.file_url;
          const safeMediaUrl =
            rawMediaUrl && isSafeHttpsUrl(rawMediaUrl) ? rawMediaUrl : undefined;
          const mediaType = firstAtt?.video_data
            ? 'video'
            : firstAtt?.image_data
              ? 'image'
              : safeMediaUrl
                ? 'file'
                : undefined;

          return {
            id: m.id,
            text: m.message || '',
            fromMe,
            createdAt: m.created_time || new Date().toISOString(),
            mediaUrl: safeMediaUrl,
            mediaType,
            mediaName: firstAtt?.name,
          };
        });

        const latest = messages[messages.length - 1];
        const preview = latest
          ? latest.text || (latest.mediaType === 'image' ? 'Sent an image' : 'Sent media')
          : 'No messages yet';

        return {
          id: conv.id,
          recipientId: peer?.id || '',
          username: peer?.username || 'instagram_user',
          profilePictureUrl:
            peer?.profile_pic && isSafeHttpsUrl(peer.profile_pic)
              ? peer.profile_pic
              : undefined,
          unreadCount: Number(conv.unread_count || 0),
          updatedAt: conv.updated_time || latest?.createdAt || new Date().toISOString(),
          latestPreview: preview,
          messages,
        };
      });

      res.json({ conversations });
    } catch {
      res.status(500).json({ error: 'Network error while reaching Meta Messaging API.' });
    }
  });

  // 5. Send reply via official Meta Messaging API (CSRF origin checked)
  app.post('/api/instagram/messages', async (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }

    const sid = req.cookies?.[IG_SESSION_COOKIE_NAME] as string | undefined;
    const session = getInstagramSession(sid);
    if (!session) {
      res.status(401).json({ error: 'Not connected to Instagram.' });
      return;
    }
    if (!session.eligible) {
      res.status(403).json({ error: 'Account is not eligible to send messages via Meta API.' });
      return;
    }

    const { recipientId, text, mediaUrl, mediaType } = (req.body ?? {}) as {
      recipientId?: string;
      text?: string;
      mediaUrl?: string;
      mediaType?: 'image' | 'video';
    };

    const cleanRecipient = typeof recipientId === 'string' ? recipientId.trim() : '';
    const cleanText = typeof text === 'string' ? text.trim().slice(0, 1000) : '';
    const cleanMedia = typeof mediaUrl === 'string' ? mediaUrl.trim() : '';

    if (!cleanRecipient || !/^[a-zA-Z0-9_-]{1,128}$/.test(cleanRecipient)) {
      res.status(400).json({ error: 'Valid recipient ID is required.' });
      return;
    }

    if (!cleanText && !cleanMedia) {
      res.status(400).json({ error: 'Enter a message or attach a valid media URL.' });
      return;
    }

    if (cleanMedia && !isSafeHttpsUrl(cleanMedia)) {
      res.status(400).json({ error: 'Attachment URL must be a valid public https:// link.' });
      return;
    }

    const version = getApiVersion();
    const endpoint = `${INSTAGRAM_GRAPH_BASE}/${version}/me/messages`;

    const messagePayload = cleanMedia
      ? {
          attachment: {
            type: mediaType === 'video' ? 'video' : 'image',
            payload: { url: cleanMedia },
          },
        }
      : { text: cleanText };

    try {
      const apiResp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.accessToken}`,
        },
        body: JSON.stringify({
          recipient: { id: cleanRecipient },
          message: messagePayload,
        }),
      });

      const data = (await apiResp.json()) as {
        message_id?: string;
        error?: { message?: string };
      };

      if (!apiResp.ok) {
        res.status(400).json({
          error: data.error?.message || 'Meta API rejected this message.',
        });
        return;
      }

      res.json({
        ok: true,
        messageId: data.message_id || `msg-${Date.now()}`,
        createdAt: new Date().toISOString(),
      });
    } catch {
      res.status(500).json({ error: 'Network error while sending reply.' });
    }
  });

  // 6. Disconnect Instagram session (CSRF origin checked)
  app.post('/api/instagram/logout', (req, res) => {
    if (!isAllowedRequestOrigin(req.headers.origin)) {
      res.status(403).json({ error: 'Forbidden origin.' });
      return;
    }
    const sid = req.cookies?.[IG_SESSION_COOKIE_NAME] as string | undefined;
    deleteInstagramSession(sid);
    res.clearCookie(IG_SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
    res.json({ ok: true });
  });
}
