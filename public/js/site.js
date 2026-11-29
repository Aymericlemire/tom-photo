// Charge les donnees publiques et initialise les pages du site.
import { api } from './services/api.js';
import { renderHeader, renderFooter, setupMenu } from './components/layout.js';
import { renderPageCanvas } from './components/canvas.js';
import { setupParallax } from './components/parallax.js';
import { renderHome, setupHome } from './pages/home.js';
import { renderGallery, setupGallery } from './pages/gallery.js';
import { renderExpertise, renderPricing, renderAbout, setupAbout } from './pages/editorial.js';
import { renderContact, setupContact } from './pages/contact.js';

async function loadSite() {
  const loading = document.querySelector('#loading');
  try {
    const content = await api('/api/content');
    let parallax;
    const path = location.pathname.replace(/\/$/, '') || '/';
    const pages = {
      '/': () => ({ html: renderHome(content, !window.matchMedia('(prefers-reduced-motion: reduce)').matches), setup: () => setupHome(content.home) }),
      '/galerie': () => ({ html: renderGallery(content.gallery), setup: () => setupGallery(content.gallery, () => parallax?.refresh()) }),
      '/expertises': () => content.pageCanvases.expertise.enabled
        ? { html: renderPageCanvas(content.pageCanvases.expertise, 'Page Expertises') }
        : { html: renderExpertise(content.expertise, content.gallery) },
      '/tarifs': () => content.pageCanvases.pricing.enabled
        ? { html: renderPageCanvas(content.pageCanvases.pricing, 'Page Tarifs') }
        : { html: renderPricing(content.pricing) },
      '/qui-suis-je': () => content.pageCanvases.about.enabled
        ? { html: renderPageCanvas(content.pageCanvases.about, 'Page À propos') }
        : { html: renderAbout(content.about, content.gallery), setup: setupAbout },
      '/contact': () => ({ html: renderContact(content.contact, content.site), setup: () => setupContact(content.contact) })
    };
    const page = pages[path];
    if (!page) throw new Error('Cette page est introuvable.');
    document.title = `${content.site.brand} — Photographe & vidéaste`;
    document.querySelector('#header').innerHTML = renderHeader(content.site, content.footer, path);
    document.querySelector('#footer').innerHTML = renderFooter(content.site, content.footer);
    const result = page();
    document.querySelector('#site').innerHTML = result.html;
    setupMenu();
    if (result.setup) result.setup();
    parallax = setupParallax(document.querySelector('#site'));
    loading.remove();
  } catch (error) {
    loading.className = 'empty-state';
    loading.textContent = `Le site ne peut pas charger son contenu : ${error.message}`;
  }
}

loadSite();
