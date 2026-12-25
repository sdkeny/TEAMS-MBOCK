"use strict";
/* =======================================================================
   TEAMS MBOCK — rapports PDF, réservés aux administrateurs : par page, ou général
   Une mise en page A4 dédiée, que le navigateur enregistre en PDF.
   Aucun nom de personne n'y figure : ces fichiers sont faits pour circuler.
   ======================================================================= */

/* ---------- Éléments d'un rapport ---------- */
const rapPartie = (titre, sous, ...contenu) => h("section", { class: "rap-partie" }, h("div", { class: "rap-titre" }, h("h2", null, titre), sous ? h("p", null, sous) : null), contenu);
const rapRien = texte => h("p", { class: "rap-rien" }, texte);
function rapGraphe(titre, dessiner) {
  const svg = s("svg", { class: "rap-svg" });
  dessiner(svg);
  return h("figure", null, h("figcaption", null, titre), svg);
}
const rapDuo = (...blocs) => h("div", { class: "rap-duo" }, blocs);
/* Colonnes : la première est du texte, les suivantes des nombres. */
const rapTable = (entetes, lignes) => h("table", { class: "rap-table" }, h("thead", null, h("tr", null, entetes.map(x => h("th", null, x)))),
  h("tbody", null, lignes.map(l => h("tr", null, l.map(c => h("td", null, typeof c === "number" ? fmtH(c) : c))))));
/* Une barre par ligne : { nom, sous, val, parts: [[nombre, couleur]], sur }. `sur` = objectif, sinon la plus grande ligne. */
function rapBarres(lignes) {
  const total = l => l.parts.reduce((t, [n]) => t + n, 0), max = Math.max(1, ...lignes.map(total));
  return h("ul", { class: "rap-barres", style: `--val:${Math.max(...lignes.map(l => l.val.length))}ch` }, lignes.map(l => h("li", null,
    h("span", { class: "rap-nom" }, l.nom, l.sous ? h("small", null, l.sous) : null),
    h("span", { class: "rap-piste" }, h("span", { style: `width:${Math.min(100, total(l) / (l.sur || max) * 100)}%` }, l.parts.filter(([n]) => n).map(([n, c]) => h("i", { style: `flex:${n};background:${c}` })))),
    h("b", { class: "rap-val" }, l.val))));
}
const rapLegende = parts => h("p", { class: "rap-legende" }, parts.map(([nom, n, c]) => h("span", null, h("i", { style: `background:${c}` }), `${nom}${DEUXPTS}`, h("b", null, nombre(n)))));
const MARQUE = "var(--brand-fond)";
const pourcent = (fait, cible) => `${Math.floor(fait / cible * 100)} %`;
/* Douze derniers mois, ou ceux de l'année `an` ; `lignes` : { date, n }. */
function douzeMois(lignes, an = 0) {
  const d = new Date();
  return Array.from({ length: 12 }, (_, i) => {
    const m = an ? new Date(an, i, 1) : new Date(d.getFullYear(), d.getMonth() - 11 + i, 1), cle = isoJour(m).slice(0, 7);
    return { annee: m.toLocaleDateString(LOC, { month: "short" }), nb: lignes.filter(x => x.date.slice(0, 7) === cle).reduce((t, x) => t + x.n, 0) };
  });
}
const grapheMois = (titre, lignes) => rapGraphe(T`${titre}, 12 derniers mois`, svg => histogramme(svg, douzeMois(lignes), titre, v => nombre(Math.round(v)), 12));
const grapheAnnees = (titre, data) => rapGraphe(T`${titre}, par année`, svg => histogramme(svg, data, titre, v => nombre(Math.round(v)), 9));

