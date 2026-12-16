/* =====================================================================
   TEAMS MBOCK — réglages
   Après avoir créé le projet Supabase, copiez ici ses deux valeurs :
   Supabase ▸ Project Settings ▸ API (ou « Connect ») :
     - Project URL          → url
     - Publishable key      → key   (commence par sb_publishable_…
                                     ou, sur les anciens projets, la clé « anon »)
   Ces deux valeurs sont publiques par nature : c'est le RLS de la base
   qui protège les données. Ne mettez JAMAIS ici la clé « secret » ou
   « service_role ».
   ===================================================================== */
window.MBOCK_CONFIG = {
  url: "https://svamlwvakwxranecmgvt.supabase.co",
  key: "sb_publishable_2I7umDbYPpho5cVfgO9UhA_AYIe4UlD",
  superAdmin: "Désiré KENY",              // nom affiché de l'administrateur principal
  maxAdmins: 4,                           // limite aussi vérifiée par la base

  /* Page « Données personnelles ». Laissez vide tant que ce n'est pas décidé. */
  responsable: "",                        // ex. "Association X, 1 rue Y, 38000 Grenoble"
  contactDonnees: "",                     // ex. "donnees@association.fr"

  /* Photos de l'accueil, à placer dans le dossier images/. Liste vide :
     le site montre les dernières photos de retraites.
     Exemple : { src: "images/equipe-1.jpg", cap: "Retraite d'été" }, */
  photos: []
};
