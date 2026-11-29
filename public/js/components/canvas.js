// Construit le rendu des elements des compositions visuelles.
import { escapeText as e } from '../utils/escape-text.js';

function renderElement(element, height, prefix) {
  const style = `left:${element.x / 12}%;top:${element.y / height * 100}%;width:${element.width / 12}%;height:${element.height / height * 100}%;color:${element.color};background-color:${element.background || 'transparent'};font-size:clamp(10px, ${element.fontSize / 12}cqw, ${element.fontSize}px)`;
  const classes = `${prefix}__element`;
  if (element.type === 'image') {
    return `<img class="${classes} ${prefix}__image" style="${e(style)}" src="${e(element.src)}" alt="${e(element.content)}">`;
  }
  if (element.type === 'button') {
    return `<a class="${classes} ${prefix}__button" style="${e(style)}" href="${e(element.href)}">${e(element.content)}</a>`;
  }
  const tag = element.type === 'heading' ? 'h1' : 'p';
  return `<${tag} class="${classes} ${prefix}__${element.type === 'heading' ? 'heading' : 'text'}" style="${e(style)}">${e(element.content)}</${tag}>`;
}

export function renderPageCanvas(canvas, label) {
  const height = canvas.height || 1200;
  return `<section class="site-canvas-page" aria-label="${e(label)}" style="--site-canvas-height:${height};background-color:${e(canvas.background)}">
    ${canvas.elements.map((element) => renderElement(element, height, 'site-canvas-page')).join('')}
  </section>`;
}

export function renderHomeCanvas(canvas) {
  return `<div class="home-canvas" aria-label="Bannière d’accueil">
    ${canvas.elements.map((element) => renderElement(element, 675, 'home-canvas')).join('')}
  </div>`;
}
