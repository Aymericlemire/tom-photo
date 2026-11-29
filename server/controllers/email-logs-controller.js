// email-logs-controller.js
// Affiche l'historique de tous les emails envoyés (factures, devis, confirmations, etc.)
// Permet de renvoyer manuellement les emails en erreur via l'API.
import { emailLogs, db } from '../database.js';
import { sendInvoiceEmail, sendQuoteEmail } from '../services/email.js';
import { createInvoicePdf } from '../services/invoice-pdf.js';
import { createQuotePdf } from '../services/quote-pdf.js';

/**
 * GET /api/admin/email-logs
 * Récupère l'historique complet des emails et les statistiques
 */
export function getApiAdminEmailLogs(request, response) {
  const logs = emailLogs.list();
  const stats = emailLogs.stats();
  response.set('Cache-Control', 'no-store').json({ logs, stats });
}

/**
 * POST /api/admin/email-logs/:id/resend
 * Renvoie manuellement un email (facture, devis, etc.) qui avait échoué
 */
export async function postApiAdminEmailLogsIdResend(request, response) {
  try {
    const logId = Number(request.params.id);
    const log = emailLogs.getById(logId);

    if (!log) {
      return response.status(404).json({ error: 'Email log not found' });
    }

    // Récupère l'objet original (facture, devis, etc.) selon le type
    let emailData = null;
    let pdf = null;

    if (log.type === 'invoice') {
      const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(log.reference_id);
      if (invoice) {
        emailData = JSON.parse(invoice.snapshot);
        emailData.client_email = invoice.client_email;
        emailData.client_name = invoice.snapshot ? JSON.parse(invoice.snapshot).client_name : '';
        // Génère le PDF
        try {
          pdf = await createInvoicePdf(invoice);
        } catch (e) {
          console.error('PDF generation error:', e);
        }
      }
    } else if (log.type === 'quote') {
      const quote = db.prepare('SELECT * FROM quotes WHERE id = ?').get(log.reference_id);
      if (quote) {
        emailData = {
          number: quote.number,
          client_name: quote.client_name,
          client_email: quote.client_email,
          service: quote.service,
          items: JSON.parse(quote.items || '[]'),
          total: quote.total,
          valid_until: quote.valid_until,
          notes: quote.notes
        };
        // Génère le PDF
        try {
          pdf = await createQuotePdf(quote);
        } catch (e) {
          console.error('PDF generation error:', e);
        }
      }
    } else if (log.type === 'invoice_manual') {
      const invoice = db.prepare('SELECT * FROM invoices WHERE id = ?').get(log.reference_id);
      if (invoice) {
        emailData = JSON.parse(invoice.snapshot);
        emailData.client_email = invoice.client_email;
        emailData.client_name = invoice.snapshot ? JSON.parse(invoice.snapshot).client_name : '';
        try {
          pdf = await createInvoicePdf(invoice);
        } catch (e) {
          console.error('PDF generation error:', e);
        }
      }
    }

    if (!emailData) {
      return response.status(404).json({ error: 'Email data not found' });
    }

    // Envoie l'email
    try {
      if (log.type === 'invoice' || log.type === 'invoice_manual') {
        await sendInvoiceEmail(emailData, process.env, pdf);
      } else if (log.type === 'quote') {
        await sendQuoteEmail(emailData, process.env, pdf);
      } else {
        return response.status(400).json({ error: 'Email type not supported for resend' });
      }

      // Enregistre le nouvel envoi dans les logs
      emailLogs.add({
        type: log.type === 'invoice_manual' ? 'invoice_manual' : log.type,
        recipient_email: emailData.client_email,
        recipient_name: emailData.client_name,
        subject: `Renvoi: ${log.subject}`,
        success: 1,
        sent_at: new Date().toISOString(),
        reference_id: log.reference_id,
        error_message: null
      });

      response.json({ 
        success: true, 
        message: `Email renvoyé avec succès à ${emailData.client_email}` 
      });
    } catch (error) {
      // Enregistre l'erreur
      emailLogs.add({
        type: log.type === 'invoice_manual' ? 'invoice_manual' : log.type,
        recipient_email: emailData.client_email,
        recipient_name: emailData.client_name,
        subject: `Renvoi: ${log.subject}`,
        success: 0,
        sent_at: new Date().toISOString(),
        reference_id: log.reference_id,
        error_message: error.message
      });

      response.status(500).json({ 
        error: error.message,
        message: 'Erreur lors de l\'envoi de l\'email'
      });
    }
  } catch (error) {
    response.status(500).json({ error: error.message });
  }
}
