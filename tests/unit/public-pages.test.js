// Verifie le rendu et le contenu des pages publiques.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderHome } from '../../public/js/pages/home.js';
import { renderExpertise, renderPricing, renderAbout } from '../../public/js/pages/editorial.js';
import { renderContact } from '../../public/js/pages/contact.js';
import { renderPageCanvas } from '../../public/js/components/canvas.js';
import { galleryCategoryForHomeCard } from '../../public/js/utils/gallery-links.js';

const content = JSON.parse(await readFile(new URL('../../server/default-content.json', import.meta.url), 'utf8'));

test('public page templates use the original content and escape editable text', () => {
  const edited = structuredClone(content);
  edited.home.title = '<script>alert(1)</script>';
  assert.match(renderHome(edited), /&lt;script&gt;/);
  assert.doesNotMatch(renderHome(edited, false), /<video/);
  assert.match(renderExpertise(edited.expertise), /content-card/);
  assert.match(renderPricing(edited.pricing), /wedding-card/);
  assert.match(renderAbout(edited.about, edited.gallery), /about-carousel/);
  assert.match(renderContact(edited.contact, edited.site), /booking-calendar/);
});

test('home and expertise gallery links select the matching category', () => {
  for (const card of content.home.cards) {
    const category = galleryCategoryForHomeCard(card, content.gallery);
    assert.ok(category, `No gallery category for ${card.title}`);
    assert.ok(renderHome(content).includes(`/galerie?category=${encodeURIComponent(category)}`));
  }
  const html = renderExpertise(content.expertise, content.gallery);
  for (const card of content.expertise.cards) {
    const category = galleryCategoryForHomeCard(card, content.gallery);
    assert.ok(category, `No gallery category for ${card.title}`);
    assert.ok(html.includes(`/galerie?category=${encodeURIComponent(category)}`));
  }
  assert.equal(galleryCategoryForHomeCard({ title: 'Inconnu' }, content.gallery), '');
  assert.equal(galleryCategoryForHomeCard({ title: 'Drone' }, { categories: ['Drone et Vidéos'], cards: [] }), 'Drone et Vidéos');
  assert.equal(galleryCategoryForHomeCard({ title: 'Portrait' }, {
    categories: ['A', 'B'], cards: [{ group: 'Portrait', category: 'A' }, { group: 'Portrait', category: 'B' }]
  }), '');
});

test('contact details start hidden and disabled until a calendar date is chosen', () => {
  const html = renderContact(content.contact, content.site);
  assert.match(html, /id="contact-details" hidden disabled/);
  assert.ok(html.indexOf('id="calendar-grid"') < html.indexOf('id="contact-details"'));
  assert.match(html, /<fieldset[^>]*id="contact-details"[^>]*>[\s\S]*name="name"[\s\S]*name="email"[\s\S]*<\/fieldset>/);
  assert.doesNotMatch(html, /booking-calendar__optional/);
  assert.ok(html.indexOf('id="contact-form"') < html.indexOf('class="contact-panel"'));
  assert.match(html, /Horaire souhaité \(facultatif\)/);
  assert.match(html, /id="calendar-retry" hidden/);
  assert.match(html, /id="change-date"/);
  assert.match(html, /id="booking-confirmation"[^>]*hidden/);
  assert.ok(html.indexOf('id="time-slots"') > html.indexOf('id="contact-details"'));
});

test('home uses existing images and category links for immersive parallax panels', () => {
  const html = renderHome(content);
  assert.equal((html.match(/class="parallax-panel"/g) || []).length, 2);
  assert.match(html, /data-parallax-depth="immersive"/);
  assert.match(html, /href="\/galerie\?category=Portrait"/);
  const empty = structuredClone(content);
  empty.home.cards = [];
  assert.doesNotMatch(renderHome(empty), /class="parallax-panel"/);
});

test('custom page canvases render their linked elements', () => {
  const html = renderPageCanvas({
    height: 1200, background: '#ffffff',
    elements: [{ type: 'button', x: 0, y: 0, width: 120, height: 40, content: 'Contacter', href: '/contact', color: '#000000', background: '', fontSize: 20 }]
  }, 'Page de test');
  assert.match(html, /href="\/contact"/);
  assert.match(html, /Contacter/);
});
