// Construit la page d'accueil et initialise ses interactions.
import { escapeText as e } from '../utils/escape-text.js';
import { galleryCategoryForHomeCard } from '../utils/gallery-links.js';
import { renderHomeCanvas } from '../components/canvas.js';

function renderParallaxPanel(item, gallery, action) {
  if (!item) return '';
  const category = galleryCategoryForHomeCard(item, gallery);
  const destination = category ? `/galerie?category=${encodeURIComponent(category)}` : '/galerie';
  return `<section class="parallax-panel" data-parallax data-parallax-depth="immersive">
    <img class="parallax-panel__media" data-parallax-media src="${e(item.image)}" alt="" loading="lazy">
    <div class="parallax-panel__shade"></div>
    <div class="parallax-panel__content"><span class="eyebrow">UN REGARD, UNE HISTOIRE</span>
      <h2>${e(item.title)}</h2>${item.description ? `<p>${e(item.description)}</p>` : ''}
      <a class="button button--light" href="${e(destination)}">${e(action)}</a></div>
  </section>`;
}

export function renderHome({ home, site, gallery }, allowVideo = true) {
  const firstHighlight = home.cards[0];
  const secondHighlight = home.cards.length > 1 ? home.cards[Math.floor(home.cards.length / 2)] : null;
  return `<section class="home-hero" data-parallax data-parallax-depth="immersive">
    <div class="home-hero__media" data-parallax-media aria-hidden="true">${home.heroVideo && allowVideo ? `<video class="home-hero__video" autoplay muted loop playsinline poster="${e(home.heroImage)}"><source src="${e(home.heroVideo)}" type="video/mp4"></video>` : ''}</div>
    <div class="home-hero__shade"></div>
    ${home.canvas.enabled ? renderHomeCanvas(home.canvas) : `<div class="home-hero__content">
      <span class="eyebrow">${e(home.eyebrow)}</span><h1>${e(home.title)}</h1><p>${e(home.subtitle)}</p>
      <div class="hero-actions"><a class="button button--light" href="/galerie">${e(home.galleryAction)}</a>
        <a class="button button--glass" href="/tarifs">${e(home.pricingAction)}</a></div>
      <span class="hero-location">${e(site.city)} · Photographie &amp; vidéo</span>
    </div>`}
  </section>
  <section class="section-wrap">
    <div class="section-heading"><span class="eyebrow eyebrow--dark">${e(home.sectionEyebrow)}</span>
      <h2>${e(home.sectionTitle)}</h2><p>${e(home.sectionIntro)}</p></div>
    <div class="photo-grid">${home.cards.map((item, index) => {
      const category = galleryCategoryForHomeCard(item, gallery);
      const destination = category ? `/galerie?category=${encodeURIComponent(category)}` : '/galerie';
      return `<a class="home-photo${index === home.cards.length - 1 ? ' home-photo--wide' : ''}" data-parallax href="${e(destination)}">
        <img data-parallax-media src="${e(item.image)}" alt="${e(item.title)}" loading="lazy"><span class="home-photo__shade"></span>
        <span class="home-photo__label"><strong>${e(item.title)}</strong><span>${e(item.description)}</span></span></a>`;
    }).join('')}</div>
  </section>
  ${renderParallaxPanel(firstHighlight, gallery, home.galleryAction)}
  ${home.testimonials.length ? `<section class="section-wrap testimonials">
    <div class="section-heading"><span class="eyebrow eyebrow--dark">${e(home.testimonialsEyebrow)}</span><h2>${e(home.testimonialsTitle)}</h2></div>
    <div class="testimonial-grid">${home.testimonials.map((item) => `<figure class="testimonial">
      <span class="testimonial__quote" aria-hidden="true">“</span><blockquote>${e(item.message)}</blockquote>
      <figcaption><strong>${e(item.name)}</strong><span>${e(item.role)}</span></figcaption></figure>`).join('')}</div>
  </section>` : ''}
  ${renderParallaxPanel(secondHighlight, gallery, home.galleryAction)}
  <section class="story-band"><img src="${e(site.logo)}" alt=""><p>${e(site.tagline)}</p>
    <a class="button button--light" href="/contact">${e(home.storyAction)}</a></section>`;
}

export function setupHome(home) {
  const hero = document.querySelector('.home-hero');
  const video = hero.querySelector('.home-hero__video');
  const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
  hero.style.setProperty('--hero-image', `url(${JSON.stringify(home.heroImage)})`);
  if (video) video.addEventListener('error', () => video.remove());

  preference.addEventListener('change', () => {
    if (preference.matches) {
      if (video?.isConnected) video.pause();
    } else {
      if (video?.isConnected) video.play().catch(() => { video.remove(); });
    }
  });
}
