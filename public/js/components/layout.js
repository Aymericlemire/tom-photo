// Construit l'en-tete, le pied de page et le menu du site.
import { escapeText as e } from '../utils/escape-text.js';

function socialLinks(links) {
  return links.filter((item) => {
    try {
      const url = new URL(item.url);
      return item.label && ['http:', 'https:'].includes(url.protocol)
        && url.hostname.includes('.') && (url.pathname !== '/' || url.search || url.hash);
    } catch {
      return false;
    }
  });
}

export function renderHeader(site, footer, currentPath) {
  const socials = socialLinks(footer.socialLinks);
  return `<header class="site-header">
    <a class="brand" href="/" aria-label="${e(site.brand)}, accueil"><img src="${e(site.logo)}" alt=""></a>
    <button class="menu-toggle" type="button" aria-label="Ouvrir le menu" aria-expanded="false" aria-controls="main-navigation">
      <span></span><span></span><span></span>
    </button>
    <nav class="site-nav" id="main-navigation" aria-label="Navigation principale">
      ${site.navigation.map(({ label, path }) => `<a href="${e(path)}" class="site-nav__link${path === '/contact' ? ' site-nav__link--contact' : ''}${path === currentPath ? ' is-active' : ''}">${e(label)}</a>`).join('')}
      ${socials.length ? `<div class="site-nav__socials" aria-label="Réseaux sociaux">${socials.map((item) =>
        `<a class="site-nav__social-link" href="${e(item.url)}" target="_blank" rel="noopener noreferrer"><span class="site-nav__social-initial">${e(item.label.slice(0, 1))}</span><span>${e(item.label)}</span></a>`).join('')}</div>` : ''}
      <a class="site-nav__admin-link" href="/admin.html">Espace administrateur</a>
    </nav>
  </header>`;
}

export function renderFooter(site, footer) {
  const socials = socialLinks(footer.socialLinks);
  return `<footer class="site-footer">
    <div class="footer-grid">
      <div class="footer-about"><img src="${e(site.logo)}" alt="${e(site.brand)}"><p>${e(footer.about)}</p><p>${e(site.tagline)}</p></div>
      <div><h2>${e(footer.navigationTitle)}</h2><ul class="footer-links">
        ${site.navigation.map(({ label, path }) => `<li><a href="${e(path)}">${e(label)}</a></li>`).join('')}
      </ul></div>
      <div><h2>${e(footer.contactTitle)}</h2><a href="mailto:${e(site.email)}">${e(site.email)}</a>
        ${site.phone ? `<p>${e(site.phone)}</p>` : ''}<p>${e(site.city)}</p>
        ${socials.length ? `<div class="social-links">${socials.map((item) =>
          `<a href="${e(item.url)}" target="_blank" rel="noopener noreferrer">${e(item.label)}</a>`).join('')}</div>` : ''}
      </div>
    </div>
    <div class="footer-bottom"><span>© ${new Date().getFullYear()} ${e(site.brand)} — Tous droits réservés</span>
      <span>${e(footer.locations)}</span><a class="footer-admin-link" href="/admin.html">${e(footer.adminLabel)}</a></div>
  </footer>`;
}

export function setupMenu() {
  const toggle = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('#main-navigation');
  function setOpen(open) {
    toggle.classList.toggle('is-open', open);
    navigation.classList.toggle('is-open', open);
    document.body.classList.toggle('menu-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');
  }
  toggle.addEventListener('click', () => setOpen(toggle.getAttribute('aria-expanded') !== 'true'));
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') setOpen(false);
  });
}
