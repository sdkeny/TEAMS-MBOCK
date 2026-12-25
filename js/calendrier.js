"use strict";
/* Calendrier de Fabrice MBOCK : mois par mois, saisi à la main ou importé d'un fichier Excel. */

const moisDans = loc => Array.from({ length: 12 }, (_, m) => new Date(2001, m, 1).toLocaleDateString(loc, { month: "long" }));
const MOIS = moisDans(LOC).map(t => t[0].toUpperCase() + t.slice(1));
const isoDate = (a, m, j) => `${a}-${String(m + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
const joursDuMois = (a, m) => new Date(a, m + 1, 0).getDate();
const calVue = { annee: new Date().getFullYear(), mois: new Date().getMonth(), mode: "mois" };
const JOUR_COURT = { weekday: "short", day: "numeric", month: "short" }, JOUR_LONG = { weekday: "long", day: "numeric", month: "long", year: "numeric" };

/* La couleur vient du texte lui-même : rien de plus à saisir. Le premier type reconnu l'emporte. */
const TYPES = [
  ["siege", T("Siège"), /\bsiege/],
  ["retraite", T("Retraite"), /\bretraite|\bret\b/],
  ["kmer", "Kmer", /\bkmer|\bumpj/],
  ["jev", "JEV", /\bjev/],
  ["autre", T("Autre"), /./],
];
const typeDe = texte => { const n = norm(texte); return TYPES.find(t => t[2].test(n)) || TYPES[4]; };

/* Jours qui se suivent avec le même texte : une seule période, « du 1 au 4 ». */
function periodes(lignes) {
  const out = [], derniere = new Map();
  lignes.slice().sort((a, b) => jour(a.jour).localeCompare(jour(b.jour))).forEach(x => {
    const j = jour(x.jour), cle = norm(x.texte), p = derniere.get(cle);
    if (p && (dateObj(j) - dateObj(p.fin)) / 864e5 < 1.5) { p.fin = j; p.lignes.push(x); return; }
    const n = { debut: j, fin: j, texte: x.texte, type: typeDe(x.texte), lignes: [x] };
    derniere.set(cle, n); out.push(n);
  });
  return out;
}
const libelleJours = (p, format = JOUR_COURT) => {
  const f = iso => dateObj(iso).toLocaleDateString(LOC, format);
  return p.debut === p.fin ? f(p.debut) : `${f(p.debut)} → ${f(p.fin)}`;
};
const nbJours = p => Math.round((dateObj(p.fin) - dateObj(p.debut)) / 864e5) + 1;

/* Une semaine : sept cases, et par-dessus une barre continue par événement. */
function semaineCal(lundi, toutes) {
  const auj = aujourdhui(), jours = Array.from({ length: 7 }, (_, i) => { const d = new Date(lundi); d.setDate(d.getDate() + i); return d; }), isos = jours.map(isoJour), pistes = [];
  const barres = toutes.filter(p => p.debut <= isos[6] && p.fin >= isos[0]).map(p => {
    const a = Math.max(0, isos.indexOf(p.debut)), z = p.fin > isos[6] ? 6 : isos.indexOf(p.fin);
    let l = pistes.findIndex(fin => fin < a);
    if (l < 0) l = pistes.length;
    pistes[l] = z;
    return h("button", { type: "button", class: `cal-ev t-${p.type[0]}${p.debut < isos[0] ? " avant" : ""}${p.fin > isos[6] ? " apres" : ""}${p.fin < auj ? " passe" : ""}`, style: `grid-column:${a + 1}/${z + 2};grid-row:${l + 2}`, title: p.texte, "aria-label": `${p.texte}, ${libelleJours(p)}`, onclick: () => ouvrirDetail(p) }, h("span", null, p.texte));
  });
  return h("div", { class: "cal-sem", style: `grid-template-rows:34px ${pistes.length ? `repeat(${pistes.length},auto) ` : ""}1fr` },
    jours.map((d, i) => h("div", { class: `cal-case${d.getMonth() !== calVue.mois ? " hors" : ""}${i > 4 ? " we" : ""}${isos[i] === auj ? " auj" : ""}`, style: `grid-column:${i + 1}` }, h("span", { class: "cal-num" }, d.getDate()))), barres);
}
function vueMois(toutes) {
  const { annee, mois } = calVue, auj = aujourdhui(), debut = isoDate(annee, mois, 1), fin = isoDate(annee, mois, joursDuMois(annee, mois));
  const lundi = new Date(annee, mois, 1 - (new Date(annee, mois, 1).getDay() + 6) % 7), semaines = [];
  for (const d = lundi; isoJour(d) <= fin; d.setDate(d.getDate() + 7)) semaines.push(semaineCal(d, toutes));
  $("#calGrille").replaceChildren(h("div", { class: "cal-noms", "aria-hidden": "true" }, [T("Lun."), T("Mar."), T("Mer."), T("Jeu."), T("Ven."), T("Sam."), T("Dim.")].map(x => h("span", null, x))), ...semaines);
  /* Sur téléphone, le détail se lit dans cette liste. */
  const liste = toutes.filter(p => p.debut <= fin && p.fin >= debut);
  $("#calListe").replaceChildren(...(liste.length ? liste.map(p => h("li", null, h("button", { type: "button", class: `cal-ligne t-${p.type[0]}${p.fin < auj ? " passe" : ""}`, onclick: () => ouvrirDetail(p) }, h("b", null, p.texte), h("span", null, libelleJours(p), p.debut <= auj && p.fin >= auj ? T(" · en ce moment") : ""))))
    : [h("li", { class: "muted-line" }, T("Rien de prévu ce mois-ci."))]));
}
/* L'année d'un coup d'œil : douze petits mois, un clic ouvre le mois. */
function vueAnnee(toutes) {
  const { annee } = calVue, auj = aujourdhui(), types = new Map();
  toutes.forEach(p => p.lignes.forEach(x => { const j = jour(x.jour); if (!types.has(j)) types.set(j, p); }));
  $("#calAnneeVue").replaceChildren(...MOIS.map((nom, m) => {
    let n = 0;
    const cases = Array.from({ length: joursDuMois(annee, m) }, (_, i) => {
      const iso = isoDate(annee, m, i + 1), p = types.get(iso);
      if (p) n++;
      return h("span", { class: `${p ? `pris t-${p.type[0]}` : ""}${iso === auj ? " auj" : ""}`, title: p ? p.texte : null, style: i ? null : `grid-column:${(new Date(annee, m, 1).getDay() + 6) % 7 + 1}` }, i + 1);
    });
    return h("button", { type: "button", class: "cal-mini", "aria-label": T`${nom} ${annee}, ${pluriel(n, "jour")} pris`, onclick: () => allerMois(annee, m, "mois") }, h("span", { class: "cal-mini-tete" }, h("b", null, nom), h("small", null, n ? pluriel(n, "jour") : T("libre"))), h("span", { class: "cal-mini-jours", "aria-hidden": "true" }, cases));
  }));
}
function afficherCalendrier() {
  const { annee, mois, mode } = calVue, auj = aujourdhui(), toutes = periodes(ETAT.calendrier), parAn = mode === "annee";
  $("#calTitre").textContent = parAn ? String(annee) : `${MOIS[mois]} ${annee}`;
  $$("#calMode button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.mode === mode)));
  $("#calPrec").setAttribute("aria-label", parAn ? T("Année précédente") : T("Mois précédent"));
  $("#calSuiv").setAttribute("aria-label", parAn ? T("Année suivante") : T("Mois suivant"));
  $("#calVueMois").hidden = parAn;
  $("#calAnneeVue").hidden = !parAn;
  $("#calVide").hidden = ETAT.calendrier.length > 0;
  parAn ? vueAnnee(toutes) : vueMois(toutes);

  const suite = toutes.filter(p => p.fin >= auj).slice(0, 4);
  $("#calProchain").hidden = !suite.length;
  $("#calSuite").replaceChildren(...suite.map(p => h("li", null, h("button", { type: "button", class: `t-${p.type[0]}`, onclick: () => ouvrirDetail(p) },
    h("span", null, p.debut <= auj ? T("En ce moment") : libelleJours(p)), h("b", null, p.texte)))));
}
function allerMois(annee, mois, mode = calVue.mode) {
  const d = new Date(annee, mois, 1);
  Object.assign(calVue, { annee: d.getFullYear(), mois: d.getMonth(), mode });
  afficherCalendrier();
}
$("#calLegende").replaceChildren(...TYPES.map(([cle, nom]) => h("li", { class: `t-${cle}` }, nom)));
const decalerCal = n => allerMois(calVue.annee, calVue.mois + n * (calVue.mode === "annee" ? 12 : 1));
$("#calPrec").addEventListener("click", () => decalerCal(-1));
$("#calSuiv").addEventListener("click", () => decalerCal(1));
$("#calAuj").addEventListener("click", () => allerMois(new Date().getFullYear(), new Date().getMonth()));
$("#calMode").addEventListener("click", e => { const b = e.target.closest("button"); if (b) allerMois(calVue.annee, calVue.mois, b.dataset.mode); });

/* ---------- Détail d'un événement ---------- */
let detailCal = null;
function ouvrirDetail(p) {
  detailCal = p;
  $("#mCalT").textContent = p.texte;
  $("#mCalType").textContent = p.type[1];
  $("#mCalType").className = `cal-type t-${p.type[0]}`;
  $("#mCalJours").textContent = libelleJours(p, JOUR_LONG);
  $("#mCalDuree").textContent = pluriel(nbJours(p), "jour");
  $("#mCalActions").hidden = !suisAdmin();
  ouvrirModal("mCal", "#mCal [data-close]");
}
$("#mCalModifier").addEventListener("click", () => ouvrirDate(detailCal));
$("#mCalSupprimer").addEventListener("click", async () => {
  const p = detailCal;
  fermerTout();
  if (await confirmer(T`Supprimer « ${p.texte} » ?`, libelleJours(p))) ecrire(null, () => sb.from("calendrier").delete().in("id", p.lignes.map(x => x.id)), ["calendrier"]);
});

/* ---------- Ajouter ou modifier une date ---------- */
let dateEditee = null;
function ouvrirDate(p) {
  const f = $("#dateForm"), auj = aujourdhui(), ici = isoDate(calVue.annee, calVue.mois, 1);
  f.reset();
  dateEditee = p;
  $("#mDateT").textContent = p ? T("Modifier la date") : T("Ajouter une date");
  f.debut.value = p ? p.debut : auj.slice(0, 7) === ici.slice(0, 7) ? auj : ici;
  f.fin.value = p && p.fin !== p.debut ? p.fin : "";
  f.texte.value = p ? p.texte : "";
  $(".err", f).textContent = "";
  ouvrirModal("mDate", "#dateForm [name=texte]");
}
$("#btnDate").addEventListener("click", () => ouvrirDate(null));
$("#dateForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), texte = f.texte.value.trim().replace(/\s+/g, " "), debut = f.debut.value, fin = f.fin.value || debut, jours = [];
  if (!texte) { err.textContent = T("Indiquez ce qui est prévu."); return; }
  if (fin < debut) { err.textContent = T("La fin ne peut pas précéder le début."); return; }
  for (let d = new Date(debut + "T12:00"); jours.length <= 92 && isoDate(d.getFullYear(), d.getMonth(), d.getDate()) <= fin; d.setDate(d.getDate() + 1)) jours.push(isoDate(d.getFullYear(), d.getMonth(), d.getDate()));
  if (jours.length > 92) { err.textContent = T("Une période ne peut pas dépasser 3 mois."); return; }
  const anciens = dateEditee?.lignes.map(x => x.id) || [];
  /* Les nouvelles lignes d'abord : si l'envoi échoue, rien n'est perdu. */
  if (!await ecrire(e.submitter, () => sb.from("calendrier").insert(jours.map(j => ({ jour: j, texte, ajoute_par: moi.nom, ajoute_par_id: moi.id }))), anciens.length ? [] : ["calendrier"], err)) return;
  if (anciens.length && !await ecrire(e.submitter, () => sb.from("calendrier").delete().in("id", anciens), ["calendrier"], err)) return;
  f.reset();
  fermerTout();
  const [a, m] = debut.split("-").map(Number);
  allerMois(a, m - 1, "mois");
  toast(dateEditee ? T("Date mise à jour.") : T("Date ajoutée au calendrier."));
});

/* ---------- Lire un fichier Excel (.xlsx) ----------
   Un .xlsx est une archive ZIP de fichiers XML : le navigateur sait lire les deux. */
async function lireZip(tampon) {
  const v = new DataView(tampon), o = new Uint8Array(tampon), txt = new TextDecoder(), out = new Map();
  let fin = o.length - 22;
  while (fin >= 0 && v.getUint32(fin, true) !== 0x06054b50) fin--;
  if (fin < 0) throw new Error("zip");
  let p = v.getUint32(fin + 16, true);
  for (let n = v.getUint16(fin + 10, true); n > 0 && v.getUint32(p, true) === 0x02014b50; n--) {
    const methode = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), reelle = v.getUint32(p + 24, true), nom = v.getUint16(p + 28, true), extra = v.getUint16(p + 30, true), com = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
    const chemin = txt.decode(o.subarray(p + 46, p + 46 + nom));
    p += 46 + nom + extra + com;
    if (!/^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(chemin)) continue;
    if (reelle > 2e7) throw new Error("taille");
    const debut = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), brut = o.subarray(debut, debut + taille);
    out.set(chemin, methode === 0 ? txt.decode(brut) : await new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text());
  }
  return out;
}
const lettresEnNombre = l => [...l].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
/* Rend [{ nom, cellules: Map("ligne,colonne" → texte ou nombre), lignes, colonnes }] */
async function lireClasseur(tampon) {
  const z = await lireZip(tampon), xml = t => new DOMParser().parseFromString(t || "<x/>", "application/xml"), tous = (n, nom) => [...n.getElementsByTagNameNS("*", nom)];
  /* Le texte, sans l'aide phonétique que certains fichiers ajoutent. */
  const texte = n => tous(n, "t").filter(t => t.parentNode.localName !== "rPh").map(t => t.textContent).join("");
  const mots = tous(xml(z.get("xl/sharedStrings.xml")), "si").map(texte), liens = new Map(tous(xml(z.get("xl/_rels/workbook.xml.rels")), "Relationship").map(r => [r.getAttribute("Id"), r.getAttribute("Target").replace(/^\/?(xl\/)?/, "xl/")]));
  return tous(xml(z.get("xl/workbook.xml")), "sheet").map(s => {
    const id = s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id") || s.getAttribute("r:id"), doc = xml(z.get(liens.get(id))), cellules = new Map();
    let lignes = 0, colonnes = 0;
    tous(doc, "c").forEach(c => {
      const m = /^([A-Z]+)(\d+)$/.exec(c.getAttribute("r") || ""), type = c.getAttribute("t"), v = tous(c, "v")[0]?.textContent;
      if (!m) return;
      const val = type === "s" ? mots[Number(v)] : type === "inlineStr" ? texte(c) : type === "str" ? v : v === undefined ? "" : Number(v);
      if (val === "" || val === undefined || Number.isNaN(val)) return;
      const l = Number(m[2]), k = lettresEnNombre(m[1]);
      cellules.set(`${l},${k}`, val);
      lignes = Math.max(lignes, l); colonnes = Math.max(colonnes, k);
    });
    return { nom: s.getAttribute("name") || "", cellules, lignes, colonnes };
  });
}
/* Deux présentations : les mois côte à côte (jour, lettre, texte), ou une liste « date, texte ». */
function datesDuClasseur(feuilles, nomFichier) {
  const out = new Map(), noms = new Map(Object.values(LANGUES).flatMap(([, loc]) => moisDans(loc).map((t, m) => [norm(t), m])));     // un fichier dans n'importe quelle langue du site
  const ajouter = (iso, t) => { const texte = String(t).trim().replace(/\s+/g, " ").slice(0, 200); if (texte) out.set(`${iso}|${norm(texte)}`, { jour: iso, texte }); };
  feuilles.forEach(f => {
    const lire = (l, c) => f.cellules.get(`${l},${c}`);
    const titres = [f.nom, ...[1, 2, 3].flatMap(l => Array.from({ length: Math.min(f.colonnes, 60) }, (_, c) => lire(l, c + 1))).filter(x => x !== undefined), nomFichier];
    const annee = Number(titres.map(t => /(?:^|\D)(20\d\d)(?!\d)/.exec(String(t))?.[1]).find(Boolean)) || 0;
    for (let l = 1; l <= Math.min(f.lignes, 15); l++) {
      const mois = [];
      for (let c = 1; c <= Math.min(f.colonnes, 60); c++) { const i = noms.get(norm(String(lire(l, c) ?? ""))); if (i !== undefined) mois.push([c, i]); }
      if (mois.length < 2) continue;
      if (!annee) throw new Error("annee");
      mois.forEach(([c, m], n) => {
        const limite = mois[n + 1]?.[0] || c + 3;
        for (let k = l + 1; k <= Math.min(f.lignes, l + 45); k++) {
          const j = lire(k, c);
          if (!Number.isInteger(Number(j)) || Number(j) < 1 || Number(j) > joursDuMois(annee, m)) continue;
          for (let x = c + 1; x < limite; x++) { const t = lire(k, x); if (typeof t === "string" && !/^[a-z]$/i.test(t.trim()) && !/^(lun|mar|mer|jeu|ven|sam|dim)[a-z]*\.?$/i.test(t.trim())) ajouter(isoDate(annee, m, Number(j)), t); }
        }
      });
      return;
    }
    for (let l = 1; l <= Math.min(f.lignes, 2000); l++) {
      const a = lire(l, 1), t = lire(l, 2);
      if (typeof t !== "string") continue;
      const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d)$/.exec(String(a ?? "").trim());
      if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[1]) >= 1 && Number(m[1]) <= joursDuMois(Number(m[3]), Number(m[2]) - 1)) ajouter(isoDate(Number(m[3]), Number(m[2]) - 1, Number(m[1])), t);
      else if (typeof a === "number" && a > 40000 && a < 60000) ajouter(new Date(Math.round((Math.floor(a) - 25569) * 864e5)).toISOString().slice(0, 10), t);
    }
  });
  return [...out.values()].sort((a, b) => a.jour.localeCompare(b.jour));
}

$("#btnCalFichier").addEventListener("click", () => $("#calFichier").click());
$("#calFichier").addEventListener("change", async e => {
  const fichier = e.target.files[0], btn = $("#btnCalFichier");
  e.target.value = "";
  if (!fichier) return;
  if (!/\.xlsx$/i.test(fichier.name)) return informer(T("Ce fichier ne peut pas être lu"), T("Choisissez un fichier Excel (.xlsx). Depuis Google Sheets : Fichier, Télécharger, Microsoft Excel (.xlsx)."));
  if (fichier.size > 5e6) return informer(T("Fichier trop lourd"), T("Le fichier ne doit pas dépasser 5 Mo."));
  btn.disabled = true;
  let dates = null, souci = "";
  try { dates = datesDuClasseur(await lireClasseur(await fichier.arrayBuffer()), fichier.name); }
  catch (x) { souci = x.message === "annee" ? T("L'année n'est écrite nulle part. Ajoutez-la dans le titre, par exemple « Calendrier 2027 ».") : T("Le fichier est abîmé ou protégé, ou votre navigateur est trop ancien."); }
  btn.disabled = false;
  if (!dates?.length) return informer(T("Aucune date trouvée"), souci || T("Le fichier doit avoir les mois côte à côte (jour, lettre, ce qui est prévu), ou une date et un texte sur chaque ligne."));
  const annees = [...new Set(dates.map(d => d.jour.slice(0, 4)))], deja = ETAT.calendrier.filter(x => annees.includes(jour(x.jour).slice(0, 4))).length;
  const ex = periodes(dates).slice(0, 3).map(p => `${libelleJours(p)}${DEUXPTS}${p.texte}`).join(" ; ");
  if (!await confirmer(T`Importer le calendrier ${annees.join(", ")} ?`, T`${pluriel(dates.length, "jour")} trouvés, par exemple ${ex}. ${deja ? T`Les ${pluriel(deja, "jour")} déjà enregistrés pour ${annees.join(", ")} seront remplacés, y compris ceux ajoutés à la main.` : ""}`, deja ? T("Remplacer") : T("Importer"))) return;
  const res = await ecrire(btn, () => sb.rpc("remplacer_calendrier", { lignes: dates }), ["calendrier"]);
  if (!res) return;
  if (!annees.includes(String(calVue.annee))) allerMois(Number(annees[0]), 0);
  toast(T`Calendrier ${annees.join(", ")} importé : ${pluriel(dates.length, "jour")}.`);
});

/* ======================= Export ======================= */
const MOIS_LETTRES = Array.from({ length: 7 }, (_, i) => new Date(2001, 6, 1 + i).toLocaleDateString(LOC, { weekday: "narrow" }));      // le 1er juillet 2001 est un dimanche
const datesDeLAnnee = annee => {
  const out = new Map();
  ETAT.calendrier.slice().sort((a, b) => a.texte.localeCompare(b.texte)).forEach(x => { const j = jour(x.jour); if (j.startsWith(`${annee}-`)) out.set(j, out.has(j) ? `${out.get(j)} / ${x.texte}` : x.texte); });
  return out;
};
$("#btnCalExport").addEventListener("click", () => {
  if (!ETAT.calendrier.length) return informer(T("Rien à exporter"), T("Le calendrier est vide pour l'instant."));
  $("#expMois").textContent = T`${MOIS[calVue.mois]} ${calVue.annee}, sur une page`;
  $("#expAnnee").textContent = T`${calVue.annee}, un semestre par page`;
  $("#expExcel").textContent = T`${calVue.annee}, en couleurs, à modifier ou à réimporter`;
  ouvrirModal("mExport", "#mExport .choix button");
});

/* ---------- PDF : une mise en page dédiée, que le navigateur enregistre ou imprime ---------- */
function pageImprimee(sousTitre, ...contenu) {
  return h("section", { class: "imp-page" },
    h("header", null, h("div", null, h("b", null, T("Calendrier de Fabrice MBOCK")), h("span", null, sousTitre)), h("small", null, "TEAMS MBOCK")),
    contenu,
    h("footer", null, h("ul", { class: "cal-legende" }, TYPES.map(([cle, nom]) => h("li", { class: `t-${cle}` }, nom))), h("small", null, T`Édité le ${fmtDate(aujourdhui())}`)));
}
function pagesAnnee(annee) {
  const dates = datesDeLAnnee(annee);
  return [0, 6].map(debut => pageImprimee(`${MOIS[debut]} – ${enMinuscule(MOIS[debut + 5])} ${annee}`, h("div", { class: "imp-annee" }, MOIS.slice(debut, debut + 6).map((nom, i) => {
    const m = debut + i;
    return h("div", null, h("h3", null, nom), Array.from({ length: joursDuMois(annee, m) }, (_, k) => {
      const t = dates.get(isoDate(annee, m, k + 1)), s = new Date(annee, m, k + 1).getDay();
      return h("div", { class: `imp-jour${s % 6 ? "" : " we"}${t ? ` pris t-${typeDe(t)[0]}` : ""}` }, h("i", null, k + 1), h("i", null, MOIS_LETTRES[s]), h("span", { class: t && t.length > 22 ? "long" : null }, t || ""));
    }));
  }))));
}
function pageMois() {
  vueMois(periodes(ETAT.calendrier));
  const grille = $("#calGrille").cloneNode(true);
  grille.removeAttribute("id");
  return [pageImprimee(`${MOIS[calVue.mois]} ${calVue.annee}`, grille)];
}
function imprimer(pages, nom) {
  const titre = document.title, theme = document.documentElement.dataset.theme, zone = $("#impression");
  zone.replaceChildren(...pages);
  document.body.classList.add("imprime");
  document.documentElement.dataset.theme = "light";      // jamais de fond sombre sur le papier
  document.title = nom;                                   // nom proposé pour le PDF
  addEventListener("afterprint", () => {
    document.body.classList.remove("imprime");
    if (theme) document.documentElement.dataset.theme = theme; else delete document.documentElement.dataset.theme;
    document.title = titre;
    zone.replaceChildren();
  }, { once: true });
  print();
}

/* ---------- Excel : même présentation que le fichier de Fabrice, donc réimportable ---------- */
const TABLE_CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc32 = o => { let c = -1; for (const x of o) c = TABLE_CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function ecrireZip(fichiers) {
  const enc = new TextEncoder(), corps = [], index = [];
  let pos = 0, tailleIndex = 0;
  const bloc = champs => { const v = new DataView(new ArrayBuffer(champs.reduce((n, [t]) => n + t, 0))); let p = 0; champs.forEach(([t, x]) => { t === 2 ? v.setUint16(p, x, true) : v.setUint32(p, x, true); p += t; }); return new Uint8Array(v.buffer); };
  for (const [chemin, texte] of Object.entries(fichiers)) {
    const nom = enc.encode(chemin), o = enc.encode(texte), commun = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, crc32(o)], [4, o.length], [4, o.length], [2, nom.length], [2, 0]];
    const tete = bloc([[4, 0x04034b50], ...commun]), entree = bloc([[4, 0x02014b50], [2, 20], ...commun, [2, 0], [2, 0], [2, 0], [4, 0], [4, pos]]);
    corps.push(tete, nom, o); index.push(entree, nom);
    pos += tete.length + nom.length + o.length; tailleIndex += entree.length + nom.length;
  }
  const n = Object.keys(fichiers).length;
  return new Blob([...corps, ...index, bloc([[4, 0x06054b50], [2, 0], [2, 0], [2, n], [2, n], [4, tailleIndex], [4, pos], [2, 0]])], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
}
const colonne = n => n > 26 ? colonne(Math.floor((n - 1) / 26)) + colonne((n - 1) % 26 + 1) : String.fromCharCode(64 + n);
function classeurAnnee(annee) {
  const dates = datesDeLAnnee(annee), xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', ns = "http://schemas.openxmlformats.org/", main = `${ns}spreadsheetml/2006/main`, rel = `${ns}officeDocument/2006/relationships`;
  const propre = t => t.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  /* Styles : 0 rien, 1 titre, 2 mois, 3 jour, 4 jour de week-end, 5 texte vide, 6 vide de week-end, puis un par type, puis la légende */
  const fonds = ["0D3038", "E9F0F0", "F9D5C1", "EBCDE3", "BFEDE4", "C8DFF7", "DDE2E3"], iType = t => TYPES.findIndex(x => x[0] === typeDe(t)[0]);
  const txt = (r, s, t) => `<c r="${r}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${propre(t)}</t></is></c>`, vide = (r, s) => `<c r="${r}" s="${s}"/>`;
  const rangs = [`<row r="1" ht="30" customHeight="1">${txt("B1", 1, T`Calendrier ${annee} de Fabrice MBOCK`)}</row>`,
    `<row r="2" ht="21" customHeight="1">${MOIS.map((nom, m) => txt(colonne(2 + 3 * m) + 2, 2, nom) + vide(colonne(3 + 3 * m) + 2, 2) + vide(colonne(4 + 3 * m) + 2, 2)).join("")}</row>`];
  for (let j = 1; j <= 31; j++) {
    const l = j + 2;
    rangs.push(`<row r="${l}" ht="32" customHeight="1">${MOIS.map((_, m) => {
      if (j > joursDuMois(annee, m)) return "";
      const s = new Date(annee, m, j).getDay(), we = s % 6 ? 0 : 1, t = dates.get(isoDate(annee, m, j)), c = 2 + 3 * m;
      return `<c r="${colonne(c)}${l}" s="${3 + we}"><v>${j}</v></c>` + txt(colonne(c + 1) + l, 3 + we, MOIS_LETTRES[s]) + (t ? txt(colonne(c + 2) + l, 7 + iType(t), t) : vide(colonne(c + 2) + l, 5 + we));
    }).join("")}</row>`);
  }
  rangs.push(`<row r="35" ht="20" customHeight="1">${TYPES.map((t, i) => txt(colonne(4 + 3 * i) + 35, 7 + i, t[1])).join("")}</row>`);
  const fusions = ["B1:AK1", ...MOIS.map((_, m) => `${colonne(2 + 3 * m)}2:${colonne(4 + 3 * m)}2`)];
  const xf = (police, fond, bord, h, plus = "") => `<xf numFmtId="0" fontId="${police}" fillId="${fond}" borderId="${bord}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="center"${plus}/></xf>`;
  const police = (taille, coul, gras) => `<font>${gras ? "<b/>" : ""}<sz val="${taille}"/><color rgb="FF${coul}"/><name val="Calibri"/><family val="2"/></font>`;
  const cotes = ["left", "right", "top", "bottom"].map(c => `<${c} style="thin"><color rgb="FFC9D5D7"/></${c}>`).join("");
  return ecrireZip({
    "[Content_Types].xml": `${xml}<Types xmlns="${ns}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `${xml}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${xml}<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="Calendrier ${annee}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${xml}<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${xml}<styleSheet xmlns="${main}"><fonts count="4">${police(11, "10242A")}${police(18, "0D3038", true)}${police(12, "FFFFFF", true)}${police(10, "546A70")}</fonts><fills count="${fonds.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${fonds.map(f => `<fill><patternFill patternType="solid"><fgColor rgb="FF${f}"/><bgColor indexed="64"/></patternFill></fill>`).join("")}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${cotes}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="12"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${xf(1, 0, 0, "left")}${xf(2, 2, 1, "center")}${xf(3, 0, 1, "center")}${xf(3, 3, 1, "center")}${xf(0, 0, 1, "left")}${xf(0, 3, 1, "left")}${TYPES.map((_, i) => xf(0, 4 + i, 1, "left", ' wrapText="1"')).join("")}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    "xl/worksheets/sheet1.xml": `${xml}<worksheet xmlns="${main}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols><col min="1" max="1" width="2" customWidth="1"/>${MOIS.map((_, m) => `<col min="${2 + 3 * m}" max="${3 + 3 * m}" width="4" customWidth="1"/><col min="${4 + 3 * m}" max="${4 + 3 * m}" width="22" customWidth="1"/>`).join("")}</cols><sheetData>${rangs.join("")}</sheetData><mergeCells count="${fusions.length}">${fusions.map(f => `<mergeCell ref="${f}"/>`).join("")}</mergeCells><printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.3" bottom="0.3" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="1"/></worksheet>`,
  });
}
$("#mExport").addEventListener("click", e => {
  const b = e.target.closest("[data-export]");
  if (!b) return;
  const { annee, mois } = calVue, quoi = b.dataset.export, nom = T`Calendrier Fabrice MBOCK ${annee}`;
  if (quoi !== "mois" && !datesDeLAnnee(annee).size) return informer(T("Rien à exporter"), T`Aucune date n'est enregistrée pour ${annee}.`);
  fermerTout();
  if (quoi === "excel") { telechargerCal(`${nom}.xlsx`, classeurAnnee(annee)); toast(T("Fichier Excel téléchargé.")); }
  else if (quoi === "annee") imprimer(pagesAnnee(annee), nom);
  else imprimer(pageMois(), `${nom}-${String(mois + 1).padStart(2, "0")}`);
});
function telechargerCal(nom, blob) {
  const url = URL.createObjectURL(blob), a = h("a", { href: url, download: nom });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
