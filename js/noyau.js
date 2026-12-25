"use strict";
/* =======================================================================
   TEAMS MBOCK — noyau : outils, données, fenêtres, navigation

   Les données vivent dans Supabase (Postgres). Chaque navigateur ouvert
   reçoit les changements des autres en temps réel, sans rafraîchir.
   Les droits sont contrôlés par la base (supabase/installation.sql) ;
   ce que le site masque n'est qu'une question de confort.

   Ordre de chargement : noyau.js, pages.js, visio.js, compte.js.
   ======================================================================= */

traduirePage();
const CONFIG = {
  superAdmin: T("l'administrateur principal"),
  maxAdmins: 4,
  responsable: "", contactDonnees: "", photos: [],
  ...(window.MBOCK_CONFIG || {}),    // url, key… : voir config.js
  delai: 15,                          // secondes avant d'abandonner une requête
  sessionMax: 30,                     // jours avant de redemander le mot de passe
  conservation: 24                    // mois sans activité avant de signaler une fiche
};
const VERSION_BASE = 25;               // doit correspondre à version_base() dans installation.sql

const STATUTS = [
  { nom: "Dirigeant d'assemblée", couleur: "var(--st-dirigeant)" },
  { nom: "Membre",         couleur: "var(--st-membre)" },
  { nom: "Jeune converti", couleur: "var(--st-converti)" },
  { nom: "Rétrograde",     couleur: "var(--st-retrograde)" }
];
const PARTI = "A quitté l'équipe";     // ce n'est pas un statut : la fiche porte une date de départ
const VUES = { accueil: T("Accueil"), effectifs: T("Effectifs"), prier: T("Prière"), jeune: T("Jeûne"), evangelisation: T("Actions évangéliques"), retraites: T("Retraites"), reunions: T("Réunions"), calendrier: T("Calendrier de Fabrice"), archives: T("Archives") };
const TABLES = ["villes", "membres", "commentaires", "prieres", "profils", "sorties", "retraites", "priere_heures", "parametres", "objectifs", "reunions", "passages", "temps_jeune", "jeune_inscrits", "assemblees", "importunites", "calendrier"];
const cleDe = table => table === "villes" ? "nom" : "id";

/* ======================= Outils ======================= */
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

/* Construit un élément : h("div", { class: "x", onclick: f }, "texte", enfant…).
   Les textes sont toujours insérés comme du texte, jamais comme du HTML. */
function h(tag, attrs, ...enfants) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "class") n.className = v;
    else if (k === "style") n.style.cssText = v;
    else n.setAttribute(k, v === true ? "" : v);
  }
  for (const e of enfants.flat(2)) if (e != null && e !== false) n.append(e.nodeType ? e : String(e));
  return n;
}
const SVGNS = "http://www.w3.org/2000/svg";
function s(tag, attrs, texte) {
  const n = document.createElementNS(SVGNS, tag);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (texte != null) n.textContent = texte;
  return n;
}
function ico(nom) {
  const n = s("svg", { class: "ico", "aria-hidden": "true" });
  n.append(s("use", { href: "#i-" + nom }));
  return n;
}
const bouton = (texte, classe, action, attrs) => h("button", { class: "btn " + (classe || ""), type: "button", onclick: action, ...attrs }, texte);

