// Traite les requetes API de rendez-vous et de disponibilites.
import { appointments } from '../database.js';
import { appointmentInputSchema, appointmentPaidSchema } from '../validators/schema.js';
import { toDateInputValue } from '../utils/date.js';

export const getApiAdminAppointments = (request, response) => {
  const month = typeof request.query.month === 'string' ? request.query.month.trim() : '';
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(month);
  let range;
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const monthIndex = Number(monthMatch[2]) - 1;
    // Premier jour du mois… et dernier jour du mois (via jour 0 du mois suivant).
    const from = new Date(year, monthIndex, 1);
    const to = new Date(year, monthIndex + 1, 0);
    range = { from: toDateInputValue(from), to: toDateInputValue(to) };
  }
  const items = appointments.list(range);
  const stats = appointments.stats(range);
  response.set('Cache-Control', 'no-store');
  response.json({ items, stats, month: month || null });
};

export const postApiAdminAppointments = (request, response) => {
  const parsed = appointmentInputSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Certaines informations du rendez-vous sont invalides.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const id = appointments.create(parsed.data);
  response.set('Cache-Control', 'no-store');
  response.status(201).json({ appointment: appointments.get(id) });
};

export const patchApiAdminAppointmentsId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le rendez-vous sélectionné est invalide.' });
    return;
  }
  const existing = appointments.get(id);
  if (!existing) {
    response.status(404).json({ error: 'Ce rendez-vous n’existe plus.' });
    return;
  }
  const merged = { ...existing, ...(request.body || {}) };
  delete merged.id;
  delete merged.created_at;
  delete merged.updated_at;
  const parsed = appointmentInputSchema.safeParse(merged);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Certaines informations du rendez-vous sont invalides.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const updated = appointments.update(id, parsed.data);
  response.set('Cache-Control', 'no-store');
  response.json({ appointment: updated });
};

export const deleteApiAdminAppointmentsId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le rendez-vous sélectionné est invalide.' });
    return;
  }
  if (!appointments.delete(id)) {
    response.status(404).json({ error: 'Ce rendez-vous n’existe plus.' });
    return;
  }
  response.status(204).end();
};

export const patchApiAdminAppointmentsIdPaid = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le rendez-vous sélectionné est invalide.' });
    return;
  }
  const parsed = appointmentPaidSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: 'Indiquez si le rendez-vous est encaissé.' });
    return;
  }
  const updated = appointments.markPaid(id, parsed.data.paid);
  if (!updated) {
    response.status(404).json({ error: 'Ce rendez-vous n’existe plus.' });
    return;
  }
  response.set('Cache-Control', 'no-store');
  response.json({ appointment: updated });
};

export const getApiAppointmentsTaken = (request, response) => {
  const month = typeof request.query.month === 'string' ? request.query.month.trim() : '';
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(month);
  let range;
  if (monthMatch) {
    const year = Number(monthMatch[1]);
    const monthIndex = Number(monthMatch[2]) - 1;
    range = {
      from: toDateInputValue(new Date(year, monthIndex, 1)),
      to: toDateInputValue(new Date(year, monthIndex + 1, 0))
    };
  }
  const items = appointments.list(range);
  // On ne renvoie que date/heure/durée des RDV non annulés (créneaux bloqués).
  const taken = items
    .filter((item) => item.status !== 'cancelled')
    .map((item) => ({ date: item.date, time: item.time, duration: item.duration }));
  response.set('Cache-Control', 'no-store');
  response.json({ taken });
};
