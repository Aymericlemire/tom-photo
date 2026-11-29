// Gere la connexion, la navigation et les contenus du panneau d'administration.
import { api } from './services/api.js';
import { escapeText } from './utils/escape-text.js';
import { createGalleryEditor } from './admin/gallery-editor.js';
import { createCrm } from './admin/crm.js';
import { createQuotesEditor } from './admin/quotes.js';
import { createExpensesEditor } from './admin/expenses.js';
import { createInvoicesEditor } from './admin/invoices.js';
import { createFinanceDashboard } from './admin/finance-dashboard.js';
import { createActivityDashboard } from './admin/activity-dashboard.js';
import { createReservationsEditor } from './admin/calendar.js';
import { createEmailsPanel } from './admin/emails.js';
import { createTasksPanel } from './admin/tasks.js';

const login = document.querySelector('#login');
const loginView = document.querySelector('#login-view');
const dashboard = document.querySelector('#dashboard');
const status = document.querySelector('#status');
const statusBanner = document.querySelector('#status-banner');
const contentForm = document.querySelector('#content-form');
let currentPage = 1;
let pageCount = 0;
let inquiryCountOnPage = 0;
const galleryEditor = createGalleryEditor(document.querySelector('#gallery-editor'), showStatus);
const crm = createCrm(document.querySelector('#crm-editor'), showStatus);
const quotesEditor = createQuotesEditor(document.querySelector('#quotes-editor'), showStatus);
const expensesEditor = createExpensesEditor(document.querySelector('#expenses-editor'), showStatus);
const invoicesEditor = createInvoicesEditor(document.querySelector('#invoices-editor'), showStatus);
const reservationsEditor = createReservationsEditor(document.querySelector('#calendar-editor'), showStatus);
const emailsPanel = createEmailsPanel(document.querySelector('#emails-editor'), showStatus);
const tasksPanel = createTasksPanel();
const financeDashboard = createFinanceDashboard(document.querySelector('#finance-dashboard'));
const activityDashboard = createActivityDashboard(document.querySelector('#activity-dashboard'));
let statusTimer;
let navigating = false;

function showStatus(message, isError = false, persistent = false) {
  clearTimeout(statusTimer);
  status.textContent = message;
  statusBanner.classList.toggle('is-error', isError);
  statusBanner.hidden = false;
  if (!isError && !persistent) statusTimer = setTimeout(() => { statusBanner.hidden = true; }, 5000);
}

document.querySelector('#dismiss-status').addEventListener('click', () => {
  clearTimeout(statusTimer);
  statusBanner.hidden = true;
});

async function loadContent() {
  const content = await api('/api/admin/content');
  contentForm.elements.brand.value = content.site.brand;
  contentForm.elements.tagline.value = content.site.tagline;
  contentForm.elements.title.value = content.home.title;
  contentForm.elements.subtitle.value = content.home.subtitle;
  document.querySelector('#admin-logo').src = content.site.logo;
  document.querySelector('#admin-brand').textContent = content.site.brand;
  document.querySelector('#top-brand').textContent = content.site.brand;
  document.querySelector('#welcome').textContent = `Bonjour, ${content.site.brand}`;
  const statistics = [
    [content.gallery.cards.filter((card) => card.type !== 'video').length, 'Photos', 'dans votre galerie', '▧'],
    [content.gallery.categories.length, 'Albums', 'pour organiser vos images', '▤'],
    [content.gallery.cards.filter((card) => card.type === 'video').length, 'Vidéos', 'dans votre galerie', '▷'],
    [content.home.testimonials.length, 'Témoignages', 'partagés sur votre site', '“']
  ];
  document.querySelector('#admin-stats').innerHTML = statistics.map(([count, label, detail, icon]) =>
    `<article class="dashboard-stat"><span class="dashboard-stat__icon" aria-hidden="true">${escapeText(icon)}</span><div><strong>${count}</strong><span>${escapeText(label)}</span></div><small>${escapeText(detail)}</small></article>`
  ).join('');
}

