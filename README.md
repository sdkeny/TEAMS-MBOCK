# TEAMS MBOCK

Espace de suivi de l'équipe Mbock : effectifs, prière, sorties d'évangélisation
et retraites. Site statique (sans serveur) relié à une base Supabase.

Installation et mise à jour : **[INSTALLATION.md](INSTALLATION.md)**.

| Fichier | Rôle |
|---|---|
| `index.html`, `style.css` | Structure et apparence (clair / sombre, ordinateur / téléphone). |
| `config.js` | **Les réglages** : projet Supabase, administrateur principal, contact RGPD, photos. |
| `villes.js` | Complément de villes, chargé à l'inscription. Données GeoNames, licence CC BY 4.0. |
| `js/noyau.js` | Outils, chargement des données, fenêtres, navigation. |
| `js/pages.js` | Les cinq pages (l'accueil est un tableau de bord) et la fiche d'une personne. |
| `js/compte.js` | Connexion, comptes, export, restauration, temps réel. |
| `monde.js` | Carte et villes du monde (Natural Earth, domaine public). |
| `fonts/` | Polices Inter (textes) et Bricolage Grotesque (titres), hébergées ici (licence OFL). |
| `supabase/installation.sql` | Toute la base ; à relancer à chaque mise à jour. |
| `supabase/devenir_admin.sql` | Nomme l'administrateur principal. |
| `supabase/tests_securite.sql` | Vérifie les droits de chaque rôle, sans rien modifier. |

## Qui peut faire quoi

Ces règles sont appliquées par la base, pas seulement par le site.

| | Non validé | Membre | Admin | Principal |
|---|:-:|:-:|:-:|:-:|
| Lire les données | | ✓ | ✓ | ✓ |
| Ajouter et modifier des fiches, des sujets de prière | | ✓ | ✓ | ✓ |
| Compléter ses informations, mettre ou retirer sa photo de profil | | ✓ | ✓ | ✓ |
| Modifier ou supprimer une sortie, une retraite | | les siennes | ✓ | ✓ |
| Supprimer une fiche, exporter, restaurer | | | ✓ | ✓ |
| Saisir les heures et les objectifs de prière | | | ✓ | ✓ |
| Valider ou fermer un compte, donner un mot de passe | | | ✓ | ✓ |
| Nommer les administrateurs (4 au plus), supprimer un compte actif | | | | ✓ |

À l'inscription, la personne indique son pays, sa ville, son téléphone et son statut : sa fiche est créée
et comptée sur la carte aussitôt. Si un administrateur refuse la demande, la fiche est effacée.

Sans l'accord de la personne, la base n'accepte que son prénom et sa ville.

La sauvegarde JSON ne contient ni les comptes ni les fichiers des photos.
