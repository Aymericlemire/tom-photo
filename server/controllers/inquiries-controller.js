// Gere les demandes de contact et les notifications associees.
import { countContactRequests, listContactRequests, getContactRequest, updateContactRequestStatus, deleteContactRequest, markContactRequestConfirmationSent, markContactRequestReminderSent } from '../database.js';
import { emailIsConfigured, sendConfirmationEmail, sendReminderEmail } from '../services/email.js';
import { contactRequestStatusSchema } from '../validators/schema.js';
import { runDailyReminders } from '../services/reminder-service.js';

export const getApiAdminInquiries = (request, response) => {
  const page = Number(request.query.page || 1);
  if (!Number.isSafeInteger(page) || page < 1) {
    response.status(400).json({ error: 'La page demandée est invalide.' });
    return;
  }
  const limit = 30;
  const offset = (page - 1) * limit;
  if (!Number.isSafeInteger(offset)) {
    response.status(400).json({ error: 'La page demandée est invalide.' });
    return;
  }
  const total = countContactRequests();
  response.set('Cache-Control', 'no-store');
  response.json({
    items: listContactRequests({ limit, offset }),
    total,
    page,
    pageCount: Math.ceil(total / limit)
  });
};

export const patchApiAdminInquiriesId = async (request, response) => {
  const id = Number(request.params.id);
  const parsed = contactRequestStatusSchema.safeParse(request.body?.status);
  if (!Number.isSafeInteger(id) || id < 1 || !parsed.success) {
    response.status(400).json({ error: 'La demande ou son statut est invalide.' });
    return;
  }
  const inquiry = getContactRequest(id);
  if (!inquiry) {
    response.status(404).json({ error: 'Cette demande n’existe plus.' });
    return;
  }
  if (!updateContactRequestStatus(id, parsed.data)) {
    response.status(404).json({ error: 'Cette demande n’existe plus.' });
    return;
  }
  let message = 'Le suivi de la demande a été mis à jour.';

  // Si on vient de CONFIRMER le rendez-vous et qu'on a l'e-mail du client,
  // on envoie automatiquement l'e-mail de confirmation (une seule fois).
  if (parsed.data === 'confirmed' && inquiry.data?.email) {
    if (!inquiry.confirmation_sent_at) {
      if (!emailIsConfigured()) {
        message += ' La confirmation par e-mail n’est pas configurée pour le moment.';
      } else {
        try {
          await sendConfirmationEmail(inquiry.data);
          markContactRequestConfirmationSent(id);
          message += ' Un e-mail de confirmation a été envoyé au client.';
        } catch (error) {
          console.error('Confirmation email delivery failed:', error.message);
          message += ' L’e-mail de confirmation n’a pas pu être envoyé.';
        }
      }
    } else {
      message += ' Un e-mail de confirmation avait déjà été envoyé.';
    }
  }

  response.json({ message });
};

export const deleteApiAdminInquiriesId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'La demande sélectionnée est invalide.' });
    return;
  }
  if (!deleteContactRequest(id)) {
    response.status(404).json({ error: 'Cette demande n’existe plus.' });
    return;
  }
  response.status(204).end();
};

export const postApiAdminInquiriesIdNotify = async (request, response) => {
  const id = Number(request.params.id);
  const kind = request.body?.kind;
  if (!Number.isSafeInteger(id) || id < 1 || !['confirmation', 'reminder'].includes(kind)) {
    response.status(400).json({ error: 'La demande ou le type de notification est invalide.' });
    return;
  }
  const inquiry = getContactRequest(id);
  if (!inquiry || !inquiry.data?.email) {
    response.status(404).json({ error: 'Cette demande n’a pas d’adresse e-mail exploitable.' });
    return;
  }
  if (!emailIsConfigured()) {
    response.status(503).json({ error: 'Le service e-mail n’est pas configuré.' });
    return;
  }
  try {
    if (kind === 'confirmation') {
      await sendConfirmationEmail(inquiry.data);
    } else {
      await sendReminderEmail(inquiry.data);
    }
  } catch (error) {
    console.error('Manual notification delivery failed:', error.message);
    response.status(502).json({ error: 'L’e-mail n’a pas pu être envoyé.' });
    return;
  }
  try {
    const recorded = kind === 'confirmation'
      ? markContactRequestConfirmationSent(id)
      : markContactRequestReminderSent(id);
    if (!recorded) {
      response.status(500).json({ error: 'L’e-mail a été envoyé, mais la demande n’existe plus. Vérifiez avant de renvoyer.' });
      return;
    }
  } catch (error) {
    console.error('Notification sent but could not be recorded:', error.message);
    response.status(500).json({ error: 'L’e-mail a été envoyé, mais son enregistrement a échoué. Vérifiez avant de renvoyer.' });
    return;
  }
  response.json({ message: kind === 'confirmation'
    ? 'L’e-mail de confirmation a été envoyé au client.'
    : 'L’e-mail de rappel a été envoyé au client.' });
};

export const postApiAdminRemindersRun = async (_request, response) => {
  if (!emailIsConfigured()) {
    response.status(503).json({ error: 'Le service e-mail n’est pas configuré.' });
    return;
  }
  const result = await runDailyReminders();
  response.json({ message: `Rappels traités : ${result.sent} envoyé(s), ${result.skipped} ignoré(s).`, ...result });
};
