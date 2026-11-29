/**
 * Module Réservations - Calendrier et gestion des rendez-vous
 * Affiche un calendrier professionnel avec gestion des réservations
 */

// État global des réservations
const RESERVATIONS_STATE = {
  currentMonth: new Date(),
  appointments: [],
  selectedDate: null,
  statusColors: {
    'new': '#FFA500',      // Orange - Nouvelle demande
    'pending': '#FFD700',  // Or - En attente
    'confirmed': '#4CAF50', // Vert - Confirmée
    'postponed': '#FF9800', // Orange foncé - Reportée
    'completed': '#2196F3', // Bleu - Réalisée
    'cancelled': '#F44336'  // Rouge - Annulée
  },
  statusLabels: {
    'new': 'Nouvelle demande',
    'pending': 'En attente',
    'confirmed': 'Confirmée',
    'postponed': 'Reportée',
    'completed': 'Réalisée',
    'cancelled': 'Annulée'
  }
};

/**
 * Charge les rendez-vous depuis l'API
 */
async function loadReservations() {
  try {
    const response = await fetch('/api/admin/appointments');
    const data = await response.json();
    RESERVATIONS_STATE.appointments = data.items || [];
    renderCalendar();
  } catch (error) {
    console.error('Erreur:', error);
    showStatus('Erreur lors du chargement des rendez-vous', 'error');
  }
}

/**
 * Génère et affiche le calendrier mensuel
 */
function renderCalendar() {
  const editor = document.getElementById('calendar-editor') || createCalendarContainer();
  const month = RESERVATIONS_STATE.currentMonth;
  
  // Header avec mois/année
  const monthNames = [
    'Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin',
    'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'
  ];
  
  const monthName = monthNames[month.getMonth()];
  const year = month.getFullYear();
  
  // Premier et dernier jour du mois
  const firstDay = new Date(year, month.getMonth(), 1);
  const lastDay = new Date(year, month.getMonth() + 1, 0);
  const daysInMonth = lastDay.getDate();
  const startingDayOfWeek = firstDay.getDay(); // 0 = dimanche
  
  // Tableau des jours
  let calendarHTML = `
    <!-- En-tête du calendrier -->
    <div class="calendar-header">
      <button class="calendar-nav-btn" id="prev-month" title="Mois précédent">←</button>
      <h2>${monthName} ${year}</h2>
      <button class="calendar-nav-btn" id="next-month" title="Mois suivant">→</button>
      <button class="calendar-view-btn" id="toggle-view">Liste</button>
    </div>
    
    <!-- Statistiques -->
    <div class="calendar-stats">
      <div class="stat">
        <span class="stat-label">Rendez-vous ce mois</span>
        <span class="stat-value">${countAppointmentsInMonth(month)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Confirmés</span>
        <span class="stat-value" style="color: #4CAF50">${countByStatus('confirmed', month)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">En attente</span>
        <span class="stat-value" style="color: #FFD700">${countByStatus('pending', month)}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Réalisés</span>
        <span class="stat-value" style="color: #2196F3">${countByStatus('completed', month)}</span>
      </div>
    </div>
    
    <!-- Grille du calendrier -->
    <div class="calendar-grid">
      <!-- Jours de la semaine -->
      <div class="calendar-weekdays">
        <div class="weekday">Lun</div>
        <div class="weekday">Mar</div>
        <div class="weekday">Mer</div>
        <div class="weekday">Jeu</div>
        <div class="weekday">Ven</div>
        <div class="weekday">Sam</div>
        <div class="weekday">Dim</div>
      </div>
      
      <!-- Cellules des jours -->
      <div class="calendar-days">
  `;
  
  // Cellules vides avant le premier jour (dimanche = 0, lundi = 1)
  const adjustedStart = startingDayOfWeek === 0 ? 6 : startingDayOfWeek - 1;
  for (let i = 0; i < adjustedStart; i++) {
    calendarHTML += '<div class="calendar-day empty"></div>';
  }
  
  // Jours du mois
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = formatDate(new Date(year, month.getMonth(), day));
    const appointments = RESERVATIONS_STATE.appointments.filter(a => 
      formatDate(new Date(a.date)) === dateStr && a.status !== 'cancelled'
    );
    
    const isToday = new Date().toDateString() === new Date(year, month.getMonth(), day).toDateString();
    const hasAppointments = appointments.length > 0;
    
    calendarHTML += `
      <div class="calendar-day ${isToday ? 'today' : ''}" data-date="${dateStr}">
        <div class="day-number">${day}</div>
        ${hasAppointments ? `
          <div class="day-appointments">
            ${appointments.slice(0, 2).map(app => `
              <div class="appointment-badge" 
                   style="background-color: ${RESERVATIONS_STATE.statusColors[app.status]}"
                   title="${app.client_name} - ${app.service}">
                ${app.time}
              </div>
            `).join('')}
            ${appointments.length > 2 ? `<span class="appointment-more">+${appointments.length - 2}</span>` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }
  
  calendarHTML += `
      </div>
    </div>
    
    <!-- Vue détail de la journée sélectionnée -->
    <div class="calendar-detail">
      <h3>Rendez-vous du jour</h3>
      <div id="day-appointments" class="day-appointments-list">
        <p>Sélectionnez une date pour voir les rendez-vous</p>
      </div>
    </div>
    
    <!-- Bouton Créer rendez-vous -->
    <button class="btn-create-appointment" id="create-appointment">
      + Créer un rendez-vous
    </button>
  `;
  
  editor.innerHTML = calendarHTML;
  
  // Attacher les écouteurs
  attachCalendarListeners();
}

