# Tom Photo - Application CRM pour photographe

## 🎯 À propos

Application complète de gestion pour photographe indépendant avec:
- **Tableau de bord** d'administration
- **CRM** pour gérer les clients
- **Calendrier** des rendez-vous
- **Devis et factures** automatisés
- **Suivi des dépenses**
- **Galerie** et contenu du site
- **Envoi d'emails** automatisé

## 🚀 Déploiement sur Vercel

### Étape 1: Importer le repo GitHub

1. Va sur https://vercel.com/lemires-projects-138c28ad
2. Clique **"Add New..."** → **"Project"**
3. Clique **"Import Git Repository"**
4. Sélectionne `Aymericlemire/tom-photo`
5. Clique **"Import"**

### Étape 2: Configurer les variables d'environnement

1. Dans Vercel, va à **Settings** → **Environment Variables**
2. Ajoute les variables suivantes:

```
NODE_ENV = production
PORT = 3000
ADMIN_USERNAME = admin
ADMIN_PASSWORD_HASH = (génère avec npm run setup:admin)
SESSION_SECRET = (génère avec npm run setup:admin)
CONTACT_TO = ton_email@example.com
EMAIL_TRANSPORT = smtp
SMTP_HOST = smtp.gmail.com
SMTP_PORT = 587
SMTP_SECURE = false
SMTP_USER = ton_email@gmail.com
SMTP_PASSWORD = ton_mot_de_passe_app
SMTP_FROM = ton_email@gmail.com
```

### Étape 3: Générer ADMIN_PASSWORD_HASH et SESSION_SECRET

Exécute localement:
```bash
npm run setup:admin
```

Copie les valeurs générées dans Vercel.

### Étape 4: Déployer

Clique **"Deploy"** - Vercel va automatiquement:
- Installer les dépendances
- Lancer le serveur Node.js
- Mettre en ligne ton app

## 🔗 URL après déploiement

Ton app sera accessible à:
- `https://tom-photo.vercel.app` (par défaut)
- Ou un custom domain que tu configures

## 📝 Configuration Gmail (optionnel)

Si tu veux utiliser Gmail pour les emails:

```
EMAIL_TRANSPORT = gmail
GMAIL_USER = ton_email@gmail.com
GOOGLE_CLIENT_ID = ...
GOOGLE_CLIENT_SECRET = ...
GOOGLE_REFRESH_TOKEN = ...
```

## 🛠️ Développement local

```bash
npm install
npm run dev
```

Accès: http://127.0.0.1:5184/admin.html

## 📚 Documentation

- [Architecture](./docs/architecture.md)
- [API](./docs/api.md)
- [Développement](./docs/development.md)
