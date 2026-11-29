// Gere la creation, le suivi et l'envoi des devis.
import { quotes } from '../database.js';
import { emailIsConfigured, sendQuoteEmail } from '../services/email.js';
import { quoteInputSchema, quoteIssuerSchema } from '../validators/schema.js';
import { createQuotePdf } from '../services/quote-pdf.js';

export const getApiAdminQuoteSettings = (_request, response) => {
  response.set('Cache-Control', 'no-store');
  response.json({ issuer: quotes.getIssuer() });
};

export const putApiAdminQuoteSettings = (request, response) => {
  const parsed = quoteIssuerSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: 'Complétez les coordonnées professionnelles du devis.' });
    return;
  }
  quotes.setIssuer(parsed.data);
  response.json({ issuer: parsed.data });
};

export const getApiAdminQuotes = (request, response) => {
  const status = typeof request.query.status === 'string' ? request.query.status.trim() : '';
  response.set('Cache-Control', 'no-store');
  response.json({ items: quotes.list(status ? { status } : {}), stats: quotes.stats() });
};

export const postApiAdminQuotes = (request, response) => {
  const parsed = quoteInputSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Certaines informations du devis sont invalides.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const id = quotes.create({ ...parsed.data, issuer: parsed.data.issuer ?? quotes.getIssuer() });
  response.set('Cache-Control', 'no-store');
  response.status(201).json({ quote: quotes.get(id) });
};

export const patchApiAdminQuotesId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le devis sélectionné est invalide.' });
    return;
  }
  const existing = quotes.get(id);
  if (!existing) {
    response.status(404).json({ error: 'Ce devis n’existe plus.' });
    return;
  }
  // On fusionne avec l'existant puis on revalide l'ensemble (comme les RDV).
  const merged = {
    number: existing.number,
    client_name: existing.client_name,
    client_email: existing.client_email,
    client_phone: existing.client_phone,
    client_address: existing.client_address,
    service: existing.service,
    items: existing.items,
    notes: existing.notes,
    payment_terms: existing.payment_terms,
    issuer: existing.issuer,
    valid_until: existing.valid_until || '',
    status: existing.status,
    ...(request.body || {})
  };
  delete merged.id;
  delete merged.total;
  delete merged.created_at;
  delete merged.updated_at;
  delete merged.sent_at;
  const parsed = quoteInputSchema.safeParse(merged);
  if (!parsed.success) {
    response.status(400).json({
      error: 'Certaines informations du devis sont invalides.',
      fields: parsed.error.issues.map(({ path, message }) => ({ field: path.join('.'), message }))
    });
    return;
  }
  const updated = quotes.update(id, parsed.data);
  response.set('Cache-Control', 'no-store');
  response.json({ quote: updated });
};

export const getApiAdminQuotePdf = async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le devis sélectionné est invalide.' });
    return;
  }
  const quote = quotes.get(id);
  if (!quote) {
    response.status(404).json({ error: 'Ce devis n’existe plus.' });
    return;
  }
  const pdf = await createQuotePdf(quote);
  const disposition = request.query.preview === '1' ? 'inline' : 'attachment';
  response.set({ 'Cache-Control': 'no-store', 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="devis-${id}.pdf"` });
  response.send(pdf);
};

export const deleteApiAdminQuotesId = (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le devis sélectionné est invalide.' });
    return;
  }
  if (!quotes.delete(id)) {
    response.status(404).json({ error: 'Ce devis n’existe plus.' });
    return;
  }
  response.status(204).end();
};

export const postApiAdminQuotesIdSend = async (request, response) => {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Le devis sélectionné est invalide.' });
    return;
  }
  const quote = quotes.get(id);
  if (!quote) {
    response.status(404).json({ error: 'Ce devis n’existe plus.' });
    return;
  }
  if (!emailIsConfigured()) {
    response.status(503).json({ error: 'Le service e-mail n’est pas configuré.' });
    return;
  }
  const pdf = await createQuotePdf(quote);
  try {
    await sendQuoteEmail(quote, process.env, pdf);
  } catch (error) {
    console.error('Quote email delivery failed:', error.message);
    response.status(502).json({ error: 'L’e-mail n’a pas pu être envoyé. Vérifiez la configuration de la messagerie.' });
    return;
  }
  try {
    if (quote.status === 'draft') quotes.update(id, { status: 'sent' });
    const updated = quotes.markSent(id);
    if (!updated) throw new Error('Le devis n’existe plus.');
    response.set('Cache-Control', 'no-store');
    response.json({ quote: updated, message: `Devis ${quote.number} envoyé à ${quote.client_email}.` });
  } catch (error) {
    console.error('Quote sent but could not be recorded:', error.message);
    response.status(500).json({ error: 'Le devis a été envoyé, mais son suivi n’a pas pu être enregistré. Vérifiez avant de renvoyer.' });
  }
};
