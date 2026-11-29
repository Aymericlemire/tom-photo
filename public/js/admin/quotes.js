// Gère les coordonnées professionnelles et les devis de l'administration.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';
import { decimalToInteger } from '../utils/money.js';
import { quoteTotals } from '../utils/quote-totals.js';
export { decimalToInteger } from '../utils/money.js';

const labels = { draft: 'Brouillon', sent: 'Envoyé', accepted: 'Accepté', refused: 'Refusé', expired: 'Expiré', cancelled: 'Annulé' };
const money = (cents) => (cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const decimal = (cents) => (cents / 100).toFixed(2);

export function filterQuotes(quotes, search, status) {
  const query = search.trim().toLocaleLowerCase('fr-FR');
  return quotes.filter((quote) =>
    (!status || quote.status === status) &&
    [quote.number, quote.client_name, quote.client_email].some((value) =>
      (value || '').toLocaleLowerCase('fr-FR').includes(query))
  );
}

export function calculateQuoteInputTotals(rows) {
  return quoteTotals(rows.map((row) => ({
    quantity: Number(row.quantity),
    unit_price: decimalToInteger(row.unit_price),
    vat_rate: decimalToInteger(row.vat_rate)
  })));
}

function itemRow(item = {}) {
  return `<div class="quote-item">
    <label>Description <input name="description" maxlength="300" required value="${e(item.description || '')}"></label>
    <label>Quantité <input name="quantity" type="number" min="1" max="1000" step="1" required value="${e(item.quantity ?? 1)}"></label>
    <label>Prix unitaire TTC (€) <input name="unit_price" inputmode="decimal" required value="${item.unit_price === undefined ? '' : decimal(item.unit_price)}"></label>
    <label>TVA (%) <input name="vat_rate" inputmode="decimal" required value="${item.vat_rate == null ? '' : decimal(item.vat_rate)}"></label>
    <button type="button" class="button button--outline button--small" data-action="remove-item">Retirer</button>
  </div>`;
}

export function createQuotesEditor(container, showStatus) {
  let items = [];
  let stats;
  let catalog = [];
  let clients = [];
  let issuer = null;
  let editing = null;
  let editingIssuer = null;
  let dirtyQuote = false;
  let dirtySettings = false;
  let dirtyCatalog = false;
  let editingCatalog = null;
  let busy = false;

  function showWorkspace(name) {
    container.querySelectorAll('[data-quote-panel]').forEach((panel) => {
      panel.hidden = panel.dataset.quotePanel !== name;
    });
    container.querySelectorAll('[data-quote-workspace]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.quoteWorkspace === name));
    });
  }

  function confirmDiscard() {
    return !(dirtyQuote || dirtySettings || dirtyCatalog) || confirm('Quitter sans enregistrer les modifications en cours ?');
  }

  function catalogOptions() {
    return `<option value="">Choisir une prestation</option>${catalog.map((item) =>
      `<option value="${item.id}">${e(item.description)} · ${e(money(item.unit_price))} € TTC · ${e(decimal(item.vat_rate))} % TVA</option>`).join('')}`;
  }

  function drawCatalog() {
    const item = editingCatalog || {};
    container.querySelector('#quote-catalog').innerHTML = `<h2>Catalogue des prestations</h2>
      <p>Les modifications du catalogue ne changent pas les devis déjà enregistrés.</p>
      <form class="admin-simple-form" data-form="catalog">
        <label>Description <input name="description" maxlength="300" required value="${e(item.description || '')}"></label>
        <label>Prix unitaire TTC (€) <input name="unit_price" inputmode="decimal" required value="${item.unit_price === undefined ? '' : decimal(item.unit_price)}"></label>
        <label>TVA (%) <input name="vat_rate" inputmode="decimal" required value="${item.vat_rate === undefined ? '' : decimal(item.vat_rate)}"></label>
        <div class="admin-pagination"><button type="submit" class="button button--dark">${editingCatalog ? 'Enregistrer la prestation' : 'Ajouter au catalogue'}</button>
        ${editingCatalog ? '<button type="button" class="button button--outline" data-action="catalog-cancel">Annuler</button>' : ''}</div>
      </form>
      <div>${catalog.length ? catalog.map((entry) => `<article class="inquiry">
        <strong>${e(entry.description)}</strong><p>${e(money(entry.unit_price))} € TTC · TVA ${e(decimal(entry.vat_rate))} %</p>
        <div class="admin-pagination"><button type="button" class="button button--outline button--small" data-action="catalog-edit" data-id="${entry.id}">Modifier</button>
        <button type="button" class="button button--outline button--small" data-action="catalog-delete" data-id="${entry.id}">Supprimer</button></div>
      </article>`).join('') : '<p>Aucune prestation enregistrée.</p>'}</div>`;
    const select = container.querySelector('#quote-catalog-choice');
    if (select) {
      const selected = select.value;
      select.innerHTML = catalogOptions();
      if (catalog.some((entry) => String(entry.id) === selected)) select.value = selected;
    }
  }

  function drawSettings() {
    const data = issuer || {};
    container.querySelector('#quote-settings').innerHTML = `<form class="admin-simple-form" data-form="settings">
      <label>Nom professionnel <input name="name" maxlength="160" required value="${e(data.name || '')}"></label>
      <label>Adresse professionnelle <textarea name="address" maxlength="500" required>${e(data.address || '')}</textarea></label>
      <label>Immatriculation (SIRET ou autre) <input name="registration" maxlength="160" required value="${e(data.registration || '')}"></label>
      <label>Numéro de TVA <input name="vat_number" maxlength="100" required value="${e(data.vat_number || '')}"></label>
      <button class="button button--dark" type="submit">Enregistrer les coordonnées</button>
    </form>`;
  }

  function drawForm(quote = null) {
    editing = quote;
    editingIssuer = quote ? quote.issuer : issuer;
    dirtyQuote = false;
    const rows = quote?.items?.length ? quote.items : [{}];
    container.querySelector('#quote-form-container').innerHTML = `<form class="admin-simple-form quote-editor" data-form="quote">
      <h2>${quote ? `Modifier ${e(quote.number)}` : 'Créer un devis'}</h2>
      ${quote?.sent_at ? '<p>Un PDF a déjà été envoyé : les modifications ne changent pas le document transmis au client.</p>' : ''}
      <p>Les prix sont saisis TTC. Le taux de TVA doit être indiqué pour chaque ligne.</p>
      <div class="quote-form-columns"><section class="quote-form-card">
      <h3>Client</h3>
      <label>Client existant <select id="quote-client-choice"><option value="">Choisir un client</option>${clients.map((client) =>
        `<option value="${client.id}">${e(client.name)}${client.email ? ` · ${e(client.email)}` : ''}</option>`).join('')}</select></label>
      <button type="button" class="button button--outline button--small" data-action="use-client">Utiliser ce client</button>
      <label>Nom du client <input name="client_name" maxlength="100" required value="${e(quote?.client_name || '')}"></label>
      <label>E-mail du client <input name="client_email" type="email" maxlength="254" required value="${e(quote?.client_email || '')}"></label>
      <label>Téléphone <input name="client_phone" maxlength="40" value="${e(quote?.client_phone || '')}"></label>
      <label>Adresse du client <textarea name="client_address" maxlength="500" required>${e(quote?.client_address || '')}</textarea></label>
      </section><section class="quote-form-card">
      <h3>Détails et conditions</h3>
      <label>Prestation <input name="service" maxlength="100" value="${e(quote?.service || '')}"></label>
      <label>Valable jusqu’au <input name="valid_until" type="date" required value="${e(quote?.valid_until || '')}"></label>
      <label>Conditions de paiement <textarea name="payment_terms" maxlength="1000" required>${e(quote?.payment_terms || '')}</textarea></label>
      <label>Notes et conditions complémentaires <textarea name="notes" maxlength="2000">${e(quote?.notes || '')}</textarea></label>
      <p>Coordonnées professionnelles : <span id="quote-issuer-status">${editingIssuer ? (quote ? 'enregistrées dans ce devis' : 'prêtes pour le nouveau devis') : 'à renseigner'}</span>.
        <button type="button" class="button button--outline button--small" data-action="use-issuer">Utiliser les coordonnées enregistrées</button></p>
      </section></div>
      <section class="quote-form-card">
      <h3>Lignes du devis</h3>
      <label>Prestation du catalogue <select id="quote-catalog-choice">${catalogOptions()}</select></label>
      <button type="button" class="button button--outline button--small" data-action="add-catalog-item">Ajouter la prestation choisie</button>
      <div id="quote-items">${rows.map(itemRow).join('')}</div>
      <button type="button" class="button button--outline button--small" data-action="add-item">Ajouter une ligne</button>
      <div id="quote-live-totals" class="quote-live-totals" aria-live="polite"></div>
      </section>
      <div class="admin-pagination"><button class="button button--dark" type="submit">Enregistrer le devis</button>
      ${quote ? '<button type="button" class="button button--outline" data-action="new">Nouveau devis</button>' : ''}</div>
    </form>`;
    drawLiveTotals();
  }

  function drawLiveTotals() {
    const target = container.querySelector('#quote-live-totals');
    let totals;
    try {
      const rows = [...container.querySelectorAll('.quote-item')].map((row) => ({
        quantity: row.querySelector('[name="quantity"]').value,
        unit_price: row.querySelector('[name="unit_price"]').value,
        vat_rate: row.querySelector('[name="vat_rate"]').value
      }));
      totals = calculateQuoteInputTotals(rows);
    } catch (error) {
      target.textContent = 'Renseignez des quantités, prix et taux de TVA valides pour calculer les totaux.';
      return;
    }
    target.innerHTML = `<span>HT <strong>${e(money(totals.ht))} €</strong></span>
      <span>TVA <strong>${e(money(totals.vat))} €</strong></span>
      <span>Total TTC <strong>${e(money(totals.ttc))} €</strong></span>`;
  }

  function drawList() {
    const search = container.querySelector('#quote-search').value;
    const status = container.querySelector('#quote-status-filter').value;
    const visible = filterQuotes(items, search, status);
    container.querySelector('#quote-list-count').textContent = `${visible.length} devis affiché(s) sur ${items.length}`;
    container.querySelector('#quotes-list').innerHTML = visible.length ? visible.map((quote) => `<article class="inquiry">
      <h3>${e(quote.number)} · ${e(quote.client_name)}</h3>
      <p>${e(labels[quote.status] || quote.status)} · ${e(money(quote.total))} € TTC${quote.sent_at ? ` · Dernier envoi : ${e(new Date(quote.sent_at).toLocaleString('fr-FR'))}` : ''}</p>
      <label>Suivi <select data-status="${quote.id}" aria-label="Statut du devis ${e(quote.number)}">${Object.entries(labels).map(([key, label]) => `<option value="${key}" ${key === quote.status ? 'selected' : ''}>${e(label)}</option>`).join('')}</select></label>
      <div class="admin-pagination">
        <button type="button" class="button button--outline button--small" data-action="edit" data-id="${quote.id}">Modifier</button>
        <a class="button button--outline button--small" href="/api/admin/quotes/${quote.id}/pdf?preview=1" target="_blank" rel="noopener">Voir le PDF enregistré</a>
        <button type="button" class="button button--outline button--small" data-action="pdf" data-id="${quote.id}">Télécharger le PDF</button>
        <button type="button" class="button button--outline button--small" data-action="send" data-id="${quote.id}">Envoyer par e-mail</button>
        <button type="button" class="button button--outline button--small" data-action="delete" data-id="${quote.id}">Supprimer</button>
      </div></article>`).join('') : `<p>${items.length ? 'Aucun devis ne correspond à ces filtres.' : 'Aucun devis enregistré.'}</p>`;
  }

  function drawSummary() {
    const summary = (status, title) => {
      const missing = stats.ht_unavailable[status];
      return `<article class="quote-summary__card"><h3>${title}</h3>
        <p>${stats[status]} devis · ${e(money(stats.amounts[status]))} € TTC</p>
        <p>${missing ? 'HT calculable' : 'Total HT'} : ${e(money(stats.amounts_ht[status]))} €</p>
        ${missing ? `<small>HT indisponible pour ${missing} devis : données ou taux de TVA manquants.</small>` : ''}
      </article>`;
    };
    container.querySelector('#quote-summary').innerHTML = `<h2>Suivi des montants</h2>
      <p>Tous les devis enregistrés. Ces montants ne représentent pas nécessairement des sommes facturées ou encaissées.</p>
      <div class="quote-summary">${summary('sent', 'Devis envoyés en attente')}${summary('accepted', 'Devis acceptés')}</div>`;
  }

  async function loadList() {
    const result = await api('/api/admin/quotes');
    items = result.items;
    stats = result.stats;
    drawList();
    drawSummary();
  }

  async function download(id) {
    const response = await fetch(`/api/admin/quotes/${id}/pdf`, { credentials: 'same-origin' });
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.error || `Erreur HTTP ${response.status}`);
    }
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = `devis-${id}.pdf`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  container.addEventListener('input', (event) => {
    if (event.target.closest('[data-form="settings"]')) dirtySettings = true;
    if (event.target.closest('[data-form="quote"]')) {
      dirtyQuote = true;
      if (event.target.closest('.quote-item')) drawLiveTotals();
    }
    if (event.target.closest('[data-form="catalog"]')) dirtyCatalog = true;
    if (event.target.id === 'quote-search') drawList();
  });

  container.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const form = event.target;
    busy = true;
    try {
      if (form.dataset.form === 'settings') {
        issuer = (await api('/api/admin/quote-settings', {
          method: 'PUT', body: JSON.stringify(Object.fromEntries(new FormData(form)))
        })).issuer;
        dirtySettings = false;
        showStatus('Coordonnées professionnelles enregistrées.');
      } else if (form.dataset.form === 'catalog') {
        const values = Object.fromEntries(new FormData(form));
        const body = {
          description: values.description,
          unit_price: decimalToInteger(values.unit_price),
          vat_rate: decimalToInteger(values.vat_rate)
        };
        await api(editingCatalog ? `/api/admin/quote-catalog/${editingCatalog.id}` : '/api/admin/quote-catalog', {
          method: editingCatalog ? 'PUT' : 'POST', body: JSON.stringify(body)
        });
        dirtyCatalog = false;
        editingCatalog = null;
        drawCatalog();
        try {
          catalog = (await api('/api/admin/quote-catalog')).items;
          drawCatalog();
          showStatus('Prestation enregistrée dans le catalogue.');
        } catch (error) {
          showStatus(`Prestation enregistrée, mais actualisation impossible : ${error.message}`, true);
        }
      } else if (form.dataset.form === 'quote') {
        if (dirtySettings) throw new Error('Enregistrez d’abord les coordonnées professionnelles modifiées.');
        const values = Object.fromEntries(new FormData(form));
        const lines = [...form.querySelectorAll('.quote-item')].map((row) => ({
          description: row.querySelector('[name="description"]').value,
          quantity: Number(row.querySelector('[name="quantity"]').value),
          unit_price: decimalToInteger(row.querySelector('[name="unit_price"]').value),
          vat_rate: decimalToInteger(row.querySelector('[name="vat_rate"]').value)
        }));
        const body = {
          client_name: values.client_name, client_email: values.client_email, client_phone: values.client_phone,
          client_address: values.client_address, service: values.service, valid_until: values.valid_until,
          payment_terms: values.payment_terms, notes: values.notes, items: lines,
          issuer: editing ? editingIssuer : issuer, status: editing?.status || 'draft'
        };
        if (!body.issuer) throw new Error('Enregistrez les coordonnées professionnelles avant de créer le devis.');
        await api(editing ? `/api/admin/quotes/${editing.id}` : '/api/admin/quotes', {
          method: editing ? 'PATCH' : 'POST', body: JSON.stringify(body)
        });
        dirtyQuote = false;
        drawForm();
        try {
          await loadList();
          container.querySelector('#quote-search').value = '';
          container.querySelector('#quote-status-filter').value = '';
          drawList();
          showWorkspace('list');
          showStatus('Devis enregistré.');
        } catch (error) {
          showStatus(`Devis enregistré, mais actualisation impossible : ${error.message}`, true);
        }
      }
    } catch (error) {
      showStatus(error.message, true);
    } finally {
      busy = false;
    }
  });

  container.addEventListener('change', async (event) => {
    if (event.target.id === 'quote-status-filter') {
      drawList();
      return;
    }
    const select = event.target.closest('select[data-status]');
    if (!select || busy) return;
    busy = true;
    try {
      const result = await api(`/api/admin/quotes/${select.dataset.status}`, { method: 'PATCH', body: JSON.stringify({ status: select.value }) });
      if (editing?.id === result.quote.id) editing.status = result.quote.status;
      await loadList();
      showStatus('Statut du devis enregistré.');
    } catch (error) {
      showStatus(error.message, true);
      const quote = items.find((item) => item.id === Number(select.dataset.status));
      if (quote) select.value = quote.status;
    } finally {
      busy = false;
    }
  });

  container.addEventListener('click', async (event) => {
    const workspaceButton = event.target.closest('button[data-quote-workspace]');
    if (workspaceButton) {
      if (!busy) showWorkspace(workspaceButton.dataset.quoteWorkspace);
      return;
    }
    const button = event.target.closest('button[data-action]');
    if (!button || busy) return;
    const action = button.dataset.action;
    const id = Number(button.dataset.id);
    try {
      if (action === 'add-item') {
        const rows = container.querySelectorAll('.quote-item');
        if (rows.length >= 50) throw new Error('Un devis peut contenir au maximum 50 lignes.');
        container.querySelector('#quote-items').insertAdjacentHTML('beforeend', itemRow());
        dirtyQuote = true;
        drawLiveTotals();
      } else if (action === 'add-catalog-item') {
        const selected = Number(container.querySelector('#quote-catalog-choice').value);
        const item = catalog.find((entry) => entry.id === selected);
        if (!item) throw new Error('Choisissez une prestation dans le catalogue.');
        const rows = container.querySelectorAll('.quote-item');
        const emptyFirstRow = rows.length === 1 &&
          ['description', 'unit_price', 'vat_rate'].every((field) => !rows[0].querySelector(`[name="${field}"]`).value.trim()) &&
          rows[0].querySelector('[name="quantity"]').value === '1';
        if (emptyFirstRow) rows[0].outerHTML = itemRow(item);
        else {
          if (rows.length >= 50) throw new Error('Un devis peut contenir au maximum 50 lignes.');
          container.querySelector('#quote-items').insertAdjacentHTML('beforeend', itemRow(item));
        }
        dirtyQuote = true;
        drawLiveTotals();
      } else if (action === 'use-client') {
        const selected = Number(container.querySelector('#quote-client-choice').value);
        const client = clients.find((entry) => entry.id === selected);
        if (!client) throw new Error('Choisissez un client existant.');
        const form = container.querySelector('[data-form="quote"]');
        const fields = ['client_name', 'client_email', 'client_phone'];
        if (fields.some((field) => form.elements[field].value) &&
            !confirm('Remplacer le nom, l’e-mail et le téléphone saisis par les coordonnées de ce client ?')) return;
        form.elements.client_name.value = client.name;
        form.elements.client_email.value = client.email;
        form.elements.client_phone.value = client.phone;
        dirtyQuote = true;
      } else if (action === 'catalog-edit' || action === 'catalog-cancel') {
        if (dirtyCatalog && !confirm('Abandonner les modifications de la prestation en cours ?')) return;
        editingCatalog = action === 'catalog-edit' ? catalog.find((entry) => entry.id === id) : null;
        dirtyCatalog = false;
        drawCatalog();
      } else if (action === 'catalog-delete') {
        if (dirtyCatalog && !confirm('Abandonner les modifications de la prestation en cours ?')) return;
        if (!confirm('Supprimer cette prestation du catalogue ? Les devis enregistrés ne seront pas modifiés.')) return;
        busy = true;
        await api(`/api/admin/quote-catalog/${id}`, { method: 'DELETE' });
        editingCatalog = null;
        dirtyCatalog = false;
        try {
          catalog = (await api('/api/admin/quote-catalog')).items;
          drawCatalog();
          showStatus('Prestation supprimée du catalogue.');
        } catch (error) {
          showStatus(`Prestation supprimée, mais actualisation impossible : ${error.message}`, true);
        }
      } else if (action === 'remove-item') {
        if (container.querySelectorAll('.quote-item').length <= 1) throw new Error('Le devis doit conserver au moins une ligne.');
        button.closest('.quote-item').remove();
        dirtyQuote = true;
        drawLiveTotals();
      } else if (action === 'use-issuer') {
        if (!issuer || dirtySettings) throw new Error('Enregistrez d’abord les coordonnées professionnelles.');
        editingIssuer = { ...issuer };
        dirtyQuote = true;
        container.querySelector('#quote-issuer-status').textContent = 'prêtes à être enregistrées dans ce devis';
      } else if (action === 'edit' || action === 'new') {
        if (dirtyQuote && !confirm('Abandonner les modifications du devis en cours ?')) return;
        drawForm(action === 'edit' ? items.find((item) => item.id === id) : null);
        showWorkspace('editor');
        container.querySelector('[data-form="quote"] h2').scrollIntoView({ block: 'start' });
      } else {
        if (dirtyQuote && editing?.id === id) throw new Error('Enregistrez les modifications du devis avant cette action.');
        if (action === 'send' && !confirm('Envoyer ce devis PDF au client ?')) return;
        if (action === 'delete' && !confirm('Supprimer définitivement ce devis ?')) return;
        busy = true;
        if (action === 'pdf') await download(id);
        if (action === 'send' || action === 'delete') {
          const result = await api(`/api/admin/quotes/${id}${action === 'send' ? '/send' : ''}`, { method: action === 'send' ? 'POST' : 'DELETE' });
          if (editing?.id === id) drawForm();
          const message = action === 'send' ? result.message : 'Devis supprimé.';
          try {
            await loadList();
            showStatus(message);
          } catch (error) {
            showStatus(`${message} Actualisation impossible : ${error.message}`, true);
          }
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
        const [settings, quotes, catalogResult, crmResult] = await Promise.all([
          api('/api/admin/quote-settings'), api('/api/admin/quotes'),
          api('/api/admin/quote-catalog'), api('/api/admin/crm')
        ]);
        issuer = settings.issuer;
        items = quotes.items;
        stats = quotes.stats;
        catalog = catalogResult.items;
        clients = crmResult.items;
        dirtySettings = false;
        dirtyCatalog = false;
        editingCatalog = null;
        container.innerHTML = `<div class="quote-workspace-nav" aria-label="Espace devis">
          <button type="button" data-quote-workspace="list" aria-pressed="true">Mes devis</button>
          <button type="button" data-quote-workspace="editor" aria-pressed="false">Éditeur</button>
          <button type="button" data-quote-workspace="catalog" aria-pressed="false">Catalogue</button>
          <button type="button" data-quote-workspace="settings" aria-pressed="false">Coordonnées</button>
        </div>
        <div data-quote-panel="list">
          <div class="editor-section" id="quote-summary"></div>
          <div class="editor-section"><div class="quote-list-heading"><div><h2>Devis enregistrés</h2>
            <p>Retrouvez et suivez vos devis.</p></div>
            <button type="button" class="button button--dark" data-action="new">Créer un devis</button></div>
            <div class="quote-filters">
              <label>Rechercher <input id="quote-search" type="search" placeholder="Client, e-mail ou numéro"></label>
              <label>Statut <select id="quote-status-filter"><option value="">Tous les statuts</option>${Object.entries(labels).map(([key, label]) => `<option value="${key}">${e(label)}</option>`).join('')}</select></label>
            </div><p id="quote-list-count" aria-live="polite"></p><div id="quotes-list"></div></div>
        </div>
        <div class="editor-section" data-quote-panel="settings" hidden><h2>Coordonnées professionnelles</h2><div id="quote-settings"></div></div>
        <div class="editor-section" id="quote-catalog" data-quote-panel="catalog" hidden></div>
        <div class="editor-section" data-quote-panel="editor" hidden><div id="quote-form-container"></div></div>`;
        drawSettings();
        drawForm();
        drawCatalog();
        drawList();
        drawSummary();
      } finally {
        busy = false;
      }
    },
    isDirty: () => dirtyQuote || dirtySettings || dirtyCatalog,
    isBusy: () => busy,
    confirmDiscard
  };
}