/**
 * Crée le conteneur du calendrier
 */
function createCalendarContainer() {
  const container = document.createElement('div');
  container.id = 'calendar-editor';
  container.className = 'calendar-container';
  document.getElementById('calendar-editor')?.parentNode.replaceChild(container, document.getElementById('calendar-editor')) ||
    document.querySelector('main').appendChild(container);
  return container;
}

/**
 * Compte les rendez-vous d'un mois
 */
function countAppointmentsInMonth(month) {
  return RESERVATIONS_STATE.appointments.filter(a => {
    const appointmentDate = new Date(a.date);
    return appointmentDate.getMonth() === month.getMonth() && 
           appointmentDate.getFullYear() === month.getFullYear() &&
           a.status !== 'cancelled';
  }).length;
}

/**
 * Compte les rendez-vous par statut pour un mois
 */
function countByStatus(status, month) {
  return RESERVATIONS_STATE.appointments.filter(a => {
    const appointmentDate = new Date(a.date);
    return a.status === status && 
           appointmentDate.getMonth() === month.getMonth() && 
           appointmentDate.getFullYear() === month.getFullYear();
  }).length;
}

/**
 * Formate une date en YYYY-MM-DD
 */
function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Attache les écouteurs aux éléments du calendrier
 */
function attachCalendarListeners() {
  // Navigation mois
  document.getElementById('prev-month')?.addEventListener('click', () => {
    RESERVATIONS_STATE.currentMonth.setMonth(RESERVATIONS_STATE.currentMonth.getMonth() - 1);
    renderCalendar();
  });
  
  document.getElementById('next-month')?.addEventListener('click', () => {
    RESERVATIONS_STATE.currentMonth.setMonth(RESERVATIONS_STATE.currentMonth.getMonth() + 1);
    renderCalendar();
  });
  
  // Clic sur une date
  document.querySelectorAll('.calendar-day:not(.empty)').forEach(day => {
    day.addEventListener('click', (e) => {
      const dateStr = e.currentTarget.dataset.date;
      RESERVATIONS_STATE.selectedDate = dateStr;
      showDayDetail(dateStr);
      
      // Mise à jour visuelle
      document.querySelectorAll('.calendar-day').forEach(d => d.classList.remove('selected'));
      e.currentTarget.classList.add('selected');
    });
  });
  
  // Bouton créer rendez-vous
  document.getElementById('create-appointment')?.addEventListener('click', () => {
    showCreateAppointmentModal();
  });
  
  // Basculer vue
  document.getElementById('toggle-view')?.addEventListener('click', () => {
    // À implémenter : basculer vers vue liste
    console.log('Basculer vers vue liste');
  });
}

/**
 * Affiche le détail des rendez-vous d'une journée
 */
function showDayDetail(dateStr) {
  const appointments = RESERVATIONS_STATE.appointments.filter(a => 
    formatDate(new Date(a.date)) === dateStr && a.status !== 'cancelled'
  ).sort((a, b) => a.time.localeCompare(b.time));
  
  const listContainer = document.getElementById('day-appointments');
  
  if (appointments.length === 0) {
    listContainer.innerHTML = '<p class="empty-message">Aucun rendez-vous ce jour</p>';
    return;
  }
  
  listContainer.innerHTML = appointments.map(app => `
    <div class="appointment-card">
      <div class="appointment-header">
        <div class="appointment-time">${app.time}</div>
        <div class="appointment-status" style="background-color: ${RESERVATIONS_STATE.statusColors[app.status]}">
          ${RESERVATIONS_STATE.statusLabels[app.status]}
        </div>
      </div>
      <div class="appointment-info">
        <strong>${app.client_name}</strong>
        <p>${app.service}</p>
        ${app.client_phone ? `<p>📞 ${app.client_phone}</p>` : ''}
        ${app.client_email ? `<p>📧 ${app.client_email}</p>` : ''}
      </div>
      <div class="appointment-actions">
        <button class="btn-edit-appointment" data-id="${app.id}">Modifier</button>
        <button class="btn-change-status" data-id="${app.id}">Changer statut</button>
        <button class="btn-delete-appointment" data-id="${app.id}">Supprimer</button>
      </div>
    </div>
  `).join('');
  
  // Attacher écouteurs aux boutons
  document.querySelectorAll('.btn-edit-appointment').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const appointmentId = e.target.dataset.id;
      showEditAppointmentModal(appointmentId);
    });
  });
  
  document.querySelectorAll('.btn-change-status').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const appointmentId = e.target.dataset.id;
      showStatusChangeModal(appointmentId);
    });
  });
  
  document.querySelectorAll('.btn-delete-appointment').forEach(btn => {
    btn.addEventListener('click', (e) => {
      if (confirm('Supprimer ce rendez-vous ?')) {
        deleteAppointment(e.target.dataset.id);
      }
    });
  });
}

