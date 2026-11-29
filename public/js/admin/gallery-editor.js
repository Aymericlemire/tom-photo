// Gere la modification et l'organisation de la galerie dans l'administration.
import { api } from '../services/api.js';
import { escapeText as e } from '../utils/escape-text.js';

export function createGalleryEditor(container, showStatus) {
  let gallery;
  let dirty = false;
  let busy = false;
  let savedGallery;
  let categoryNames = [];
  let newCategory = '';

  function hasPendingCategories() {
    return newCategory.trim() !== '' || categoryNames.some((name, index) => name !== gallery.categories[index]);
  }

  function draw() {
    container.innerHTML = `<div class="gallery-editor"><fieldset ${busy ? 'disabled' : ''}>
      <h2>Gestion de la galerie</h2>
      <p>Les modifications ne sont publiées qu’après enregistrement.</p>
      <div class="gallery-editor__fields">
        <label>Titre <input data-gallery-field="title" maxlength="240" value="${e(gallery.title)}"></label>
        <label>Introduction <textarea data-gallery-field="intro" maxlength="1200">${e(gallery.intro)}</textarea></label>
      </div>
      <h3>Catégories</h3>
      ${gallery.categories.map((category, index) => `<div class="gallery-editor__category">
        <label>Nom <input data-category-name="${index}" maxlength="240" value="${e(categoryNames[index])}"></label>
        <button type="button" class="button button--outline button--small" data-action="rename-category" data-index="${index}">Renommer</button>
        <button type="button" class="button button--outline button--small" data-action="category-up" data-index="${index}" ${index === 0 ? 'disabled' : ''} aria-label="Monter ${e(category)}">↑</button>
        <button type="button" class="button button--outline button--small" data-action="category-down" data-index="${index}" ${index === gallery.categories.length - 1 ? 'disabled' : ''} aria-label="Descendre ${e(category)}">↓</button>
        <button type="button" class="button button--outline button--small" data-action="remove-category" data-index="${index}">Supprimer</button>
      </div>`).join('')}
      <div class="gallery-editor__actions"><label>Nouvelle catégorie <input id="gallery-new-category" maxlength="240" value="${e(newCategory)}"></label>
        <button type="button" class="button button--outline button--small" data-action="add-category">Ajouter</button></div>
      <h3>Photos et vidéos</h3>
      <div class="gallery-editor__actions"><button type="button" class="button button--outline button--small" data-action="add-card">Ajouter une carte</button>
        <label>Importer des photos <input type="file" data-upload="photos" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple></label>
        <label>Catégorie des imports <select id="gallery-upload-category">${gallery.categories.map((category) => `<option value="${e(category)}">${e(category)}</option>`).join('')}</select></label>
      </div>
      <div class="gallery-editor__list">${gallery.cards.map((card, index) => `<article class="gallery-editor__card">
        <img src="${e(card.image)}" alt="">
        <div class="gallery-editor__fields">
          <label>Titre <input data-card="${index}" data-field="title" maxlength="240" value="${e(card.title)}"></label>
          <label>Catégorie <select data-card="${index}" data-field="category">${gallery.categories.map((category) => `<option value="${e(category)}" ${category === card.category ? 'selected' : ''}>${e(category)}</option>`).join('')}</select></label>
          <label>Sous-groupe <input data-card="${index}" data-field="group" maxlength="240" value="${e(card.group)}"></label>
          <label>Type <select data-card="${index}" data-field="type"><option value="photo" ${card.type === 'photo' ? 'selected' : ''}>Photo</option><option value="video" ${card.type === 'video' ? 'selected' : ''}>Vidéo</option></select></label>
          <label>Description <textarea data-card="${index}" data-field="description" maxlength="1200">${e(card.description)}</textarea></label>
          <label>Chemin de l’image <input data-card="${index}" data-field="image" maxlength="500" value="${e(card.image)}"></label>
          <label>Remplacer l’image <input type="file" data-upload="image" data-index="${index}" accept="image/jpeg,image/png,image/webp,image/gif,image/avif"></label>
          <label>Chemin de la vidéo <input data-card="${index}" data-field="video" maxlength="500" value="${e(card.video)}"></label>
          <label>Importer une vidéo <input type="file" data-upload="video" data-index="${index}" accept="video/mp4,video/webm"></label>
        </div>
        <div class="gallery-editor__card-actions">
          <button type="button" class="button button--outline button--small" data-action="card-up" data-index="${index}" ${index === 0 ? 'disabled' : ''}>↑ Monter</button>
          <button type="button" class="button button--outline button--small" data-action="card-down" data-index="${index}" ${index === gallery.cards.length - 1 ? 'disabled' : ''}>↓ Descendre</button>
          <button type="button" class="button button--outline button--small" data-action="remove-card" data-index="${index}">Supprimer</button>
        </div></article>`).join('')}</div>
      <button type="button" class="button button--dark" data-action="save">Enregistrer la galerie</button>
      ${dirty ? '<span> Modifications non enregistrées</span>' : ''}
    </fieldset></div>`;
  }

  function move(items, index, offset) {
    const target = index + offset;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    dirty = true;
  }

  container.addEventListener('input', (event) => {
    const target = event.target;
    if (target.dataset.galleryField) {
      gallery[target.dataset.galleryField] = target.value;
      dirty = true;
    } else if (target.dataset.card !== undefined) {
      gallery.cards[Number(target.dataset.card)][target.dataset.field] = target.value;
      dirty = true;
    } else if (target.dataset.categoryName !== undefined) {
      categoryNames[Number(target.dataset.categoryName)] = target.value;
    } else if (target.id === 'gallery-new-category') {
      newCategory = target.value;
    }
  });

  container.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || busy) return;
    const index = Number(button.dataset.index);
    const action = button.dataset.action;
    let redraw = true;
    try {
      if (action === 'save') {
        if (hasPendingCategories()) throw new Error('Ajoutez ou renommez les catégories saisies avant d’enregistrer.');
        busy = true;
        draw();
        const content = await api('/api/admin/content');
        if (JSON.stringify(content.gallery) !== savedGallery) {
          throw new Error('La galerie a été modifiée ailleurs. Copiez vos changements, puis rechargez la page avant de les reporter.');
        }
        content.gallery = gallery;
        await api('/api/admin/content', { method: 'PUT', body: JSON.stringify(content) });
        dirty = false;
        try {
          gallery = (await api('/api/admin/content')).gallery;
          savedGallery = JSON.stringify(gallery);
          categoryNames = [...gallery.categories];
        } catch (error) {
          showStatus(`Galerie enregistrée, mais impossible de la recharger : ${error.message}`, true);
          return;
        }
        showStatus('La galerie a été enregistrée.');
      } else if (action === 'add-category' || action === 'rename-category') {
        const input = action === 'add-category' ? container.querySelector('#gallery-new-category') : container.querySelector(`[data-category-name="${index}"]`);
        const value = input.value.trim();
        if (!value) throw new Error('Indiquez un nom de catégorie.');
        if (gallery.categories.some((category, i) => (action !== 'rename-category' || i !== index) && category.toLocaleLowerCase('fr-FR') === value.toLocaleLowerCase('fr-FR'))) {
          throw new Error('Cette catégorie existe déjà.');
        }
        if (action === 'add-category') {
          if (gallery.categories.length >= 24) throw new Error('Maximum de 24 catégories.');
          gallery.categories.push(value);
          categoryNames.push(value);
          newCategory = '';
        } else {
          const previous = gallery.categories[index];
          gallery.categories[index] = value;
          categoryNames[index] = value;
          gallery.cards.forEach((card) => { if (card.category === previous) card.category = value; });
        }
        dirty = true;
      } else if (action === 'remove-category') {
        if (gallery.categories.length === 1) throw new Error('Conservez au moins une catégorie.');
        if (gallery.cards.some((card) => card.category === gallery.categories[index])) throw new Error('Déplacez ou supprimez d’abord les cartes de cette catégorie.');
        if (!confirm(`Supprimer la catégorie « ${gallery.categories[index]} » ?`)) return;
        gallery.categories.splice(index, 1);
        categoryNames.splice(index, 1);
        dirty = true;
      } else if (action === 'category-up' || action === 'category-down') {
        move(gallery.categories, index, action === 'category-up' ? -1 : 1);
        move(categoryNames, index, action === 'category-up' ? -1 : 1);
      } else if (action === 'add-card') {
        if (gallery.cards.length >= 120) throw new Error('Maximum de 120 cartes.');
        gallery.cards.push({ title: 'Nouvelle photo', image: '/images/portrait.jpg', description: '', category: gallery.categories[0], group: '', type: 'photo', video: '' });
        dirty = true;
      } else if (action === 'remove-card') {
        if (!confirm('Supprimer cette carte de la galerie ?')) return;
        gallery.cards.splice(index, 1);
        dirty = true;
      } else if (action === 'card-up' || action === 'card-down') {
        move(gallery.cards, index, action === 'card-up' ? -1 : 1);
      }
    } catch (error) {
      showStatus(error.message, true);
      if (!busy) redraw = false;
    } finally {
      busy = false;
      if (redraw) draw();
    }
  });

  container.addEventListener('change', async (event) => {
    const input = event.target;
    if (!input.dataset.upload || !input.files.length || busy) return;
    const files = [...input.files];
    const kind = input.dataset.upload === 'video' ? 'video' : 'image';
    const category = container.querySelector('#gallery-upload-category').value;
    const index = Number(input.dataset.index);
    if (input.dataset.upload === 'photos' && gallery.cards.length + files.length > 120) {
      showStatus('Maximum de 120 cartes dans la galerie.', true);
      input.value = '';
      return;
    }
    busy = true;
    draw();
    try {
      for (const file of files) {
        const body = new FormData();
        body.append('kind', kind);
        body.append('file', file);
        const result = await api('/api/admin/uploads', { method: 'POST', body });
        if (input.dataset.upload === 'photos') {
          gallery.cards.push({ title: file.name.replace(/\.[^/.]+$/, ''), image: result.url, description: '', category, group: '', type: 'photo', video: '' });
        } else {
          gallery.cards[index][kind] = result.url;
          if (kind === 'video') gallery.cards[index].type = 'video';
        }
        dirty = true;
      }
      showStatus('Fichier importé. Enregistrez la galerie pour publier les modifications.');
    } catch (error) {
      showStatus(`Import interrompu : ${error.message}. Les fichiers déjà importés restent dans le brouillon.`, true);
    } finally {
      busy = false;
      draw();
    }
  });

  return {
    async load() {
      const content = await api('/api/admin/content');
      gallery = structuredClone(content.gallery);
      savedGallery = JSON.stringify(content.gallery);
      categoryNames = [...gallery.categories];
      newCategory = '';
      dirty = false;
      draw();
    },
    isDirty() { return dirty || (gallery && hasPendingCategories()); },
    isBusy() { return busy; }
  };
}