const norm = t => (t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s-]+/g, " ").trim();
/* Un mot invariable en français a sa traduction au pluriel sous « mot + ». */
const pluriel = (n, un, pl = un + "s") => `${nombre(n)} ${T((LANGUE === "fr" ? n > 1 : n !== 1) ? un === pl && Object.hasOwn(MOTS, pl + " +") ? pl + " +" : pl : un)}`;
const nombre = n => Number(n || 0).toLocaleString(LOC);
const jour = v => (v || "").slice(0, 10);
const isoJour = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const aujourdhui = () => isoJour(new Date());
const moisCourant = () => aujourdhui().slice(0, 7);
/* Une date seule reste ce jour-là ; un instant est converti à l'heure locale. */
const dateObj = iso => { if (!iso) return null; const d = new Date(iso.length > 10 ? iso : iso + "T00:00:00"); return isNaN(d) ? null : d; };
const fmtDate = iso => { const d = dateObj(iso); return d ? d.toLocaleDateString(LOC, { day: "numeric", month: "long", year: "numeric" }) : "—"; };
const fmtCourt = iso => { const d = dateObj(iso); return d ? d.toLocaleDateString(LOC, { day: "numeric", month: "short", year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric" }) : "—"; };
const fmtHeure = iso => dateObj(iso).toLocaleTimeString(LOC, { hour: "2-digit", minute: "2-digit" }).replace(":", LANGUE === "fr" ? " h " : ":");
const fmtH = n => (Math.round(n * 100) / 100).toLocaleString(LOC);
const somme = (liste, cle) => liste.reduce((t, x) => t + (Number(x[cle]) || 0), 0);
const entier = v => Math.max(0, parseInt(v, 10) || 0);
const recent = cle => (a, b) => (b[cle] || "").localeCompare(a[cle] || "");
const alpha = (a, b) => a.localeCompare(b, LANGUE);

const nomComplet = m => `${m.prenom} ${m.nom}`.trim();
const initiales = nom => (nom || "?").split(/\s+/).filter(Boolean).map(x => x[0]).slice(0, 2).join("").toUpperCase() || "?";

/* Pastille d'un compte : sa photo de profil, sinon ses initiales. L'espace de
   stockage est privé : la photo est téléchargée une fois, puis gardée en mémoire. */
const photosProfil = new Map();      // chemin → adresse locale, ou null pendant le chargement
function avatar(nom, id, classe = "") {
  const n = h("span", { class: "av " + classe, "aria-hidden": "true" }, initiales(nom));
  const chemin = id && ETAT.profils.find(p => p.id === id)?.photo;
  if (!chemin) return n;
  n.dataset.photo = chemin;
  if (photosProfil.get(chemin)) n.replaceChildren(h("img", { src: photosProfil.get(chemin), alt: "" }));
  else if (!photosProfil.has(chemin)) chargerPhotoProfil(chemin);
  return n;
}
async function chargerPhotoProfil(chemin) {
  photosProfil.set(chemin, null);
  let data = null;
  try { ({ data } = await sb.storage.from("profils").download(chemin)); } catch (e) {}
  if (!photosProfil.has(chemin)) return;                                        // déconnexion entre-temps
  if (!data) { setTimeout(() => photosProfil.get(chemin) === null && photosProfil.delete(chemin), 60000); return; }   // on garde les initiales
  const url = URL.createObjectURL(data);
  photosProfil.set(chemin, url);
  $$(".av[data-photo]").filter(n => n.dataset.photo === chemin).forEach(n => n.replaceChildren(h("img", { src: url, alt: "" })));
}
function oublierPhotosProfil() {
  photosProfil.forEach(url => url && URL.revokeObjectURL(url));
  photosProfil.clear();
}
const couleurStatut = st => (STATUTS.find(x => x.nom === st) || STATUTS[2]).couleur;

/* Créneau de prière : durée réelle, même après minuit ou un changement d'heure. */
function creneau(date, debut, fin) {
  const d = new Date(`${date}T${debut}`), f = new Date(`${date}T${fin}`);
  if (isNaN(d) || isNaN(f) || debut === fin) return null;
  const minuit = f <= d;
  if (minuit) f.setDate(f.getDate() + 1);
  return { debut: d, fin: f, minuit, heures: (f - d) / 3600000 };
}

const reglesMdp = p => ({ len: p.length >= 10, mix: /[a-zA-ZÀ-ÿ]/.test(p) && /[0-9]/.test(p) });
const erreurMdp = p => { const r = reglesMdp(p); return !r.len ? T("Le mot de passe doit faire au moins 10 caractères.") : !r.mix ? T("Mélangez lettres et chiffres.") : ""; };

/* Seules les photos de notre espace de stockage (ou du dossier images/) sont
   affichées : une adresse « javascript: » glissée dans la base est ignorée. */
const photoSure = url => typeof url === "string" && (url.startsWith(CONFIG.url + "/storage/v1/object/public/") || /^images\/[\w./-]+$/.test(url));

function avecDelai(promesse, quoi) {
  let t;
  return Promise.race([promesse, new Promise((_, non) => {
    t = setTimeout(() => non(new Error(T`${quoi} : pas de réponse après ${CONFIG.delai} secondes.`)), CONFIG.delai * 1000);
  })]).finally(() => clearTimeout(t));
}

/* Traduit les messages d'erreur courants de Supabase. */
function traduire(erreur) {
  const msg = typeof erreur === "string" ? erreur : `${erreur?.message || ""} ${erreur?.code || ""}`.trim();
  const regles = [
    [/rate limit/i, T("Trop d'e-mails envoyés récemment par le site. Réessayez dans une heure.")],
    [/error sending/i, T`L'e-mail n'a pas pu être envoyé. Demandez à ${CONFIG.superAdmin} un nouveau mot de passe : c'est possible depuis le site, sans e-mail.`],
    [/invalid login credentials/i, T("E-mail ou mot de passe incorrect.")],
    [/email not confirmed/i, T("Votre e-mail n'est pas encore confirmé. Ouvrez le message reçu à l'inscription.")],
    [/already registered/i, T("Un compte existe déjà avec cet e-mail. Connectez-vous, ou utilisez « Mot de passe oublié ».")],
    [/different from the old/i, T("Choisissez un mot de passe différent de l'ancien.")],
    [/weak|pwned|password should/i, T("Ce mot de passe est trop simple ou trop connu. Choisissez-en un autre.")],
    [/for security purposes.*seconds/i, T("Trop de demandes rapprochées. Patientez une minute avant de réessayer.")],
    [/invalid.*email|email.*invalid/i, T("Cette adresse e-mail n'est pas valable.")],
    [/signups? not allowed|signup.*disabled/i, T("Les inscriptions sont fermées. Contactez un administrateur.")],
    [/reauthentication|session.*(missing|not found)|jwt expired|refresh token/i, T("Votre session a expiré. Reconnectez-vous.")],
    [/row-level security|permission denied|42501/i, T("Votre compte n'a pas le droit de faire cette action.")],
    [/failed to fetch|networkerror|load failed/i, T("Pas de connexion Internet. Vérifiez votre réseau puis réessayez.")],
    [/mime type|invalid_mime/i, T("Format de photo non accepté : utilisez JPEG, PNG ou WebP.")],
    [/exceeded the maximum/i, T("Photo trop lourde : 5 Mo au plus.")],
    [/does not exist|schema cache|PGRST20[245]|bucket not found/i, T`La base n'est pas à jour. ${CONFIG.superAdmin} doit relancer le script installation.sql dans Supabase.`]
  ];
  return (regles.find(([re]) => re.test(msg)) || [0, T((typeof erreur === "string" ? erreur : erreur?.message) || "") || T("Erreur inconnue.")])[1];
}

/* ======================= État ======================= */
const ETAT = Object.fromEntries(TABLES.map(t => [t, []]));
let sb = null;
let moi = null;                 // { id, nom, role, valide, email }
let vue = "accueil";
let ficheOuverte = null;        // id de la personne affichée dans le tiroir
let enLigne = [];
let liaison = "wait";
let baseAJour = true;
const tablesAbsentes = new Set();  // base pas encore mise à jour : le reste du site fonctionne quand même
let comptes = [];               // liste_comptes(), administrateurs seulement
let equipe = null;              // chiffres_equipe(), pour ceux qui ne voient pas toutes les fiches
const filtres = { q: "", pays: "", ville: "", statut: "" };

const suisAdmin = () => !!moi && (moi.role === "admin" || moi.role === "super");
const suisSuper = () => !!moi && moi.role === "super";
const peutCorriger = idAuteur => suisAdmin() || (!!moi && idAuteur === moi.id);

const prieresDe = id => ETAT.prieres.filter(p => p.membre_id === id);
const commentairesDe = id => ETAT.commentaires.filter(c => c.membre_id === id);
const membre = id => ETAT.membres.find(m => m.id === id) || null;
const estParti = m => !!m.parti_le && jour(m.parti_le) <= aujourdhui();
const actifs = () => ETAT.membres.filter(m => !estParti(m));
const passagesDe = id => ETAT.passages.filter(p => p.membre_id === id).sort(recent("fin_le"));
const assemblee = id => ETAT.assemblees.find(a => a.id === id) || null;
const membresAssemblee = id => actifs().filter(m => m.assemblee_id === id).sort((a, b) => alpha(nomComplet(a), nomComplet(b)));
const nomAssemblee = a => a ? `${a.nom}, ${a.ville}` : "";
const paysDe = ville => ETAT.villes.find(v => v.nom === ville)?.pays || "France";

function compter(liste, cle) {
  const o = new Map();
  liste.forEach(x => { const k = typeof cle === "function" ? cle(x) : x[cle]; o.set(k, (o.get(k) || 0) + 1); });
  return o;
}

/* Totaux de toute l'équipe. Un administrateur a toutes les fiches ; les autres ne voient
   que les leurs, et reçoivent de la base des totaux sans aucun nom. */
const enMap = (o, num) => new Map(Object.entries(o || {}).map(([k, n]) => [num ? Number(k) : k, n]));
function chiffres() {
  if (!suisAdmin() && equipe) return { total: equipe.total, partis: equipe.partis, sans: equipe.sans, statuts: enMap(equipe.statuts), villes: enMap(equipe.villes),
    assemblees: enMap(equipe.assemblees), arrivees: enMap(equipe.arrivees, true), departs: enMap(equipe.departs, true) };
  const la = actifs(), partis = ETAT.membres.filter(estParti);
  return { total: la.length, partis: partis.length, sans: la.filter(m => !assemblee(m.assemblee_id)).length, statuts: compter(la, "statut"), villes: compter(la, "ville"),
    assemblees: compter(la.filter(m => m.assemblee_id), "assemblee_id"), arrivees: compter(ETAT.membres, anneeArrivee),
    departs: compter(partis, m => Math.max(anneeArrivee(m) || 0, Number(jour(m.parti_le).slice(0, 4)))) };
}

/* Villes de référence + villes apparues dans les fiches, triées par effectif.
   « fiches » ne compte pas les personnes qui ont quitté l'équipe. */
function villes() {
  const nb = chiffres().villes, connues = new Set(ETAT.villes.map(v => v.nom));
  return [...ETAT.villes, ...[...new Set([...nb.keys(), ...[...ETAT.membres, ...ETAT.passages, ...ETAT.assemblees].map(x => x.ville)])].filter(v => !connues.has(v)).map(nom => ({ nom, pays: "France", effectif: 0 }))]
    .map(v => ({ ...v, pays: v.pays || "France", fiches: nb.get(v.nom) || 0 }))
    .sort((a, b) => b.fiches - a.fiches || (b.effectif || 0) - (a.effectif || 0) || alpha(a.nom, b.nom));
}

/* ======================= Données ======================= */
/* Supabase renvoie 1 000 lignes au plus par requête : on lit page par page. */
async function charger(table) {
  const PAGE = 1000, lignes = [];
  for (let debut = 0; ; debut += PAGE) {
    const r = await avecDelai(sb.from(table).select("*").order(cleDe(table)).range(debut, debut + PAGE - 1), T("Chargement des données"));
    if (r.error && !baseAJour && /PGRST205|42P01/.test(r.error.code)) { tablesAbsentes.add(table); break; }
    if (r.error) throw r.error;
    tablesAbsentes.delete(table);
    lignes.push(...r.data);
    if (r.data.length < PAGE) break;
  }
  ETAT[table] = lignes;
}
async function chargerTout() {
  await Promise.all([...TABLES.map(charger), chargerComptes(), chargerEquipe()]);
  majMoi();
}
async function chargerEquipe() {
  if (suisAdmin()) { equipe = null; return; }
  const { data, error } = await sb.rpc("chiffres_equipe");
  if (!error) equipe = data;
}
async function chargerComptes() {
  if (!suisAdmin()) { comptes = []; return; }
  const { data, error } = await sb.rpc("liste_comptes");
  if (!error) comptes = data || [];
}
function majMoi() {
  const p = moi && ETAT.profils.find(x => x.id === moi.id);
  if (p) Object.assign(moi, { nom: p.nom, role: p.role, valide: p.valide !== false });
}
/* Recharge des tables après une action, sans attendre le temps réel. */
async function rafraichir(...tables) {
  await Promise.all([...tables.map(t => charger(t).catch(e => console.warn(t, e))), tables.some(t => t === "membres" || t === "assemblees") ? chargerEquipe() : null]);
  majMoi();
  toutAfficher();
}

/* Exécute une écriture : désactive le bouton, affiche l'erreur, recharge. */
async function ecrire(btn, action, tables = [], zoneErreur = null) {
  if (btn) btn.disabled = true;
  if (zoneErreur) zoneErreur.textContent = "";
  let res;
  try { res = await action(); } catch (e) { res = { error: e }; }
  if (btn) btn.disabled = false;
  if (res?.error) {
    const m = traduire(res.error);
    if (zoneErreur) zoneErreur.textContent = m; else informer(T("Action impossible"), m);
    return null;
  }
  if (tables.length) await rafraichir(...tables);
  return res || {};
}

/* ======================= Infobulle & notifications ======================= */
const tip = $("#tip");
function montrerTip(evt, titre, lignes) {
  tip.replaceChildren(h("div", { class: "tt" }, titre), ...lignes.map(([k, v]) => h("div", { class: "tl" }, h("span", null, k), h("b", null, v))));
  tip.classList.add("show");
  bougerTip(evt);
}
function bougerTip(evt) {
  const r = tip.getBoundingClientRect(), pad = 14;
  let x = evt.clientX + pad, y = evt.clientY + pad;
  if (x + r.width > innerWidth - 8) x = evt.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = evt.clientY - r.height - pad;
  tip.style.left = Math.max(8, x) + "px";
  tip.style.top = Math.max(8, y) + "px";
}
const cacherTip = () => tip.classList.remove("show");
function avecTip(noeud, titre, lignes) {
  noeud.addEventListener("mouseenter", e => montrerTip(e, titre, lignes));
  noeud.addEventListener("mousemove", bougerTip);
  noeud.addEventListener("mouseleave", cacherTip);
  return noeud;
}
function toast(...contenu) {
  const t = h("div", { class: "toast" }, contenu);
  $("#toasts").append(t);
  setTimeout(() => t.remove(), 6000);
}

/* ======================= Fenêtres ======================= */
const FOND = ["#top", "#app", "#bandeau", "#lock"];
let retourFocus = null;
const couche = () => $$(".modal").filter(m => !m.hidden).pop() || ($("#drawer").classList.contains("show") ? $("#drawer") : null);

function majFond() {
  const ouverte = couche(), question = !$("#mQuestion").hidden;
  $("#scrim").hidden = !ouverte;
  $("#scrim").classList.toggle("haut", question);
  const enVisio = !$("#visio").hidden;
  $("#visio").inert = !!ouverte;
  FOND.forEach(x => { $(x).inert = !!ouverte || enVisio; });
  $("#drawer").inert = ouverte !== $("#drawer");
  $$(".modal").forEach(m => { m.inert = question && m.id !== "mQuestion"; });
}
function memoriserFocus() { if (!couche()) retourFocus = document.activeElement; }
function ouvrirModal(id, focus) {
  memoriserFocus();
  fermerTiroir();
  $$(".modal").forEach(m => { m.hidden = m.id !== id; });
  majFond();
  $("#" + id).scrollTop = 0;
  $(focus || "input:not([type=hidden]):not([hidden]), select, button", $("#" + id))?.focus();
}
function fermerTiroir() {
  $("#drawer").classList.remove("show");
  ficheOuverte = null;
}
function fermerTout() {
  if (!$("#mQuestion").hidden) repondre(null);
  $$(".modal").forEach(m => { m.hidden = true; });
  fermerTiroir();
  majFond();
  if (retourFocus?.isConnected) retourFocus.focus({ preventScroll: true });
  retourFocus = null;
}
/* Une fermeture par mégarde (Échap, clic à côté) ne doit pas perdre une saisie. */
async function fermerSiPossible() {
  if (!$("#mQuestion").hidden) return repondre(null);
  if (!$("#mAssemblee").hidden && retourAssemblee) return revenirAssemblee();
  if (!$("#mPhotos").hidden && photoVue) return voirPhoto(null);
  const modifie = $$(".modal form").some(x => !x.closest(".modal").hidden && x.dataset.modifie);
  if (modifie && !await confirmer(T("Abandonner la saisie ?"), T("Ce que vous avez écrit dans ce formulaire sera perdu."), T("Abandonner"))) return;
  fermerTout();
}
$$(".modal form").forEach(f => {
  f.addEventListener("input", () => { f.dataset.modifie = "1"; });
  f.addEventListener("reset", () => { delete f.dataset.modifie; });
});
document.addEventListener("click", e => { if (e.target.closest("[data-close]")) fermerTout(); });
$("#scrim").addEventListener("click", fermerSiPossible);
document.addEventListener("keydown", e => {
  const c = couche();
  if (!c) return;
  if (e.key === "Escape") { e.preventDefault(); fermerSiPossible(); }
  if (e.key === "Tab") {           // le focus reste dans la fenêtre ouverte
    const f = $$("a[href], button, input, select, textarea", c).filter(x => !x.disabled && x.offsetParent);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
});

/* Question au milieu de l'écran. Renvoie true / la valeur saisie ;
   false si le second bouton est choisi, null si la fenêtre est fermée. */
let reponse = null, avantQuestion = null;
function demander({ titre, texte = "", oui = T("Confirmer"), non = T("Annuler"), danger = false, champ = null, info = false, controle = null }) {
  if (reponse) repondre(null);
  avantQuestion = document.activeElement;
  $("#qTitre").textContent = titre;
  $("#qTexte").textContent = texte;
  $("#qErr").textContent = "";
  $("#qChamp").hidden = !champ;
  if (champ) { $("#qLabel").textContent = champ.label; $("#qValeur").value = champ.valeur || ""; $("#qValeur").type = champ.type || "text"; }
  $("#qNon").hidden = info;
  $("#qNon").textContent = non;
  $("#qOui").textContent = oui;
  $("#qOui").className = "btn " + (danger ? "rouge" : "primary");
  $("#qOui").onclick = () => {
    const v = champ ? $("#qValeur").value.trim() : true, pb = controle?.(v);
    if (pb) { $("#qErr").textContent = pb; return; }
    repondre(v);
  };
  if (!couche()) retourFocus = avantQuestion;
  $("#mQuestion").hidden = false;
  majFond();
  (champ ? $("#qValeur") : danger ? $("#qNon") : $("#qOui")).focus();
  return new Promise(ok => { reponse = ok; });
}
function repondre(v) {
  const ok = reponse;
  reponse = null;
  $("#mQuestion").hidden = true;
  $("#qValeur").value = "";
  majFond();
  if (avantQuestion?.isConnected) avantQuestion.focus({ preventScroll: true });
  ok?.(v);
}
$("#qNon").addEventListener("click", () => repondre(false));
$("#qValeur").addEventListener("keydown", e => { if (e.key === "Enter") $("#qOui").click(); });
const confirmer = (titre, texte, oui = T("Supprimer")) => demander({ titre, texte, oui, danger: true });
const informer = (titre, texte) => demander({ titre, texte, oui: T("Fermer"), info: true });

/* Remplit une liste déroulante, sans la toucher si rien n'a changé. */
function options(sel, liste, valeur) {
  const sig = JSON.stringify(liste);
  if (sel._sig !== sig) {
    const avant = sel.value;
    sel._sig = sig;
    sel.replaceChildren(...liste.map(([t, v]) => new Option(t, v)));
    if (liste.some(([, v]) => v === avant)) sel.value = avant;      // la liste a changé, pas le choix
  }
  if (valeur !== undefined && sel.value !== valeur) sel.value = valeur;
}

/* Liste complète des villes (villes.js) : chargée seulement quand on en a besoin. */
let villesPretes = null;
const chargerVilles = () => villesPretes ||= new Promise(ok => {
  const n = h("script", { src: "villes.js" });
  n.onload = ok;
  n.onerror = () => { n.remove(); villesPretes = null; ok(); };       // hors ligne : on garde les grandes villes
  document.head.append(n);
});
const villeConnue = (nom, pays) => MONDE.villes.find(x => x[1] === pays && norm(x[0]) === norm(nom));
/* Pays, ville et téléphone déclarés par la personne elle-même (inscription, « Mes informations »).
   La ville vient de la liste : elle est donc toujours placée sur la carte. */
const ZERO_LOCAL = new Set("33 590 596 594 262 32 41 49 44 31 43 46 353 212 213 61 243 234 233 254 27 90 81 40 972 20 255 256 94 84".split(" "));   // 06… devient +33 6…
/* « st etienne » trouve Saint-Étienne : ni accents, ni tirets, ni abréviations. */
const cleVille = v => norm((v || "").replace(/['’]/g, " ")).replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte");
async function remplirVillesDe(f, choix = "") {
  const pays = f.pays.value;
  f.ville.value = choix;
  f._villes = null;
  await chargerVilles();
  if (f.pays.value !== pays) return;                             // pays changé entre-temps
  const noms = MONDE.villes.filter(v => v[1] === pays).map(v => v[0]);                // les plus grandes d'abord
  if (!noms.length) noms.push(pays);                             // territoire sans ville répertoriée
  if (choix && !noms.includes(choix)) noms.push(choix);
  f._villes = [...new Set(noms)].map(nom => ({ nom, cle: cleVille(nom) }));
  if (document.activeElement === f.ville) f.ville.dispatchEvent(new Event("chercher"));
  const ind = MONDE.indicatifs;
  if (!ind) return;
  options(f.indicatif, Object.keys(ind).map(p => [`+${ind[p]} ${nomPays(p)}`, p]));
  if (ind[pays]) f.indicatif.value = pays;
}
/* Commence par, puis un mot commence par, puis contient. */
function chercherVilles(liste, texte, max = 8) {
  const q = cleVille(texte);
  if (!q) return liste.slice(0, max);
  const rang = v => v.cle === q ? 0 : v.cle.startsWith(q) ? 1 : v.cle.includes(" " + q) ? 2 : v.cle.includes(q) ? 3 : 4;
  return liste.map(v => [rang(v), v]).filter(x => x[0] < 4).sort((a, b) => a[0] - b[0]).slice(0, max).map(x => x[1]);
}
const villeExacte = f => { const q = cleVille(f.ville.value); return f._villes?.find(v => v.cle === q) || f._villes?.find(v => v.simple === q); };
/* Champ « Ville » : on écrit, la liste se filtre à chaque lettre. */
function lierRechercheVille(f) {
  const champ = f.ville, liste = $("[role=listbox]", champ.closest(".ville-rech"));
  let actif = -1;
  const fermer = () => { liste.hidden = true; actif = -1; champ.setAttribute("aria-expanded", "false"); champ.removeAttribute("aria-activedescendant"); };
  const choisir = nom => { champ.value = nom; f.dataset.modifie = "1"; fermer(); champ.dispatchEvent(new Event("choisie")); };
  const viser = i => {
    const o = $$("[role=option]", liste);
    if (!o.length) return;
    actif = (i + o.length) % o.length;
    o.forEach((n, k) => n.setAttribute("aria-selected", k === actif));
    o[actif].scrollIntoView({ block: "nearest" });
    champ.setAttribute("aria-activedescendant", o[actif].id);
  };
  const montrer = () => {
    fermer();
    const trouvees = f._villes && chercherVilles(f._villes, champ.value);
    liste.replaceChildren(...(!trouvees ? [h("li", { class: "info" }, T("Chargement des villes…"))]
      : trouvees.length ? trouvees.map((v, i) => h("li", { id: `${liste.id}-${i}`, role: "option", "aria-selected": "false", onclick: () => choisir(v.nom) }, v.nom))
      : [h("li", { class: "info" }, f._libre ? T("Ville inconnue : vérifiez l'orthographe, ou indiquez son pays pour l'ajouter.") : T("Aucune ville trouvée. Vérifiez le pays, ou choisissez la ville la plus proche."))]));
    liste.hidden = false;
    liste.scrollTop = 0;
    champ.setAttribute("aria-expanded", "true");
  };
  liste.addEventListener("mousedown", e => e.preventDefault());                       // garde le curseur dans le champ
  champ.addEventListener("input", montrer);
  champ.addEventListener("chercher", montrer);
  champ.addEventListener("click", () => { if (liste.hidden) montrer(); });
  champ.addEventListener("focus", () => { if (!villeExacte(f)) montrer(); });
  champ.addEventListener("blur", () => { fermer(); const v = villeExacte(f); if (v) champ.value = v.nom; });
  champ.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (liste.hidden) montrer(); viser(e.key === "ArrowDown" ? actif + 1 : actif < 0 ? -1 : actif - 1); }
    else if (e.key === "Enter" && !liste.hidden) {
      const o = $$("[role=option]", liste)[Math.max(actif, 0)];
      if (o) { e.preventDefault(); choisir(o.textContent); }
    }
    else if (e.key === "Escape" && !liste.hidden) { e.preventDefault(); e.stopPropagation(); fermer(); }
  });
}
function lierPaysVille(f) {
  options(f.pays, MONDE.pays.map(p => [nomPays(p[0]), p[0]]).sort((a, b) => alpha(a[0], b[0])));
  $$("option", f.pays).forEach(o => { o.defaultSelected = o.value === "France"; });
  f.pays.value = "France";
  f.pays.addEventListener("change", () => remplirVillesDe(f));
  lierRechercheVille(f);
}
/* Sépare « +33 6 12… » en indicatif et numéro, pour préremplir le formulaire. */
function separerTel(f, tel) {
  const ind = MONDE.indicatifs || {}, net = (tel || "").replace(/[^\d+]/g, "");
  if (!net.startsWith("+")) { f.tel.value = tel || ""; return; }
  const possibles = Object.keys(ind).filter(p => net.startsWith("+" + ind[p])).sort((a, b) => ind[b].length - ind[a].length || (b === f.pays.value) - (a === f.pays.value) || (b === "France") - (a === "France"));
  if (!possibles.length) { f.tel.value = tel; return; }
  f.indicatif.value = possibles[0];
  f.tel.value = net.slice(1 + ind[possibles[0]].length).replace(/^(\d)((?:\d\d)+)$/, (_, a, r) => a + r.replace(/(\d\d)/g, " $1")) ;
}
/* Renvoie { pays, ville, lat, lon, tel } ou { erreur }. */
async function infosDeclarees(f) {
  await chargerVilles();
  const ind = MONDE.indicatifs;
  if (!ind) return { erreur: T("Les listes n'ont pas pu être chargées. Vérifiez votre connexion Internet, puis rechargez la page.") };
  const pays = f.pays.value, ville = villeExacte(f)?.nom;
  if (!ville) return { erreur: f.ville.value.trim() ? T`« ${f.ville.value.trim()} » n'est pas dans la liste (${nomPays(pays)}). Choisissez une ville proposée, ou la plus proche.` : T("Indiquez votre ville.") };
  const b = MONDE.pays.find(p => p[0] === pays)[1], e = ETAT.villes.find(x => x.pays === pays && x.nom === ville);
  const v = villeConnue(ville, pays) || (e ? [e.nom, pays, e.lat, e.lon] : [ville, pays, (b[1] + b[3]) / 2, (b[0] + b[2]) / 2]);
  /* Un numéro tapé avec son + ou son 00 garde son propre indicatif. */
  const saisi = f.tel.value.trim();
  if (/[^\d\s().+/-]/.test(saisi)) return { erreur: T("Le numéro de téléphone ne doit contenir que des chiffres.") };
  let n = saisi.replace(/[^\d+]/g, "").replace(/^00/, "+"), code = ind[f.indicatif.value];
  if (n.startsWith("+" + code)) n = n.slice(1 + code.length);
  if (n.startsWith("+")) return /^\+\d{8,15}$/.test(n) ? { pays, ville: v[0], lat: v[2], lon: v[3], tel: n } : { erreur: T("Vérifiez votre numéro de téléphone.") };
  if (ZERO_LOCAL.has(code)) n = n.replace(/^0/, "");
  if (!/^\d{6,12}$/.test(n) || (code === "33" && n.length !== 9)) return { erreur: code === "33" ? T("Le numéro de téléphone doit avoir 10 chiffres, par exemple 06 12 34 56 78.") : T("Vérifiez votre numéro de téléphone : il semble trop court ou trop long.") };
  return { pays, ville: v[0], lat: v[2], lon: v[3], tel: `+${code} ${n.length % 2 ? n[0] + n.slice(1).replace(/(\d\d)/g, " $1") : n.replace(/(\d\d)(?=\d)/g, "$1 ")}` };
}

/* ---------- Ville d'une fiche ou d'une sortie : on l'écrit, la recherche est immédiate ----------
   Les villes de l'équipe viennent d'abord, puis la France, puis les autres pays. */
function villesPossibles() {
  const nue = v => v.pays && v.nom.endsWith(` (${v.pays})`) ? v.nom.slice(0, -v.pays.length - 3) : v.nom;
  const entree = (nom, pays, plus) => { const texte = pays === "France" ? nom : `${nom} (${nomPays(pays)})`; return { nom: texte, cle: cleVille(texte), simple: cleVille(nom), pays, ...plus }; };
  const equipe = villes().map(v => entree(nue(v), v.pays, { ville: v.nom })), vues = new Set(equipe.map(v => v.pays + "|" + v.simple)), france = [], monde = [];
  MONDE.villes.forEach(([nom, pays, lat, lon]) => {
    const v = entree(nom, pays, { base: nom, lat, lon }), k = pays + "|" + v.simple;
    if (vues.has(k)) return;
    vues.add(k);
    (pays === "France" ? france : monde).push(v);
  });
  return [...equipe, ...france, ...monde];
}
function remplirVilles(form, valeur) {
  form._villes = villesPossibles();
  form.ville.value = form._villes.find(v => v.ville && v.ville === valeur)?.nom || valeur || "";
  form.nouveauPays.value = nomPays("France");
  majPaysVille(form);
  chargerVilles().then(() => {                                   // la liste complète arrive ensuite
    form._villes = villesPossibles();
    if (!$("[role=listbox]", form).hidden) form.ville.dispatchEvent(new Event("chercher"));
    majPaysVille(form);
  });
}
/* Le pays n'est demandé que si aucune ville ne correspond à ce qui est écrit. */
function majPaysVille(form) {
  const inconnue = !!form.ville.value.trim() && !chercherVilles(form._villes, form.ville.value, 1).length;
  $(".ville-pays", form).hidden = !inconnue;
  form.nouveauPays.required = inconnue;
}
function lierVilleLibre(form) {
  form._libre = true;
  lierRechercheVille(form);
  ["input", "choisie"].forEach(e => form.ville.addEventListener(e, () => majPaysVille(form)));
}
/* Renvoie { ville } ou { erreur } ; crée la ville si elle n'existe pas encore. */
async function villeChoisie(form) {
  await chargerVilles();
  form._villes = villesPossibles();
  majPaysVille(form);
  const texte = form.ville.value.trim().replace(/\s+/g, " "), v = villeExacte(form);
  if (!texte) return { erreur: T("Indiquez la ville.") };
  if (v?.ville) return { ville: v.ville };
  if (!v && $(".ville-pays", form).hidden) return { erreur: T`« ${texte} » n'est pas une ville connue. Choisissez une ville proposée sous le champ.` };
  const pays = v ? v.pays : MONDE.pays.find(x => [x[0], nomPays(x[0])].some(p => norm(p) === norm(form.nouveauPays.value)))?.[0];
  if (!pays) return { erreur: T("Choisissez le pays dans la liste proposée.") };
  let nom = v ? v.base : texte;
  if (ETAT.villes.some(x => norm(x.nom) === norm(nom))) nom = `${nom} (${pays})`;   // homonyme dans un autre pays
  const { error } = await sb.from("villes").insert({ nom, pays, lat: v ? v.lat : null, lon: v ? v.lon : null, effectif: 0 });
  if (error && error.code !== "23505") return { erreur: traduire(error) };
  return { ville: nom };
}

/* ======================= Navigation ======================= */
function allerVers(v, { historique = true } = {}) {
  vue = VUES[v] ? v : "accueil";
  $$(".view").forEach(n => { n.hidden = n.dataset.page !== vue; });
  $$("#mainnav .navlink").forEach(b => { if (b.dataset.view === vue) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); });
  document.title = T`${VUES[vue]} — TEAMS MBOCK`;
  if (historique && location.hash !== "#" + vue) history.pushState(null, "", "#" + vue);
  scrollTo(0, 0);
}
addEventListener("popstate", () => { if (moi?.valide) { if (couche()) fermerTout(); allerVers(location.hash.slice(1), { historique: false }); } });
$("#mainnav").addEventListener("click", e => { const b = e.target.closest(".navlink"); if (b) allerVers(b.dataset.view); });
$(".evitement").addEventListener("click", e => { e.preventDefault(); $("#contenu").focus(); });
document.addEventListener("click", e => {
  const g = e.target.closest("[data-goto]"); if (g) allerVers(g.dataset.goto);
  const a = e.target.closest("[data-action]"); if (!a) return;
  ({ "add-membre": () => ouvrirMembre(null), "add-sortie": () => ouvrirSortie(null), "add-retraite": () => ouvrirRetraite(null), "add-reunion": () => ouvrirReunion(null), "add-jeune": () => ouvrirJeune(null), "add-assemblee": () => ouvrirAssemblee(null),
     "data": ouvrirDonnees, "rgpd": () => ouvrirModal("mRgpd") })[a.dataset.action]?.();
});
$("#btnTheme").addEventListener("click", () => {
  const actuel = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const suivant = actuel === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = suivant;
  try { localStorage.setItem("teams-mbock-theme", suivant); } catch (e) {}
});