/**
 * Affiche la modale de création de rendez-vous
 */
function showCreateAppointmentModal() {
  const modal = document.createElement('div');
  modal.className = 'appointment-modal';
  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-content">
      <button class="modal-close" aria-label="Fermer">×</button>
      
      <h2>Créer un rendez-vous</h2>
      
      <form id="appointment-form">
        <div class="form-group">
          <label for="client-name">Client *</label>
          <input type="text" id="client-name" name="client_name" required placeholder="Nom du client">
        </div>
        
        <div class="form-group">
          <label for="client-email">Email</label>
          <input type="email" id="client-email" name="client_email" placeholder="email@exemple.com">
        </div>
        
        <div class="form-group">
          <label for="client-phone">Téléphone</label>
          <input type="tel" id="client-phone" name="client_phone" placeholder="06 00 00 00 00">
        </div>
        
        <div class="form-group">
          <label for="service">Prestation *</label>
          <select id="service" name="service" required>
            <option value="">Choisir une prestation</option>
            <option value="Portrait">Portrait</option>
            <option value="Couple">Couple</option>
            <option value="Famille">Famille</option>
            <option value="Événement">Événement</option>
            <option value="Vidéo">Vidéo</option>
            <option value="Autre">Autre</option>
          </select>
        </div>
        
        <div class="form-row">
          <div class="form-group">
            <label for="date">Date *</label>
            <input type="date" id="date" name="date" required value="${RESERVATIONS_STATE.selectedDate || ''}">
          </div>
          <div class="form-group">
            <label for="time">Heure *</label>
            <input type="time" id="time" name="time" required>
          </div>
        </div>
        
        <div class="form-group">
          <label for="price">Tarif (€)</label>
          <input type="number" id="price" name="price" step="0.01" placeholder="0.00">
        </div>
        
        <div class="form-group">
          <label for="notes">Notes</label>
          <textarea id="notes" name="notes" placeholder="Informations supplémentaires..." rows="3"></textarea>
        </div>
        
        <div class="form-group">
          <label for="status">Statut</label>
          <select id="status" name="status">
            <option value="pending">En attente</option>
            <option value="confirmed">Confirmée</option>
            <option value="new">Nouvelle demande</option>
          </select>
        </div>
        
        <button type="submit" class="btn-primary">Créer le rendez-vous</button>
      </form>
    </div>
  `;
  
  document.body.appendChild(modal);
  
  // Fermer la modale
  modal.querySelector('.modal-close').addEventListener('click', () => modal.remove());
  modal.querySelector('.modal-backdrop').addEventListener('click', () => modal.remove());
  
  // Soumettre le formulaire
  modal.querySelector('#appointment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const formData = new FormData(e.target);
    const data = Object.fromEntries(formData);
    
    try {
      const response = await fetch('/api/admin/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      
      if (response.ok) {
        showStatus('Rendez-vous créé avec succès', 'success');
        modal.remove();
        loadReservations();
      } else {
        showStatus('Erreur lors de la création', 'error');
      }
    } catch (error) {
      console.error('Erreur:', error);
      showStatus('Erreur lors de la création', 'error');
    }
  });
}

/**
 * Affiche la modale de modification
 */
function showEditAppointmentModal(appointmentId) {
  console.log('Modifier rendez-vous:', appointmentId);
  // À implémenter
}

/**
 * Affiche la modale de changement de statut
 */
function showStatusChangeModal(appointmentId) {
  console.log('Changer statut:', appointmentId);
  // À implémenter
}

/**
 * Supprime un rendez-vous
 */
async function deleteAppointment(appointmentId) {
  try {
    const response = await fetch(`/api/admin/appointments/${appointmentId}`, {
      method: 'DELETE'
    });
    
    if (response.ok) {
      showStatus('Rendez-vous supprimé', 'success');
      loadReservations();
    } else {
      showStatus('Erreur lors de la suppression', 'error');
    }
  } catch (error) {
    console.error('Erreur:', error);
    showStatus('Erreur lors de la suppression', 'error');
  }
}

// Exporter pour utilisation
export { loadReservations, renderCalendar };