async function loadInquiries() {
  const result = await api(`/api/admin/inquiries?page=${currentPage}`);
  pageCount = result.pageCount;
  inquiryCountOnPage = result.items.length;
  const labels = { new: 'Nouvelle', contacted: 'Contactée', confirmed: 'Confirmée', closed: 'Terminée' };
  document.querySelector('#inquiries').innerHTML = result.items.length
    ? result.items.map((item) => `
      <article class="inquiry">
        <h3>${escapeText(item.data.name)} — ${escapeText(item.data.service)}</h3>
        <p>${escapeText(item.data.email)} ${escapeText(item.data.phone)}</p>
        <p>${escapeText(item.data.location)}</p>
        ${item.data.date ? `<p>Date souhaitée : ${escapeText(item.data.date)} ${escapeText(item.data.time)}</p>` : ''}
        <p>${escapeText(item.data.message)}</p>
        <p>Reçue le ${escapeText(new Date(item.created_at).toLocaleString('fr-FR'))}</p>
        <label>Suivi
          <select data-id="${item.id}" data-previous="${escapeText(item.status)}" aria-label="Suivi de la demande de ${escapeText(item.data.name)}">
            ${Object.entries(labels).map(([value, label]) => `
              <option value="${value}" ${item.status === value ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
        </label>
        <p>Confirmation : ${item.confirmation_sent_at ? `envoyée le ${escapeText(new Date(item.confirmation_sent_at).toLocaleString('fr-FR'))}` : 'non envoyée'} · Dernier rappel : ${item.reminder_sent_at ? `envoyé le ${escapeText(new Date(item.reminder_sent_at).toLocaleString('fr-FR'))}` : 'non envoyé'}</p>
        <div class="admin-pagination">
          <button type="button" class="button button--outline button--small" data-action="confirmation" data-id="${item.id}">Envoyer la confirmation</button>
          <button type="button" class="button button--outline button--small" data-action="reminder" data-id="${item.id}">Envoyer un rappel</button>
          <button type="button" class="button button--outline button--small" data-action="delete" data-id="${item.id}">Supprimer</button>
        </div>
      </article>`).join('')
    : '<p>Aucune demande sur cette page.</p>';
  document.querySelector('#page-label').textContent = `Page ${currentPage} sur ${Math.max(1, pageCount)} (${result.total} demandes)`;
  document.querySelector('#previous').disabled = currentPage <= 1;
  document.querySelector('#next').disabled = currentPage >= pageCount;
}

async function openDashboard() {
  await Promise.all([loadContent(), loadInquiries()]);
  loginView.hidden = true;
  dashboard.hidden = false;
  await Promise.all([financeDashboard.load(), activityDashboard.load()]);
}

login.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(login)))
    });
    login.reset();
    await openDashboard();
    showStatus('Connexion réussie.');
  } catch (error) {
    showStatus(error.message, true);
  }
});

document.querySelector('#logout').addEventListener('click', async () => {
  if (galleryEditor.isBusy() || crm.isBusy() || quotesEditor.isBusy() || expensesEditor.isBusy() || invoicesEditor.isBusy() || reservationsEditor.isBusy() || emailsPanel.isBusy() || tasksPanel.isBusy() || financeDashboard.isBusy() || activityDashboard.isBusy() || navigating) {
    showStatus('Attendez la fin de l’opération en cours.', true);
    return;
  }
  if (!document.querySelector('#section-gallery').hidden && galleryEditor.isDirty()
      && !confirm('Se déconnecter sans enregistrer la galerie ?')) return;
  if (!document.querySelector('#section-crm').hidden && !crm.confirmDiscard()) return;
  if (!document.querySelector('#section-quotes').hidden && !quotesEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-expenses').hidden && !expensesEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-invoices').hidden && !invoicesEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-reservations').hidden && !reservationsEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-emails').hidden && !emailsPanel.confirmDiscard()) return;
  if (!document.querySelector('#section-tasks').hidden && !tasksPanel.confirmDiscard()) return;
  try {
    await api('/api/admin/logout', { method: 'POST' });
    dashboard.hidden = true;
    loginView.hidden = false;
    document.querySelector('#section-gallery').hidden = true;
    document.querySelector('#section-crm').hidden = true;
    document.querySelector('#section-quotes').hidden = true;
    document.querySelector('#section-expenses').hidden = true;
    document.querySelector('#section-invoices').hidden = true;
    document.querySelector('#section-reservations').hidden = true;
    document.querySelector('#section-emails').hidden = true;
    document.querySelector('#section-tasks').hidden = true;
    financeDashboard.clear();
    activityDashboard.clear();
    document.querySelector('#crm-editor').replaceChildren();
    await showSection('overview');
    showStatus('Vous êtes déconnecté.');
  } catch (error) {
    showStatus(error.message, true);
  }
});

contentForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  try {
    const content = await api('/api/admin/content');
    const fields = Object.fromEntries(new FormData(contentForm));
    content.site.brand = fields.brand;
    content.site.tagline = fields.tagline;
    content.home.title = fields.title;
    content.home.subtitle = fields.subtitle;
    await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(content) });
    await loadContent();
    showStatus('Les textes ont été enregistrés.');
  } catch (error) {
    showStatus(error.message, true);
  }
});

document.querySelector('#inquiries').addEventListener('change', async (event) => {
  const select = event.target.closest('select[data-id]');
  if (!select) return;
  if (select.value === 'confirmed' && !confirm('Confirmer cette demande peut envoyer un e-mail au client. Continuer ?')) {
    select.value = select.dataset.previous;
    return;
  }
  select.disabled = true;
  try {
    const result = await api(`/api/admin/inquiries/${select.dataset.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: select.value })
    });
    showStatus(result.message, false, true);
    await loadInquiries();
  } catch (error) {
    showStatus(error.message, true);
    try {
      await loadInquiries();
    } catch (reloadError) {
      showStatus(`${error.message} Rechargement impossible : ${reloadError.message}`, true);
    }
  } finally {
    select.disabled = false;
  }
});

