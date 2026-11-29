#!/usr/bin/env node
// Main server entry point for production
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import express from 'express';
import session from 'express-session';
import helmet from 'helmet';
import { IS_PRODUCTION, PORT } from './server/config/environment.js';
import { PUBLIC_DIRECTORY, RECEIPT_DIRECTORY, UPLOAD_DIRECTORY } from './server/config/paths.js';
import { db } from './server/database.js';
import { emailIsConfigured } from './server/services/email.js';
import { SqliteSessionStore } from './server/repositories/sqlite-session-store.js';
import { checkOrigin } from './server/middleware/api-security.js';
import { apiRouter, setupTaskRoutes } from './server/routes/api-routes.js';
import { tasks } from './server/database.js';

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

app.use(checkOrigin);
app.use(express.static(PUBLIC_DIRECTORY, { extensions: ['html'] }));
app.use(apiRouter);
setupTaskRoutes(apiRouter, tasks);

app.use((req, res) => {
  res.status(404).type('text/plain').send('Not found');
});

const port = PORT || 3000;
app.listen(port, () => {
  console.log(`Server running on port ${port}`);
  if (IS_PRODUCTION) {
    console.log('Production mode enabled');
  }
});

export default app;
