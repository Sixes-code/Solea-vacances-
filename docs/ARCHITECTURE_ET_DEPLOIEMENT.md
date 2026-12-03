# SoleaVacances — Architecture, Base de Données, Sécurité & Déploiement

## 1. Architecture Technique
- **Frontend** : React 19, TypeScript, Tailwind CSS v4 (`Fraunces` + `Plus Jakarta Sans` + `JetBrains Mono`).
- **Backend API** : Express (`server.ts`) servant l'API REST `/api/*` et le build Vite sur le port `3000`.
- **Persistance & Modèle Relationnel** :
  - `database/schema.sql` et `database/migrations/001_initial_schema.sql` contiennent les **32 tables PostgreSQL** complètes avec contraintes `EXCLUDE USING gist` anti-double-réservation.
  - En environnement autonome sans instance PostgreSQL provisionnée, `server/store.ts` assure une persistance relationnelle atomique sur disque (`data/soleavacances.db.json`) avec contrôle d'intégrité, verrouillage de chevauchement de dates et journal d'audit.

## 2. Variables d'Environnement (`.env.example`)
- `SESSION_SECRET` : Clé HMAC pour signature des jetons Bearer en mémoire.
- `DATABASE_URL` : Chaîne de connexion PostgreSQL en production.
- `ADMIN_PASSCODE` : Mot de passe Super Administrateur (sinon activation initiale sécurisée via le formulaire de premier accès).
- `STRIPE_SECRET_KEY`, `FEDAPAY_SECRET_KEY`, `KKIAPAY_PRIVATE_KEY`, `MTN_MOMO_SUBSCRIPTION_KEY`, `MOOV_MONEY_API_KEY` : Identifiants prestataires de paiement.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` : Envoi d'e-mails transactionnels.

## 3. Déploiement & Sauvegardes
- **Build production** : `npm run build` puis `npm start` (`tsx server.ts`).
- **Sauvegarde PostgreSQL** : `pg_dump --format=custom --file=backup_$(date +%F).dump "$DATABASE_URL"`.
- **Sauvegarde locale** : Copie atomique quotidienne du répertoire `data/soleavacances.db.json`.
