"use strict";
/* =======================================================================
   TEAMS MBOCK — langue du site, choisie par chaque utilisateur
   Le français est écrit dans le code ; js/langues/xx.js donne sa traduction.
   T("texte") ou T`texte ${valeur}` : seul le texte est traduit, jamais la valeur.
   Chargé avant l'affichage. Changer de langue recharge la page.
   ======================================================================= */
const LANGUES = { fr: ["Français", "fr-FR"], en: ["English", "en-GB"], de: ["Deutsch", "de-DE"], es: ["Español", "es-ES"], pt: ["Português", "pt-PT"] };
const langueLocale = () => { try { const l = localStorage.getItem("teams-mbock-langue"); return LANGUES[l] ? l : ""; } catch (e) { return ""; } };
const LANGUE = langueLocale() || "fr", LOC = LANGUES[LANGUE][1];
const MOTS = window.MOTS = {};
document.documentElement.lang = LANGUE;
if (LANGUE !== "fr") {
  document.documentElement.dataset.traduire = "";        // page masquée le temps de la traduire
  document.write(`<script src="js/langues/${LANGUE}.js"><\/script>`);
}
const mot = cle => {
  if (Object.hasOwn(MOTS, cle)) return MOTS[cle];
  const net = cle.trim();
  return net !== cle && Object.hasOwn(MOTS, net) ? cle.replace(net, () => MOTS[net]) : cle;
};
/* Dans une traduction, {} reprend les valeurs dans l'ordre ; {1}, {2}… les choisit. */
function T(texte, ...valeurs) {
  if (typeof texte === "string") return mot(texte);
  let i = 0;
  return mot(texte.join("{}")).replace(/\{(\d?)\}/g, (_, n) => String(valeurs[n ? n - 1 : i++]));
}
const DEUXPTS = LANGUE === "fr" ? "\u00a0: " : ": ";
/* Minuscule en cours de phrase, sauf en allemand où les noms gardent leur majuscule. */
const enMinuscule = t => LANGUE === "de" ? t : t.toLowerCase();

/* Pays : enregistrés en français, affichés dans la langue choisie. */
const NOMS_PAYS = new Map();
if (LANGUE !== "fr") try {
  const fr = new Intl.DisplayNames(["fr"], { type: "region", fallback: "none" }), ici = new Intl.DisplayNames([LOC], { type: "region", fallback: "none" });
  const cle = t => t.toLowerCase().replace(/[’']/g, "'");
  for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) { const c = String.fromCharCode(a, b), n = fr.of(c); if (n && !NOMS_PAYS.has(cle(n))) NOMS_PAYS.set(cle(n), ici.of(c)); }
} catch (e) {}
const nomPays = p => LANGUE === "fr" || !p ? p : Object.hasOwn(MOTS, p) ? MOTS[p] : NOMS_PAYS.get(p.toLowerCase().replace(/[’']/g, "'")) || p;

/* Textes écrits dans index.html. Appelé une seule fois, avant toute donnée. */
function traduirePage() {
  if (LANGUE === "fr") return;
  const marche = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = marche.nextNode());) {
    const net = n.data.replace(/\s+/g, " ").trim();
    if (net && Object.hasOwn(MOTS, net)) n.data = (/^\s/.test(n.data) ? " " : "") + MOTS[net] + (/\s$/.test(n.data) ? " " : "");
  }
  document.querySelectorAll("[placeholder], [title], [aria-label]").forEach(n => ["placeholder", "title", "aria-label"].forEach(a => { if (n.hasAttribute(a)) n.setAttribute(a, mot(n.getAttribute(a))); }));
  document.title = mot(document.title);
  delete document.documentElement.dataset.traduire;
}
/* « choix » : langue choisie ici par la personne, à garder dans son compte (voir ouvrirSession). */
function choisirLangue(l, choix = true) {
  try { localStorage.setItem("teams-mbock-langue", l); if (choix) localStorage.setItem("teams-mbock-langue-choix", "1"); } catch (e) {}
  if (l !== LANGUE && langueLocale() === l) location.reload();
}
const langueChoisie = () => { try { return !!localStorage.getItem("teams-mbock-langue-choix"); } catch (e) { return false; } };
