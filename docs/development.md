# Conventions de développement

## Noms et style

Utiliser des noms de fichiers et dossiers en `kebab-case`, des variables et
fonctions en `camelCase`, des classes en `PascalCase`, et des constantes globales
en `UPPER_SNAKE_CASE`. Conserver les noms SQL existants en `snake_case` et les
textes visibles en français. Préférer `const`, les modules ES explicites et
`async/await`. Une erreur doit être affichée ou transmise, jamais masquée.

Les styles utilisent les variables de `:root`, des classes simples et des
media queries mobile-first. Prévoir les états clavier, hover et disabled.
Échapper toute donnée insérée dans du HTML avec `escapeText` ; ne jamais
placer de secrets dans le navigateur ou dans Git.

## Ajouter une section publique

1. Ajouter le rendu et les interactions dans `public/js/pages/`, puis déclarer
   la page dans `public/js/site.js` et sa route dans `server/index.js`.
2. Ajouter les styles publics dans le module correspondant de
   `public/css/site-modules/`, puis importer tout nouveau module dans
   `public/css/public-site.css`. Les ajustements propres à l'administration
   simplifiée sont dans `public/css/admin-simple.css`.
3. Lire les données via le service API. Tester la section au clavier et sur
   petit écran.

## Ajouter une route ou une fonctionnalité métier

1. Définir la validation dans `server/validators/`.
2. Placer l'accès aux données dans un repository et la logique réutilisable
   dans un service si nécessaire.
3. Ajouter le contrôleur dans `server/controllers/` et déclarer la route dans
   `server/routes/api-routes.js`, avec `requireAdmin` si elle est privée.
4. Ajouter des tests ciblés dans `tests/unit/` ou `tests/integration/`.
5. Mettre à jour `docs/api.md` si le contrat change, puis lancer `npm run check`.

La liste des routes est centralisée, mais les handlers sont regroupés par
domaine. Éviter les dépendances entre contrôleurs et ne pas importer le
frontend dans le serveur. Les tests d'intégration doivent utiliser une base
temporaire, jamais la base copiée du client.