/* ---------- Effectifs ---------- */
function rapVilles() {
  const vs = villes().filter(v => v.fiches), pays = new Map(), ch = chiffres();
  if (!vs.length) return [rapPartie(T("Villes et statuts"), "", rapRien(T("Aucune personne enregistrée.")))];
  vs.forEach(v => { const p = pays.get(v.pays) || { n: 0, v: 0 }; p.n += v.fiches; p.v++; pays.set(v.pays, p); });
  const carte = s("svg", { class: "rap-carte" });
  dessinerFrance(carte, vs.filter(v => v.pays === "France"));
  return [
    rapPartie(T("Répartition par statut"), "", rapBarres(STATUTS.map(x => { const n = ch.statuts.get(x.nom) || 0; return { nom: T(x.nom), val: `${nombre(n)} · ${Math.round(n / ch.total * 100)} %`, parts: [[n, x.couleur]], sur: ch.total }; }))),
    rapPartie(T("Effectif par ville"), vs.length > 15 ? T`Les 15 villes les plus nombreuses, sur ${vs.length}.` : "", h("div", { class: "rap-duo rap-geo" },
      h("figure", null, h("figcaption", null, T("Villes de France")), carte), rapBarres(vs.slice(0, 15).map(v => ({ nom: v.nom, val: nombre(v.fiches), parts: [[v.fiches, MARQUE]] }))))),
    rapPartie(T("Par pays"), "", rapTable([T("Pays"), T("Personnes"), T("Villes")], [...pays].sort((a, b) => b[1].n - a[1].n || alpha(a[0], b[0])).map(([nom, x]) => [nomPays(nom), x.n, x.v])))];
}
function rapAssemblees() {
  const nb = chiffres().assemblees, l = ETAT.assemblees.slice().sort((a, b) => alpha(a.ville, b.ville) || alpha(a.nom, b.nom)), data = assembleesParAnnee();
  if (!l.length) return [rapPartie(T("Assemblées de maison"), "", rapRien(T("Aucune assemblée de maison.")))];
  return [rapPartie(T("Assemblées de maison"), T`${pluriel(l.length, "assemblée")} dans ${pluriel(new Set(l.map(a => a.ville)).size, "ville")}.`,
    data.length ? rapDuo(rapGraphe(T("Nombre d'assemblées à la fin de chaque année"), svg => courbe(svg, data, () => [])), grapheAnnees(T("Assemblées créées"), data)) : null,
    rapTable([T("Assemblée"), T("Ville"), T("Création"), T("Personnes")], l.map(a => [a.nom, a.ville, String(a.annee_creation || "—"), nb.get(a.id) || 0])))];
}
function rapEvolution() {
  const data = parAnnee();
  return [rapPartie(T("Évolution de l'équipe"), T("Départs déduits."), data.length ? [
    rapDuo(rapGraphe(T("Personnes dans l'équipe, par année"), svg => courbe(svg, data, () => [])), grapheAnnees(T("Nouvelles personnes"), data)),
    rapTable([T("Année"), T("Arrivées"), T("Départs"), T("Total")], data.slice().reverse().map(d => [String(d.annee), d.nb, d.partis, d.val]))] : rapRien(T("Pas encore de données datées.")))];
}

