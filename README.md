# Miabé Colis

Site d'envoi de colis entre Paris et Lomé, par avion.

Le site public présente les tarifs, les prochains départs, la vidéo de l'agence, les points de dépôt et de retrait à Lomé et à Asnières-sur-Seine (carte et itinéraire), les avis clients, le règlement et les liens Instagram et TikTok.

Le client indique d'où il envoie son colis. Depuis la France, le site lui donne le numéro de l'équipe France ; depuis le Togo, celui de l'équipe Togo.

Le chatbot demande d'abord d'où part le colis, puis donne le nom et le numéro du bon collaborateur : M. Serge pour un envoi depuis la France, M. Spero ou M. Steeve depuis le Togo. Il répond aux questions fréquentes (tarifs, départs, retrait, règlement). Avec une clé Gemini, il répond aussi aux questions libres, à partir des informations du site. Quand le client laisse un message, les collaborateurs du pays de départ le reçoivent par SMS, l'équipe par e-mail, et le client reçoit une confirmation par SMS ou par e-mail avec le numéro de son collaborateur. Le chatbot demande aussi le poids du colis et calcule une estimation du prix avec le tarif au kilo. Les noms et numéros se changent dans l'administration, rubrique « Lieux de dépôt et de retrait ».

L'administration (`/admin`) est celle de Django. Elle sert à modifier les contenus, publier les avis et lire les messages du chatbot. Chaque membre de l'équipe peut y avoir son propre compte (rubrique « Utilisateurs »).

## Lancer le site sur votre ordinateur

Le serveur et l'administration sont en [Django](https://www.djangoproject.com) (Python), avec les données dans MongoDB Atlas. Le site public est en [Vue.js](https://vuejs.org) 3, compilé avec [Vite](https://vite.dev). Il faut [Python](https://www.python.org) 3.13 et [Node.js](https://nodejs.org) 22.

```powershell
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
npm install
copy .env.example .env
```

Dans `.env`, renseignez au moins `ADMIN_PASSWORD` et `MONGODB_URI` (voir plus bas pour créer la base). Gardez `MONGODB_DB=miabe_colis_dev` : vos essais iront dans une base à part, sans toucher au site en ligne.

Préparez la base une première fois :

```powershell
python manage.py migrate
python manage.py init_site
python manage.py ensure_admin
```

Pour travailler sur le site (rechargement automatique à chaque modification) :

```powershell
npm run dev
```

Site : http://localhost:5173. Administration : http://localhost:5173/admin/ (identifiant `admin`, mot de passe `ADMIN_PASSWORD`).

Pour lancer la version compilée, comme en ligne :

```powershell
npm run build
python manage.py collectstatic --noinput
python manage.py runserver 3000
```

Site : http://localhost:3000. Administration : http://localhost:3000/admin/.

## Mettre en ligne sur Render

### 1. La base de données (MongoDB Atlas, gratuit)

