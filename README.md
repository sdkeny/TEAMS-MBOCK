# TEAMS MBOCK

Espace de suivi de l'équipe Mbock : effectifs, prière, sorties d'évangélisation,
retraites et réunions visio. Site statique (sans serveur) relié à une base Supabase.

Installation et mise à jour : **[INSTALLATION.md](INSTALLATION.md)**.

| Fichier | Rôle |
|---|---|
| `index.html`, `style.css` | Structure et apparence (clair / sombre, ordinateur / téléphone). |
| `config.js` | **Les réglages** : projet Supabase, administrateur principal, contact RGPD, photos. |
| `villes.js` | Complément de villes, chargé à l'inscription. Données GeoNames, licence CC BY 4.0. |
| `js/noyau.js` | Outils, chargement des données, fenêtres, navigation. |
| `js/pages.js` | Les six pages (l'accueil est un tableau de bord) et la fiche d'une personne. |
| `js/visio.js` | La salle de visio : image, son, partage d'écran (serveur LiveKit). |
| `js/compte.js` | Connexion, comptes, export, restauration, temps réel. |
| `monde.js` | Carte et villes du monde (Natural Earth, domaine public). |
| `fonts/` | Polices Inter (textes) et Bricolage Grotesque (titres), hébergées ici (licence OFL). |
| `supabase/installation.sql` | Toute la base ; à relancer à chaque mise à jour. |
| `supabase/devenir_admin.sql` | Nomme l'administrateur principal. |
| `supabase/visio.sql` | Branche la visio sur votre projet LiveKit. N'y écrivez jamais le secret : remplacez-le dans Supabase. |
| `supabase/tests_securite.sql` | Vérifie les droits de chaque rôle, sans rien modifier. |

## Qui peut faire quoi

Ces règles sont appliquées par la base, pas seulement par le site.

| | Non validé | Membre | Admin | Principal |
|---|:-:|:-:|:-:|:-:|
| Lire les données | | ✓ | ✓ | ✓ |
| Ajouter et modifier des fiches, des sujets de prière | | ✓ | ✓ | ✓ |
| Compléter ses informations, mettre ou retirer sa photo de profil | | ✓ | ✓ | ✓ |
| Planifier une réunion visio, rejoindre celles de l'équipe | | ✓ | ✓ | ✓ |
| Modifier ou supprimer une sortie, une retraite, une réunion | | les siennes | ✓ | ✓ |
| Supprimer une fiche, exporter, restaurer | | | ✓ | ✓ |
| Saisir les heures et les objectifs de prière | | | ✓ | ✓ |
| Valider ou fermer un compte, donner un mot de passe | | | ✓ | ✓ |
| Nommer les administrateurs (4 au plus), supprimer un compte actif | | | | ✓ |

À l'inscription, la personne indique son pays, sa ville, son téléphone et son statut : sa fiche est créée
et comptée sur la carte aussitôt. Si un administrateur refuse la demande, la fiche est effacée.

Sans l'accord de la personne, la base n'accepte que son prénom et sa ville.

Les réunions visio se tiennent dans le site. L'image et le son passent par LiveKit ; la base n'ouvre la salle qu'aux membres
validés, de 15 minutes avant le début à une heure après la fin. Rien n'est enregistré.

La sauvegarde JSON ne contient ni les comptes ni les fichiers des photos.