/* ---------- Prier ---------- */
function rapImportunite() {
  const fois = p => importunite(p.id), enCours = ETAT.prieres.filter(p => !p.exauce).sort((a, b) => fois(b) - fois(a) || recent("confie_le")(a, b)), exauces = ETAT.prieres.filter(p => p.exauce).sort(recent("exauce_le"));
  const max = Math.max(1, ...enCours.map(fois));
  return [
    rapPartie(T("Importunité"), T`${nombre(somme(ETAT.importunites, "nombre"))} fois, ${fmtDuree(somme(ETAT.importunites, "minutes"))} de prière.`,
      rapDuo(grapheMois(T("Nombre de fois"), ETAT.importunites.map(x => ({ date: isoJour(new Date(x.cree_le)), n: x.nombre || 0 }))),
        grapheMois(T("Minutes de prière"), ETAT.importunites.map(x => ({ date: isoJour(new Date(x.cree_le)), n: x.minutes || 0 }))))),
    rapPartie(T("Sujets en cours"), enCours.length ? T("Avec un objectif, la barre montre l'avancement ; sinon, elle compare les sujets entre eux.") : "", enCours.length ? rapBarres(enCours.map(p => {
      const n = fois(p), cible = p.importunite_cible, atteint = cible && n >= cible, min = tempsImportunite(p.id);
      return { nom: p.texte, sous: [T`Confié le ${fmtDate(p.confie_le)}`, min ? fmtDuree(min) : "", cible ? (atteint ? T("objectif atteint") : pourcent(n, cible)) : ""].filter(Boolean).join(" · "),
        val: cible ? T`${nombre(n)} / ${nombre(cible)} fois` : T`${nombre(n)} fois`, parts: [[n, atteint ? "var(--good)" : MARQUE]], sur: cible || max };
    })) : rapRien(T("Aucun sujet en cours."))),
    rapPartie(T("Sujets exaucés"), "", exauces.length ? rapTable([T("Sujet"), T("Exaucé le"), T("Fois"), T("Temps")], exauces.map(p => [p.texte, fmtDate(p.exauce_le), fois(p), tempsImportunite(p.id) ? fmtDuree(tempsImportunite(p.id)) : "—"])) : rapRien(T("Aucun sujet exaucé pour l'instant.")))];
}
function rapHeures() {
  const data = heuresParAnnee();
  return [rapPartie(T("Heures de prière"), T("Durée × participants, plus le temps d'importunité."), data.length ? [
    rapDuo(grapheAnnees(T("Heures priées"), data), grapheMois(T("Heures priées"), tousLesTemps().map(x => ({ date: x.date, n: x.h })))),
    rapTable([T("Année"), T("Heures priées"), T("Temps de prière")], data.slice().reverse().map(d => [String(d.annee), `${fmtH(d.nb)} h`, d.temps]))] : rapRien(T("Aucun temps de prière enregistré.")))];
}
function rapObjectifs() {
  const parObj = new Map();
  ETAT.priere_heures.forEach(x => parObj.set(x.objectif_id || "", (parObj.get(x.objectif_id || "") || 0) + heuresPriees(x)));
  const prie = o => parObj.get(o.id) || 0, l = ETAT.objectifs.slice().sort((a, b) => prie(b) - prie(a) || alpha(a.nom, b.nom)), max = Math.max(1, ...l.map(prie)), sans = parObj.get("") || 0;
  return [rapPartie(T("Objectifs de prière"), sans ? T`Et ${fmtH(sans)} h priées sans objectif.` : "", l.length ? rapBarres(l.map(o => {
    const n = prie(o), cible = Number(o.cible) || 0, atteint = cible && n >= cible;
    return { nom: o.nom, sous: cible ? (atteint ? T("Objectif atteint") : T`${pourcent(n, cible)} · encore ${fmtH(cible - n)} h`) : T("Sans nombre d'heures visé"), val: cible ? `${fmtH(n)} / ${fmtH(cible)} h` : `${fmtH(n)} h`, parts: [[n, atteint ? "var(--good)" : MARQUE]], sur: cible || max };
  })) : rapRien(T("Aucun objectif pour l'instant.")))];
}

