/**
 * Gestionnaire de calendrier et de rendez-vous professionnels.
 * Interface complète pour gérer les séances photo.
 */

import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';

export function createReservationsEditor(container, showStatus) {
  const e_text = e; // Alias pour escape
  let appointments = [];
  let currentMonth = new Date();
  let busy = false;
  let dirty = false;

  // Montages des jours de la semaine
  const monthNames = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];

  // Statuts avec couleurs
  const statusConfig = {
    pending: { label: 'En attente', color: '#FFD700', bg: '#FFFACD' },
    confirmed: { label: 'Confirmée', color: '#4CAF50', bg: '#E8F5E9' },
    completed: { label: 'Réalisée', color: '#2196F3', bg: '#E3F2FD' },
    cancelled: { label: 'Annulée', color: '#F44336', bg: '#FFEBEE' }
  };

  /**
   * Charge les rendez-vous depuis l'API
   */
  async function load() {
    busy = true;
    try {
      const response = await api('/api/admin/appointments');
      appointments = response.items || [];
      dirty = false;
      await render();
    } catch (error) {
      showStatus(`Erreur: ${error.message}`, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Affiche le calendrier
   */
  async function render() {
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const monthName = monthNames[month];

    // Jours du mois
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay(); // 0 = dimanche, 1 = lundi...

    // Statistiques
    const monthStr = `${year}-${String(month + 1).padStart(2, '0')}`;
    const monthAppts = appointments.filter(a => a.date && a.date.startsWith(monthStr));
    const stats = {
      total: monthAppts.length,
      confirmed: monthAppts.filter(a => a.status === 'confirmed').length,
      pending: monthAppts.filter(a => a.status === 'pending').length,
      completed: monthAppts.filter(a => a.status === 'completed').length,
      cancelled: monthAppts.filter(a => a.status === 'cancelled').length
    };

    let html = `
      <div class="calendar-container">
        <!-- En-tête -->
        <div class="calendar-controls">
          <button class="button button--outline" id="prev-month-btn">← Précédent</button>
          <h2>${monthName} ${year}</h2>
          <button class="button button--outline" id="next-month-btn">Suivant →</button>
          <button class="button button--dark" id="new-appt-btn">+ Nouveau rendez-vous</button>
        </div>

        <!-- Statistiques -->
        <div class="calendar-stats">
          <div class="stat">
            <div class="stat-value">${stats.total}</div>
            <div class="stat-label">Total</div>
          </div>
          <div class="stat">
            <div class="stat-value" style="color: #4CAF50">${stats.confirmed}</div>
            <div class="stat-label">Confirmés</div>
          </div>
          <div class="stat">
            <div class="stat-value" style="color: #FFD700">${stats.pending}</div>
            <div class="stat-label">En attente</div>
          </div>
          <div class="stat">
            <div class="stat-value" style="color: #2196F3">${stats.completed}</div>
            <div class="stat-label">Réalisés</div>
          </div>
          <div class="stat">
            <div class="stat-value" style="color: #F44336">${stats.cancelled}</div>
            <div class="stat-label">Annulés</div>
          </div>
        </div>

        <!-- Calendrier -->
        <div class="calendar-grid">
          <div class="calendar-header-row">
            <div class="calendar-cell-header">Lun</div>
            <div class="calendar-cell-header">Mar</div>
            <div class="calendar-cell-header">Mer</div>
            <div class="calendar-cell-header">Jeu</div>
            <div class="calendar-cell-header">Ven</div>
            <div class="calendar-cell-header">Sam</div>
            <div class="calendar-cell-header">Dim</div>
          </div>
    `;

    // Remplir avec des jours vides au début
    const startCol = (startingDayOfWeek + 6) % 7; // Convertir dimanche=0 en dimanche=6
    for (let i = 0; i < startCol; i++) {
      html += '<div class="calendar-cell calendar-cell--empty"></div>';
    }

    // Jours du mois
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const dayAppts = appointments.filter(a => a.date === dateStr && a.status !== 'cancelled');

      html += `<div class="calendar-cell calendar-cell--day" data-date="${dateStr}">
        <div class="calendar-cell-number">${day}</div>
        <div class="calendar-cell-appts">`;

      if (dayAppts.length > 0) {
        dayAppts.slice(0, 2).forEach(appt => {
          const config = statusConfig[appt.status] || statusConfig.pending;
          html += `
            <div class="appt-badge" style="background: ${config.bg}; color: ${config.color}">
              <small>${e_text(appt.time)}</small>
            </div>`;
        });
        if (dayAppts.length > 2) {
          html += `<div class="appt-badge appt-badge--more">+${dayAppts.length - 2}</div>`;
        }
      }

      html += '</div></div>';
    }

    html += `
        </div>

        <!-- Liste des rendez-vous du mois -->
        <div class="calendar-list">
          <h3>Rendez-vous du mois</h3>
          ${monthAppts.length > 0 ? `<div class="appointments-list">
            ${monthAppts.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)).map(appt => `
              <article class="appointment-card" style="border-left: 4px solid ${statusConfig[appt.status]?.color || '#ccc'}">
                <div class="appointment-header">
                  <strong>${e_text(appt.client_name)}</strong>
                  <span class="badge" style="background: ${statusConfig[appt.status]?.bg}; color: ${statusConfig[appt.status]?.color}">
                    ${statusConfig[appt.status]?.label || 'Inconnu'}
                  </span>
                </div>
                <div class="appointment-details">
                  <div><strong>${e_text(appt.date)}</strong> à <strong>${e_text(appt.time)}</strong> (${appt.duration} min)</div>
                  <div>${appt.service ? e_text(appt.service) : 'Sans prestation spécifiée'}</div>
                  <div>${appt.client_email} ${appt.client_phone ? `• ${e_text(appt.client_phone)}` : ''}</div>
                  ${appt.notes ? `<div><em>${e_text(appt.notes)}</em></div>` : ''}
                  ${appt.price ? `<div>Prix: ${(appt.price / 100).toFixed(2)} € ${appt.paid ? '✓ Payé' : '(impayé)'}</div>` : ''}
                </div>
                <div class="appointment-actions">
                  <button class="button button--small button--outline" data-action="edit" data-id="${appt.id}">Modifier</button>
                  <button class="button button--small button--outline" data-action="delete" data-id="${appt.id}">Supprimer</button>
                </div>
              </article>
            `).join('')}
          </div>` : '<p>Aucun rendez-vous ce mois-ci.</p>'}
        </div>
      </div>
    `;

    container.innerHTML = html;

    // Événements
    container.querySelector('#prev-month-btn').addEventListener('click', () => {
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1, 1);
      render();
    });

    container.querySelector('#next-month-btn').addEventListener('click', () => {
      currentMonth = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 1);
      render();
    });

    container.querySelector('#new-appt-btn').addEventListener('click', showNewAppointmentForm);

    // Actions sur les rendez-vous
    container.querySelectorAll('[data-action="edit"]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const apptId = Number(e.target.dataset.id);
        const appt = appointments.find(a => a.id === apptId);
        if (appt) showEditAppointmentForm(appt);
      });
    });

    container.querySelectorAll('[data-action="delete"]').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const apptId = Number(e.target.dataset.id);
        if (confirm('Supprimer ce rendez-vous ?')) {
          await deleteAppointment(apptId);
        }
      });
    });

    // Clics sur les jours du calendrier
    container.querySelectorAll('.calendar-cell--day').forEach(cell => {
      cell.addEventListener('click', () => {
        const date = cell.dataset.date;
        const dayAppts = appointments.filter(a => a.date === date && a.status !== 'cancelled');
        if (dayAppts.length > 0) {
          // Afficher la liste des rendez-vous du jour
          showDayDetails(date, dayAppts);
        }
      });
    });
  }

  /**
   * Affiche les détails d'une journée
   */
  function showDayDetails(date, dayAppts) {
    const html = `
      <div class="day-details-modal">
        <div class="modal-content">
          <h3>Rendez-vous du ${new Date(date + 'T00:00:00').toLocaleDateString('fr-FR')}</h3>
          ${dayAppts.map(appt => `
            <div class="appointment-card">
              <div><strong>${e_text(appt.time)}</strong> - ${e_text(appt.client_name)}</div>
              <div>${appt.service || 'Sans prestation'}</div>
              <div class="appointment-actions">
                <button class="button button--small" data-action="edit" data-id="${appt.id}">Modifier</button>
                <button class="button button--small button--outline" data-action="delete" data-id="${appt.id}">Supprimer</button>
              </div>
            </div>
          `).join('')}
          <button class="button button--outline" data-action="close-modal">Fermer</button>
        </div>
      </div>
    `;
    // Pour l'instant, juste afficher un log
    console.log('Jour:', date, 'Rendez-vous:', dayAppts);
  }

  /**
   * Formulaire pour créer un rendez-vous
   */
  async function showNewAppointmentForm() {
    busy = true;
    const html = `
      <div class="form-modal">
        <form class="admin-simple-form" data-form="new-appointment">
          <h3>Nouveau rendez-vous</h3>
          <label>Nom du client <input name="client_name" required></label>
          <label>Email <input name="client_email" type="email" required></label>
          <label>Téléphone <input name="client_phone" inputmode="tel"></label>
          <label>Prestation <input name="service" placeholder="Ex: Séance portrait"></label>
          <label>Date <input name="date" type="date" required></label>
          <label>Heure <input name="time" type="time" required></label>
          <label>Durée (min) <input name="duration" type="number" value="60" min="15" step="15" required></label>
          <label>Statut
            <select name="status">
              <option value="pending">En attente</option>
              <option value="confirmed">Confirmé</option>
              <option value="completed">Réalisé</option>
            </select>
          </label>
          <label>Prix (€) <input name="price" inputmode="decimal" placeholder="0.00"></label>
          <label>Notes <textarea name="notes" maxlength="500"></textarea></label>
          <div class="form-actions">
            <button type="submit" class="button button--dark">Créer</button>
            <button type="button" class="button button--outline" data-action="cancel-form">Annuler</button>
          </div>
        </form>
      </div>
    `;

    container.insertAdjacentHTML('beforeend', html);
    busy = false;

    const form = container.querySelector('[data-form="new-appointment"]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await createAppointment(new FormData(form));
    });

    container.querySelector('[data-action="cancel-form"]').addEventListener('click', () => {
      form.closest('.form-modal').remove();
    });
  }

  /**
   * Formulaire pour modifier un rendez-vous
   */
  async function showEditAppointmentForm(appt) {
    busy = true;
    const html = `
      <div class="form-modal">
        <form class="admin-simple-form" data-form="edit-appointment">
          <h3>Modifier le rendez-vous</h3>
          <label>Nom du client <input name="client_name" value="${e_text(appt.client_name)}" required></label>
          <label>Email <input name="client_email" type="email" value="${e_text(appt.client_email)}" required></label>
          <label>Téléphone <input name="client_phone" value="${e_text(appt.client_phone)}" inputmode="tel"></label>
          <label>Prestation <input name="service" value="${e_text(appt.service)}"></label>
          <label>Date <input name="date" type="date" value="${appt.date}" required></label>
          <label>Heure <input name="time" type="time" value="${appt.time}" required></label>
          <label>Durée (min) <input name="duration" type="number" value="${appt.duration}" min="15" step="15" required></label>
          <label>Statut
            <select name="status">
              <option value="pending" ${appt.status === 'pending' ? 'selected' : ''}>En attente</option>
              <option value="confirmed" ${appt.status === 'confirmed' ? 'selected' : ''}>Confirmé</option>
              <option value="completed" ${appt.status === 'completed' ? 'selected' : ''}>Réalisé</option>
              <option value="cancelled" ${appt.status === 'cancelled' ? 'selected' : ''}>Annulé</option>
            </select>
          </label>
          <label>Prix (€) <input name="price" inputmode="decimal" value="${appt.price ? (appt.price / 100).toFixed(2) : ''}"></label>
          <label>Payé <input name="paid" type="checkbox" ${appt.paid ? 'checked' : ''}></label>
          <label>Notes <textarea name="notes" maxlength="500">${e_text(appt.notes)}</textarea></label>
          <div class="form-actions">
            <button type="submit" class="button button--dark">Enregistrer</button>
            <button type="button" class="button button--outline" data-action="cancel-form">Annuler</button>
          </div>
        </form>
      </div>
    `;

    container.insertAdjacentHTML('beforeend', html);
    busy = false;

    const form = container.querySelector('[data-form="edit-appointment"]');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      await updateAppointment(appt.id, new FormData(form));
    });

    container.querySelector('[data-action="cancel-form"]').addEventListener('click', () => {
      form.closest('.form-modal').remove();
    });
  }

  /**
   * Crée un rendez-vous
   */
  async function createAppointment(formData) {
    busy = true;
    try {
      const price = formData.get('price');
      const data = {
        client_name: formData.get('client_name'),
        client_email: formData.get('client_email'),
        client_phone: formData.get('client_phone'),
        service: formData.get('service'),
        date: formData.get('date'),
        time: formData.get('time'),
        duration: Number(formData.get('duration')),
        status: formData.get('status') || 'pending',
        price: price ? Math.round(Number(price) * 100) : 0,
        paid: formData.get('paid') ? true : false,
        notes: formData.get('notes')
      };

      await api('/api/admin/appointments', {
        method: 'POST',
        body: JSON.stringify(data)
      });

      dirty = true;
      showStatus('Rendez-vous créé avec succès.');
      container.querySelector('.form-modal').remove();
      await load();
    } catch (error) {
      showStatus(`Erreur: ${error.message}`, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Modifie un rendez-vous
   */
  async function updateAppointment(id, formData) {
    busy = true;
    try {
      const price = formData.get('price');
      const data = {
        client_name: formData.get('client_name'),
        client_email: formData.get('client_email'),
        client_phone: formData.get('client_phone'),
        service: formData.get('service'),
        date: formData.get('date'),
        time: formData.get('time'),
        duration: Number(formData.get('duration')),
        status: formData.get('status'),
        price: price ? Math.round(Number(price) * 100) : 0,
        paid: formData.get('paid') ? true : false,
        notes: formData.get('notes')
      };

      await api(`/api/admin/appointments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(data)
      });

      dirty = true;
      showStatus('Rendez-vous modifié avec succès.');
      container.querySelector('.form-modal').remove();
      await load();
    } catch (error) {
      showStatus(`Erreur: ${error.message}`, true);
    } finally {
      busy = false;
    }
  }

  /**
   * Supprime un rendez-vous
   */
  async function deleteAppointment(id) {
    busy = true;
    try {
      await api(`/api/admin/appointments/${id}`, { method: 'DELETE' });
      dirty = true;
      showStatus('Rendez-vous supprimé.');
      await load();
    } catch (error) {
      showStatus(`Erreur: ${error.message}`, true);
    } finally {
      busy = false;
    }
  }

  // Interface publique
  return {
    async load() {
      await load();
    },
    isBusy() {
      return busy;
    },
    isDirty() {
      return dirty;
    },
    confirmDiscard() {
      return !dirty || confirm('Quitter sans enregistrer les modifications ?');
    }
  };
}
