// Affiche la galerie et gere ses filtres et sa visionneuse.
import { escapeText as e } from '../utils/escape-text.js';
import { pageIntro } from './editorial.js';

function tile(item, index) {
  const isVideo = item.type === 'video' && item.video;
  return `<button type="button" class="home-photo gallery-tile${isVideo ? ' gallery-tile--video' : ''}" data-parallax data-card-index="${index}" aria-label="Agrandir : ${e(item.title)}">
    <img data-parallax-media src="${e(item.image)}" alt="${e(item.title)}" loading="lazy">
    ${isVideo ? '<span class="gallery-tile__play" aria-hidden="true">▶</span>' : ''}
    <span class="home-photo__shade"></span><span class="home-photo__label"><strong>${e(item.title)}</strong>
    ${item.description ? `<span>${e(item.description)}</span>` : ''}</span></button>`;
}

function galleryContents(gallery, category) {
  const visible = category ? gallery.cards.filter((card) => card.category === category) : gallery.cards;
  const categories = category ? [category] : gallery.categories;
  return `<nav class="gallery-filters" aria-label="Filtrer la galerie par catégorie">
    ${[['', 'Toutes les photos'], ...gallery.categories.map((name) => [name, name])].map(([value, label]) => {
      const count = value ? gallery.cards.filter((card) => card.category === value).length : gallery.cards.length;
      return `<button type="button" data-category="${e(value)}" class="${value === category ? 'is-active' : ''}" aria-pressed="${value === category}">${e(label)} <span>${count}</span></button>`;
    }).join('')}
  </nav>
  ${visible.length ? '' : '<p class="gallery-empty">Aucune photo dans cette catégorie pour le moment.</p>'}
  <div class="gallery-sections">${categories.map((name) => {
    const groups = new Map();
    for (const card of gallery.cards.filter((item) => item.category === name)) {
      const group = card.group || '';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(card);
    }
    return `<section class="gallery-category" aria-label="${e(name)}">
      ${category ? '' : `<h2 class="gallery-category__title">${e(name)}</h2>`}
      ${Array.from(groups, ([group, cards]) => `<div class="gallery-subsection">
        ${group ? `<h3 class="gallery-subsection__title">${e(group)}</h3>` : ''}
        <div class="photo-grid">${cards.map((item) => tile(item, gallery.cards.indexOf(item))).join('')}</div>
      </div>`).join('')}</section>`;
  }).join('')}</div>`;
}

export function renderGallery(gallery) {
  return `${pageIntro('Un regard, plusieurs histoires', gallery.title, gallery.intro)}
    <section class="section-wrap section-wrap--top" id="gallery-content"></section>`;
}

function openLightbox(items, startIndex) {
  let index = startIndex;
  const previousFocus = document.activeElement;
  const previousOverflow = document.body.style.overflow;
  const dialog = document.createElement('div');
  dialog.className = 'lightbox';
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'Visionneuse de la galerie');
  dialog.tabIndex = -1;

  function draw() {
    const item = items[index];
    const isVideo = item.type === 'video' && item.video;
    dialog.innerHTML = `<div class="lightbox__backdrop" data-action="close"></div>
      <div class="lightbox__topbar"><span class="lightbox__counter">${index + 1} / ${items.length}</span>
        <button class="lightbox__close" type="button" data-action="close" aria-label="Fermer">✕</button></div>
      ${items.length > 1 ? '<button class="lightbox__nav lightbox__nav--prev" type="button" data-action="previous" aria-label="Visuel précédent">‹</button>' : ''}
      <figure class="lightbox__stage">${isVideo
        ? `<video class="lightbox__media" src="${e(item.video)}" poster="${e(item.image)}" controls autoplay playsinline></video>`
        : `<img class="lightbox__media" src="${e(item.image)}" alt="${e(item.title)}">`}
        <figcaption class="lightbox__caption"><strong>${e(item.title)}</strong>${item.description ? `<span>${e(item.description)}</span>` : ''}</figcaption></figure>
      ${items.length > 1 ? `<button class="lightbox__nav lightbox__nav--next" type="button" data-action="next" aria-label="Visuel suivant">›</button>
        <div class="lightbox__thumbs" role="tablist" aria-label="Vignettes">${items.map((thumb, i) =>
    `<button type="button" class="lightbox__thumb${i === index ? ' is-active' : ''}" data-index="${i}" aria-label="${e(thumb.title)}" aria-selected="${i === index}" role="tab">
      <img src="${e(thumb.image)}" alt="" loading="lazy">${thumb.type === 'video' ? '<span class="lightbox__thumb-play" aria-hidden="true">▶</span>' : ''}</button>`).join('')}</div>` : ''}`;
  }
  function close() {
    document.removeEventListener('keydown', onKey);
    dialog.remove();
    document.body.style.overflow = previousOverflow;
    if (previousFocus?.isConnected) previousFocus.focus();
  }
  function move(offset) {
    index = (index + offset + items.length) % items.length;
    draw();
    dialog.querySelector('.lightbox__close').focus();
  }
  function onKey(event) {
    if (event.key === 'Escape') close();
    else if (event.key === 'ArrowRight') move(1);
    else if (event.key === 'ArrowLeft') move(-1);
    else if (event.key === 'Tab') {
      const focusable = [...dialog.querySelectorAll('button, video[controls]')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    }
  }
  dialog.addEventListener('click', (event) => {
    const target = event.target.closest('[data-action], [data-index]');
    if (!target) return;
    if (target.dataset.action === 'close') close();
    else if (target.dataset.action === 'previous') move(-1);
    else if (target.dataset.action === 'next') move(1);
    else if (target.dataset.index !== undefined) {
      index = Number(target.dataset.index);
      draw();
      dialog.querySelector('.lightbox__close').focus();
    }
  });
  draw();
  document.body.append(dialog);
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  dialog.querySelector('.lightbox__close').focus();
}

export function setupGallery(gallery, onDraw = () => {}) {
  const container = document.querySelector('#gallery-content');
  const requested = new URLSearchParams(location.search).get('category') || '';
  let category = gallery.categories.includes(requested) ? requested : '';
  function draw() {
    container.innerHTML = galleryContents(gallery, category);
    onDraw();
  }
  container.addEventListener('click', (event) => {
    const filter = event.target.closest('button[data-category]');
    if (filter) {
      category = filter.dataset.category;
      const url = new URL(location.href);
      if (category) url.searchParams.set('category', category);
      else url.searchParams.delete('category');
      history.replaceState(null, '', url);
      draw();
      container.querySelectorAll('button[data-category]').forEach((button) => {
        if (button.dataset.category === category) button.focus();
      });
      return;
    }
    const card = event.target.closest('button[data-card-index]');
    if (card) {
      const item = gallery.cards[Number(card.dataset.cardIndex)];
      const visible = category ? gallery.cards.filter((entry) => entry.category === category) : gallery.cards;
      openLightbox(visible, visible.indexOf(item));
    }
  });
  draw();
}
