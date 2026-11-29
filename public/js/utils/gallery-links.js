// Associe les cartes de la page d'accueil aux categories de galerie.
export function galleryCategoryForHomeCard(item, gallery) {
  const normalize = (value) => value.trim().toLocaleLowerCase('fr-FR').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  const title = normalize(item?.title || '');
  if (!title || !Array.isArray(gallery?.categories)) return '';

  const exactCategory = gallery.categories.find(
    (category) => normalize(category) === title
  );
  if (exactCategory) return exactCategory;

  const matches = (value) => {
    const normalized = normalize(value || '');
    return normalized === title || (title.endsWith('s') && title.slice(0, -1) === normalized)
      || (normalized.endsWith('s') && normalized.slice(0, -1) === title);
  };
  const candidates = new Set([
    ...gallery.categories.filter(matches),
    ...gallery.categories.filter((category) => normalize(category).split(/\s+et\s+/).some(matches)),
    ...(gallery.cards || []).filter((card) => matches(card.title) || matches(card.group))
      .map((card) => card.category).filter((category) => gallery.categories.includes(category))
  ]);
  return candidates.size === 1 ? [...candidates][0] : '';
}
