// Émet les factures à partir de devis acceptés et suit leurs règlements.
import { z } from 'zod';
import { invoices, quotes, emailLogs } from '../database.js';
import { quoteIssuerSchema } from '../validators/schema.js';
import { quoteTotals } from '../utils/quote-totals.js';
import { createInvoicePdf } from '../services/invoice-pdf.js';
import { sendInvoiceEmail } from '../services/email.js';

const invoiceInput = z.object({
  quote_id: z.number().int().positive(),
  customer_type: z.enum(['individual', 'business']),
  customer_siren: z.string().trim().max(20),
  purchase_order: z.string().trim().max(100),
  service_date: z.iso.date(),
  due_date: z.iso.date(),
  discount_terms: z.string().trim().min(1).max(500),
  late_penalties: z.string().trim().max(500),
  tax_notes: z.string().trim().max(1000),
  additional_terms: z.string().trim().max(2000),
  service_only: z.literal(true)
}).strict();
const paymentInput = z.object({
  amount: z.number().int().positive().max(5_000_000_000_000),
  paid_on: z.iso.date(),
  method: z.string().trim().min(1).max(100),
  client_token: z.uuid()
}).strict();
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const validId = (id) => Number.isSafeInteger(id) && id > 0;

export function getApiAdminInvoices(_request, response) {
  response.set('Cache-Control', 'no-store').json({ items: invoices.list() });
}

export async function postApiAdminInvoices(request, response) {
  const parsed = invoiceInput.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: 'Complétez les informations de facturation avec des dates valides.' });
    return;
  }
  const input = parsed.data;
  const quote = quotes.get(input.quote_id);
  if (!quote || quote.status !== 'accepted') {
    response.status(400).json({ error: 'Choisissez un devis accepté et enregistré.' });
    return;
  }
  const issuer = quoteIssuerSchema.safeParse(quote.issuer);
  if (!issuer.success || !/^\d{14}$/.test(issuer.data.registration.replace(/\s/g, '')) || !quote.client_address.trim() || !quote.payment_terms.trim()) {
    response.status(400).json({ error: 'Complétez le nom, l’adresse, le SIRET à 14 chiffres et le numéro de TVA de l’émetteur, ainsi que l’adresse et les conditions du devis.' });
    return;
  }
  if (input.customer_type === 'business' && (!/^\d{9}$/.test(input.customer_siren.replace(/\s/g, '')) || !input.late_penalties)) {
    response.status(400).json({ error: 'Pour un professionnel, renseignez son SIREN à 9 chiffres et les pénalités de retard.' });
    return;
  }
  const issuedOn = today();
  if (input.service_date > issuedOn || input.due_date < issuedOn) {
    response.status(400).json({ error: 'La prestation doit être terminée et l’échéance ne peut pas précéder l’émission.' });
    return;
  }
  if (quote.items.some((item) => item.vat_rate === 0) && !input.tax_notes) {
    response.status(400).json({ error: 'Indiquez le motif applicable aux lignes sans TVA.' });
    return;
  }
  const totals = quoteTotals(quote.items);
  const sequence = invoices.nextSequence();
  const snapshot = {
    ...input, number: `FAC-${String(sequence).padStart(6, '0')}`,
    issued_at: new Date().toISOString(), issued_on: issuedOn, quote_updated_at: quote.updated_at,
    client_name: quote.client_name, client_email: quote.client_email, client_address: quote.client_address,
    payment_terms: quote.payment_terms, issuer: issuer.data, items: quote.items, total: totals.ttc
  };
  const pdf = await createInvoicePdf(snapshot);
  const invoice = invoices.issue(sequence, quote.id, snapshot, pdf);
  
  // Envoi automatique de la facture par email
  try {
    await sendInvoiceEmail(invoice, process.env, pdf);
    emailLogs.log('invoice', 
      { email: invoice.snapshot.client_email, name: invoice.snapshot.client_name },
      `Votre facture ${invoice.number} — Tom Photo`,
      'invoice',
      invoice.id
    );
  } catch (error) {
    emailLogs.logError('invoice',
      { email: invoice.snapshot.client_email, name: invoice.snapshot.client_name },
      `Votre facture ${invoice.number} — Tom Photo`,
      error.message,
      'invoice',
      invoice.id
    );
    // On ne renvoit pas l'erreur pour ne pas bloquer la création de la facture
    console.error(`Erreur lors de l'envoi de la facture ${invoice.number}:`, error.message);
  }
  
  response.set('Cache-Control', 'no-store').status(201).json({ invoice });
}

export function getApiAdminInvoicePdf(request, response) {
  const id = Number(request.params.id);
  if (!validId(id)) {
    response.status(400).json({ error: 'Identifiant de facture invalide.' });
    return;
  }
  const pdf = invoices.getPdf(id);
  if (!pdf) {
    response.status(404).json({ error: 'Cette facture est introuvable.' });
    return;
  }
  const disposition = request.query.preview === '1' ? 'inline' : 'attachment';
  response.set({ 'Cache-Control': 'private, no-store', 'Content-Type': 'application/pdf', 'Content-Disposition': `${disposition}; filename="facture-${id}.pdf"` }).send(pdf);
}

export function postApiAdminInvoicePayment(request, response) {
  const id = Number(request.params.id);
  const parsed = paymentInput.safeParse(request.body);
  if (!validId(id) || !parsed.success) {
    response.status(400).json({ error: 'Renseignez un règlement valide et une date réelle.' });
    return;
  }
  const invoice = invoices.get(id);
  if (!invoice) {
    response.status(404).json({ error: 'Cette facture est introuvable.' });
    return;
  }
  if (parsed.data.paid_on < invoice.snapshot.issued_on || parsed.data.paid_on > today()) {
    response.status(400).json({ error: 'La date du règlement doit être comprise entre l’émission et aujourd’hui.' });
    return;
  }
  const updated = invoices.recordPayment(id, parsed.data);
  response.set('Cache-Control', 'no-store').status(201).json({ invoice: updated });
}

export async function postApiAdminInvoicesSend(request, response) {
  const id = Number(request.params.id);
  if (!validId(id)) {
    response.status(400).json({ error: 'Identifiant de facture invalide.' });
    return;
  }
  const invoice = invoices.get(id);
  if (!invoice) {
    response.status(404).json({ error: 'Cette facture est introuvable.' });
    return;
  }
  try {
    const pdf = invoices.getPdf(id);
    await sendInvoiceEmail(invoice, process.env, pdf);
    emailLogs.log('invoice_manual', 
      { email: invoice.snapshot.client_email, name: invoice.snapshot.client_name },
      `Votre facture ${invoice.number} — Tom Photo`,
      'invoice',
      invoice.id
    );
    response.json({ message: `Facture ${invoice.number} envoyée à ${invoice.snapshot.client_email}.` });
  } catch (error) {
    emailLogs.logError('invoice_manual',
      { email: invoice.snapshot.client_email, name: invoice.snapshot.client_name },
      `Votre facture ${invoice.number} — Tom Photo`,
      error.message,
      'invoice',
      invoice.id
    );
    response.status(error.status || 500).json({ error: error.message });
  }
}
