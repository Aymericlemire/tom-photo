// Gere le contenu du site et le televersement des medias.
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { UPLOAD_DIRECTORY as uploadDirectory } from '../config/paths.js';
import { getContent, saveContent } from '../database.js';
import { contentSchema } from '../validators/schema.js';

export const getApiAdminContent = (_request, response) => {
  response.set('Cache-Control', 'no-store');
  response.json(getContent());
};

export const putApiAdminContent = (request, response) => {
  const parsed = contentSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Certains champs sont invalides. Vérifiez les textes et les fichiers choisis.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  saveContent(parsed.data);
  response.json({ message: 'Les modifications ont bien été enregistrées.' });
};

export const postApiAdminUploads = async (request, response) => {
  if (!request.file) {
    response.status(400).json({ error: 'Choisissez un fichier à envoyer.' });
    return;
  }

  const detected = await fileTypeFromBuffer(request.file.buffer);
  const supported = new Map([
    ['jpg', 'image'], ['png', 'image'], ['webp', 'image'], ['gif', 'image'], ['avif', 'image'],
    ['mp4', 'video'], ['webm', 'video']
  ]);
  const kind = detected && supported.get(detected.ext);
  if (!detected || !kind || detected.mime !== request.file.mimetype || request.body.kind !== kind) {
    response.status(415).json({ error: 'Formats acceptés : JPEG, PNG, WebP, GIF, AVIF, MP4 et WebM.' });
    return;
  }

  const filename = `${randomBytes(16).toString('hex')}.${detected.ext}`;
  try {
    await writeFile(resolve(uploadDirectory, filename), request.file.buffer, { flag: 'wx' });
  } catch (error) {
    console.error('Upload save failed:', error.message);
    response.status(500).json({ error: 'Le fichier n’a pas pu être enregistré.' });
    return;
  }
  response.status(201).json({ url: `/uploads/${filename}`, kind });
};
