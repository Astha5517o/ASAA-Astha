import type { Server } from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, type LiveServerMessage, Modality } from '@google/genai';
import {
  ASSISTANT_FUNCTION_TOOLS,
  executeAssistantToolCall,
  runWebResearch,
  type SanitizedAddedTask,
  type SanitizedTaskAction,
} from './assistantTools.ts';

function getLiveClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  // Live API (BidiGenerateContent) requires v1beta
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let cachedLiveClient: GoogleGenAI | null = null;
function getOrCreateLiveClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY || process.env.GEMINI_API_KEY === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!cachedLiveClient) {
    cachedLiveClient = getLiveClient();
  }
  return cachedLiveClient;
}

export function attachGeminiLiveServer(server: Server): void {
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 8 * 1024 * 1024,
  });

  server.on('upgrade', (request, socket, head) => {
    try {
      const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (url.pathname !== '/api/live') {
        return;
      }
    } catch {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs: WebSocket) => {
    let sessionPromise: ReturnType<GoogleGenAI['live']['connect']> | null = null;
    let closed = false;
    let sessionClosed = false;
    let readySent = false;

    const sendJson = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    const emitReady = () => {
      if (!readySent && !closed) {
        readySent = true;
        sendJson({ type: 'ready', model: 'gemini-4-live' });
      }
    };

    const liveAi = getOrCreateLiveClient();
    if (!liveAi) {
      sendJson({
        type: 'error',
        message:
          'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to use live voice.',
      });
      clientWs.close();
      return;
    }

    const liveTools = [
      {
        functionDeclarations: ASSISTANT_FUNCTION_TOOLS.map((t) => ({
          name: t.name,
          description: t.description,
          parametersJsonSchema: t.parameters,
        })),
      },
    ];

    clientWs.on('message', async (raw) => {
      if (closed) return;
      let msg: {
        type?: string;
        systemInstruction?: string;
        audio?: string;
        image?: string;
        text?: string;
      };
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.type === 'start' && !sessionPromise) {
        try {
          sessionPromise = liveAi.live.connect({
            model: 'gemini-4-live',
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              speechConfig: {
                voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
              },
              tools: liveTools,
              systemInstruction:
                (msg.systemInstruction || '').slice(0, 8000) ||
                'You are ASAA, a calm step-by-step voice mentor for a Class 11 CBSE student. Give one clear instruction at a time. You can also search online and call planner tools to add, edit, reschedule, complete, or delete tasks and timetable blocks whenever asked.',
            },
            callbacks: {
              onopen: () => {
                emitReady();
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  sendJson({ type: 'inputTranscript', text: content.inputTranscription.text });
                }
                if (content?.outputTranscription?.text) {
                  sendJson({ type: 'outputTranscript', text: content.outputTranscription.text });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  const data = part.inlineData?.data;
                  if (data && data.length >= 4) {
                    sendJson({ type: 'audio', data });
                  }
                }
                if (message.toolCall?.functionCalls?.length) {
                  const calls = message.toolCall.functionCalls;
                  const todayIST = new Date().toLocaleDateString('en-CA', {
                    timeZone: 'Asia/Kolkata',
                  });
                  Promise.all(
                    calls.map(async (call) => {
                      const args =
                        call.args && typeof call.args === 'object'
                          ? (call.args as Record<string, unknown>)
                          : {};
                      if (call.name === 'research_web') {
                        try {
                          const resObj = await runWebResearch(
                            liveAi,
                            String(args.query || ''),
                            typeof args.url === 'string' ? args.url : undefined
                          );
                          return {
                            id: call.id,
                            name: call.name,
                            response: { status: 'researched', ...resObj },
                            addedTask: undefined,
                            taskAction: undefined,
                          };
                        } catch (err) {
                          return {
                            id: call.id,
                            name: call.name,
                            response: {
                              status: 'error',
                              reason: err instanceof Error ? err.message : 'Research failed',
                            },
                            addedTask: undefined,
                            taskAction: undefined,
                          };
                        }
                      }
                      const executed = executeAssistantToolCall(call.name || '', args, todayIST);
                      return {
                        id: call.id,
                        name: call.name,
                        response: executed.resultObj,
                        addedTask: executed.addedTask,
                        taskAction: executed.taskAction,
                      };
                    })
                  )
                    .then((resolved) => {
                      const addedTasks = resolved
                        .map((r) => r.addedTask)
                        .filter((t): t is SanitizedAddedTask => Boolean(t));
                      const taskActions = resolved
                        .map((r) => r.taskAction)
                        .filter((a): a is SanitizedTaskAction => Boolean(a));
                      if (addedTasks.length > 0) {
                        sendJson({ type: 'tasks', tasks: addedTasks });
                      }
                      if (taskActions.length > 0) {
                        sendJson({ type: 'actions', actions: taskActions });
                      }
                      const functionResponses = resolved.map(({ id, name, response }) => ({
                        id,
                        name,
                        response,
                      }));
                      return sessionPromise?.then((session) => {
                        if (!closed && !sessionClosed) {
                          session.sendToolResponse({ functionResponses });
                        }
                      });
                    })
                    .catch(() => {});
                }
                if (content?.interrupted) {
                  sendJson({ type: 'interrupted' });
                }
                if (content?.turnComplete) {
                  sendJson({ type: 'turnComplete' });
                }
              },
              onerror: (err: unknown) => {
                const errMsg = err instanceof Error ? err.message : 'Live session error';
                sendJson({ type: 'error', message: errMsg });
              },
              onclose: (event?: { code?: number; reason?: string }) => {
                sessionClosed = true;
                sendJson({
                  type: 'closed',
                  code: event?.code,
                  reason: event?.reason || '',
                });
              },
            },
          });
          await sessionPromise;
          if (!sessionClosed) {
            emitReady();
          }
        } catch (err) {
          const errMsg =
            err instanceof Error ? err.message : 'Could not start Gemini Live session.';
          sendJson({ type: 'error', message: errMsg });
          sessionPromise = null;
        }
        return;
      }

      if (!sessionPromise || sessionClosed) return;
      try {
        const session = await sessionPromise;
        if (closed || sessionClosed) return;
        if (msg.type === 'audio' && typeof msg.audio === 'string' && msg.audio.length >= 4) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'video' && typeof msg.image === 'string' && msg.image.length > 20) {
          session.sendRealtimeInput({
            video: { data: msg.image, mimeType: 'image/jpeg' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          session.sendRealtimeInput({ text: msg.text.trim().slice(0, 2000) });
        }
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Failed to forward input to Gemini Live.';
        sendJson({ type: 'error', message: errMsg });
      }
    });

    clientWs.on('close', async () => {
      closed = true;
      if (sessionPromise && !sessionClosed) {
        try {
          sessionClosed = true;
          const session = await sessionPromise;
          session.close();
        } catch {
          // Ignore close errors
        }
      }
    });
  });
}
