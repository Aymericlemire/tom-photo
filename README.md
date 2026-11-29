# Tom Photo — version simplifiée

Cette version est indépendante du projet React. L'interface est écrite en
HTML, CSS et JavaScript, sans React. Le serveur Node.js d'origine est conservé
pour la connexion sécurisée, la base de données et les e-mails : il est plus
avancé que l'interface et n'a pas été réécrit pour débutants.

## Démarrer

1. Installe Node.js 20 ou plus récent.
2. Ouvre un terminal dans ce dossier et lance `npm install`.
3. Crée un compte administrateur avec `npm run setup:admin`. Choisis un
   identifiant et un mot de passe de 12 caractères minimum.
4. Lance `npm start` (ou `npm run dev`), puis ouvre http://127.0.0.1:5184/.
5. Pour arrêter le serveur, appuie sur `Ctrl+C` dans le terminal.

La page `/admin.html` permet de se connecter, de modifier les textes principaux,
de gérer les catégories et les médias de la galerie, de suivre les demandes
et d'utiliser le CRM clients (fiches, pipeline, historique et relances).
Les modifications de la galerie doivent être enregistrées pour être publiées.
L'identifiant de l'ancien projet n'est pas copié : il faut créer un nouveau compte.

## Où modifier quoi ?

- `public/index.html` : structure générale de la page.
- `public/css/public-site.css` : point d'entrée des styles publics.
- `public/css/site-modules/` : styles publics et d'administration, répartis
  par fonctionnalité.
- `public/css/admin-simple.css` : ajustements pour l'administration simplifiée.
- `public/js/pages/` : rendu et interactions des pages publiques.
- `public/js/site.js` : chargement du contenu et choix de la page.
- `public/admin.html` et `public/js/admin.js` : administration simplifiée.
- `public/js/admin/gallery-editor.js` : édition et import des médias de la galerie.
- `public/js/admin/crm.js` et `public/js/admin/crm-views.js` : interactions et affichage du CRM.
- `public/js/admin/quotes.js` : création et suivi des devis.
- `public/js/admin/invoices.js` : factures de prestations et règlements.
- `public/js/services/api.js` : appels HTTP utilisés par les deux pages.
- `server/routes/` et `server/controllers/` : API par domaine.
- `server/repositories/` : accès SQLite.
- `server/services/`, `server/validators/` et `server/middleware/` : logique
  partagée, validation et sécurité.

Le contenu affiché vient de la base : pour modifier les textes proposés dans
l'admin, utilise l'interface plutôt que de modifier le HTML.

## Données et limites

Une copie ponctuelle de la base et des fichiers existants a été faite lors de
la création. Elle contient aussi les données privées (demandes, comptabilité,
clients, etc.) : garde ce dossier et ses sauvegardes privés. Les sessions,
identifiants et réglages secrets du projet d'origine ne sont pas copiés.
Les modifications faites ici ne sont pas synchronisées avec l'ancien projet.

Côté administration, la section Devis permet d'enregistrer les coordonnées
professionnelles, de créer des devis avec des prix TTC et un taux de TVA par
ligne, de télécharger le PDF et de l'envoyer par e-mail. Les coordonnées sont
copiées dans chaque devis. Pour un ancien devis sans TVA ou coordonnées, il faut
compléter ces informations avant de produire le PDF. Seul le dernier envoi est
suivi ; modifier un devis ne modifie pas un PDF déjà envoyé. Vérifie les
mentions et conditions applicables à ton activité avant utilisation réelle.
Le récapitulatif distingue les devis envoyés en attente des devis acceptés,
en HT et TTC, sur l'ensemble des devis. Le HT est partiel si des taux manquent.
Ce ne sont pas nécessairement des montants facturés ou encaissés.
Le formulaire peut reprendre un client du CRM et ajouter des prestations du
catalogue. La modification ou la suppression d'une prestation du catalogue ne
change pas les devis existants. Un aperçu du PDF enregistré est accessible
depuis la liste des devis. L'espace Devis sépare la liste, l'éditeur, le
catalogue et les coordonnées ; la liste propose une recherche et un filtre par
statut. L'éditeur calcule les totaux HT, TVA et TTC pendant la saisie avec les
mêmes règles que le PDF.
La section Dépenses permet un suivi interne par année et le rattachement de
justificatifs privés. Un justificatif téléversé doit ensuite être rattaché en
enregistrant la dépense ; le retirer ou supprimer la dépense ne supprime pas le
fichier du serveur. Les taux proposés ne déterminent pas la TVA déductible.
Le tableau de bord présente, pour l'année choisie, les factures émises, les
règlements et les dépenses TTC selon leurs dates respectives, ainsi que les
factures actuellement en retard et le reste à encaisser toutes années confondues.
Les dépenses sont présentées à leur date de dépense, qu'elles soient payées ou
non ; les autres écritures et les devis ne sont pas inclus. Ce n'est ni un
résultat comptable ni une déclaration de TVA.

