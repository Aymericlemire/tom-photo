// Centralise les chemins des donnees, televersements et ressources publiques.
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const serverDirectory = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const ROOT_DIRECTORY = resolve(serverDirectory, '..');
export const DATA_DIRECTORY = resolve(serverDirectory, 'data');
export const UPLOAD_DIRECTORY = resolve(serverDirectory, 'uploads');
export const RECEIPT_DIRECTORY = resolve(serverDirectory, 'private-accounting-receipts');
export const PUBLIC_DIRECTORY = resolve(ROOT_DIRECTORY, 'public');
