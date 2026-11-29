// Charge et expose les parametres d'environnement du serveur.
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { ROOT_DIRECTORY } from './paths.js';

config({ path: resolve(ROOT_DIRECTORY, '.env'), override: process.env.NODE_ENV !== 'production', quiet: true });

export const IS_PRODUCTION = process.env.NODE_ENV === 'production';
export const PORT = Number(process.env.PORT || 5184);
