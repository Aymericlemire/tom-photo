// Gere les requetes de session, de connexion et de deconnexion.
import bcrypt from 'bcryptjs';
import { IS_PRODUCTION } from '../config/environment.js';
import { hasSameValue } from '../middleware/api-security.js';
import { loginSchema } from '../validators/schema.js';

export const getApiAdminSession = (request, response) => {
  response.json({ authenticated: Boolean(request.session.admin) });
};

export const postApiAdminLogin = async (request, response, next) => {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: 'Identifiant ou mot de passe invalide.' });
    return;
  }
  const { username, password } = parsed.data;
  if (!process.env.ADMIN_USERNAME || !process.env.ADMIN_PASSWORD_HASH) {
    response.status(503).json({ error: 'Aucun compte administrateur n’est configuré. Exécutez « npm run setup:admin ».' });
    return;
  }

  let passwordMatches = false;
  try {
    passwordMatches = await bcrypt.compare(password, process.env.ADMIN_PASSWORD_HASH);
  } catch {
    next(new Error('ADMIN_PASSWORD_HASH must be a valid bcrypt hash.'));
    return;
  }
  const usernameMatches = hasSameValue(username, process.env.ADMIN_USERNAME);
  if (!usernameMatches || !passwordMatches) {
    response.status(401).json({ error: 'Identifiant ou mot de passe incorrect.' });
    return;
  }

  request.session.regenerate((error) => {
    if (error) {
      next(error);
      return;
    }
    request.session.admin = { username, authenticatedAt: Date.now() };
    request.session.save((saveError) => {
      if (saveError) {
        next(saveError);
        return;
      }
      response.json({ authenticated: true });
    });
  });
};

export const postApiAdminLogout = (request, response, next) => {
  request.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }
    response.clearCookie('tom-photo.sid', {
      httpOnly: true,
      sameSite: 'strict',
      secure: IS_PRODUCTION
    });
    response.status(204).end();
  });
};
