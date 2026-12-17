# Installer TEAMS MBOCK sur un nouveau projet Supabase

Comptez une quinzaine de minutes. Il faut seulement un navigateur.

## 1. Créer le projet Supabase

1. Allez sur <https://supabase.com/dashboard> et connectez-vous.
2. **New project**. Choisissez :
   - **Name** : `teams-mbock` (ou ce que vous voulez) ;
   - **Database password** : générez-en un et **notez-le** dans un endroit sûr
     (on n'en a pas besoin pour le site, mais Supabase ne le remontre plus) ;
   - **Region** : *West EU (Paris)* ou *Central EU (Frankfurt)*, au plus près de l'équipe.
3. **Create new project**, puis attendez 1 à 2 minutes que le projet soit prêt.

## 2. Installer la base (un seul script)

1. Menu de gauche : **SQL Editor** ▸ **New query**.
2. Ouvrez le fichier `supabase/installation.sql` de ce dossier, copiez **tout**
   son contenu, collez-le dans l'éditeur.
3. Cliquez **Run**. Le message « Success. No rows returned » signifie que tout est en place :
   les tables, les règles de sécurité, le temps réel, l'espace de stockage des photos
   et les 22 villes.

> **Projet déjà installé avec une version précédente ?** Relancez simplement ce
> même script en entier : il ajoute les nouveautés et garde toutes les données.
> Tant que ce n'est pas fait, le site affiche un bandeau rouge.

Pour vérifier les règles de sécurité, exécutez ensuite `supabase/tests_securite.sql`
de la même façon. Résultat attendu : « Tous les tests de sécurité sont passés. »
Ce fichier annule tout ce qu'il fait et ne modifie aucune donnée.

## 3. Régler la connexion des membres

Dans **Authentication** :

1. **Sign In / Providers ▸ Email** : désactivez **Confirm email**, puis enregistrez.
   *Pourquoi :* le service d'e-mail fourni gratuitement par Supabase n'envoie que
   quelques messages par heure. Avec la confirmation activée, les inscriptions se bloquent vite.
   Un administrateur valide de toute façon chaque compte sur le site.
   Au même endroit, mettez la **longueur minimale du mot de passe** à **10**.
2. **URL Configuration** :
   - **Site URL** : l'adresse du site, par exemple `https://sdkeny.github.io/TEAMS-MBOCK/` ;
   - **Redirect URLs** : ajoutez la même adresse.
   C'est là que mène le lien « Mot de passe oublié ».

## 4. Brancher le site sur le projet

1. **Project Settings ▸ API Keys** (ou le bouton **Connect** en haut du projet).
2. Copiez :
   - la **Project URL** (`https://xxxxxxxx.supabase.co`) ;
   - la **Publishable key** (`sb_publishable_…`). Sur un projet plus ancien,
     elle s'appelle la clé **anon public**.
3. Ouvrez `config.js` et collez-les à la place de `COLLER_ICI_…`.

> Ne collez **jamais** la clé *secret* ou *service_role* : elle donne tous les droits
> et serait visible par n'importe qui dans le code du site.

## 5. Devenir administrateur principal

1. Ouvrez `index.html` (ou le site en ligne) et créez votre compte avec l'onglet
   **Créer mon compte**.
2. Dans Supabase, **SQL Editor ▸ New query** : collez `supabase/devenir_admin.sql`,
   remplacez `VOTRE@EMAIL.COM` par l'adresse de votre compte, puis **Run**.
3. Sur le site, cliquez **Vérifier à nouveau** (ou rechargez la page).
   Cliquez ensuite sur votre nom, en haut à droite : vous y validez les nouveaux
   comptes et nommez jusqu'à 3 autres administrateurs.

## 6. Mettre en ligne (GitHub Pages)

Copiez à la racine du dépôt, à la place de l'ancien `index.html` :
`index.html`, `style.css`, `config.js`, `monde.js`, `favicon.svg`, et les dossiers
`js/`, `fonts/` et `supabase/`. Puis publiez.

Avant d'ouvrir le site à l'équipe, renseignez dans `config.js` le **responsable** et
le **contact** affichés sur la page « Données personnelles ».

Copiez aussi `.github/workflows/keepalive.yml`, la tâche qui garde la base active
(si vous changez de projet Supabase, mettez-y les deux valeurs de `config.js`). Sans elle, Supabase met en pause un projet
gratuit après environ 7 jours sans activité.

## 7. Brancher la visio (LiveKit)

1. Créez un compte gratuit sur <https://cloud.livekit.io>, puis un projet.
2. Dans **Settings ▸ API keys**, créez une clé et notez l'URL (`wss://….livekit.cloud`), la clé et le secret.
3. Dans Supabase, **SQL Editor ▸ New query** : collez `supabase/visio.sql`, remplacez-y les trois valeurs, puis **Run**.

> Remplacez ces valeurs **dans Supabase seulement**, jamais dans le fichier du dépôt, qui est public.

L'offre gratuite comprend un nombre limité de minutes par mois : 10 personnes pendant une heure en consomment 600.

## En cas de souci

| Message sur le site | Que faire |
|---|---|
| « Configuration manquante » | `config.js` n'est pas rempli (étape 4). |
| « Service momentanément indisponible » | Le projet est en pause : **Restore project** sur le tableau de bord Supabase. |
| « E-mail ou mot de passe incorrect » | Un administrateur peut donner un nouveau mot de passe (clic sur son nom ▸ **Comptes** ▸ **Mot de passe**). |
| « La base n'est pas à jour » | Relancez en entier le script de l'étape 2. |
| « La visio n'est pas encore branchée » | Faites l'étape 7. |
| « Demande en attente » | Un administrateur doit ouvrir l'accès du compte (clic sur son nom ▸ **Comptes**). |
