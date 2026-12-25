# TEAMS MBOCK

Espace de suivi de l'équipe Mbock : effectifs, prière, jeûne, actions évangéliques,
retraites et réunions visio. Site statique (sans serveur) relié à une base Supabase.

Installation et mise à jour : **[INSTALLATION.md](INSTALLATION.md)**.

| Fichier | Rôle |
|---|---|
| `index.html`, `style.css` | Structure et apparence (clair / sombre, ordinateur / téléphone). |
| `config.js` | **Les réglages** : projet Supabase, administrateur principal, contact RGPD, photos. |
| `villes.js` | Complément de villes, chargé à l'inscription. Données GeoNames, licence CC BY 4.0. |
| `js/noyau.js` | Outils, chargement des données, fenêtres, navigation. |
| `js/pages.js` | Les sept pages (l'accueil est un tableau de bord) et la fiche d'une personne. |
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
| Voir les totaux, les actions, les retraites, les réunions, les jeûnes, les sujets de prière de l'équipe | | ✓ | ✓ | ✓ |
| Voir et modifier une fiche, ses commentaires, ses villes et ses sujets de prière | | la sienne et celles qu'il a enregistrées | ✓ | ✓ |
| Ajouter une fiche, un sujet de prière | | ✓ | ✓ | ✓ |
| Marquer un sujet « exaucé » | | l'auteur du sujet | ✓ | ✓ |
| Compléter ses informations, mettre ou retirer sa photo de profil | | ✓ | ✓ | ✓ |
| Créer une assemblée de maison, choisir la sienne | | ✓ | ✓ | ✓ |
| Participer à un jeûne et ajouter ses comptes rendus | | ✓ | ✓ | ✓ |
| Définir, modifier ou supprimer un jeûne et son objectif | | | ✓ | ✓ |
| Planifier une réunion visio, rejoindre celles de l'équipe | | ✓ | ✓ | ✓ |
| Modifier ou supprimer une action évangélique, une retraite, une réunion, une assemblée | | les siennes | ✓ | ✓ |
| Supprimer une fiche, exporter, restaurer | | | ✓ | ✓ |
| Fixer l'objectif d'importunité d'un sujet, en nombre de fois | | l'auteur du sujet | ✓ | ✓ |
| Indiquer son importunité (nombre de fois prié et temps passé) sur un sujet | | ✓ | ✓ | ✓ |
| Ajouter des dates au calendrier de Fabrice, importer un fichier Excel | | | ✓ | ✓ |
| Saisir les heures (durée × participants) et les objectifs de prière | | | ✓ | ✓ |
| Valider ou fermer un compte, donner un mot de passe | | | ✓ | ✓ |
| Nommer les administrateurs (4 au plus), supprimer un compte actif | | | | ✓ |

À l'inscription, la personne indique son pays, sa ville, son téléphone et si elle dirige une assemblée de maison. Un dirigeant
donne le nom de la sienne, qui est créée ; les autres choisissent la leur. La fiche est comptée sur la carte aussitôt.
Si un administrateur refuse la demande, la fiche et l'assemblée créée sont effacées.

La liste des assemblées proposée à l'inscription (nom et ville seulement) est lisible sans compte.

Quatre statuts : Jeune converti, Membre, Dirigeant d'assemblée (de maison), Rétrograde. Aucun ne donne de droit sur le site. Quitter l'équipe n'est pas un statut : on note la date de départ sur la fiche,
qui garde son statut mais ne compte plus dans les effectifs.

Une personne a une seule fiche. Quand elle déménage, on change sa ville en donnant la date : l'ancienne ville garde la trace de son passage.
Si l'ancienne ville n'avait rien noté, « Ajouter une ville précédente » le fait après coup.

Une fiche ne garde un nom, des coordonnées ou une date de rencontre avec le Seigneur qu'avec l'accord de la personne :
celui qui enregistre la fiche le confirme (phrase au-dessus du bouton), et la base note son nom et la date.

Les réunions visio se tiennent dans le site. L'image et le son passent par LiveKit ; la base n'ouvre la salle qu'aux membres
validés, de 15 minutes avant le début à une heure après la fin. Rien n'est enregistré.

La sauvegarde JSON ne contient ni les comptes ni les fichiers des photos.
