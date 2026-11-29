/**
 * public/js/admin/tasks.js
 * ───────────────────────────────────────────────────────────────────────────
 * Module de gestion des tâches et rappels pour l'administrateur (PHASE 6).
 * Permet la création, modification, suppression et suivi des tâches.
 *
 * Statuts : pending, in_progress, done, cancelled
 * Priorités : low, normal, high, urgent
 * ───────────────────────────────────────────────────────────────────────────
 */

function createTasksPanel() {
  let tasks = [];
  let isDirtyFlag = false;
  let isBusyFlag = false;
  let currentFilter = 'pending';

  const container = document.querySelector('#tasks-editor');
  if (!container) return { load: async () => {}, isBusy: () => false, isDirty: () => false, confirmDiscard: () => true };

  // Statuts et priorités
  const statuses = {
    pending: { label: 'À faire', color: '#FF9800', icon: '📋' },
    in_progress: { label: 'En cours', color: '#2196F3', icon: '⚙️' },
    done: { label: 'Terminée', color: '#4CAF50', icon: '✓' },
    cancelled: { label: 'Annulée', color: '#9E9E9E', icon: '✗' }
  };

  const priorities = {
    low: { label: 'Basse', color: '#90CAF9' },
    normal: { label: 'Normale', color: '#66BB6A' },
    high: { label: 'Haute', color: '#FFA726' },
    urgent: { label: 'Urgente', color: '#EF5350' }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // Chargement des tâches
  // ─────────────────────────────────────────────────────────────────────────
  async function load() {
    isBusyFlag = true;
    try {
      const response = await fetch(`/api/admin/tasks?filter=${currentFilter}`);
      if (!response.ok) throw new Error('Erreur lors de la récupération des tâches');
      tasks = await response.json();
      render();
    } catch (error) {
      console.error('Erreur:', error);
      showError('Impossible de charger les tâches');
    } finally {
      isBusyFlag = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Rendu de l'interface
  // ─────────────────────────────────────────────────────────────────────────
  function render() {
    container.innerHTML = `
      <div class="tasks-panel">
        <div class="tasks-header">
          <h2>Tâches et rappels</h2>
          <div class="tasks-stats">
            <div class="stat">
              <span class="stat-value">${tasks.length}</span>
              <span class="stat-label">Total</span>
            </div>
            <div class="stat">
              <span class="stat-value">${tasks.filter(t => t.status === 'pending').length}</span>
              <span class="stat-label">À faire</span>
            </div>
            <div class="stat">
              <span class="stat-value">${tasks.filter(t => t.status === 'in_progress').length}</span>
              <span class="stat-label">En cours</span>
            </div>
            <div class="stat">
              <span class="stat-value">${tasks.filter(t => t.status === 'done').length}</span>
              <span class="stat-label">Terminées</span>
            </div>
          </div>
        </div>

        <div class="tasks-controls">
          <div class="tasks-filters">
            ${Object.entries({ pending: 'À faire', overdue: 'En retard', 'due-soon': 'À venir', all: 'Toutes' }).map(([value, label]) => `
              <button class="filter-btn ${currentFilter === value ? 'active' : ''}" data-filter="${value}" type="button">
                ${label}
              </button>
            `).join('')}
          </div>
          <button class="button button--primary" id="btn-new-task" type="button">
            <span>➕</span> Nouvelle tâche
          </button>
        </div>

        <div class="tasks-list" id="tasks-list">
          ${tasks.length === 0 ? '<div class="tasks-empty"><p>Aucune tâche pour le moment.</p></div>' : ''}
        </div>
      </div>
    `;

    // Remplir la liste si tâches disponibles
    if (tasks.length > 0) {
      const tasksList = container.querySelector('#tasks-list');
      tasksList.innerHTML = tasks.map(task => createTaskCard(task)).join('');
      tasksList.querySelectorAll('.task-card').forEach(card => {
        card.addEventListener('click', () => showTaskDetails(card.dataset.id));
      });
      tasksList.querySelectorAll('.btn-delete-task').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          deleteTask(Number(btn.dataset.id));
        });
      });
      tasksList.querySelectorAll('.btn-status-change').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          updateTaskStatus(Number(btn.dataset.id), btn.dataset.status);
        });
      });
    }

    // Événements
    container.querySelector('.tasks-filters').querySelectorAll('.filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        currentFilter = btn.dataset.filter;
        load();
      });
    });

    container.querySelector('#btn-new-task').addEventListener('click', () => showTaskForm());
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Créer une carte de tâche
  // ─────────────────────────────────────────────────────────────────────────
  function createTaskCard(task) {
    const status = statuses[task.status] || statuses.pending;
    const priority = priorities[task.priority] || priorities.normal;
    const dueDate = task.due_date ? new Date(task.due_date).toLocaleDateString('fr-FR') : '';
    const isOverdue = task.due_date && new Date(task.due_date) < new Date() && task.status !== 'done';

    return `
      <div class="task-card task-card--${task.status} ${isOverdue ? 'task-card--overdue' : ''}" data-id="${task.id}">
        <div class="task-header">
          <div class="task-title-section">
            <h3 class="task-title">${task.title}</h3>
            <div class="task-badges">
              <span class="task-badge task-badge--priority" style="background-color: ${priority.color}">${priority.label}</span>
              <span class="task-badge task-badge--status" style="background-color: ${status.color}">${status.icon} ${status.label}</span>
            </div>
          </div>
          <button class="btn-delete-task" data-id="${task.id}" type="button" title="Supprimer">🗑️</button>
        </div>

        ${task.description ? `<p class="task-description">${escapeHtml(task.description)}</p>` : ''}

        <div class="task-metadata">
          ${dueDate ? `<span class="task-meta-item">📅 ${dueDate}</span>` : ''}
          ${task.assigned_to ? `<span class="task-meta-item">👤 ${escapeHtml(task.assigned_to)}</span>` : ''}
          ${task.created_at ? `<span class="task-meta-item">📌 ${new Date(task.created_at).toLocaleDateString('fr-FR')}</span>` : ''}
        </div>

        <div class="task-actions">
          ${task.status !== 'done' ? `<button class="btn-status-change" data-id="${task.id}" data-status="done" type="button">✓ Terminer</button>` : ''}
          ${task.status !== 'pending' ? `<button class="btn-status-change" data-id="${task.id}" data-status="pending" type="button">◄ Réouvrir</button>` : ''}
          <button class="btn-edit-task" data-id="${task.id}" type="button">✎ Modifier</button>
        </div>
      </div>
    `;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Afficher les détails d'une tâche
  // ─────────────────────────────────────────────────────────────────────────
  function showTaskDetails(taskId) {
    const task = tasks.find(t => t.id === Number(taskId));
    if (!task) return;

    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-content modal-lg">
        <div class="modal-header">
          <h2>${escapeHtml(task.title)}</h2>
          <button class="btn-close" type="button">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>Statut</label>
            <div class="status-buttons">
              ${Object.entries(statuses).map(([status, info]) => `
                <button class="status-btn ${task.status === status ? 'active' : ''}" data-status="${status}" type="button">
                  ${info.icon} ${info.label}
                </button>
              `).join('')}
            </div>
          </div>

          <div class="form-group">
            <label>Priorité</label>
            <select id="priority-select" class="form-control">
              ${Object.entries(priorities).map(([priority, info]) => `
                <option value="${priority}" ${task.priority === priority ? 'selected' : ''}>${info.label}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Description</label>
            <textarea id="description-input" class="form-control" rows="3" placeholder="Détails de la tâche">${escapeHtml(task.description || '')}</textarea>
          </div>

          <div class="form-group">
            <label>Date d'échéance</label>
            <input type="date" id="due-date-input" class="form-control" value="${task.due_date ? task.due_date.split('T')[0] : ''}">
          </div>

          <div class="form-group">
            <label>Affectée à</label>
            <input type="text" id="assigned-to-input" class="form-control" placeholder="Nom ou email" value="${escapeHtml(task.assigned_to || '')}">
          </div>

          <div class="form-group">
            <label>Notes</label>
            <textarea id="notes-input" class="form-control" rows="2" placeholder="Notes privées">${escapeHtml(task.notes || '')}</textarea>
          </div>

          ${task.created_at ? `
            <div class="form-group">
              <small><strong>Créée :</strong> ${new Date(task.created_at).toLocaleString('fr-FR')}</small>
              ${task.completed_at ? `<br><small><strong>Terminée :</strong> ${new Date(task.completed_at).toLocaleString('fr-FR')}</small>` : ''}
            </div>
          ` : ''}
        </div>
        <div class="modal-footer">
          <button class="button" type="button" id="btn-modal-close">Fermer</button>
          <button class="button button--primary" type="button" id="btn-save-task">Enregistrer</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('.btn-close').addEventListener('click', () => modal.remove());
    modal.querySelector('#btn-modal-close').addEventListener('click', () => modal.remove());
    modal.querySelector('#btn-save-task').addEventListener('click', () => {
      updateTask(Number(taskId), modal);
    });

    modal.querySelectorAll('.status-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        modal.querySelectorAll('.status-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
    });

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Formulaire de création
  // ─────────────────────────────────────────────────────────────────────────
  function showTaskForm() {
    const modal = document.createElement('div');
    modal.className = 'modal-overlay';
    modal.innerHTML = `
      <div class="modal-content modal-lg">
        <div class="modal-header">
          <h2>Nouvelle tâche</h2>
          <button class="btn-close" type="button">✕</button>
        </div>
        <div class="modal-body">
          <div class="form-group">
            <label>Titre *</label>
            <input type="text" id="title-input" class="form-control" placeholder="Titre de la tâche" required>
          </div>

          <div class="form-group">
            <label>Description</label>
            <textarea id="description-input" class="form-control" rows="3" placeholder="Détails de la tâche"></textarea>
          </div>

          <div class="form-group">
            <label>Priorité</label>
            <select id="priority-select" class="form-control">
              ${Object.entries(priorities).map(([priority, info]) => `
                <option value="${priority}">${info.label}</option>
              `).join('')}
            </select>
          </div>

          <div class="form-group">
            <label>Date d'échéance</label>
            <input type="date" id="due-date-input" class="form-control">
          </div>

          <div class="form-group">
            <label>Affectée à</label>
            <input type="text" id="assigned-to-input" class="form-control" placeholder="Nom ou email">
          </div>

          <div class="form-group">
            <label>Notes</label>
            <textarea id="notes-input" class="form-control" rows="2" placeholder="Notes privées"></textarea>
          </div>
        </div>
        <div class="modal-footer">
          <button class="button" type="button" id="btn-modal-close">Annuler</button>
          <button class="button button--primary" type="button" id="btn-create-task">Créer</button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.querySelector('.btn-close').addEventListener('click', () => modal.remove());
    modal.querySelector('#btn-modal-close').addEventListener('click', () => modal.remove());
    modal.querySelector('#btn-create-task').addEventListener('click', () => createTask(modal));

    modal.addEventListener('click', (e) => {
      if (e.target === modal) modal.remove();
    });

    modal.querySelector('#title-input').focus();
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Créer une tâche
  // ─────────────────────────────────────────────────────────────────────────
  async function createTask(modal) {
    const title = modal.querySelector('#title-input').value.trim();
    if (!title) {
      showError('Le titre est obligatoire');
      return;
    }

    isBusyFlag = true;
    try {
      const response = await fetch('/api/admin/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description: modal.querySelector('#description-input').value || null,
          priority: modal.querySelector('#priority-select').value,
          due_date: modal.querySelector('#due-date-input').value || null,
          assigned_to: modal.querySelector('#assigned-to-input').value || null,
          notes: modal.querySelector('#notes-input').value || null
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erreur lors de la création');
      }

      modal.remove();
      await load();
      showSuccess('Tâche créée');
    } catch (error) {
      console.error('Erreur:', error);
      showError(error.message || 'Impossible de créer la tâche');
    } finally {
      isBusyFlag = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Mettre à jour une tâche
  // ─────────────────────────────────────────────────────────────────────────
  async function updateTask(taskId, modal) {
    isBusyFlag = true;
    try {
      const prioritySelect = modal.querySelector('#priority-select');
      const statusBtn = modal.querySelector('.status-btn.active');

      const response = await fetch(`/api/admin/tasks/${taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: modal.querySelector('.modal-header h2').textContent,
          description: modal.querySelector('#description-input').value || null,
          priority: prioritySelect.value,
          status: statusBtn?.dataset.status || 'pending',
          due_date: modal.querySelector('#due-date-input').value || null,
          assigned_to: modal.querySelector('#assigned-to-input').value || null,
          notes: modal.querySelector('#notes-input').value || null
        })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Erreur lors de la mise à jour');
      }

      modal.remove();
      await load();
      showSuccess('Tâche mise à jour');
    } catch (error) {
      console.error('Erreur:', error);
      showError(error.message || 'Impossible de mettre à jour la tâche');
    } finally {
      isBusyFlag = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Changer le statut d'une tâche
  // ─────────────────────────────────────────────────────────────────────────
  async function updateTaskStatus(taskId, status) {
    isBusyFlag = true;
    try {
      const response = await fetch(`/api/admin/tasks/${taskId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });

      if (!response.ok) throw new Error('Erreur lors de la mise à jour');

      await load();
    } catch (error) {
      console.error('Erreur:', error);
      showError('Impossible de mettre à jour le statut');
    } finally {
      isBusyFlag = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Supprimer une tâche
  // ─────────────────────────────────────────────────────────────────────────
  async function deleteTask(taskId) {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cette tâche ?')) return;

    isBusyFlag = true;
    try {
      const response = await fetch(`/api/admin/tasks/${taskId}`, { method: 'DELETE' });
      if (!response.ok) throw new Error('Erreur lors de la suppression');

      await load();
      showSuccess('Tâche supprimée');
    } catch (error) {
      console.error('Erreur:', error);
      showError('Impossible de supprimer la tâche');
    } finally {
      isBusyFlag = false;
    }
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Utilitaires
  // ─────────────────────────────────────────────────────────────────────────
  function showError(message) {
    const notification = document.createElement('div');
    notification.className = 'notification notification--error';
    notification.textContent = message;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
  }

  function showSuccess(message) {
    const notification = document.createElement('div');
    notification.className = 'notification notification--success';
    notification.textContent = message;
    document.body.appendChild(notification);
    setTimeout(() => notification.remove(), 3000);
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  // ─────────────────────────────────────────────────────────────────────────
  // Interface publique
  // ─────────────────────────────────────────────────────────────────────────
  return {
    load,
    isBusy: () => isBusyFlag,
    isDirty: () => isDirtyFlag,
    confirmDiscard: () => !isDirtyFlag || confirm('Êtes-vous sûr de quitter sans enregistrer ?')
  };
}

export { createTasksPanel };
