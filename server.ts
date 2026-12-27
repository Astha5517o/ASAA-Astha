import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import { registerInstagramRoutes } from './server/instagramRoutes.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function createApp() {
  const app = express();
  // Trust Nginx TLS proxy so Secure; SameSite=None cookies work in the AI Studio iframe
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());

  registerInstagramRoutes(app);

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(getGeminiClient()),
      instagramConfigured: Boolean(
        (process.env['INSTAGRAM_APP_ID'] || '').trim() &&
          (process.env['INSTAGRAM_APP_SECRET'] || '').trim()
      ),
    });
  });

  // Real document/image/PDF OCR & structured syllabus extraction via Gemini Interactions API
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

    const allowedMime = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
      'text/plain',
    ];

    const normalizedMime = typeof mimeType === 'string' ? mimeType.toLowerCase() : 'text/plain';
    if (!rawText && !allowedMime.includes(normalizedMime)) {
      res.status(400).json({
        error: `File type "${mimeType}" is not supported for automatic extraction. Upload a PDF, JPG, PNG, WebP, or TXT file.`,
      });
      return;
    }

    try {
      const prompt = `Extract ONLY the syllabus chapters, subjects, and exam dates that are literally visible or written in the provided document "${fileName}".
CRITICAL RULES:
- Do NOT invent, guess, or add any chapters, topics, or exam dates that are not present in the document.
- If no exam date is found for a subject or overall, leave examDate empty ("").
- Map subjects to one of: "Physics", "Chemistry", "Maths", "Computer Science", "AI", "English", or the exact subject name if different.
- Keep chapter titles clean and concise.`;

      const inputBlocks: Array<
        | { type: 'text'; text: string }
        | { type: 'image'; mime_type: string; data: string }
        | { type: 'document'; mime_type: string; data: string }
      > = [];

      if (typeof rawText === 'string' && rawText.trim().length > 0) {
        inputBlocks.push({
          type: 'text',
          text: `${prompt}\n\nDocument text:\n${rawText.slice(0, 40000)}`,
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

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: inputBlocks,
        store: false,
        system_instruction:
          'You are an accurate academic syllabus extractor for Class 11 CBSE students. Extract only verbatim or directly readable facts. Never fabricate chapters or exam dates.',
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              examLabel: { type: 'string' },
              overallExamDate: { type: 'string' },
              extractedTextSummary: { type: 'string' },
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
                  },
                  required: ['name', 'chapters'],
                },
              },
            },
            required: ['subjects', 'extractedTextSummary'],
          },
        },
      });

      const jsonText = interaction.output_text?.trim();
      if (!jsonText) {
        res.status(502).json({ error: 'No structured syllabus data was returned.' });
        return;
      }

      const parsed = JSON.parse(jsonText);
      res.json({ extracted: parsed });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to extract syllabus.';
      res.status(500).json({ error: msg });
    }
  });

  // Calm AI assistant for "Help me decide", overwhelm breakdown, and study Q&A
  app.post('/api/assistant', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { mode = 'chat', message = '', context = {} } = req.body ?? {};
    const safeMessage = String(message).slice(0, 4000);
    const safeContext = JSON.stringify(context).slice(0, 12000);

    try {
      const instructionsByMode: Record<string, string> = {
        decide:
          'You are ASAA, a calm personal companion helping a Class 11 CBSE student beat decision fatigue. Recommend ONE clear next action based strictly on the provided tasks, schedule, energy level, and deadlines. Keep the answer short (2-4 sentences), encouraging, zero guilt, no streaks.',
        overwhelmed:
          'You are ASAA in calm overwhelm mode. Sort the user brain dump into Urgent vs Can Wait, then give exactly ONE tiny 10-minute next step. Use warm, simple prose. Never guilt or pressure.',
        'study-help':
          'You are ASAA, a CBSE Class 11 & NCERT aligned study companion. Give clear, concise guidance grounded in the student syllabus context. Do not invent exam dates or claim fake facts.',
        chat:
          'You are ASAA, a calm student productivity companion helping with Class 11 PCM+CS+AI+English, Farmer Buddy ESP32 project, Robotics CAD, QUANTARA research, MEXT/COCA scholarships (never promise funding), and balanced breaks. Be concise, practical, and warm.',
      };

      const systemInstruction =
        instructionsByMode[String(mode)] || instructionsByMode.chat;

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        input: `Current app context (JSON):\n${safeContext}\n\nUser request:\n${safeMessage || 'What should I do next?'}`,
        system_instruction: systemInstruction,
        generation_config: { thinking_level: 'low' },
        store: false,
      });

      res.json({ reply: interaction.output_text ?? '' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Assistant request failed.';
      res.status(500).json({ error: msg });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ASAA server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start ASAA server:', err);
  process.exit(1);
});
