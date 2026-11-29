// Gère le suivi interne des dépenses et des justificatifs privés.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';
import { decimalToInteger } from '../utils/money.js';

const money = (cents) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const decimal = (cents) => (cents / 100).toFixed(2);
const rates = [0, 5.5, 10, 20];
const validReceipt = (url) => /^\/api\/admin\/accounting\/receipts\/[a-f0-9]{32}\.(?:pdf|jpg|png|webp|gif|avif)$/.test(url);

export function createExpensesEditor(container, showStatus) {
  let year = String(new Date().getFullYear());
  let entries = [];
  let summary;
  let editing = null;
  let receiptUrl = '';
  let dirty = false;
  let busy = false;

  function confirmDiscard() {
    return !dirty || confirm('Quitter sans enregistrer la dépense en cours ?');
  }

  function drawReceipt() {
    container.querySelector('#expense-receipt-status').innerHTML = validReceipt(receiptUrl)
      ? `<a href="${e(receiptUrl)}" target="_blank" rel="noopener">Voir le justificatif sélectionné</a>
        <button type="button" class="button button--outline button--small" data-action="remove-receipt">Retirer de la dépense</button>`
      : receiptUrl
        ? 'Chemin de justificatif invalide : sélectionnez un nouveau fichier ou retirez-le.'
        : 'Aucun justificatif sélectionné.';
    if (receiptUrl && !validReceipt(receiptUrl)) {
      container.querySelector('#expense-receipt-status').insertAdjacentHTML('beforeend', ' <button type="button" class="button button--outline button--small" data-action="remove-receipt">Retirer de la dépense</button>');
    }
  }

  function drawForm(entry = null) {
    editing = entry;
    receiptUrl = entry?.receipt_url || '';
    dirty = false;
    container.querySelector('#expense-form-container').innerHTML = `<form class="admin-simple-form" data-form="expense">
      <h2>${entry ? 'Modifier la dépense' : 'Ajouter une dépense'}</h2>
      <label>Description <input name="description" maxlength="240" required value="${e(entry?.description || '')}"></label>
      <label>Catégorie <input name="category" maxlength="80" required value="${e(entry?.category || '')}"></label>
      <label>Fournisseur <input name="counterparty" maxlength="160" value="${e(entry?.counterparty || '')}"></label>
      <label>Montant TTC (€) <input name="amount" inputmode="decimal" required value="${entry ? decimal(entry.amount) : ''}"></label>
      <label>TVA indiquée sur le justificatif <select name="vat_rate" required>
        <option value="">Choisir un taux</option>${rates.map((rate) => `<option value="${rate}" ${entry?.vat_rate === rate ? 'selected' : ''}>${e(String(rate).replace('.', ','))} %</option>`).join('')}
      </select></label>
      <label>Date de la dépense <input name="entry_date" type="date" required value="${e(entry?.entry_date || '')}"></label>
      <label>Date de paiement <input name="payment_date" type="date" value="${e(entry?.payment_date || '')}"></label>
      <label>Notes <textarea name="notes" maxlength="2000">${e(entry?.notes || '')}</textarea></label>
      <label>Justificatif PDF ou image <input name="receipt_file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif,image/avif"></label>
      <button type="button" class="button button--outline button--small" data-action="upload">Téléverser le justificatif</button>
      <p id="expense-receipt-status"></p>
      <div class="admin-pagination"><button type="submit" class="button button--dark">Enregistrer la dépense</button>
      ${entry ? '<button type="button" class="button button--outline" data-action="new">Nouvelle dépense</button>' : ''}</div>
    </form>`;
    drawReceipt();
  }

  function drawList() {
    container.querySelector('#expense-summary').textContent =
      `${entries.length} dépense(s) enregistrée(s) en ${year} · ${money(summary.expense.total)} € TTC`;
    container.querySelector('#expense-list').innerHTML = entries.length ? entries.map((entry) => `<article class="inquiry">
      <h3>${e(entry.description)} · ${e(money(entry.amount))} € TTC</h3>
      <p>${e(entry.entry_date)} · ${e(entry.category)}${entry.counterparty ? ` · ${e(entry.counterparty)}` : ''}</p>
      <p>TVA indiquée : ${e(String(entry.vat_rate).replace('.', ','))} % · ${entry.payment_date ? `Payée le ${e(entry.payment_date)}` : 'Date de paiement non renseignée'}</p>
      ${validReceipt(entry.receipt_url) ? `<p><a href="${e(entry.receipt_url)}" target="_blank" rel="noopener">Voir le justificatif</a></p>` : entry.receipt_url ? '<p>Chemin de justificatif invalide.</p>' : ''}
      ${entry.notes ? `<p>${e(entry.notes)}</p>` : ''}
      <div class="admin-pagination"><button type="button" class="button button--outline button--small" data-action="edit" data-id="${entry.id}">Modifier</button>
        <button type="button" class="button button--outline button--small" data-action="delete" data-id="${entry.id}">Supprimer</button></div>
    </article>`).join('') : '<p>Aucune dépense pour cette année.</p>';
  }

  async function loadEntries() {
    const result = await api(`/api/admin/accounting/entries?year=${year}&type=expense`);
    entries = result.entries;
    summary = result.summary;
    container.querySelector('#expense-year').value = year;
    drawList();
  }

  container.addEventListener('input', (event) => {
    if (event.target.closest('[data-form="expense"]')) dirty = true;
  });

  container.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = event.target;
    busy = true;
    try {
      if (form.dataset.form === 'year') {
        const value = form.elements.year.value.trim();
        if (!/^\d{4}$/.test(value) || Number(value) < 1000) throw new Error('Choisissez une année à quatre chiffres.');
        const previous = year;
        year = value;
        try {
          await loadEntries();
        } catch (error) {
          year = previous;
          throw error;
        }
      } else if (form.dataset.form === 'expense') {
        if (form.elements.receipt_file.files.length) throw new Error('Téléversez le justificatif sélectionné ou retirez le fichier avant d’enregistrer.');
        const values = Object.fromEntries(new FormData(form));
        const body = {
          type: 'expense', description: values.description, category: values.category,
          counterparty: values.counterparty, amount: decimalToInteger(values.amount),
          vat_rate: Number(values.vat_rate), entry_date: values.entry_date,
          payment_date: values.payment_date, receipt_url: receiptUrl, notes: values.notes
        };
        await api(editing ? `/api/admin/accounting/entries/${editing.id}` : '/api/admin/accounting/entries', {
          method: editing ? 'PUT' : 'POST', body: JSON.stringify(body)
        });
        year = values.entry_date.slice(0, 4);
        drawForm();
        try {
          await loadEntries();
          showStatus('Dépense enregistrée.');
        } catch (error) {
          showStatus(`Dépense enregistrée, mais actualisation impossible : ${error.message}`, true);
        }
      }
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      busy = false;
    }
  });

  container.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || busy) return;
    const action = button.dataset.action;
    const id = Number(button.dataset.id);
    try {
      if (action === 'upload') {
        const input = container.querySelector('[name="receipt_file"]');
        const file = input.files[0];
        if (!file) throw new Error('Choisissez d’abord un justificatif.');
        const kind = file.type === 'application/pdf' ? 'document' : file.type.startsWith('image/') ? 'image' : '';
        if (!kind) throw new Error('Choisissez un fichier PDF ou une image compatible.');
        const data = new FormData();
        data.append('kind', kind);
        data.append('file', file);
        busy = true;
        receiptUrl = (await api('/api/admin/accounting/receipts', { method: 'POST', body: data })).url;
        input.value = '';
        dirty = true;
        drawReceipt();
        showStatus('Justificatif téléversé. Enregistrez la dépense pour le rattacher.');
      } else if (action === 'remove-receipt') {
        receiptUrl = '';
        dirty = true;
        drawReceipt();
      } else if (action === 'edit' || action === 'new') {
        if (!confirmDiscard()) return;
        drawForm(action === 'edit' ? entries.find((entry) => entry.id === id) : null);
      } else if (action === 'delete') {
        if (editing?.id === id && !confirmDiscard()) return;
        if (!confirm('Supprimer cette dépense du suivi ? Le fichier justificatif ne sera pas supprimé.')) return;
        busy = true;
        await api(`/api/admin/accounting/entries/${id}`, { method: 'DELETE' });
        if (editing?.id === id) drawForm();
        try {
          await loadEntries();
          showStatus('Dépense supprimée du suivi.');
        } catch (error) {
          showStatus(`Dépense supprimée, mais actualisation impossible : ${error.message}`, true);
        }
      }
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      busy = false;
    }
  });

  return {
    async load() {
      busy = true;
      try {
        container.innerHTML = `<div class="editor-section"><h2>Suivi interne des dépenses</h2>
          <p>Ce suivi ne constitue pas une comptabilité officielle ni une déclaration de TVA. Un justificatif téléversé n'est rattaché à une dépense qu'après son enregistrement.</p>
          <form class="admin-pagination" data-form="year"><label>Année <input id="expense-year" name="year" type="number" min="1000" max="9999" required value="${year}"></label>
            <button type="submit" class="button button--outline button--small">Afficher</button></form>
          <p id="expense-summary"></p><div id="expense-list"></div></div>
          <div class="editor-section"><div id="expense-form-container"></div></div>`;
        drawForm();
        await loadEntries();
      } finally {
        busy = false;
      }
    },
    isDirty: () => dirty,
    isBusy: () => busy,
    confirmDiscard
  };
}