Toutes les données du site (contenus, avis, messages, comptes de l'administration) sont dans MongoDB Atlas. Sur l'offre gratuite de Render, le serveur redémarre souvent et efface ses fichiers : rien n'est gardé sur le serveur lui-même.

1. Créez un compte sur https://www.mongodb.com/atlas et un cluster gratuit **M0**.
2. Dans « Database Access », créez un utilisateur avec un mot de passe.
3. Dans « Network Access », autorisez `0.0.0.0/0` (Render n'a pas d'adresse IP fixe sur l'offre gratuite).
4. « Connect » → « Drivers » : copiez l'adresse de connexion et remplacez `<db_password>` par le mot de passe de l'utilisateur. C'est votre `MONGODB_URI`.

### 2. Les e-mails du chatbot (Brevo, gratuit)

1. Créez l'adresse e-mail Miabé Colis (voir plus bas).
2. Créez un compte sur https://www.brevo.com.
3. « Senders, Domains & Dedicated IPs » → ajoutez votre adresse Miabé Colis comme expéditeur et validez-la.
4. « SMTP & API » → « API Keys » → créez une clé. C'est votre `BREVO_API_KEY`.

### 3. Les SMS du chatbot (Brevo, payant)

1. Dans Brevo, achetez des crédits SMS (onglet « SMS »). Chaque SMS est facturé, vers la France comme vers le Togo.
2. Choisissez le nom d'expéditeur qui s'affichera sur le téléphone, par exemple `MiabeColis` (11 lettres ou chiffres au plus). C'est votre `SMS_SENDER`.
3. Ajoutez `SMS_SENDER` dans les variables de Render. Sans lui, aucun SMS ne part.

Les SMS aux clients ne partent que vers des numéros français (+33) ou togolais (+228), et `SMS_DAILY_LIMIT` (50 par défaut) plafonne le nombre de SMS par jour.

### 4. Les réponses du chat avec Gemini (facultatif)

1. Créez une clé sur https://aistudio.google.com/apikey avec un compte Google.
2. Ajoutez-la dans les variables de Render sous le nom `GEMINI_API_KEY`.

Le chat envoie alors les questions libres des clients à Gemini, avec les informations du site (tarifs, départs, collaborateurs, points de retrait, règlement, questions fréquentes) et la consigne de ne rien inventer. Le modèle par défaut est `gemini-flash-lite-latest`, rapide et économique ; s'il est saturé, le serveur essaie `gemini-flash-latest`. `GEMINI_DAILY_LIMIT` (300 par défaut) plafonne le nombre de questions par jour. Sans clé, le chat garde ses réponses toutes prêtes.

### 5. Le déploiement

1. Mettez ce dossier sur un dépôt GitHub (sans le fichier `.env`, déjà exclu par `.gitignore`).
2. Sur https://render.com : « New » → « Blueprint » → choisissez le dépôt. Render lit `render.yaml`.
3. Renseignez les variables demandées :

| Variable | Valeur |
|---|---|
| `ADMIN_PASSWORD` | mot de passe du compte `admin` (remis à cette valeur à chaque démarrage) |
| `MONGODB_URI` | adresse MongoDB Atlas |
| `BREVO_API_KEY` | clé API Brevo |
| `MAIL_FROM` | adresse e-mail Miabé Colis (expéditeur validé dans Brevo) |
| `MAIL_TO` | adresse qui reçoit les messages des clients (peut être la même) |
| `SMS_SENDER` | nom d'expéditeur des SMS, ex. `MiabeColis` (laisser vide pour couper les SMS) |
| `GEMINI_API_KEY` | clé Gemini pour les réponses du chat (facultatif) |

4. Après le déploiement, ouvrez `https://<votre-service>.onrender.com/admin/` et connectez-vous avec `admin` et `ADMIN_PASSWORD`. La fiche « Réglages du site » indique, en bas, si les e-mails, les SMS et Gemini sont bien branchés.

Au premier démarrage, le serveur crée les tables et remplit le site avec le contenu de `data/default-data.json`. S'il trouve dans la base des données de l'ancien serveur, il les reprend à la place, avec les avis et les messages.

Pour utiliser votre propre nom de domaine (ex. `miabecolis.com`), ajoutez-le dans Render : « Settings » → « Custom Domains ».

Sur l'offre gratuite, le site se met en veille après 15 minutes sans visite : la première visite suivante prend environ une minute. L'offre payante « Starter » évite cette attente.

## Créer l'adresse e-mail Miabé Colis

- Rapide et gratuit : une adresse Gmail, par exemple `miabecolis@gmail.com` (si elle est libre).
- Plus professionnel : une adresse sur votre domaine, par exemple `contact@miabecolis.com`, avec Zoho Mail (offre gratuite), Google Workspace ou l'hébergeur du domaine. Avec un domaine, validez-le aussi dans Brevo pour que les e-mails n'arrivent pas en spam.

Pensez ensuite à mettre l'adresse dans l'administration (« Réglages du site ») et dans `MAIL_FROM` / `MAIL_TO`.

## Ce qu'il reste à compléter dans l'administration

Les numéros de téléphone, l'adresse de Lomé (en face du CEG Tokoin Wuiti) et le tarif avion (10 €/kg) viennent de l'affiche Miabé Colis. En France, le dépôt et le retrait se font au 7 rue Henri Say, 92600 Asnières-sur-Seine ; à Lomé, à l'agence en face du CEG Tokoin Wuiti. Il manque encore :

- les numéros définitifs des collaborateurs (ceux de M. Serge, M. Spero et M. Steeve sont provisoires) ;
- les vrais horaires d'ouverture, en France et à Lomé ;
- la position GPS exacte du point de retrait à Lomé ;
- les prochaines dates de départ ;
- le règlement, à relire : c'est un modèle de départ.

## Organisation des fichiers

```
manage.py                   commandes Django
config/settings.py          réglages (base MongoDB, sécurité, fichiers)
config/urls.py              adresses du site : /admin et /api
colis/models.py             contenus du site (tarifs, départs, avis, messages...)
colis/admin.py              écrans de l'administration
colis/views.py              API du site Vue (données, messages, avis, chat)
colis/public.py             données envoyées au site Vue
colis/services/             e-mails (Brevo ou SMTP), SMS (Brevo), Gemini
colis/management/commands/  init_site (contenu de départ), ensure_admin (compte admin)
mongo_migrations/           tables de Django adaptées à MongoDB
templates/admin/            habillage de l'administration
data/default-data.json      contenu de départ
client/index.html           page du site public
client/src/site/            site public en Vue (App.vue, components/, store.js)
client/src/shared/          fonctions communes
client/src/styles/          feuille de style
client/public/              logo, favicon, photos et vidéo de l'agence
vite.config.mjs             configuration Vite (dist/ en sortie)
requirements.txt            paquets Python
render.yaml                 configuration Render
.env.example                modèle des clés et réglages
```
