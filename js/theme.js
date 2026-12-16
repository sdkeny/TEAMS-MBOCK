/* Thème choisi, appliqué avant l'affichage pour éviter un flash. */
try { const t = localStorage.getItem("teams-mbock-theme"); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
