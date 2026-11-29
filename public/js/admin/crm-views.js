// Construit les vues HTML du CRM : tableau, fiches, pipeline et relances.
import { escapeText as e } from '../utils/escape-text.js';

export const STAGES = [
  ['lead', 'Nouveau prospect'], ['contacted', 'Contacté'], ['qualified', 'Qualifié'],
  ['quote_sent', 'Devis envoyé'], ['booked', 'Réservé'], ['customer', 'Client'], ['lost', 'Perdu']
];

const STAGE_WEIGHTS = { lead: 10, contacted: 20, qualified: 40, quote_sent: 70, booked: 90, customer: 100, lost: 0 };
const SOURCES = { inquiry: 'Demande', quote: 'Devis', appointment: 'Rendez-vous', reminder: 'E-mail', task: 'Relance', note: 'Note' };

function options(stage) {
  return STAGES.map(([value, label]) => `<option value="${value}" ${stage === value ? 'selected' : ''}>${label}</option>`).join('');
}

function money(cents) {
  return `${(cents / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

function date(value) {
  if (!value) return '—';
  const parsed = new Date(value.length === 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(parsed.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' }).format(parsed);
}

function quoteTotal(contact) {
  return contact.history.filter((event) => event.kind === 'quote').reduce((sum, event) => sum + (event.amount || 0), 0);
}

export function renderCrmHeader(data) {
  const weighted = data.items.reduce((sum, contact) =>
    sum + (['customer', 'lost'].includes(contact.stage) ? 0 : Math.round(quoteTotal(contact) * STAGE_WEIGHTS[contact.stage] / 100)), 0);
  return `<div class="crm__header"><div><span class="admin-section-kicker">RELATION CLIENT</span>
    <h2>CRM clients</h2><p>Demandes, devis, rendez-vous et relances réunis dans vos fiches clients.</p></div>
    <div class="crm__header-actions"><button type="button" class="button button--outline button--small" data-action="refresh">Actualiser</button>
    <button type="button" class="button button--dark button--small" data-action="new">+ Nouveau client</button></div></div>
    <div class="crm__stats" aria-label="Résumé CRM">
      <article><span>CONTACTS</span><strong>${data.stats.total}</strong><small>${data.stats.active} opportunités actives</small></article>
      <article><span>VALEUR PONDÉRÉE</span><strong>${money(weighted)}</strong><small>estimation selon l’étape commerciale</small></article>
      <article><span>RELANCES À TRAITER</span><strong>${data.stats.tasksDue}</strong><small>aujourd’hui ou en retard</small></article>
      <article><span>DEVIS EN ATTENTE</span><strong>${data.stats.stages.quote_sent || 0}</strong><small>prospects à recontacter</small></article>
    </div>`;
}

export function renderNewContact() {
  return `<form class="crm__new-contact" data-form="new">
    <div class="crm__panel-heading"><div><h3>Créer une fiche client</h3>
      <p>Un contact existant avec le même e-mail ou téléphone sera réutilisé.</p></div>
      <button type="button" class="text-button" data-action="cancel-new">Annuler</button></div>
    <div class="crm__form-grid">
      <label>Nom complet<input name="name" required minlength="2" maxlength="100"></label>
      <label>E-mail<input name="email" type="email" maxlength="254"></label>
      <label>Téléphone<input name="phone" maxlength="40"></label>
      <label>Entreprise<input name="company" maxlength="120"></label>
    </div><button class="button button--dark button--small" type="submit">Créer la fiche</button></form>`;
}

export function renderToolbar(view) {
  return `<div class="crm__toolbar">
    <div class="crm__search"><span aria-hidden="true">⌕</span><input type="search" data-filter="search" aria-label="Rechercher un client" placeholder="Rechercher un client, e-mail ou téléphone…"></div>
    <div class="crm__toolbar-end"><label class="crm__stage-filter">Étape <select data-filter="stage"><option value="">Toutes les étapes</option>${options('')}</select></label>
    <div class="crm__view-switch" role="group" aria-label="Vue CRM">
      <button type="button" data-action="pipeline" aria-pressed="${view === 'pipeline'}" class="${view === 'pipeline' ? 'is-active' : ''}">Pipeline</button>
      <button type="button" data-action="contacts" aria-pressed="${view === 'contacts'}" class="${view === 'contacts' ? 'is-active' : ''}">Contacts</button>
    </div></div></div>`;
}

export function renderPipeline(contacts) {
  return `<div class="crm__pipeline-wrap"><div class="crm__pipeline-summary"><div><strong>${contacts.length}</strong> contacts dans le pipeline</div>
    <span>Glissez une fiche ou choisissez son étape dans la liste.</span></div>
    <div class="crm__pipeline" aria-label="Pipeline commercial par étape">${STAGES.map(([stage, label]) => {
    const column = contacts.filter((contact) => contact.stage === stage);
    return `<section class="crm__stage-column crm__stage-column--${stage}" data-drop-stage="${stage}" aria-label="${label} : ${column.length} contacts">
      <header class="crm__stage-column-head"><div><i></i><h3>${label}</h3><span>${column.length}</span></div>
      <small>${money(column.reduce((sum, contact) => sum + quoteTotal(contact), 0))} en devis</small></header>
      <div class="crm__stage-column-body">${column.length ? column.map((contact) => `<article class="crm__deal-card" draggable="true" data-drag-id="${contact.id}">
        <button type="button" class="crm__deal-main" data-action="select" data-id="${contact.id}">
          <span class="crm__deal-title">${e(contact.name)}</span><span class="crm__deal-company">${e(contact.company)}</span>
          <span class="crm__deal-email">${e(contact.email || contact.phone || 'Coordonnées à compléter')}</span>
          <span class="crm__deal-bottom"><strong>${money(quoteTotal(contact))}</strong><span>${contact.history.length} échanges</span></span>
          ${contact.next_follow_up ? `<span class="crm__deal-task">↗ Relance · ${e(date(contact.next_follow_up))}</span>` : ''}
        </button><footer class="crm__deal-footer"><span class="crm__deal-source">${e(SOURCES[contact.history[0]?.kind] || 'Fiche manuelle')}</span>
          <select data-stage-id="${contact.id}" aria-label="Étape de ${e(contact.name)}">${options(contact.stage)}</select></footer></article>`).join('')
    : '<p class="crm__column-empty">Aucun contact à cette étape</p>'}</div></section>`;
  }).join('')}</div></div>`;
}

export function renderDirectory(contacts, selectedId) {
  return `<aside class="crm__directory" aria-label="Répertoire clients"><div class="crm__directory-heading"><h3>Répertoire</h3><span>${contacts.length} contacts</span></div>
    ${contacts.length ? `<div class="crm__contact-list">${contacts.map((contact) => `<button type="button" class="crm__contact${selectedId === contact.id ? ' is-selected' : ''}" data-action="select" data-id="${contact.id}">
      <span class="crm__avatar" aria-hidden="true">${e(contact.name.slice(0, 1).toLocaleUpperCase('fr-FR'))}</span>
      <span class="crm__contact-copy"><strong>${e(contact.name)}</strong><small>${e(contact.email || contact.phone || 'Coordonnées à compléter')}</small>
      ${contact.next_follow_up ? `<small class="crm__follow-up">Relance : ${e(date(contact.next_follow_up))}</small>` : ''}</span>
      <span class="crm__stage crm__stage--${e(contact.stage)}">${e(STAGES.find(([value]) => value === contact.stage)?.[1] || contact.stage)}</span>
    </button>`).join('')}</div>` : '<p class="crm__empty">Aucun contact ne correspond à ce filtre.</p>'}</aside>`;
}

export function renderContactDetail(contact) {
  if (!contact) return '<div class="crm__detail crm__empty-detail"><p>Sélectionnez un client pour consulter sa fiche.</p></div>';
  const timeline = [...contact.history, ...contact.activities.map((activity) => ({ ...activity, happened_at: activity.created_at }))]
    .sort((left, right) => String(right.happened_at).localeCompare(String(left.happened_at)));
  return `<div class="crm__detail">
    <form class="crm__profile" data-form="profile">
      <div class="crm__panel-heading"><div><span class="admin-section-kicker">FICHE CLIENT #${contact.id}</span><h3>${e(contact.name)}</h3></div>
      <button type="submit" class="button button--dark button--small">Enregistrer</button></div>
      <div class="crm__form-grid">
        <label>Nom complet<input name="name" required minlength="2" maxlength="100" value="${e(contact.name)}"></label>
        <label>E-mail<input name="email" type="email" maxlength="254" value="${e(contact.email)}"></label>
        <label>Téléphone<input name="phone" maxlength="40" value="${e(contact.phone)}"></label>
        <label>Entreprise<input name="company" maxlength="120" value="${e(contact.company)}"></label>
        <label>Étape commerciale<select name="stage">${options(contact.stage)}</select></label>
        <label class="crm__wide">Notes privées<textarea name="notes" rows="3" maxlength="4000">${e(contact.notes)}</textarea></label>
      </div></form>
    <section class="crm__activity"><div class="crm__panel-heading"><div><h3>Notes et relances</h3><p>Gardez la trace des prochaines actions.</p></div></div>
      <form class="crm__activity-form" data-form="activity">
        <label>Type<select name="kind"><option value="task">Relance à faire</option><option value="note">Note d’activité</option></select></label>
        <label>Date de relance<input type="date" name="due_date" required></label>
        <label class="crm__wide">Titre<input name="title" required minlength="2" maxlength="160" placeholder="Ex. Appeler pour confirmer"></label>
        <label class="crm__wide">Détails<textarea name="details" rows="2" maxlength="2000"></textarea></label>
        <div class="crm__form-actions crm__wide"><button class="button button--dark button--small" type="submit">Ajouter au suivi</button></div>
      </form>
      <div class="crm__activity-list">${contact.activities.map((activity) => `<article class="crm__activity-card${activity.completed_at ? ' is-complete' : ''}">
        ${activity.kind === 'task' ? `<input type="checkbox" data-activity="${activity.id}" ${activity.completed_at ? 'checked' : ''} aria-label="Terminer ${e(activity.title)}">` : '<span aria-hidden="true">✎</span>'}
        <div><strong>${e(activity.title)}</strong><small>${activity.kind === 'task' ? `Relance · ${e(date(activity.due_date))}` : `Note · ${e(date(activity.created_at))}`}</small>${activity.details ? `<p>${e(activity.details)}</p>` : ''}</div>
        <button type="button" class="text-button text-button--danger" data-action="delete-activity" data-id="${activity.id}">Supprimer</button></article>`).join('')}</div>
    </section>
    <section class="crm__history"><div class="crm__panel-heading"><div><h3>Historique client</h3>
      <p>Les demandes, devis, rendez-vous et derniers rappels envoyés sont regroupés automatiquement.</p></div><span class="crm__history-count">${timeline.length} activités</span></div>
      ${timeline.length ? `<ol class="crm__timeline">${timeline.map((event) => `<li>
        <i class="crm__timeline-dot" aria-hidden="true"></i><div><div class="crm__timeline-heading"><strong>${e(event.title)}</strong><time>${e(date(event.happened_at))}</time></div>
        ${event.details ? `<p>${e(event.details)}</p>` : ''}
        ${event.amount !== null && event.amount !== undefined ? `<small class="crm__timeline-amount">${money(event.amount)}</small>` : ''}
        <small class="crm__timeline-status">${e(SOURCES[event.kind] || 'Activité')}${event.status ? ` · ${e(event.status)}` : ''}</small></div></li>`).join('')}</ol>`
    : '<p class="crm__empty">Aucun échange enregistré.</p>'}</section></div>`;
}

export function renderFollowUps(contacts) {
  const today = new Date();
  const localToday = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const tasks = contacts.flatMap((contact) => contact.activities.filter((activity) =>
    activity.kind === 'task' && !activity.completed_at && activity.due_date && activity.due_date <= localToday)
    .map((activity) => ({ ...activity, contactId: contact.id, contactName: contact.name })))
    .sort((a, b) => a.due_date.localeCompare(b.due_date));
  if (!tasks.length) return '';
  return `<section class="crm__follow-ups"><header><div><span class="admin-section-kicker">À FAIRE</span><h3>Relances prioritaires</h3></div><span>${tasks.length} à traiter</span></header>
    <div class="crm__follow-up-list">${tasks.slice(0, 5).map((task) => `<button type="button" data-action="select" data-id="${task.contactId}">
      <span class="crm__follow-up-date">${e(date(task.due_date))}</span><span><strong>${e(task.title)}</strong><small>${e(task.contactName)}</small></span><span aria-hidden="true">→</span>
    </button>`).join('')}</div></section>`;
}
