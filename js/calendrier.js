"use strict";
/* Calendrier de Fabrice MBOCK : mois par mois, saisi à la main ou importé d'un fichier Excel. */

const MOIS = ["Janvier", "Février", "Mars", "Avril", "Mai", "Juin", "Juillet", "Août", "Septembre", "Octobre", "Novembre", "Décembre"];
const MOIS_COURTS = ["Janv.", "Févr.", "Mars", "Avril", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const isoDate = (a, m, j) => `${a}-${String(m + 1).padStart(2, "0")}-${String(j).padStart(2, "0")}`;
const joursDuMois = (a, m) => new Date(a, m + 1, 0).getDate();
const calVue = { annee: new Date().getFullYear(), mois: new Date().getMonth() };

/* Jours qui se suivent avec le même texte : une seule ligne, « du 1 au 4 ». */
function periodes(lignes) {
  const out = [];
  lignes.slice().sort((a, b) => jour(a.jour).localeCompare(jour(b.jour))).forEach(x => {
    const j = jour(x.jour), p = out.find(p => norm(p.texte) === norm(x.texte) && (dateObj(j) - dateObj(p.fin)) / 864e5 < 1.5 && j > p.fin);
    if (p) { p.fin = j; p.lignes.push(x); } else out.push({ debut: j, fin: j, texte: x.texte, lignes: [x] });
  });
  return out;
}
const libelleJours = p => {
  const f = (iso, o) => dateObj(iso).toLocaleDateString("fr-FR", o), long = { weekday: "short", day: "numeric", month: "short" };
  return p.debut === p.fin ? f(p.debut, long) : `${f(p.debut, long)} → ${f(p.fin, long)}`;
};

function afficherCalendrier() {
  const { annee, mois } = calVue, auj = aujourdhui(), prefixe = isoDate(annee, mois, 1).slice(0, 8), tous = ETAT.calendrier;
  const parJour = new Map();
  tous.forEach(x => { const j = jour(x.jour); if (j.startsWith(prefixe)) parJour.set(j, [...(parJour.get(j) || []), x]); });

  $("#calAnnee").textContent = annee;
  $("#calMois").replaceChildren(...MOIS.map((nom, i) => h("button", { type: "button", "aria-pressed": String(i === mois), "aria-label": `${nom} ${annee}`, onclick: () => allerMois(annee, i) }, MOIS_COURTS[i])));
  $("#calTitre").textContent = `${MOIS[mois]} ${annee}`;

  /* Grille du mois, du lundi au dimanche */
  const vides = (new Date(annee, mois, 1).getDay() + 6) % 7, cases = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map(x => h("div", { class: "cal-jour-nom" }, x));
  for (let i = 0; i < vides; i++) cases.push(h("div", { class: "cal-case vide" }));
  for (let j = 1; j <= joursDuMois(annee, mois); j++) {
    const iso = isoDate(annee, mois, j), l = parJour.get(iso) || [];
    cases.push(h("div", { class: `cal-case${l.length ? " plein" : ""}${iso === auj ? " auj" : ""}` }, h("span", { class: "cal-num" }, j), l.map(x => h("span", { class: "cal-txt", title: x.texte }, x.texte))));
  }
  $("#calGrille").replaceChildren(...cases);

  /* Liste du mois : se lit aussi bien sur téléphone */
  const liste = periodes([...parJour.values()].flat());
  $("#calListe").replaceChildren(...(liste.length ? liste.map(p => h("li", { class: p.fin < auj ? "passe" : p.debut <= auj ? "encours" : "" },
    h("div", { class: "main" }, h("b", null, p.texte), h("span", null, libelleJours(p), p.debut <= auj && p.fin >= auj ? " · en ce moment" : "")),
    suisAdmin() ? h("div", { class: "act" }, btnIcone("modifier", `Modifier ${p.texte}`, () => ouvrirDate(p)), btnIcone("supprimer", `Supprimer ${p.texte}`, async () => {
      if (await confirmer(`Supprimer « ${p.texte} » ?`, libelleJours(p))) ecrire(null, () => sb.from("calendrier").delete().in("id", p.lignes.map(x => x.id)), ["calendrier"]);
    })) : null)) : [h("li", { class: "muted-line" }, tous.length ? "Rien de prévu ce mois-ci." : "Le calendrier est vide pour l'instant.")]));

  const suite = periodes(tous.filter(x => jour(x.jour) >= auj)).slice(0, 4);
  $("#calProchain").hidden = !suite.length;
  $("#calSuite").replaceChildren(...suite.map(p => h("li", null, h("button", { type: "button", onclick: () => allerMois(...p.debut.split("-").map(Number).slice(0, 2).map((n, i) => n - i)) },
    h("span", null, p.debut <= auj ? "En ce moment" : libelleJours(p)), h("b", null, p.texte)))));
}
function allerMois(annee, mois) {
  const d = new Date(annee, mois, 1);
  Object.assign(calVue, { annee: d.getFullYear(), mois: d.getMonth() });
  afficherCalendrier();
}
$("#calMoins").addEventListener("click", () => allerMois(calVue.annee - 1, calVue.mois));
$("#calPlus").addEventListener("click", () => allerMois(calVue.annee + 1, calVue.mois));
$("#calPrec").addEventListener("click", () => allerMois(calVue.annee, calVue.mois - 1));
$("#calSuiv").addEventListener("click", () => allerMois(calVue.annee, calVue.mois + 1));
$("#calAuj").addEventListener("click", () => allerMois(new Date().getFullYear(), new Date().getMonth()));

/* ---------- Ajouter ou modifier une date ---------- */
let dateEditee = null;
function ouvrirDate(p) {
  const f = $("#dateForm"), auj = aujourdhui(), ici = isoDate(calVue.annee, calVue.mois, 1);
  f.reset();
  dateEditee = p;
  $("#mDateT").textContent = p ? "Modifier la date" : "Ajouter une date";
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
  if (!texte) { err.textContent = "Indiquez ce qui est prévu."; return; }
  if (fin < debut) { err.textContent = "La fin ne peut pas précéder le début."; return; }
  for (let d = new Date(debut + "T12:00"); jours.length <= 92 && isoDate(d.getFullYear(), d.getMonth(), d.getDate()) <= fin; d.setDate(d.getDate() + 1)) jours.push(isoDate(d.getFullYear(), d.getMonth(), d.getDate()));
  if (jours.length > 92) { err.textContent = "Une période ne peut pas dépasser 3 mois."; return; }
  const anciens = dateEditee?.lignes.map(x => x.id) || [];
  /* Les nouvelles lignes d'abord : si l'envoi échoue, rien n'est perdu. */
  if (!await ecrire(e.submitter, () => sb.from("calendrier").insert(jours.map(j => ({ jour: j, texte, ajoute_par: moi.nom, ajoute_par_id: moi.id }))), anciens.length ? [] : ["calendrier"], err)) return;
  if (anciens.length && !await ecrire(e.submitter, () => sb.from("calendrier").delete().in("id", anciens), ["calendrier"], err)) return;
  f.reset();
  fermerTout();
  const [a, m] = debut.split("-").map(Number);
  allerMois(a, m - 1);
  toast(dateEditee ? "Date mise à jour." : "Date ajoutée au calendrier.");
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
  const out = new Map(), noms = MOIS.map(norm);
  const ajouter = (iso, t) => { const texte = String(t).trim().replace(/\s+/g, " ").slice(0, 200); if (texte) out.set(`${iso}|${norm(texte)}`, { jour: iso, texte }); };
  feuilles.forEach(f => {
    const lire = (l, c) => f.cellules.get(`${l},${c}`);
    const titres = [f.nom, ...[1, 2, 3].flatMap(l => Array.from({ length: Math.min(f.colonnes, 60) }, (_, c) => lire(l, c + 1))).filter(x => x !== undefined), nomFichier];
    const annee = Number(titres.map(t => /(?:^|\D)(20\d\d)(?!\d)/.exec(String(t))?.[1]).find(Boolean)) || 0;
    for (let l = 1; l <= Math.min(f.lignes, 15); l++) {
      const mois = [];
      for (let c = 1; c <= Math.min(f.colonnes, 60); c++) { const i = noms.indexOf(norm(String(lire(l, c) ?? ""))); if (i >= 0) mois.push([c, i]); }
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
  if (!/\.xlsx$/i.test(fichier.name)) return informer("Ce fichier ne peut pas être lu", "Choisissez un fichier Excel (.xlsx). Depuis Google Sheets : Fichier, Télécharger, Microsoft Excel (.xlsx).");
  if (fichier.size > 5e6) return informer("Fichier trop lourd", "Le fichier ne doit pas dépasser 5 Mo.");
  btn.disabled = true;
  let dates = null, souci = "";
  try { dates = datesDuClasseur(await lireClasseur(await fichier.arrayBuffer()), fichier.name); }
  catch (x) { souci = x.message === "annee" ? "L'année n'est écrite nulle part. Ajoutez-la dans le titre, par exemple « Calendrier 2027 »." : "Le fichier est abîmé ou protégé, ou votre navigateur est trop ancien."; }
  btn.disabled = false;
  if (!dates?.length) return informer("Aucune date trouvée", souci || "Le fichier doit avoir les mois côte à côte (jour, lettre, ce qui est prévu), ou une date et un texte sur chaque ligne.");
  const annees = [...new Set(dates.map(d => d.jour.slice(0, 4)))], deja = ETAT.calendrier.filter(x => annees.includes(jour(x.jour).slice(0, 4))).length;
  const ex = periodes(dates).slice(0, 3).map(p => `${libelleJours(p)} : ${p.texte}`).join(" ; ");
  if (!await confirmer(`Importer le calendrier ${annees.join(", ")} ?`, `${pluriel(dates.length, "jour")} trouvés, par exemple ${ex}. ${deja ? `Les ${pluriel(deja, "jour")} déjà enregistrés pour ${annees.join(", ")} seront remplacés, y compris ceux ajoutés à la main.` : ""}`, deja ? "Remplacer" : "Importer")) return;
  const res = await ecrire(btn, () => sb.rpc("remplacer_calendrier", { lignes: dates }), ["calendrier"]);
  if (!res) return;
  if (!annees.includes(String(calVue.annee))) allerMois(Number(annees[0]), 0);
  toast(`Calendrier ${annees.join(", ")} importé : ${pluriel(dates.length, "jour")}.`);
});
