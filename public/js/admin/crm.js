// Gere le chargement et les actions de suivi des contacts du CRM.
import { api } from '../services/api.js';
import {
  STAGES, renderCrmHeader, renderNewContact, renderToolbar, renderPipeline,
  renderDirectory, renderContactDetail, renderFollowUps
} from './crm-views.js';

export function createCrm(container, showStatus) {
  let data;
  let selectedId = null;
  let view = 'pipeline';
  let search = '';
  let stage = '';
  let newContact = false;
  let busy = false;
  let draggedId = null;

  function isDirty() {
    return Boolean(container.querySelector('form[data-dirty="true"]'));
  }

  function confirmDiscard() {
    return !isDirty() || confirm('Quitter sans enregistrer les modifications de la fiche ou de la relance ?');
  }

  function visibleContacts() {
    const needle = search.trim().toLocaleLowerCase('fr-FR');
    return data.items.filter((contact) => (!stage || contact.stage === stage) && (!needle ||
      [contact.name, contact.email, contact.phone, contact.company, contact.notes]
        .some((value) => String(value || '').toLocaleLowerCase('fr-FR').includes(needle))));
  }

  function renderList() {
    const list = container.querySelector('#crm-list');
    const contacts = visibleContacts();
    list.innerHTML = view === 'pipeline' ? renderPipeline(contacts) : renderDirectory(contacts, selectedId);
  }

  function render() {
    container.innerHTML = `<section class="crm" aria-label="CRM clients">
      ${renderCrmHeader(data)}
      ${newContact ? renderNewContact() : ''}
      ${renderToolbar(view)}
      <div class="${view === 'contacts' ? 'crm__workspace' : ''}">
        <div id="crm-list"></div>
        ${view === 'contacts' ? renderContactDetail(data.items.find((contact) => contact.id === selectedId)) : ''}
      </div>${renderFollowUps(data.items)}</section>`;
    container.querySelector('[data-filter="search"]').value = search;
    container.querySelector('[data-filter="stage"]').value = stage;
    renderList();
  }

  async function load() {
    data = await api('/api/admin/crm');
    if (!data.items.some((contact) => contact.id === selectedId)) selectedId = data.items[0]?.id ?? null;
    render();
  }

  async function perform(action, message) {
    if (busy) return;
    busy = true;
    const controls = [...container.querySelectorAll('button, input, select, textarea')];
    const previouslyDisabled = controls.map((control) => control.disabled);
    controls.forEach((control) => { control.disabled = true; });
    let completed = false;
    try {
      const result = await action();
      completed = true;
      if (result?.contact?.id) selectedId = result.contact.id;
      newContact = false;
      await load();
      showStatus(typeof message === 'function' ? message(result) : message);
      return true;
    } catch (error) {
      if (completed) {
        container.innerHTML = '<div class="editor-section"><p>Opération enregistrée, mais le CRM ne peut pas être actualisé.</p><button class="button button--outline" type="button" data-action="refresh">Réessayer l’actualisation</button></div>';
        showStatus(`Opération enregistrée ; actualisation impossible : ${error.message}`, true);
      } else {
        showStatus(error.message, true);
      }
      return completed;
    } finally {
      controls.forEach((control, index) => { control.disabled = previouslyDisabled[index]; });
      busy = false;
    }
  }

  async function changeStage(id, nextStage) {
    const contact = data.items.find((entry) => entry.id === id);
    if (!contact || contact.stage === nextStage || !STAGES.some(([key]) => key === nextStage)) return;
    if (!confirmDiscard()) {
      renderList();
      return;
    }
    const updated = await perform(() => api(`/api/admin/crm/${id}`, {
      method: 'PATCH', body: JSON.stringify({ stage: nextStage })
    }), `${contact.name} : étape commerciale mise à jour.`);
    if (!updated) renderList();
  }

  container.addEventListener('input', (event) => {
    if (event.target.dataset.filter === 'search') {
      search = event.target.value;
      renderList();
      return;
    }
    const form = event.target.closest('form[data-form]');
    if (form) form.dataset.dirty = 'true';
  });

  container.addEventListener('change', (event) => {
    const target = event.target;
    if (target.dataset.filter === 'stage') {
      stage = target.value;
      renderList();
    } else if (target.dataset.stageId) {
      changeStage(Number(target.dataset.stageId), target.value);
    } else if (target.dataset.activity) {
      if (!confirmDiscard()) {
        target.checked = !target.checked;
        return;
      }
      perform(() => api(`/api/admin/crm/${selectedId}/activities/${target.dataset.activity}`, {
        method: 'PATCH', body: JSON.stringify({ completed: target.checked })
      }), 'La relance a été mise à jour.').then((updated) => {
        if (!updated) target.checked = !target.checked;
      });
    } else if (target.name === 'kind' && target.form?.dataset.form === 'activity') {
      const dueDate = target.form.elements.due_date;
      dueDate.required = target.value === 'task';
      dueDate.disabled = target.value !== 'task';
      if (target.value !== 'task') dueDate.value = '';
    }
  });

  container.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || busy) return;
    const action = button.dataset.action;
    if (action === 'delete-activity') {
      if (!confirmDiscard() || !confirm('Supprimer définitivement cette note ou relance ?')) return;
      perform(() => api(`/api/admin/crm/${selectedId}/activities/${button.dataset.id}`, { method: 'DELETE' }), 'L’activité a été supprimée.');
      return;
    }
    if (!confirmDiscard()) return;
    if (action === 'refresh') {
      perform(() => Promise.resolve(), 'CRM actualisé.');
    } else if (action === 'new') {
      newContact = true;
      render();
      container.querySelector('[data-form="new"] input').focus();
    } else if (action === 'cancel-new') {
      newContact = false;
      render();
    } else if (action === 'pipeline' || action === 'contacts') {
      view = action;
      newContact = false;
      render();
    } else if (action === 'select') {
      selectedId = Number(button.dataset.id);
      view = 'contacts';
      newContact = false;
      render();
      container.querySelector('.crm__profile input')?.focus();
    }
  });

  container.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = event.target;
    const otherDraft = [...container.querySelectorAll('form[data-dirty="true"]')].some((item) => item !== form);
    if (otherDraft && !confirm('Enregistrer cette action et abandonner les autres modifications non enregistrées ?')) return;
    const values = Object.fromEntries(new FormData(form));
    if (form.dataset.form === 'new') {
      perform(async () => {
        const result = await api('/api/admin/crm', {
          method: 'POST', body: JSON.stringify({ ...values, stage: 'lead', notes: '' })
        });
        view = 'contacts';
        return result;
      }, (result) => result.created ? 'La fiche client a été créée.' : 'Cette fiche existe déjà : elle a été sélectionnée.');
    } else if (form.dataset.form === 'profile') {
      perform(() => api(`/api/admin/crm/${selectedId}`, {
        method: 'PATCH', body: JSON.stringify(values)
      }), 'La fiche client a été enregistrée.');
    } else if (form.dataset.form === 'activity') {
      values.due_date ||= '';
      perform(() => api(`/api/admin/crm/${selectedId}/activities`, {
        method: 'POST', body: JSON.stringify(values)
      }), 'L’activité a été ajoutée au suivi.');
    }
  });

  container.addEventListener('dragstart', (event) => {
    const card = event.target.closest('[data-drag-id]');
    if (!card || busy || isDirty()) {
      event.preventDefault();
      return;
    }
    draggedId = Number(card.dataset.dragId);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', String(draggedId));
  });
  container.addEventListener('dragover', (event) => {
    if (draggedId && event.target.closest('[data-drop-stage]')) event.preventDefault();
  });
  container.addEventListener('drop', (event) => {
    const column = event.target.closest('[data-drop-stage]');
    if (!column || !draggedId) return;
    event.preventDefault();
    const id = draggedId;
    draggedId = null;
    changeStage(id, column.dataset.dropStage);
  });
  container.addEventListener('dragend', () => { draggedId = null; });

  return { load, isDirty, confirmDiscard, isBusy: () => busy };
}
