// Construit les pages editoriales et leurs cartes de contenu.
import { escapeText as e } from '../utils/escape-text.js';
import { galleryCategoryForHomeCard } from '../utils/gallery-links.js';

export function pageIntro(eyebrow, title, intro = '') {
  return `<section class="page-intro"><div class="page-intro__inner">
    ${eyebrow ? `<span class="eyebrow">${e(eyebrow)}</span>` : ''}<h1>${e(title)}</h1>
    ${intro ? `<p>${e(intro)}</p>` : ''}</div></section>`;
}

function contentCard(item, action, destination) {
  return `<article class="content-card" data-parallax>
    <img class="content-card__image" data-parallax-media src="${e(item.image)}" alt="${e(item.title)}" loading="lazy">
    <div class="content-card__body"><h2>${e(item.title)}</h2>
      ${item.description ? `<p>${e(item.description)}</p>` : ''}
      ${item.details ? `<p class="card-meta">${e(item.details)}</p>` : ''}
      ${item.price ? `<p class="card-price">${e(item.price)}</p>` : ''}
      <a class="button button--outline" href="${e(destination)}">${e(action)}</a></div></article>`;
}

export function renderExpertise(expertise, gallery) {
  return `${pageIntro(expertise.eyebrow, expertise.title, expertise.intro)}
    <section class="section-wrap section-wrap--top"><div class="content-grid">
      ${expertise.cards.map((item) => {
    const category = galleryCategoryForHomeCard(item, gallery);
    return contentCard(item, expertise.cardAction, category ? `/galerie?category=${encodeURIComponent(category)}` : '/galerie');
  }).join('')}
    </div></section>`;
}

export function renderPricing(pricing) {
  return `${pageIntro(pricing.eyebrow, pricing.title, pricing.intro)}
    <section class="section-wrap section-wrap--top"><div class="content-grid">
      ${pricing.cards.map((item) => contentCard(item, pricing.cardAction, '/contact')).join('')}
    </div></section>
    <section class="section-wrap wedding-section"><div class="section-heading">
      <span class="eyebrow eyebrow--dark">${e(pricing.weddingEyebrow)}</span><h2>${e(pricing.weddingTitle)}</h2></div>
      <div class="wedding-grid">${pricing.weddings.map((item) => `<article class="wedding-card">
        <h3>${e(item.title)}</h3><strong>${e(item.price)}</strong><p>${e(item.description)}</p>
        <a class="button button--outline" href="/contact">${e(pricing.weddingAction)}</a></article>`).join('')}</div>
    </section>`;
}

export function renderAbout(about, gallery) {
  const slides = gallery.cards.length ? gallery.cards : [{ title: 'Tom Photo', image: about.image, description: '' }];
  return `${pageIntro(about.intro, about.title)}
    <section class="section-wrap about-layout">
      <div class="about-carousel" role="region" aria-roledescription="carrousel" aria-label="Galerie photo de Tom Photo">
        <div class="about-carousel__track">${slides.map((item, index) => `<figure class="about-carousel__slide" data-parallax aria-roledescription="diapositive" aria-label="${index + 1} sur ${slides.length}">
          <img data-parallax-media src="${e(item.image)}" alt="${e(item.title)}" loading="${index ? 'lazy' : 'eager'}">
          <figcaption><strong>${e(item.title)}</strong>${item.description ? `<span>${e(item.description)}</span>` : ''}</figcaption>
        </figure>`).join('')}</div>
      </div>
      <div class="about-copy"><span class="eyebrow eyebrow--dark">Enchanté, moi c’est Tom</span>
        <h2>${e(about.sectionTitle)}</h2>${about.paragraphs.map((text) => `<p>${e(text)}</p>`).join('')}</div>
    </section>`;
}

export function setupAbout() {
  const carousel = document.querySelector('.about-carousel');
  const track = carousel.querySelector('.about-carousel__track');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (track.children.length < 2) return;
  let paused = false;
  carousel.addEventListener('mouseenter', () => { paused = true; });
  carousel.addEventListener('mouseleave', () => { paused = false; });
  carousel.addEventListener('focusin', () => { paused = true; });
  carousel.addEventListener('focusout', (event) => {
    if (!carousel.contains(event.relatedTarget)) paused = false;
  });
  setInterval(() => {
    if (paused || preference.matches || document.visibilityState !== 'visible') return;
    const index = Math.round(track.scrollLeft / track.clientWidth);
    track.scrollTo({ left: ((index + 1) % track.children.length) * track.clientWidth, behavior: 'smooth' });
  }, 5000);
}
