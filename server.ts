import dotenv from 'dotenv';
// Charger les variables d'environnement (.env.local en priorité, puis .env)
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';
import path from 'path';
import {
  isPlainObject,
  MAX_API_BODY_BYTES,
  sleep,
  timingSafeStringEqual,
} from './shared/apiHelpers.ts';
import { DEV_ANSWERS } from './shared/devAnswers.ts';
import { FALLBACK_PROTOTYPE_DATA_URI } from './shared/fallbackPrototype.ts';
import {
  classifyEvaluateError,
  evaluateStudentIdea,
  GEMINI_TIMEOUT_MS,
  validateIdeaInput,
} from './shared/evaluateIdea.ts';

const MAX_CONCURRENT_GEMINI = 6;
const DEV_AUTH_WINDOW_MS = 60_000;
const DEV_AUTH_MAX_FAILURES = 12;
const DEV_AUTH_FAILURE_DELAY_MS = 300;
const KNOWN_API_PATHS = new Set(['/api/dev-auth', '/api/evaluate', '/api/generate']);

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  const PORT = Number(process.env.PORT) || 3000;
  let activeGeminiRequests = 0;
  const devAuthFailureTimestamps: number[] = [];

  // En-têtes de sécurité de base sur toutes les réponses (sans X-Frame-Options sur HTML pour autoriser l'intégration en iframe ENT)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Protection anti-CSRF, Content-Type, X-Frame-Options et Cache-Control sur /api/*
  app.use('/api', (req, res, next) => {
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Cache-Control', 'no-store');

    const origin = req.headers.origin;
    if (typeof origin === 'string') {
      const secFetchSite = req.headers['sec-fetch-site'];
      const allowedHosts = new Set<string>();
      if (typeof req.headers.host === 'string' && req.headers.host.trim()) {
        allowedHosts.add(req.headers.host.trim().toLowerCase());
      }
      const forwardedHost = req.headers['x-forwarded-host'];
      if (typeof forwardedHost === 'string' && forwardedHost.trim()) {
        for (const h of forwardedHost.split(',')) {
          const trimmed = h.trim().toLowerCase();
          if (trimmed) allowedHosts.add(trimmed);
        }
      }
      if (process.env.APP_URL) {
        try {
          allowedHosts.add(new URL(process.env.APP_URL).host.toLowerCase());
        } catch {
          // ignore malformed APP_URL
        }
      }

      try {
        const originHost = new URL(origin).host.toLowerCase();
        const isAllowed = allowedHosts.has(originHost) || secFetchSite === 'same-origin';
        if (!isAllowed) {
          return res.status(403).json({ error: 'Origine non autorisée.' });
        }
      } catch {
        return res.status(403).json({ error: 'Origine non autorisée.' });
      }
    }

    if (req.method === 'POST') {
      const contentType = (req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
      if (contentType !== 'application/json') {
        return res.status(415).json({ error: 'Content-Type application/json requis.' });
      }
    }

    next();
  });

  app.use(express.json({ limit: MAX_API_BODY_BYTES }));

  // API Routes
  app.post('/api/dev-auth', async (req, res) => {
    const rawDevPassword = process.env.DEV_PASSWORD?.trim();
    const expectedPassword =
      rawDevPassword && rawDevPassword !== 'MY_DEV_PASSWORD' ? rawDevPassword : 'dev123';

    const now = Date.now();
    while (devAuthFailureTimestamps.length > 0 && now - devAuthFailureTimestamps[0] > DEV_AUTH_WINDOW_MS) {
      devAuthFailureTimestamps.shift();
    }
    if (devAuthFailureTimestamps.length >= DEV_AUTH_MAX_FAILURES) {
      return res.status(429).json({ error: 'Trop de tentatives. Réessayez dans une minute.' });
    }

    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
    }

    const { password } = req.body;
    const isValid = typeof password === 'string' && (await timingSafeStringEqual(password, expectedPassword));

    if (!isValid) {
      devAuthFailureTimestamps.push(Date.now());
      await sleep(DEV_AUTH_FAILURE_DELAY_MS);
      return res.status(401).json({ error: 'Mot de passe incorrect.' });
    }

    return res.json({ answers: DEV_ANSWERS });
  });

  app.post('/api/evaluate', async (req, res) => {
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: 'Corps de requête JSON invalide.', code: 'INVALID_JSON' });
    }

    const validation = validateIdeaInput(req.body.idea);
    if (validation.ok === false) {
      return res.status(400).json({ error: validation.error, code: 'INVALID_INPUT' });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      return res.status(503).json({
        error: "Le service d'évaluation IA n'est pas configuré sur le serveur.",
        code: 'SERVICE_UNAVAILABLE',
      });
    }

    if (activeGeminiRequests >= MAX_CONCURRENT_GEMINI) {
      return res.status(429).json({
        error: "Trop de demandes d'évaluation simultanées. Réessayez dans quelques secondes.",
        code: 'RATE_LIMITED',
      });
    }

    const controller = new AbortController();
    const onResClose = () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    };
    res.on('close', onResClose);

    activeGeminiRequests++;
    try {
      const data = await evaluateStudentIdea(apiKey, validation.idea, controller.signal);
      if (res.writableEnded || res.headersSent) return;
      return res.json(data);
    } catch (error: unknown) {
      if (res.writableEnded || res.headersSent) return;
      console.error('Gemini evaluation error:', error);
      const classified = classifyEvaluateError(error);
      return res.status(classified.status).json({ error: classified.error, code: classified.code });
    } finally {
      activeGeminiRequests--;
      res.off('close', onResClose);
    }
  });

  app.post('/api/generate', async (req, res) => {
    const fallbackImageUrl = FALLBACK_PROTOTYPE_DATA_URI;
    if (!isPlainObject(req.body)) {
      return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
    }

    const rawTitle = req.body.title;
    const rawDescription = req.body.description;

    if (typeof rawTitle !== 'string' || typeof rawDescription !== 'string') {
      return res.status(400).json({ error: 'Titre ou description manquant.' });
    }

    const title = Array.from(rawTitle.trim()).slice(0, 120).join('');
    const description = Array.from(rawDescription.trim()).slice(0, 600).join('');
    if (!title || !description) {
      return res.status(400).json({ error: 'Titre ou description manquant.' });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      console.warn("GEMINI_API_KEY absente, utilisation de l'image de secours.");
      return res.json({ imageUrl: fallbackImageUrl, isFallback: true });
    }

    if (activeGeminiRequests >= MAX_CONCURRENT_GEMINI) {
      console.warn("Limite de concurrence Gemini atteinte sur /api/generate, utilisation de l'image de secours.");
      return res.json({ imageUrl: fallbackImageUrl, isFallback: true });
    }

    const controller = new AbortController();
    const onResClose = () => {
      if (!res.writableEnded) {
        controller.abort();
      }
    };
    res.on('close', onResClose);

    activeGeminiRequests++;
    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          timeout: GEMINI_TIMEOUT_MS,
          retryOptions: {
            attempts: 1,
          },
        },
      });
      const imageModel = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            {
              text: `A futuristic, high-tech, eco-friendly invention called "${title}". Description: ${description}. Style: 3D render, clean, bright, emerald and cyan colors, professional product design, white background, high quality. No text in the image.`,
            },
          ],
        },
        config: {
          abortSignal: controller.signal,
        },
      });

      if (res.writableEnded || res.headersSent) return;

      let imageUrl: string | null = null;
      const parts = imageModel.candidates?.[0]?.content?.parts || [];
      for (const part of parts) {
        if (part.inlineData?.data) {
          const mime = part.inlineData.mimeType || 'image/png';
          imageUrl = `data:${mime};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (imageUrl) {
        return res.json({ imageUrl, isFallback: false });
      }
      return res.json({ imageUrl: fallbackImageUrl, isFallback: true });
    } catch (genError) {
      if (res.writableEnded || res.headersSent) return;
      console.warn('Gemini image generation failed, using fallback image.', genError);
      return res.json({ imageUrl: fallbackImageUrl, isFallback: true });
    } finally {
      activeGeminiRequests--;
      res.off('close', onResClose);
    }
  });

  // Toute autre méthode ou route /api/* renvoie 405 JSON avant le catch-all SPA
  app.all('/api/*', (req, res) => {
    if (KNOWN_API_PATHS.has(req.path)) {
      res.setHeader('Allow', 'POST');
      return res.status(405).json({ error: 'Méthode non autorisée.' });
    }
    return res.status(405).json({ error: 'Méthode ou route API non autorisée.' });
  });

  // Middleware d'erreur JSON / taille body dédié aux routes /api/*
  app.use('/api', (err: unknown, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (!err) return next();
    const errObj = err as { status?: unknown; type?: unknown };
    const status = typeof errObj.status === 'number' ? errObj.status : 400;
    if (errObj.type === 'entity.too.large' || status === 413) {
      return res.status(413).json({ error: 'Requête trop volumineuse (max 64 Ko).' });
    }
    if (err instanceof SyntaxError || errObj.type === 'entity.parse.failed') {
      if (req.path === '/evaluate') {
        return res.status(400).json({ error: 'Corps de requête JSON invalide.', code: 'INVALID_JSON' });
      }
      return res.status(400).json({ error: 'Corps de requête JSON invalide.' });
    }
    console.error('Unhandled API middleware error:', err);
    return res.status(500).json({ error: 'Une erreur interne est survenue.', code: 'INTERNAL_ERROR' });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const devImageStaticOptions = {
      setHeaders: (res: express.Response, filePath: string) => {
        if (/\.(webp|png|jpe?g|svg)$/i.test(filePath)) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    };
    app.use('/v2', express.static(path.join(process.cwd(), 'public', 'v2'), devImageStaticOptions));
    app.use('/chapters', express.static(path.join(process.cwd(), 'public', 'chapters'), devImageStaticOptions));

    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (
            (normalized.includes('/v2/') || normalized.includes('/chapters/')) &&
            /\.(webp|png|jpe?g|svg)$/i.test(normalized)
          ) {
            res.setHeader(
              'Cache-Control',
              'public, max-age=604800, stale-while-revalidate=86400'
            );
          } else if (normalized.endsWith('/index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
