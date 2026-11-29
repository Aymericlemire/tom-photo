/**
 * Module CRM - Gestion complète des clients
 * Affiche une interface professionnelle de gestion des contacts
 * avec fiches détaillées, historique et activités
 */

// Configuration et constantes
const CRM_CONFIG = {
  STAGES: {
    lead: 'Prospect',
    contacted: 'Contacté',
    qualified: 'Qualifié',
    quote_sent: 'Devis envoyé',
    booked: 'Réservé',
    customer: 'Client',
    lost: 'Perdu'
  },
  STAGE_COLORS: {
    lead: '#8B92D6',
    contacted: '#7C88D4',
    qualified: '#6D7ED2',
    quote_sent: '#5E74D0',
    booked: '#5A5FDE',
    customer: '#4B55CC',
    lost: '#A0A0A0'
  }
};

/**
 * Charge et affiche la liste des clients avec filtres
 */
async function loadCrmContacts() {
  try {
    const response = await fetch('/api/admin/crm?q=&stage=');
    const data = await response.json();
    renderCrmList(data);
  } catch (error) {
    console.error('Erreur lors du chargement des clients:', error);
    showStatus('Erreur lors du chargement des clients', 'error');
  }
}

/**
 * Affiche la liste des clients avec cartes interactives
 */