La section Factures émet une facture définitive pour un devis accepté, pour
une prestation terminée en France. Le document inclut la mention de l'option
TVA sur les débits, choisie pour cette activité : vérifie que cette option est
effectivement applicable. La numérotation commence à `FAC-000001` et suppose
qu'aucune facture n'a déjà été émise ailleurs. Le devis doit comporter les
coordonnées de l'entreprise individuelle, un SIRET à 14 chiffres, l'adresse
du client et les conditions de paiement. La facture et son PDF sont conservés
à l'émission et ne sont pas modifiables ; un devis ne peut produire qu'une
facture. Les règlements partiels enregistrés ne peuvent pas encore être corrigés.

Ce module ne gère ni acomptes, avoirs, ventes de biens, opérations internationales,
autoliquidation, transmission électronique ni déclaration de TVA. Il ne constitue
pas une comptabilité complète ou certifiée. Fais vérifier les mentions et règles
applicables par un professionnel avant une utilisation réelle.

Cette version simplifiée n'inclut pas les interfaces de planning ou d'éditeur
visuel ; l'éditeur de pages est limité aux textes principaux.
Leurs données restent dans la copie de la base ;
les mises en page personnalisées déjà enregistrées sont affichées. Le calendrier
du formulaire présente des créneaux indicatifs, sans réservation automatique.
Le client choisit d'abord une date dans le calendrier, puis complète ses
coordonnées et son projet ; l'horaire reste facultatif. Un écran confirme
l'enregistrement de la demande, sans confirmer automatiquement le rendez-vous.
Les rappels automatiques sont
désactivés pour éviter les envois en double avec le site d'origine.

Le CRM regroupe les demandes, devis et rendez-vous existants par coordonnées.
Les fiches, notes et relances créées dans cette copie ne sont pas synchronisées
avec l'ancien projet. L'historique dépend des données présentes dans cette copie.
Le tableau de bord présente les contacts et les rendez-vous existants, les devis
envoyés en attente et un historique partiel du CRM. Les demandes du site ne
deviennent pas automatiquement des rendez-vous. Les nouveaux clients par mois
et le suivi global des e-mails ne sont pas encore disponibles de façon fiable.
L'accueil comporte deux sections immersives en parallaxe qui utilisent les
photos et les catégories des cartes existantes. L'effet accompagne également
les autres visuels de l'accueil, de la galerie, des expertises, des tarifs et
du carrousel de présentation. Il respecte l'option « Réduire les animations »
du navigateur ou du système.

Sans configuration e-mail, les demandes sont enregistrées dans la base mais
aucun e-mail n'est envoyé ; le formulaire le signale. Pour activer les e-mails,
ajoute les réglages dans le fichier `.env` créé par `setup:admin`, en utilisant
`.env.example` comme modèle. Pour utiliser le compte Gmail du projet de test,
choisis `EMAIL_TRANSPORT=gmail` et renseigne `GMAIL_USER`, `GOOGLE_CLIENT_ID`,
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` et `CONTACT_TO`. Le compte Gmail
doit être autorisé à envoyer des messages avec OAuth2. Pour conserver SMTP,
choisis `EMAIL_TRANSPORT=smtp` et renseigne les paramètres SMTP et `CONTACT_TO`.
Ne partage pas le fichier `.env` ni les identifiants. Le formulaire envoie une
notification au photographe ; confirmer une demande dans l'administration
envoie ensuite un e-mail au client. Après l'envoi d'un rappel, sa dernière date
d'envoi apparaît sur la demande et dans l'historique du client. L'enregistrement
dans les messages envoyés de Gmail dépend du compte et de Gmail. Ce serveur
écoute uniquement en local ; cette version n'est pas préparée pour une mise en ligne.

## Vérifications

- `npm run check` : syntaxe, imports locaux, ressources et tests automatisés.
- `npm test` : tests unitaires et d'intégration avec une base temporaire.
- `npm run audit:dependencies` : audit des dépendances npm (accès réseau requis).

## Documentation développeur

- [Architecture](docs/architecture.md) : responsabilités et parcours des données.
- [API](docs/api.md) : routes et contrats.
- [Conventions](docs/development.md) : comment ajouter une fonctionnalité.