/* ---------- Jeûne : seuls les jeûnes effectués sont comptés, comme dans l'onglet ---------- */
function rapJeunes(titre, liste) {
  if (!liste.length) return [rapPartie(titre, "", rapRien(T("Aucun jeûne ici pour l'instant.")))];
  const faits = liste.map(j => { const g = jeuneurs(j.id); return { j, gens: g.length, p: somme(g, "p"), c: somme(g, "c") }; });
  const max = Math.max(1, ...faits.map(x => x.p + x.c)), avecFaits = faits.filter(x => x.p + x.c);
  return [
    rapPartie(titre, T("Avec un objectif, la barre montre l'avancement ; sinon, elle compare les jeûnes entre eux."), rapBarres(faits.map(({ j, gens, p, c }) => {
      const n = p + c, atteint = j.nombre && n >= j.nombre;
      return { nom: j.titre, sous: [typeJeune(j), j.forme, j.note ? T`Objet : ${j.note}` : "", pluriel(gens, "participant"), j.nombre ? (atteint ? T("objectif atteint") : pourcent(n, j.nombre)) : ""].filter(Boolean).join(" · "),
        val: j.nombre ? `${nombre(n)} / ${nombre(j.nombre)}` : nombre(n), parts: [[n, atteint ? "var(--good)" : MARQUE]], sur: j.nombre || max };
    }))),
    rapPartie(T`${titre} : partiels et complets`, T("Jeûnes effectués."), avecFaits.length ? [
      rapLegende([[T("Partiels"), somme(faits, "p"), "var(--j-partiel)"], [T("Complets"), somme(faits, "c"), "var(--j-complet)"]]),
      rapBarres(avecFaits.map(x => ({ nom: x.j.titre, val: nombre(x.p + x.c), parts: [[x.p, "var(--j-partiel)"], [x.c, "var(--j-complet)"]] }))),
      rapTable([T("Jeûne"), T("Participants"), T("Partiels"), T("Complets"), T("Total")], faits.map(x => [x.j.titre, x.gens, x.p, x.c, x.p + x.c]))] : rapRien(T("Aucun jeûne effectué pour l'instant.")))];
}
const rapJeunesEnCours = () => rapJeunes(T("Jeûnes en cours"), jeunesEnCours());
const rapJeunesFinis = () => rapJeunes(T("Jeûnes terminés"), ETAT.temps_jeune.filter(jeuneFini).sort(recent("cree_le")));

/* ---------- Actions évangéliques ---------- */
const rapTableActions = l => rapTable([T("Lieu"), T("Date"), T("Participants"), T("Frères et sœurs"), T("Restaurations"), T("Conversions"), T("Baptêmes")],
  l.map(x => [[endroitAction(x), x.lieu].filter(Boolean).join(" · "), dateObj(x.date_sortie).toLocaleDateString(LOC), ...FRUITS.map(([k]) => entier(x[k]))]));
function rapActions() {
  const l = ETAT.sorties.slice().sort(recent("date_sortie"));
  if (!l.length) return [rapPartie(T("Actions"), "", rapRien(T("Aucune action enregistrée.")))];
  const lieux = [...compter(l, endroitAction)].sort((a, b) => b[1] - a[1] || alpha(a[0], b[0]));
  return [
    rapPartie(T("Où et quand"), lieux.length > 8 ? T`Les 8 lieux les plus fréquents, sur ${lieux.length}.` : "", rapDuo(grapheMois(T("Actions"), l.map(x => ({ date: jour(x.date_sortie), n: 1 }))),
      h("figure", null, h("figcaption", null, T("Actions par lieu")), rapBarres(lieux.slice(0, 8).map(([nom, n]) => ({ nom, val: nombre(n), parts: [[n, MARQUE]] })))))),
    rapPartie(T("Liste des actions"), pluriel(l.length, "action"), rapTableActions(l))];
}
function rapActionsAnnees() {
  const data = actionsParAnnee();
  return [rapPartie(T("Évolution par année"), "", data.length ? [
    rapDuo(...MESURES.map(([nom, k]) => grapheAnnees(nom, data.map(d => ({ annee: d.annee, nb: d[k] }))))),
    rapTable([T("Année"), ...MESURES.map(m => m[0])], data.slice().reverse().map(d => [String(d.annee), ...MESURES.map(([, k]) => d[k])]))] : rapRien(T("Aucune action enregistrée.")))];
}

/* ---------- Retraites et réunions, dans le rapport général ---------- */
const rapDate = iso => dateObj(iso).toLocaleDateString(LOC);
const rapTableRetraites = l => rapTable([T("Retraite"), T("Dates"), T("Participants"), T("Invités"), T("Conversions"), T("Baptêmes")],
  l.map(r => [[r.titre, r.lieu].filter(Boolean).join(" · "), r.date_fin && r.date_fin !== r.date_debut ? T`${rapDate(r.date_debut)} au ${rapDate(r.date_fin)}` : rapDate(r.date_debut), entier(r.participants), entier(r.invites), entier(r.conversions), entier(r.baptemes)]));
