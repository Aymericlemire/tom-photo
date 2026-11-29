// Traite les requetes API de comptabilite et de justificatifs.
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileTypeFromBuffer } from 'file-type';
import { RECEIPT_DIRECTORY as accountingReceiptDirectory } from '../config/paths.js';
import { accountingEntries, appointments, quotes } from '../database.js';
import { accountingEntrySchema } from '../validators/schema.js';

export const postApiAdminAccountingEntries = (request, response) => {
  const parsed = accountingEntrySchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Vérifiez les informations de l’écriture comptable.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const id = accountingEntries.create(parsed.data);
  response.status(201).json({ entry: accountingEntries.get(id) });
};

export const putApiAdminAccountingEntriesId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant comptable invalide.' });
    return;
  }
  const parsed = accountingEntrySchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Vérifiez les informations de l’écriture comptable.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const entry = accountingEntries.update(id, parsed.data);
  if (!entry) {
    response.status(404).json({ error: 'Cette écriture comptable n’existe plus.' });
    return;
  }
  response.json({ entry });
};

export const deleteApiAdminAccountingEntriesId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant comptable invalide.' });
    return;
  }
  if (!accountingEntries.delete(id)) {
    response.status(404).json({ error: 'Cette écriture comptable n’existe plus.' });
    return;
  }
  response.status(204).end();
};

export const getApiAdminAccountingEntries = (request, response) => {
  const yearParam = typeof request.query.year === 'string' ? request.query.year.trim() : '';
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : new Date().getFullYear();
  const type = request.query.type === 'income' || request.query.type === 'expense' ? request.query.type : undefined;
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;
  response.set('Cache-Control', 'no-store');
  response.json({
    entries: accountingEntries.list({ from, to, type }),
    summary: accountingEntries.summary({ from, to })
  });
};

export const postApiAdminAccountingReceipts = async (request, response) => {
  if (!request.file) {
    response.status(400).json({ error: 'Choisissez un justificatif à envoyer.' });
    return;
  }
  const detected = await fileTypeFromBuffer(request.file.buffer);
  const supported = new Map([
    ['pdf', 'document'], ['jpg', 'image'], ['png', 'image'], ['webp', 'image'],
    ['gif', 'image'], ['avif', 'image']
  ]);
  const kind = detected && supported.get(detected.ext);
  if (!detected || !kind || detected.mime !== request.file.mimetype || request.body.kind !== kind) {
    response.status(415).json({ error: 'Formats de justificatifs acceptés : PDF, JPEG, PNG, WebP, GIF et AVIF.' });
    return;
  }
  const filename = `${randomBytes(16).toString('hex')}.${detected.ext}`;
  try {
    await writeFile(resolve(accountingReceiptDirectory, filename), request.file.buffer, { flag: 'wx' });
  } catch (error) {
    console.error('Private accounting receipt save failed:', error.message);
    response.status(500).json({ error: 'Le justificatif n’a pas pu être enregistré.' });
    return;
  }
  response.status(201).json({ url: `/api/admin/accounting/receipts/${filename}`, kind });
};

export const getApiAdminAccountingReceiptsFilename = async (request, response) => {
  const filename = request.params.filename;
  if (!/^[a-f0-9]{32}\.(?:pdf|jpg|png|webp|gif|avif)$/.test(filename)) {
    response.status(400).json({ error: 'Nom de justificatif invalide.' });
    return;
  }
  try {
    const contents = await readFile(resolve(accountingReceiptDirectory, filename));
    response.set({
      'Cache-Control': 'private, no-store',
      'Content-Disposition': 'inline',
      'X-Content-Type-Options': 'nosniff'
    });
    response.type(filename.split('.').pop());
    response.send(contents);
  } catch (error) {
    if (error.code === 'ENOENT') {
      response.status(404).json({ error: 'Ce justificatif est introuvable.' });
      return;
    }
    console.error('Private accounting receipt read failed:', error.message);
    response.status(500).json({ error: 'Le justificatif n’a pas pu être lu.' });
  }
};

export const getApiAdminAccounting = (request, response) => {
  const yearParam = typeof request.query.year === 'string' ? request.query.year.trim() : '';
  const year = /^\d{4}$/.test(yearParam) ? Number(yearParam) : new Date().getFullYear();
  const from = `${year}-01-01`;
  const to = `${year}-12-31`;

  // Rendez-vous de l'année (encaissé, revenu, en attente).
  const appointmentStats = appointments.stats({ from, to });

  // Détail mois par mois : revenu + encaissé pour chaque mois de l'année.
  const monthly = [];
  for (let month = 1; month <= 12; month += 1) {
    const monthPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const monthStats = appointments.stats({ from: `${monthPrefix}-01`, to: `${monthPrefix}-31` });
    monthly.push({
      month: monthPrefix,
      revenue: monthStats.revenue,
      collected: monthStats.collected,
      count: monthStats.total
    });
  }

  // Statistiques des devis (acceptés, en attente d'envoi, etc.).
  // La date de création du devis sert de date de suivi commerciale.
  // La borne de fin est exclusive dans le store : on utilise le 1er janvier suivant.
  const quoteStats = quotes.stats({ from, to: `${year + 1}-01-01` });

  response.set('Cache-Control', 'no-store');
  response.json({
    year,
    appointments: appointmentStats,
    quotes: quoteStats,
    ledger: accountingEntries.summary({ from, to }),
    monthly,
    // Total "business" = revenu RDV + devis acceptés (vue d'ensemble commerciale).
    potentialRevenue: appointmentStats.revenue + (quoteStats.acceptedRevenue || 0)
  });
};
