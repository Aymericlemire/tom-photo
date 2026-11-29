// Configure et demarre le serveur Express et ses routes.
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import multer from 'multer';
import { IS_PRODUCTION, PORT } from './config/environment.js';
import { PUBLIC_DIRECTORY, RECEIPT_DIRECTORY, UPLOAD_DIRECTORY } from './config/paths.js';
import { db } from './database.js';
import { emailIsConfigured } from './services/email.js';
import { SqliteSessionStore } from './repositories/sqlite-session-store.js';
import { checkOrigin } from './middleware/api-security.js';
import { apiRouter, setupTaskRoutes } from './routes/api-routes.js';
import { tasks } from './database.js';

await mkdir(UPLOAD_DIRECTORY, { recursive: true });
await mkdir(RECEIPT_DIRECTORY, { recursive: true });

if (IS_PRODUCTION && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32)) {
  throw new Error('SESSION_SECRET must contain at least 32 characters in production.');
}
if (IS_PRODUCTION && (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH)) {
  throw new Error('Create an admin account with "npm run setup:admin" before production startup.');
}
const sessionSecret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) {
  console.warn('SESSION_SECRET is temporary in development; use setup:admin to create persistent local settings.');
}
if (!emailIsConfigured()) {
  console.warn('Email is not configured. Contact submissions will be saved without an email notification.');
}

const app = express();
app.disable('x-powered-by');
if (IS_PRODUCTION) app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '256kb', strict: true }));
app.use(session({
  name: 'tom-photo.sid',
  secret: sessionSecret,
  store: new SqliteSessionStore(db),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'strict',
    secure: IS_PRODUCTION,
    maxAge: 8 * 60 * 60 * 1000
  }
}));

const configuredOrigin = process.env.APP_ORIGIN
  ? new URL(process.env.APP_ORIGIN).origin
  : 'http://127.0.0.1:5175';
const allowedOrigins = new Set([configuredOrigin]);
if (!IS_PRODUCTION) {
  for (const host of ['localhost', '127.0.0.1']) {
    allowedOrigins.add(`http://${host}:5173`);
    allowedOrigins.add(`http://${host}:5175`);
  }
}
app.use('/api', checkOrigin(allowedOrigins));
app.use(apiRouter);
setupTaskRoutes(apiRouter, tasks);
app.use('/uploads', express.static(UPLOAD_DIRECTORY, {
  dotfiles: 'deny',
  index: false,
  maxAge: IS_PRODUCTION ? '1h' : 0,
  setHeaders(response) {
    response.setHeader('X-Content-Type-Options', 'nosniff');
  }
}));
app.use('/api', (_request, response) => {
  response.status(404).json({ error: 'Cette route API est introuvable.' });
});
app.use(express.static(PUBLIC_DIRECTORY));
app.get(['/galerie', '/expertises', '/tarifs', '/qui-suis-je', '/contact'], (_request, response) => {
  response.sendFile('index.html', { root: PUBLIC_DIRECTORY });
});
app.get('/admin', (_request, response) => response.redirect('/admin.html'));
app.use((error, _request, response, _next) => {
  if (response.headersSent) return;
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    response.status(status).json({
      error: error.code === 'LIMIT_FILE_SIZE'
        ? 'Le fichier dépasse la limite de 100 Mo.'
        : 'Le fichier n’a pas pu être traité.'
    });
    return;
  }
  console.error('Request failed:', error.message);
  response.status(error.status || 500).json({
    error: error.status ? error.message : 'Une erreur interne est survenue.'
  });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Tom Photo disponible sur http://127.0.0.1:${PORT}`);
});