function rapRetraites() {
  const l = ETAT.retraites.slice().sort(recent("date_debut"));
  return [rapPartie(T("Retraites"), l.length ? pluriel(l.length, "retraite") : "", l.length ? rapTableRetraites(l) : rapRien(T("Aucune retraite enregistrée.")))];
}
function rapReunions() {
  const l = ETAT.reunions.slice().sort((a, b) => new Date(b.debut_le) - new Date(a.debut_le));
  return [rapPartie(T("Réunions en visio"), l.length ? pluriel(l.length, "réunion") : "", l.length ? rapTable([T("Réunion"), T("Date"), T("Durée")], l.map(r => [r.titre, `${rapDate(r.debut_le)}, ${fmtHeure(r.debut_le)}`, fmtDuree(r.duree)])) : rapRien(T("Aucune réunion enregistrée.")))];
}

/* ---------- Les rapports de chaque page ---------- */
const RAPPORTS = {
  effectifs: { kpi: "#kpiEffectifs", plein: () => chiffres().total || ETAT.assemblees.length, parties: [[T("Villes et statuts"), T("Carte, villes, pays et statuts"), rapVilles], [T("Assemblées"), T("Liste, créations et évolution"), rapAssemblees], [T("Évolution"), T("Arrivées, départs et total par année"), rapEvolution]] },
  prier: { kpi: "#kpiPrier", plein: () => ETAT.prieres.length || ETAT.priere_heures.length || ETAT.objectifs.length, parties: [[T("Importunité"), T("Sujets en cours et sujets exaucés"), rapImportunite], [T("Heures"), T("Heures priées par année et par mois"), rapHeures], [T("Objectifs"), T("Avancement de chaque objectif"), rapObjectifs]] },
  jeune: { kpi: "#kpiJeune", plein: () => ETAT.temps_jeune.length, parties: [[T("Jeûnes en cours"), T("Objectifs, partiels et complets"), rapJeunesEnCours], [T("Jeûnes terminés"), T("Résultats, partiels et complets"), rapJeunesFinis]] },
  evangelisation: { kpi: "#kpiSorties", plein: () => ETAT.sorties.length, parties: [[T("Actions"), T("Lieux, mois et liste des actions"), rapActions], [T("Évolution"), T("Participants, conversions, baptêmes… par année"), rapActionsAnnees]] },
  retraites: { kpi: "#kpiRetraites", plein: () => ETAT.retraites.length || ETAT.reunions.length, parties: [[T("Retraites"), "", rapRetraites], [T("Réunions"), "", rapReunions]] }
};
const rapKpis = cartes => h("dl", { class: "rap-kpis" }, cartes.map(([nom, ...reste]) => h("div", null, h("dt", null, nom), reste.map(x => h("dd", null, x)))));
const rapKpisDe = page => rapKpis($$(".kpi", $(RAPPORTS[page].kpi)).map(k => [...k.children].map(x => x.textContent)));
const rapParties = parties => parties.flatMap(p => p[2]());
function imprimerRapport(titre, sous, ...contenu) {
  if (!suisAdmin()) return;
  fermerTout();
  imprimer([h("article", { class: "imp-rapport" },
    h("header", null, h("div", null, h("small", null, "TEAMS MBOCK"), h("h1", null, titre), h("p", null, sous)), h("p", null, T`Édité le ${fmtDate(aujourdhui())}`)), contenu)],
    ["TEAMS MBOCK", titre, sous === "Rapport complet" || sous === RAP_TOUT ? "" : sous, aujourdhui()].filter(Boolean).join(" - "));
}
const rapportPage = (page, partie) => imprimerRapport(VUES[page], partie ? partie[0] : T("Rapport complet"), rapKpisDe(page), rapParties(partie ? [partie] : RAPPORTS[page].parties));

