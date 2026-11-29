# Architecture

## Périmètre

Le dossier est une copie indépendante du site initial. Le navigateur utilise
des modules ES natifs, sans React ni compilation. Express sert les fichiers
statiques et l'API sur la même origine. Le serveur est volontairement limité à
`127.0.0.1` : une mise en production demanderait une étude supplémentaire.

L'interface reprend les pages publiques du site d'origine, une galerie filtrable,
le calendrier de contact, et un espace administrateur limité aux textes principaux,
à la galerie, aux demandes, au CRM, aux devis, aux factures de prestations et au suivi interne des dépenses. Les autres données et routes métier restent présentes pour
préserver la copie et les contrats de l'API, sans interface correspondante.

## Parcours d'une requête

1. `public/js/site.js` ou `public/js/admin.js` utilise `public/js/services/api.js`.
2. `server/index.js` installe les protections, les sessions et le routeur.
3. `server/routes/api-routes.js` associe l'URL, les middlewares et le contrôleur.
4. `server/controllers/` traite la requête, utilise les validateurs, les services
   et les opérations de `server/database.js`, puis construit la réponse HTTP.
5. `server/repositories/` exécute les opérations SQLite ; `server/services/`
   contient notamment l'envoi d'e-mails et le traitement des rappels.

Les contrôleurs sont répartis par domaine : public, authentification, contenu,
demandes, CRM, rendez-vous, devis et comptabilité. Les schémas sont dans
`server/validators/`, les outils techniques dans `server/utils/`, les chemins
et l'environnement dans `server/config/`.

## Données et configuration

La base est `server/data/tom-photo.sqlite`, les médias importés sont dans
`server/uploads/` et les justificatifs privés dans
`server/private-accounting-receipts/`. Ces emplacements sont propres à cette
copie et ignorés par Git. Une sauvegarde de la base doit tenir compte du mode
SQLite WAL : utiliser l'API de sauvegarde SQLite plutôt que copier uniquement le
fichier principal pendant que le serveur fonctionne.

Le contenu initial vient de `server/default-content.json` si aucune base
n'existe. En cas de base existante, `server/database.js` initialise les tables
et complète les valeurs manquantes. Les sessions sont enregistrées dans SQLite.
`server/config/environment.js` lit `.env` à la racine ; les variables du fichier
priment en développement, celles du système en production.

Les rappels automatiques sont désactivés dans cette copie. L'API conserve une
route manuelle, qui peut envoyer des e-mails si SMTP est configuré. Le suivi
« Confirmée » peut aussi envoyer un e-mail. Ne pas configurer le SMTP tant que
ces effets ne sont pas souhaités.

## Frontend

`public/index.html` et `public/admin.html` fournissent les structures de base.
`public/js/site.js` charge le contenu et choisit la page correspondant à l'URL.
`public/js/pages/` contient le rendu et les interactions des pages publiques ;
`public/js/components/` rassemble les éléments communs. `public/js/admin.js`
gère l'administration simplifiée et `public/js/admin/gallery-editor.js` gère
le brouillon, l'import et l'enregistrement de la galerie.
`public/js/admin/crm.js` gère les interactions du CRM et
`public/js/admin/crm-views.js` son affichage. `public/js/admin/quotes.js` gère
l'espace de travail des devis ; `public/js/utils/quote-totals.js` partage le
calcul du HT et de la TVA par ligne entre l'éditeur, le PDF et les statistiques.
`server/services/quote-pdf.js` génère le PDF joint aux e-mails.
`public/js/admin/invoices.js` suit les factures et règlements ;
`server/repositories/invoice-store.js` conserve le PDF figé dans SQLite et
attribue les numéros dans une transaction. Il n'y a pas de route de modification
ou de suppression des factures ou règlements.
`public/js/admin/finance-dashboard.js` regroupe les factures et règlements par
date d'émission ou de paiement et les dépenses par date de dépense. Les
créances et retards reflètent le solde actuel, indépendamment de l'année filtrée.
`public/js/admin/expenses.js` gère les
dépenses et leurs justificatifs privés, sans établir de déclaration de TVA.
`public/js/pages/home.js` crée
les sections immersives à partir des cartes d'accueil et de leurs catégories.
`public/js/components/parallax.js` anime les visuels pendant le défilement et
respecte les préférences de réduction des animations. L'échappement HTML partagé se trouve dans
`public/js/utils/escape-text.js`. `public/css/public-site.css` est le point d'entrée
des feuilles organisées par fonctionnalité dans `public/css/site-modules/`.
`public/css/admin-simple.css` complète l'administration simplifiée. Les images
et vidéos existantes conservent leurs chemins.

## Tests

`tests/unit/` vérifie les validateurs et les repositories en mémoire.
`tests/integration/` démarre un serveur dans un répertoire temporaire, avec une
base neuve et un compte de test. Les routes protégées et les flux de contact,
connexion et modification sont testés sans toucher aux données personnelles.
`npm run check:static` vérifie la syntaxe, les imports locaux statiques et les
ressources référencées par les pages et le contenu initial ; ce contrôle n'est
pas une analyse complète de toutes les ressources d'une base personnalisée.