function renderCrmList(data) {
  const editor = document.getElementById('crm-editor');
  const { items, stats } = data;

  const html = `
    <!-- En-tête avec filtres et statistiques -->
    <div class="crm-header">
      <div class="crm-stats">
        <div class="stat-card">
          <div class="stat-value">${stats.total}</div>
          <div class="stat-label">Contacts totaux</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.active}</div>
          <div class="stat-label">Contacts actifs</div>
        </div>
        <div class="stat-card">
          <div class="stat-value">${stats.tasksDue}</div>
          <div class="stat-label">Tâches en retard</div>
        </div>
      </div>
      
      <!-- Filtres et recherche -->
      <div class="crm-controls">
        <input 
          type="text" 
          id="crm-search" 
          placeholder="Rechercher un client par nom, email ou téléphone..." 
          class="crm-search"
        >
        <div class="crm-stage-filter">
          <button class="filter-btn active" data-stage="">Tous (${stats.total})</button>
          ${Object.entries(CRM_CONFIG.STAGES).map(([key, label]) => `
            <button class="filter-btn" data-stage="${key}">
              ${label} (${stats.stages[key] || 0})
            </button>
          `).join('')}
        </div>
      </div>
    </div>

    <!-- Liste des clients -->
    <div class="crm-list">
      ${items.length === 0 ? `
        <div class="crm-empty">
          <p>Aucun client trouvé</p>
        </div>
      ` : items.map(contact => `
        <div class="crm-card" data-contact-id="${contact.id}">
          <div class="crm-card__header">
            <div class="crm-card__info">
              <h3>${contact.name}</h3>
              <div class="crm-card__contact">
                ${contact.email ? `<a href="mailto:${contact.email}">${contact.email}</a>` : ''}
                ${contact.phone ? `<a href="tel:${contact.phone}">${contact.phone}</a>` : ''}
              </div>
            </div>
            <div class="crm-card__stage" style="background-color: ${CRM_CONFIG.STAGE_COLORS[contact.stage]}">
              ${CRM_CONFIG.STAGES[contact.stage]}
            </div>
          </div>
          
          <div class="crm-card__body">
            ${contact.company ? `<p><strong>Entreprise:</strong> ${contact.company}</p>` : ''}
            ${contact.notes ? `<p><strong>Notes:</strong> ${contact.notes}</p>` : ''}
            ${contact.next_follow_up ? `
              <p><strong>Suivi prévu:</strong> ${new Date(contact.next_follow_up).toLocaleDateString('fr-FR')}</p>
            ` : ''}
          </div>
          
          <div class="crm-card__footer">
            <div class="crm-card__activity">
              <span>${contact.history?.length || 0} événement(s)</span>
            </div>
            <button class="btn-open-details" data-contact-id="${contact.id}">
              Voir fiche complète →
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  `;

  editor.innerHTML = html;
  
  // Ajouter les écouteurs d'événements
  attachCrmListeners();
  attachFilterListeners();
}

/**
 * Affiche la fiche complète d'un client
 */
async function showClientDetails(contactId) {
  try {
    const response = await fetch(`/api/admin/crm`);
    const data = await response.json();
    const contact = data.items.find(c => c.id === parseInt(contactId));
    
    if (!contact) {
      showStatus('Client non trouvé', 'error');
      return;
    }
    
    renderClientModal(contact);
  } catch (error) {
    console.error('Erreur:', error);
    showStatus('Erreur lors du chargement de la fiche', 'error');
  }
}

/**
 * Affiche la fiche client dans une modale
 */
function renderClientModal(contact) {
  const modal = document.createElement('div');
  modal.className = 'crm-modal';
  modal.id = 'client-modal';
  
  const historyHtml = (contact.history || []).map(event => `
    <div class="history-item">
      <div class="history-item__type">${event.kind}</div>
      <div class="history-item__content">
        <strong>${event.title}</strong>
        <p>${event.details}</p>
        <small>${new Date(event.happened_at).toLocaleDateString('fr-FR')}</small>
      </div>
      ${event.amount ? `<div class="history-item__amount">${event.amount.toFixed(2)}€</div>` : ''}
    </div>
  `).join('');

  const activitiesHtml = (contact.activities || []).map(activity => `
    <div class="activity-item ${activity.completed_at ? 'completed' : ''}">
      <input 
        type="checkbox" 
        ${activity.completed_at ? 'checked' : ''} 
        class="activity-checkbox"
        data-activity-id="${activity.id}"
        data-contact-id="${contact.id}"
      >
      <div class="activity-content">
        <strong>${activity.title}</strong>
        ${activity.due_date ? `<small>Échéance: ${new Date(activity.due_date).toLocaleDateString('fr-FR')}</small>` : ''}
        ${activity.details ? `<p>${activity.details}</p>` : ''}
      </div>
      <button 
        class="btn-delete-activity" 
        data-activity-id="${activity.id}"
        data-contact-id="${contact.id}"
        title="Supprimer"
      >×</button>
    </div>
  `).join('');

  modal.innerHTML = `
    <div class="modal-backdrop"></div>
    <div class="modal-content">
      <button class="modal-close" aria-label="Fermer">×</button>
      
      <div class="client-modal-header">
        <div>
          <h2>${contact.name}</h2>
          <p>${contact.company || 'Entreprise non renseignée'}</p>
        </div>
        <div class="stage-badge" style="background-color: ${CRM_CONFIG.STAGE_COLORS[contact.stage]}">
          ${CRM_CONFIG.STAGES[contact.stage]}
        </div>
      </div>

      <div class="client-modal-tabs">
        <button class="tab-btn active" data-tab="info">Informations</button>
        <button class="tab-btn" data-tab="history">Historique</button>
        <button class="tab-btn" data-tab="activities">Activités</button>
      </div>

      <div class="client-modal-body">
        <!-- Tab: Informations -->
        <div class="tab-content active" data-tab="info">
          <div class="info-section">
            <h3>Contact</h3>
            <div class="info-row">
              <label>Email</label>
              <p>${contact.email ? `<a href="mailto:${contact.email}">${contact.email}</a>` : 'Non renseigné'}</p>
            </div>
            <div class="info-row">
              <label>Téléphone</label>
              <p>${contact.phone ? `<a href="tel:${contact.phone}">${contact.phone}</a>` : 'Non renseigné'}</p>
            </div>
          </div>

          <div class="info-section">
            <h3>Entreprise</h3>
            <div class="info-row">
              <label>Nom</label>
              <p>${contact.company || 'Non renseigné'}</p>
            </div>
          </div>

          <div class="info-section">
            <h3>Suivi</h3>
            <div class="info-row">
              <label>Date de création</label>
              <p>${new Date(contact.created_at).toLocaleDateString('fr-FR')}</p>
            </div>
            <div class="info-row">
              <label>Dernière mise à jour</label>
              <p>${new Date(contact.updated_at).toLocaleDateString('fr-FR')}</p>
            </div>
            ${contact.next_follow_up ? `
              <div class="info-row">
                <label>Prochain suivi</label>
                <p>${new Date(contact.next_follow_up).toLocaleDateString('fr-FR')}</p>
              </div>
            ` : ''}
          </div>

          ${contact.notes ? `
            <div class="info-section">
              <h3>Notes privées</h3>
              <p>${contact.notes}</p>
            </div>
          ` : ''}
        </div>

        <!-- Tab: Historique -->
        <div class="tab-content" data-tab="history">
          ${historyHtml ? `<div class="history-list">${historyHtml}</div>` : '<p>Aucun historique</p>'}
        </div>

        <!-- Tab: Activités -->
        <div class="tab-content" data-tab="activities">
          <div class="activities-list">
            ${activitiesHtml ? activitiesHtml : '<p>Aucune activité</p>'}
          </div>
          <form class="activity-form" id="add-activity-form">
            <h4>Ajouter une tâche ou une note</h4>
            <select name="kind" required>
              <option value="task">Tâche</option>
              <option value="note">Note</option>
            </select>
            <input 
              type="text" 
              name="title" 
              placeholder="Titre" 
              required
            >
            <textarea 
              name="details" 
              placeholder="Détails" 
              rows="3"
            ></textarea>
            <input 
              type="date" 
              name="due_date" 
              placeholder="Échéance (optionnel)"
            >
            <button type="submit" class="btn-primary">Ajouter</button>
          </form>
        </div>
      </div>

      <button class="btn-edit-client" data-contact-id="${contact.id}">
        ✎ Modifier la fiche
      </button>
    </div>
  `;

  document.body.appendChild(modal);
  attachModalListeners(contact.id);
}

/**
 * Attache les écouteurs aux éléments de la liste CRM
 */
function attachCrmListeners() {
  document.querySelectorAll('.btn-open-details').forEach(btn => {
    btn.addEventListener('click', (e) => {
      showClientDetails(e.target.dataset.contactId);
    });
  });
}

/**
 * Attache les écouteurs aux filtres
 */
function attachFilterListeners() {
  const searchInput = document.getElementById('crm-search');
  const filterBtns = document.querySelectorAll('.filter-btn');

  if (searchInput) {
    searchInput.addEventListener('input', debounce(async (e) => {
      const query = e.target.value;
      const stage = document.querySelector('.filter-btn.active')?.dataset.stage || '';
      const response = await fetch(`/api/admin/crm?q=${encodeURIComponent(query)}&stage=${stage}`);
      const data = await response.json();
      renderCrmList(data);
    }, 300));
  }

  filterBtns.forEach(btn => {
    btn.addEventListener('click', async (e) => {
      filterBtns.forEach(b => b.classList.remove('active'));
      e.target.classList.add('active');
      
      const query = document.getElementById('crm-search')?.value || '';
      const stage = e.target.dataset.stage;
      const response = await fetch(`/api/admin/crm?q=${encodeURIComponent(query)}&stage=${stage}`);
      const data = await response.json();
      renderCrmList(data);
    });
  });
}

/**
 * Attache les écouteurs à la modale client
 */
function attachModalListeners(contactId) {
  const modal = document.getElementById('client-modal');
  
  // Fermer la modale
  modal.querySelector('.modal-close').addEventListener('click', () => {
    modal.remove();
  });
  
  modal.querySelector('.modal-backdrop').addEventListener('click', () => {
    modal.remove();
  });

  // Onglets
  modal.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      modal.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      modal.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      e.target.classList.add('active');
      modal.querySelector(`[data-tab="${e.target.dataset.tab}"]`).classList.add('active');
    });
  });

  // Ajouter une activité
  const activityForm = modal.querySelector('#add-activity-form');
  if (activityForm) {
    activityForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const formData = new FormData(activityForm);
      
      try {
        const response = await fetch(`/api/admin/crm/${contactId}/activities`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: formData.get('kind'),
            title: formData.get('title'),
            details: formData.get('details'),
            due_date: formData.get('due_date') || null
          })
        });

        if (response.ok) {
          activityForm.reset();
          showStatus('Activité ajoutée', 'success');
          // Recharger la modale
          modal.remove();
          setTimeout(() => showClientDetails(contactId), 300);
        }
      } catch (error) {
        console.error('Erreur:', error);
        showStatus('Erreur lors de l\'ajout', 'error');
      }
    });
  }

  // Marquer une activité complète
  modal.querySelectorAll('.activity-checkbox').forEach(checkbox => {
    checkbox.addEventListener('change', async (e) => {
      const activityId = e.target.dataset.activityId;
      const completed = e.target.checked;
      
      try {
        await fetch(`/api/admin/crm/${contactId}/activities/${activityId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ completed })
        });
        
        if (completed) {
          e.target.closest('.activity-item').classList.add('completed');
        }
      } catch (error) {
        console.error('Erreur:', error);
      }
    });
  });

  // Supprimer une activité
  modal.querySelectorAll('.btn-delete-activity').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      if (!confirm('Supprimer cette activité ?')) return;
      
      const activityId = e.target.dataset.activityId;
      
      try {
        await fetch(`/api/admin/crm/${contactId}/activities/${activityId}`, {
          method: 'DELETE'
        });
        
        modal.remove();
        showStatus('Activité supprimée', 'success');
        setTimeout(() => showClientDetails(contactId), 300);
      } catch (error) {
        console.error('Erreur:', error);
        showStatus('Erreur lors de la suppression', 'error');
      }
    });
  });

  // Bouton Modifier
  const editBtn = modal.querySelector('.btn-edit-client');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      modal.remove();
      showEditClientForm(contactId);
    });
  }
}

/**
 * Affiche le formulaire de modification d'un client
 */
function showEditClientForm(contactId) {
  // Sera implémenté dans la suite
  console.log('Éditer client:', contactId);
}

/**
 * Utilitaire: Debounce
 */
function debounce(func, delay) {
  let timeout;
  return function (...args) {
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(this, args), delay);
  };
}

// Exporter pour utilisation en tant que module
export { loadCrmContacts, showClientDetails };