/* ---------- Rapport général : une page de synthèse, puis un chapitre par page du site ---------- */
const RAP_TOUT = T("Toute l'équipe, depuis le début");
function rapportGeneral() {
  const ch = chiffres(), temps = tousLesTemps(), jeunes = jeunesEffectues(), evo = parAnnee(), nbJeunes = jeunes.p + jeunes.c;
  const faits = ETAT.jeune_inscrits.filter(x => x.etat === "Effectué").map(x => ({ date: isoJour(new Date(x.cree_le)), n: (x.partiels || 0) + (x.complets || 0) }));
  imprimerRapport(T("Rapport général"), RAP_TOUT,
    rapKpis([[T("Membres"), nombre(ch.total), T`dans ${pluriel(ch.villes.size, "ville")}`], [T("Assemblées"), nombre(ETAT.assemblees.length), T("assemblées de maison")], [T("Actions"), nombre(ETAT.sorties.length), pluriel(somme(ETAT.sorties, "conversions"), "conversion")],
      [T("Prière"), `${fmtTotalH(totalHeures(temps))} h`, T`${nombre(somme(ETAT.importunites, "nombre"))} fois en importunité`], [T("Jeûnes"), nombre(nbJeunes), detailJeunes(jeunes.p, jeunes.c) || T("aucun pour l'instant")]]),
    rapPartie(T("En un coup d'œil"), "", rapDuo(rapGraphe(T("Personnes dans l'équipe, par année"), svg => courbe(svg, evo, () => [])), grapheMois(T("Actions évangéliques"), ETAT.sorties.map(x => ({ date: jour(x.date_sortie), n: 1 }))),
      grapheMois(T("Heures priées"), temps.map(x => ({ date: x.date, n: x.h }))), grapheMois(T("Jeûnes effectués"), faits))),
    rapPartie(T("Les fruits"), T("Actions évangéliques et retraites."), rapTable(["", T("Actions évangéliques"), T("Retraites"), T("Total")], [[T("Participants"), "participants"], [T("Conversions"), "conversions"], [T("Baptêmes"), "baptemes"]].map(([nom, k]) => {
      const a = somme(ETAT.sorties, k), r = somme(ETAT.retraites, k);
      return [nom, a, r, a + r];
    }))),
    Object.keys(RAPPORTS).filter(p => RAPPORTS[p].plein()).map(p => h("section", { class: "rap-chapitre" }, h("h1", null, p === "retraites" ? T("Retraites et réunions") : VUES[p]), rapKpisDe(p), rapParties(RAPPORTS[p].parties))));
}

/* ---------- Choix du rapport, réservé aux administrateurs ---------- */
let rapChoisis = [];
$$("[data-pdf]").forEach(b => b.addEventListener("click", () => {
  const page = b.dataset.pdf, general = page === "general", pages = Object.keys(RAPPORTS).filter(p => RAPPORTS[p].plein());
  if (!suisAdmin()) return;
  if (general ? !pages.length : !pages.includes(page)) return informer(T("Rien à exporter"), general ? T("Le site est vide pour l'instant.") : T("Cette page est vide pour l'instant."));
  rapChoisis = general ? [[T("Rapport général"), T("Tout le site dans un seul fichier"), rapportGeneral], ...pages.filter(p => p !== "retraites").map(p => [VUES[p], T("Cette page seulement"), () => rapportPage(p)])]
    : [[T("Rapport complet"), T("Toutes les parties dans un seul fichier"), () => rapportPage(page)], ...RAPPORTS[page].parties.map(x => [x[0], x[1], () => rapportPage(page, x)])];
  $("#mRapPdfT").textContent = general ? T("Exporter en PDF") : T`Exporter « ${VUES[page]} » en PDF`;
  $("#rapChoix").replaceChildren(...rapChoisis.map(([nom, detail], i) => h("button", { type: "button", "data-partie": i }, h("b", null, nom), h("span", null, detail))));
  ouvrirModal("mRapPdf", "#rapChoix button");
}));
$("#rapChoix").addEventListener("click", e => { const b = e.target.closest("[data-partie]"); if (b) rapChoisis[b.dataset.partie][2](); });
