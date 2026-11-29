// Expose le contenu public et gere les demandes envoyees par les visiteurs.
import { getContent, createContactRequest, updateContactRequestEmailStatus } from '../database.js';
import { emailIsConfigured, sendContactEmail } from '../services/email.js';
import { contactSchema, contentSchema } from '../validators/schema.js';

export const getApiHealth = (_request, response) => {
  response.json({ ok: true });
};

export const getApiContent = (_request, response) => {
  const content = contentSchema.parse(getContent());
  response.set('Cache-Control', 'no-store');
  response.json(content);
};

export const postApiContact = async (request, response) => {
  const parsed = contactSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Vérifiez les champs du formulaire.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  if (parsed.data.date && getContent().contact.unavailableDates.includes(parsed.data.date)) {
    response.status(400).json({ error: 'Cette date n’est plus disponible. Choisissez une autre date ou laissez le champ vide.' });
    return;
  }
  const inquiryId = createContactRequest(parsed.data);
  if (!emailIsConfigured()) {
    updateContactRequestEmailStatus(inquiryId, 'not_configured');
    response.status(202).json({
      message: 'Votre demande est enregistrée dans l’espace administrateur. La notification par e-mail n’est pas configurée pour le moment.'
    });
    return;
  }
  try {
    await sendContactEmail(parsed.data);
    updateContactRequestEmailStatus(inquiryId, 'sent');
    response.status(202).json({ message: 'Votre demande a bien été envoyée. Tom vous répondra dès que possible.' });
  } catch (error) {
    console.error('Contact email delivery failed:', error.message);
    updateContactRequestEmailStatus(inquiryId, 'failed');
    response.status(202).json({
      message: 'Votre demande est enregistrée dans l’espace administrateur, mais la notification par e-mail n’a pas pu être envoyée.'
    });
  }
};
