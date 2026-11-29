// Présente uniquement les données déjà disponibles dans les modules existants.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';

const months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];

function parisNow(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function summarizeActivity(contacts, appointments, quotes, now, nowTimestamp) {
  const year = now.slice(0, 4);
  const monthly = months.map((label) => ({ label, count: 0 }));
  const services = new Map();
  for (const appointment of appointments) {
    if (appointment.status === 'cancelled' || appointment.date.slice(0, 4) !== year) continue;
    const month = Number(appointment.date.slice(5, 7));
    if (month >= 1 && month <= 12) monthly[month - 1].count += 1;
    const service = appointment.service.trim() || 'Non précisée';
    services.set(service, (services.get(service) || 0) + 1);
  }
  const upcoming = appointments
    .filter((appointment) => ['pending', 'confirmed'].includes(appointment.status)
      && `${appointment.date}T${appointment.time}` >= now)
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`) || a.id - b.id);
  const events = contacts.flatMap((contact) => [
    ...contact.history.filter((event) => ['inquiry', 'quote', 'reminder'].includes(event.kind))
      .map((event) => ({ name: contact.name, title: event.title, date: event.happened_at })),
    ...contact.activities.map((activity) => ({
      name: contact.name,
      title: `${activity.kind === 'task' ? 'Tâche' : 'Note'} · ${activity.title}`,
      date: activity.created_at
    }))
  ]).filter((event) => Number.isFinite(Date.parse(event.date)) && Date.parse(event.date) <= nowTimestamp)
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date))
    .slice(0, 5);
  return {
    totalContacts: contacts.length,
    pendingAppointments: appointments.filter((appointment) => appointment.status === 'pending').length,
    completedAppointments: appointments.filter((appointment) => appointment.status === 'completed').length,
    pendingQuotes: quotes.filter((quote) => quote.status === 'sent').length,
    upcoming,
    monthly,
    services: [...services].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')),
    events
  };
}

function renderActivity(data, now) {
  const cards = [
    ['Contacts CRM', data.totalContacts, 'Clients et prospects regroupés'],
    ['Rendez-vous à venir', data.upcoming.length, 'En attente ou confirmés'],
    ['Rendez-vous en attente', data.pendingAppointments, 'Tous les rendez-vous enregistrés'],
    ['Séances réalisées', data.completedAppointments, 'Rendez-vous marqués réalisés'],
    ['Devis en attente', data.pendingQuotes, 'Devis au statut envoyé']
  ];
  const max = Math.max(0, ...data.monthly.map((month) => month.count));
  return `<div class="activity-kpis">${cards.map(([label, count, detail]) => `<article class="activity-kpi">
    <span>${e(label)}</span><strong>${count}</strong><small>${e(detail)}</small></article>`).join('')}</div>
    <div class="activity-grid">
      <section class="finance-card" aria-labelledby="activity-upcoming-title">
        <div class="finance-card__heading"><div><span class="finance-eyebrow">PLANNING</span>
          <h3 id="activity-upcoming-title">Prochains rendez-vous</h3><p>En attente ou confirmés · heure de Paris</p></div></div>
        ${data.upcoming.length ? `<ul class="activity-list">${data.upcoming.slice(0, 5).map((item) => `<li>
          <div><strong>${e(item.client_name)}</strong><small>${e(item.service || 'Prestation non précisée')} · ${item.status === 'confirmed' ? 'Confirmé' : 'En attente'}</small></div>
          <time datetime="${e(item.date)}T${e(item.time)}">${e(item.date.split('-').reverse().join('/'))} · ${e(item.time)}</time></li>`).join('')}</ul>`
          : '<p class="finance-empty">Aucun rendez-vous à venir enregistré.</p>'}
        <p class="activity-note">Les demandes du site ne deviennent pas automatiquement des rendez-vous.</p>
      </section>
      <section class="finance-card" aria-labelledby="activity-recent-title">
        <div class="finance-card__heading"><div><span class="finance-eyebrow">SUIVI CLIENT</span>
          <h3 id="activity-recent-title">Historique récent</h3><p>Événements et notes disponibles dans le CRM</p></div></div>
        ${data.events.length ? `<ul class="activity-list">${data.events.map((event) => `<li>
          <div><strong>${e(event.title)}</strong><small>${e(event.name)}</small></div>
          <time datetime="${e(event.date)}">${e(new Date(event.date).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }))}</time></li>`).join('')}</ul>`
          : '<p class="finance-empty">Aucune activité enregistrée pour le moment.</p>'}
        <p class="activity-note">Historique partiel : ce n’est pas encore un journal de toutes les actions.</p>
        <button type="button" class="finance-link" data-open-section="crm">Ouvrir les contacts →</button>
      </section>
      <section class="finance-card" aria-labelledby="activity-month-title">
        <div class="finance-card__heading"><div><span class="finance-eyebrow">VOLUME</span>
          <h3 id="activity-month-title">Rendez-vous par mois</h3><p>Dates des séances en ${e(now.slice(0, 4))} · hors annulations</p></div></div>
        ${max ? `<div class="activity-months">${data.monthly.map((month) => `<div class="activity-month">
          <span>${e(month.label)}</span><div class="activity-month__track"><i style="width:${(month.count / max * 100).toFixed(2)}%"></i></div><b>${month.count}</b></div>`).join('')}</div>`
          : '<p class="finance-empty">Aucun rendez-vous enregistré pour cette année.</p>'}
      </section>
      <section class="finance-card" aria-labelledby="activity-services-title">
        <div class="finance-card__heading"><div><span class="finance-eyebrow">PRESTATIONS</span>
          <h3 id="activity-services-title">Répartition des séances</h3><p>Rendez-vous de ${e(now.slice(0, 4))} · hors annulations</p></div></div>
        ${data.services.length ? `<ul class="activity-services">${data.services.map(([name, count]) => `<li><span>${e(name)}</span><strong>${count}</strong></li>`).join('')}</ul>`
          : '<p class="finance-empty">Aucune prestation enregistrée pour cette année.</p>'}
      </section>
    </div>
    <p class="activity-note">Nouveaux clients du mois et suivi global des e-mails : indisponibles tant que l’historique fiable n’est pas en place.</p>`;
}

export function createActivityDashboard(container) {
  let busy = false;
  container.innerHTML = `<div class="finance-toolbar"><div><span class="finance-eyebrow">VOTRE ACTIVITÉ</span>
    <h3>Le studio en un coup d’œil</h3><p>Données enregistrées dans cette copie du site.</p></div>
    <button class="activity-refresh" type="button">Actualiser</button></div><div class="activity-results" aria-live="polite"></div>`;
  const results = container.querySelector('.activity-results');
  const refresh = container.querySelector('.activity-refresh');
  async function load() {
    if (busy) return;
    busy = true;
    refresh.disabled = true;
    results.innerHTML = '<p class="finance-loading">Chargement de l’activité…</p>';
    try {
      const [crm, appointments, quotes] = await Promise.all([
        api('/api/admin/crm'), api('/api/admin/appointments'), api('/api/admin/quotes')
      ]);
      const current = new Date();
      const now = parisNow(current);
      results.innerHTML = renderActivity(summarizeActivity(crm.items, appointments.items, quotes.items, now, current.getTime()), now);
    } catch (error) {
      results.innerHTML = `<p class="finance-error" role="alert">Impossible de charger l’activité : ${e(error.message)}. Utilisez « Actualiser » pour réessayer.</p>`;
    } finally {
      busy = false;
      refresh.disabled = false;
    }
  }
  refresh.addEventListener('click', load);
  return { load, isBusy: () => busy, clear: () => results.replaceChildren() };
}