document.querySelector('#inquiries').addEventListener('click', async (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const action = button.dataset.action;
  const question = action === 'delete'
    ? 'Supprimer définitivement cette demande ?'
    : `Envoyer un e-mail de ${action === 'confirmation' ? 'confirmation' : 'rappel'} au client ?`;
  if (!confirm(question)) return;
  button.disabled = true;
  let successMessage = '';
  try {
    const url = `/api/admin/inquiries/${button.dataset.id}`;
    if (action === 'delete') {
      await api(url, { method: 'DELETE' });
      if (inquiryCountOnPage === 1 && currentPage > 1) currentPage -= 1;
      successMessage = 'La demande a été supprimée.';
    } else {
      const result = await api(`${url}/notify`, { method: 'POST', body: JSON.stringify({ kind: action }) });
      successMessage = result.message;
    }
    await loadInquiries();
    showStatus(successMessage, false, action !== 'delete');
  } catch (error) {
    showStatus(successMessage ? `${successMessage} Actualisation impossible : ${error.message}` : error.message, true);
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#refresh-inquiries').addEventListener('click', async () => {
  try {
    await loadInquiries();
    showStatus('Demandes actualisées.');
  } catch (error) {
    showStatus(error.message, true);
  }
});

for (const [id, offset] of [['previous', -1], ['next', 1]]) {
  document.querySelector(`#${id}`).addEventListener('click', async () => {
    const oldPage = currentPage;
    currentPage += offset;
    try {
      await loadInquiries();
    } catch (error) {
      currentPage = oldPage;
      showStatus(error.message, true);
    }
  });
}

async function start() {
  try {
    const session = await api('/api/admin/session');
    if (session.authenticated) await openDashboard();
    else loginView.hidden = false;
  } catch (error) {
    showStatus(`Impossible de charger l’administration : ${error.message}`, true);
  }
}

start();

async function showSection(section) {
  if (galleryEditor.isBusy() || crm.isBusy() || quotesEditor.isBusy() || expensesEditor.isBusy() || invoicesEditor.isBusy() || reservationsEditor.isBusy() || emailsPanel.isBusy() || tasksPanel.isBusy() || financeDashboard.isBusy() || activityDashboard.isBusy() || navigating) {
    showStatus('Attendez la fin de l’opération en cours.', true);
    return;
  }
  if (document.querySelector('#section-gallery').hidden === false && section !== 'gallery'
      && galleryEditor.isDirty() && !confirm('Quitter la galerie sans enregistrer les modifications ?')) return;
  if (!document.querySelector('#section-crm').hidden && section !== 'crm' && !crm.confirmDiscard()) return;
  if (!document.querySelector('#section-quotes').hidden && section !== 'quotes' && !quotesEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-expenses').hidden && section !== 'expenses' && !expensesEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-invoices').hidden && section !== 'invoices' && !invoicesEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-reservations').hidden && section !== 'reservations' && !reservationsEditor.confirmDiscard()) return;
  if (!document.querySelector('#section-emails').hidden && section !== 'emails' && !emailsPanel.confirmDiscard()) return;
  if (!document.querySelector('#section-tasks').hidden && section !== 'tasks' && !tasksPanel.confirmDiscard()) return;
  navigating = true;
  try {
    if (section === 'gallery' && document.querySelector('#section-gallery').hidden) {
      await galleryEditor.load();
    }
    if (section === 'crm' && document.querySelector('#section-crm').hidden) await crm.load();
    if (section === 'quotes' && document.querySelector('#section-quotes').hidden) await quotesEditor.load();
    if (section === 'expenses' && document.querySelector('#section-expenses').hidden) await expensesEditor.load();
    if (section === 'invoices' && document.querySelector('#section-invoices').hidden) await invoicesEditor.load();
    if (section === 'reservations' && document.querySelector('#section-reservations').hidden) await reservationsEditor.load();
    if (section === 'emails' && document.querySelector('#section-emails').hidden) await emailsPanel.load();
    if (section === 'tasks' && document.querySelector('#section-tasks').hidden) await tasksPanel.load();
    if (section === 'overview' && !dashboard.hidden) await Promise.all([financeDashboard.load(), activityDashboard.load()]);
    for (const key of ['overview', 'pages', 'gallery', 'inquiries', 'crm', 'reservations', 'quotes', 'expenses', 'invoices', 'emails', 'tasks']) {
      document.querySelector(`#section-${key}`).hidden = key !== section;
      const button = document.querySelector(`[data-section="${key}"]`);
      button.classList.toggle('is-active', key === section);
      if (key === section) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    navigating = false;
  }
}

document.querySelector('.admin-nav').addEventListener('click', (event) => {
  const button = event.target.closest('[data-section]');
  if (button) showSection(button.dataset.section);
});
document.querySelector('#section-overview').addEventListener('click', (event) => {
  const button = event.target.closest('[data-open-section]');
  if (button) showSection(button.dataset.openSection);
});
window.addEventListener('beforeunload', (event) => {
  if (((galleryEditor.isDirty() || galleryEditor.isBusy()) && !document.querySelector('#section-gallery').hidden)
      || ((crm.isDirty() || crm.isBusy()) && !document.querySelector('#section-crm').hidden)
      || ((quotesEditor.isDirty() || quotesEditor.isBusy()) && !document.querySelector('#section-quotes').hidden)
      || ((expensesEditor.isDirty() || expensesEditor.isBusy()) && !document.querySelector('#section-expenses').hidden)
      || ((invoicesEditor.isDirty() || invoicesEditor.isBusy()) && !document.querySelector('#section-invoices').hidden)) {
    event.preventDefault();
    event.returnValue = '';
  }
});
