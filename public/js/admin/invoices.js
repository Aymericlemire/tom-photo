// Émet les factures de prestations et enregistre leurs règlements.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';
import { decimalToInteger } from '../utils/money.js';

const money = (cents) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const paidAmount = (invoice) => invoice.payments.reduce((sum, payment) => sum + payment.amount, 0);

export function createInvoicesEditor(container, showStatus) {
  let invoices = [];
  let quotes = [];
  let dirty = new Set();
  const paymentTokens = new WeakMap();
  let busy = false;

  function confirmDiscard() {
    return !dirty.size || confirm('Quitter sans enregistrer les informations saisies ?');
  }

  function draw() {
    const invoicedQuoteIds = new Set(invoices.map((invoice) => invoice.quote_id));
    const eligible = quotes.filter((quote) => quote.status === 'accepted' && !invoicedQuoteIds.has(quote.id));
    const total = invoices.reduce((sum, invoice) => sum + invoice.total, 0);
    const paid = invoices.reduce((sum, invoice) => sum + paidAmount(invoice), 0);
    container.innerHTML = `<div class="editor-section">
      <h2>Facturation des prestations</h2>
      <p>Factures TTC : ${e(money(total))} € · Règlements enregistrés : ${e(money(paid))} € · Reste à payer : ${e(money(total - paid))} €</p>
      <p>Une facture définitive par devis accepté, pour une prestation terminée en France. Une facture émise et son PDF ne sont plus modifiables ; les avoirs, acomptes et corrections de règlements ne sont pas encore gérés.</p>
      <p>Les ventes de biens, opérations internationales et autoliquidations ne sont pas prises en charge. La mention TVA sur les débits figure sur chaque facture : vérifiez que cette option s'applique bien à votre activité.</p>
      <p>Vérifiez les mentions avec votre expert-comptable. Ce module ne transmet pas les factures à une plateforme de facturation électronique et ne produit pas de déclaration de TVA.</p>
      <form class="admin-simple-form" data-form="issue">
        <h3>Émettre une facture</h3>
        <label>Devis accepté <select name="quote_id" required><option value="">Choisir un devis</option>${eligible.map((quote) =>
          `<option value="${quote.id}">${e(quote.number)} · ${e(quote.client_name)} · ${e(money(quote.total))} € TTC</option>`).join('')}</select></label>
        <label>Type de client <select name="customer_type" required><option value="individual">Particulier</option><option value="business">Professionnel</option></select></label>
        <label>SIREN du client professionnel <input name="customer_siren" maxlength="20"></label>
        <label>Numéro de bon de commande, si applicable <input name="purchase_order" maxlength="100"></label>
        <label>Date de fin de prestation <input name="service_date" type="date" required></label>
        <label>Date limite de paiement <input name="due_date" type="date" required></label>
        <label>Conditions d’escompte <input name="discount_terms" maxlength="500" required placeholder="Exemple : néant"></label>
        <label>Pénalités de retard pour un professionnel <input name="late_penalties" maxlength="500"></label>
        <label>Motif d’exonération, si une ligne est à 0 % <textarea name="tax_notes" maxlength="1000"></textarea></label>
        <label>Mentions complémentaires applicables <textarea name="additional_terms" maxlength="2000"></textarea></label>
        <label><span><input type="checkbox" name="service_only" required> Je confirme qu'il s'agit uniquement d'une prestation terminée en France et que j'ai vérifié les mentions.</span></label>
        <button class="button button--dark" type="submit">Émettre la facture définitive</button>
      </form></div>
      <div class="editor-section"><h2>Factures émises</h2>
      ${invoices.length ? invoices.map((invoice) => {
        const remaining = invoice.total - paidAmount(invoice);
        return `<article class="inquiry"><h3>${e(invoice.number)} · ${e(invoice.client_name)}</h3>
          <p>Émise le ${e(invoice.snapshot.issued_on)} · Échéance ${e(invoice.snapshot.due_date)}</p>
          <p>Total ${e(money(invoice.total))} € TTC · Encaissé ${e(money(paidAmount(invoice)))} € · Reste ${e(money(remaining))} €</p>
          <div class="admin-pagination"><a class="button button--outline button--small" href="/api/admin/invoices/${invoice.id}/pdf?preview=1" target="_blank" rel="noopener">Voir le PDF</a>
          <a class="button button--outline button--small" href="/api/admin/invoices/${invoice.id}/pdf">Télécharger le PDF</a>
          <button type="button" class="button button--outline button--small" data-action="send-invoice" data-id="${invoice.id}">📧 Envoyer par email</button></div>
          ${invoice.payments.length ? `<p>Règlements enregistrés : ${invoice.payments.map((payment) => `${e(payment.paid_on)} · ${e(money(payment.amount))} € · ${e(payment.method)}`).join(' / ')}</p>` : '<p>Aucun règlement enregistré.</p>'}
          ${remaining > 0 ? `<form class="admin-simple-form" data-form="payment" data-id="${invoice.id}">
            <label>Montant du règlement (€) <input name="amount" inputmode="decimal" required></label>
            <label>Date du règlement <input name="paid_on" type="date" required></label>
            <label>Moyen de paiement <input name="method" maxlength="100" required placeholder="Virement, chèque…"></label>
            <button type="submit" class="button button--outline button--small">Enregistrer le règlement</button>
          </form>` : ''}</article>`;
      }).join('') : '<p>Aucune facture émise.</p>'}</div>`;
  }

  async function refresh() {
    const [invoiceResult, quoteResult] = await Promise.all([api('/api/admin/invoices'), api('/api/admin/quotes')]);
    invoices = invoiceResult.items;
    quotes = quoteResult.items;
    dirty = new Set();
    draw();
  }

  container.addEventListener('input', (event) => {
    const form = event.target.closest('form[data-form]');
    if (form) {
      dirty.add(form);
      if (form.dataset.form === 'payment') paymentTokens.delete(form);
    }
  });
  container.addEventListener('change', (event) => {
    const form = event.target.closest('form[data-form]');
    if (form) {
      dirty.add(form);
      if (form.dataset.form === 'payment') paymentTokens.delete(form);
    }
  });
  container.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = event.target;
    if ([...dirty].some((other) => other !== form) &&
        !confirm('Les saisies non enregistrées des autres formulaires seront perdues. Continuer ?')) return;
    const issue = form.dataset.form === 'issue';
    const message = issue
      ? 'Émettre cette facture définitive ? Son numéro et son PDF ne pourront plus être modifiés ou supprimés dans cet outil.'
      : 'Enregistrer définitivement ce règlement ? Sa correction n’est pas encore disponible dans cet outil.';
    if (!confirm(message)) return;
    busy = true;
    try {
      const values = Object.fromEntries(new FormData(form));
      if (!issue && !paymentTokens.has(form)) paymentTokens.set(form, crypto.randomUUID());
      const result = issue
        ? await api('/api/admin/invoices', { method: 'POST', body: JSON.stringify({ ...values, quote_id: Number(values.quote_id), service_only: values.service_only === 'on' }) })
        : await api(`/api/admin/invoices/${form.dataset.id}/payments`, {
          method: 'POST', body: JSON.stringify({ ...values, amount: decimalToInteger(values.amount), client_token: paymentTokens.get(form) })
        });
      dirty.delete(form);
      try {
        await refresh();
        showStatus(issue ? `Facture ${result.invoice.number} émise.` : 'Règlement enregistré.');
      } catch (error) {
        showStatus(`${issue ? 'Facture émise' : 'Règlement enregistré'}, mais actualisation impossible : ${error.message}`, true);
      }
    } catch (error) {
      showStatus(error instanceof TypeError && !issue
        ? 'Connexion interrompue : vérifiez les règlements enregistrés avant de réessayer.'
        : error.message, true);
    } finally {
      busy = false;
    }
  });
  container.addEventListener('click', async (event) => {
    if (event.target.dataset.action === 'send-invoice') {
      if (busy) return;
      const id = event.target.dataset.id;
      if (!id || !confirm('Envoyer cette facture par email au client ?')) return;
      busy = true;
      try {
        const result = await api(`/api/admin/invoices/${id}/send`, { method: 'POST' });
        await refresh();
        showStatus(result.message);
      } catch (error) {
        showStatus(error.message, true);
      } finally {
        busy = false;
      }
    }
  });
  return {
    async load() {
      busy = true;
      try { await refresh(); } finally { busy = false; }
    },
    isDirty: () => dirty.size > 0,
    isBusy: () => busy,
    confirmDiscard
  };
}
