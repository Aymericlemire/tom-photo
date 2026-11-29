// Configure les controles de securite, les limites de requetes et les televersements.
import { timingSafeEqual } from 'node:crypto';
// import { rateLimit } from 'express-rate-limit';  // DÉSACTIVÉ - rate-limiting désactivé pour développement
import multer from 'multer';
import { isAllowedOrigin } from '../utils/origin.js';

// Middleware vide - rate-limiting désactivé
export const loginLimiter = (req, res, next) => next();

// Contact limiter aussi
export const contactLimiter = (req, res, next) => next();

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024, files: 1 }
});

export const receiptUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024, files: 1 }
});

export function hasSameValue(left, right) {
  const first = Buffer.from(left);
  const second = Buffer.from(right);
  return first.length === second.length && timingSafeEqual(first, second);
}

export function requireAdmin(request, response, next) {
  if (!request.session.admin) {
    response.status(401).json({ error: 'Connectez-vous pour accéder à cette fonction.' });
    return;
  }
  next();
}

export function checkOrigin(allowedOrigins) {
  return (request, response, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
      next();
      return;
    }
    const requestOrigin = `${request.protocol}://${request.get('host')}`;
    if (!isAllowedOrigin(request.get('origin'), requestOrigin, allowedOrigins)) {
      response.status(403).json({ error: 'Origine de requête non autorisée.' });
      return;
    }
    if (request.get('sec-fetch-site') === 'cross-site') {
      response.status(403).json({ error: 'Requête intersite refusée.' });
      return;
    }
    next();
  };
}
