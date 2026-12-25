"use strict";
/* =======================================================================
   TEAMS MBOCK — les sept pages et la fiche d'une personne
   ======================================================================= */

/* ======================= Indicateurs ======================= */
function kpis(hote, cartes) {
  $(hote).replaceChildren(...cartes.map(([label, valeur, sous]) =>
    h("div", { class: "kpi" }, h("dt", null, label), h("dd", { class: "k-value" }, typeof valeur === "number" ? nombre(valeur) : valeur), h("dd", { class: "k-sub" }, sous))));
}
const vide = (texte, ...actions) => h("div", { class: "empty" }, h("p", null, texte), actions);
const btnAjouter = (texte, action) => h("button", { class: "btn", type: "button", "data-action": action }, texte);
const btnIcone = (nom, label, action, classe = "") => h("button", { class: "btn icon ghost " + classe, type: "button", "aria-label": label, title: label, onclick: action }, ico(nom));

/* ======================= Accueil ======================= */
/* Silhouette de la France et, une fois connecté, les villes de l'équipe. */
function dessinerFrance(svg, vs = []) {
  const p = MONDE.pays.find(x => x[0] === "France");
  if (!p) return;
  const [o, su, e, n] = p[1], kx = Math.cos((su + n) / 2 * Math.PI / 180), ech = 300 / (n - su), W = (e - o) * kx * ech + 24;
  const max = Math.max(1, ...vs.map(v => v.fiches));
  svg.setAttribute("viewBox", `0 0 ${W.toFixed(0)} 324`);
  svg.replaceChildren(
    s("path", { d: p[2], class: "silhouette", transform: `translate(${12 - o * kx * ech} ${12 + n * ech}) scale(${kx * ech} ${ech})` }),
    ...vs.filter(v => typeof v.lat === "number" && typeof v.lon === "number").map(v =>
      s("circle", { class: "point", cx: ((v.lon - o) * kx * ech + 12).toFixed(1), cy: ((n - v.lat) * ech + 12).toFixed(1), r: (3 + Math.sqrt(v.fiches / max) * 9).toFixed(1) })));
}
dessinerFrance($("#lockCarte"));
/* Au-delà de 100 heures, les centièmes n'apportent rien. */
const fmtTotalH = n => n >= 100 ? nombre(Math.round(n)) : fmtH(n);
/* Répartition d'un total : une barre, dont les couleurs sont reprises devant chaque ligne. */
function barreParts(parts, legende) {
  const vus = parts.filter(([, n]) => n);
  return h("div", { class: "bilan-vue" }, h("div", { class: "parts", role: "img", "aria-label": vus.map(([nom, n]) => `${nom}${DEUXPTS}${nombre(n)}`).join(", ") || T("Aucune donnée") },
    vus.map(([nom, n, c]) => h("i", { style: `flex:${n};background:${c}`, title: `${nom}${DEUXPTS}${nombre(n)}` }))), h("small", null, legende));
}
/* Un bâton par mois : les douze derniers, ou ceux de l'année `an`. */
function barresMois(lignes, ecrire, an = 0) {
  const d = new Date(), mois = Array.from({ length: 12 }, (_, i) => isoJour(an ? new Date(an, i, 1) : new Date(d.getFullYear(), d.getMonth() - 11 + i, 1)).slice(0, 7));
  const vals = mois.map(m => lignes.filter(x => x.date.slice(0, 7) === m).reduce((t, x) => t + x.n, 0)), max = Math.max(...vals, 0);
  const texte = i => `${dateObj(mois[i] + "-01").toLocaleDateString(LOC, { month: "long", year: "numeric" })}${DEUXPTS}${ecrire(vals[i])}`;
  return h("div", { class: "bilan-vue" }, h("div", { class: "batons", role: "img", "aria-label": vals.map((v, i) => v ? texte(i) : "").filter(Boolean).join(", ") || (an ? T("Aucune donnée") : T("Rien sur les 12 derniers mois")) },
    vals.map((v, i) => h("i", { class: v ? null : "zero", style: `height:${v ? Math.max(12, v / max * 100) : 6}%`, title: texte(i) }))), h("small", null, an ? T("de janvier à décembre") : T("12 derniers mois")));
}
function blocBilan(page, titre, total, sous, vue, lignes) {
  return h("section", { class: "bilan-bloc" },
    h("h3", null, h("button", { type: "button", "data-goto": page, title: T`Ouvrir ${VUES[page]}` }, ico(page), h("span", null, titre), ico("chevron"))),
    h("p", { class: "bilan-total" }, typeof total === "number" ? nombre(total) : total), h("p", { class: "bilan-sous" }, sous), vue,
    h("dl", null, lignes.map(([nom, v, couleur]) => h("div", { class: /^0\D*$/.test(String(v)) || v === "—" ? "nul" : null }, h("dt", null, couleur ? h("i", { class: "puce", style: `background:${couleur}` }) : null, nom), h("dd", null, typeof v === "number" ? nombre(v) : v)))));
}
/* Sur téléphone, seuls les quatre totaux s'affichent d'abord. */
$("#bilanPlus").addEventListener("click", e => {
  const ouvert = $("#bilan").classList.toggle("ouvert");
  e.currentTarget.setAttribute("aria-expanded", ouvert);
  e.currentTarget.textContent = ouvert ? T("Réduire") : T("Voir tous les chiffres");
});
function afficherAccueil() {
  const { sorties, prieres, retraites } = ETAT, ch = chiffres(), st = ch.statuts, auj = aujourdhui();
  const enCours = prieres.filter(p => !p.exauce);
  $("#heroDate").textContent = new Date().toLocaleDateString(LOC, { weekday: "long", day: "numeric", month: "long" });
  $("#heroBonjour").textContent = T`Bonjour ${(moi.nom || "").split(" ")[0]}`.trim();
  dessinerFrance($("#heroCarte"), villes().filter(v => v.pays === "France" && v.fiches));

  /* Bilan global : mêmes calculs que dans chaque onglet, tous temps confondus. */
  const temps = tousLesTemps(), an = auj.slice(0, 4), jeunes = jeunesEffectues(), nbVilles = ch.villes.size, nbPays = new Set([...ch.villes.keys()].map(paysDe)).size;
  const heuresDe = debut => `${fmtTotalH(totalHeures(temps.filter(x => x.date.startsWith(debut))))} h`, jeuneActuel = jeunesEnCours()[0];
  const statuts = STATUTS.map(x => [{ "Jeune converti": T("Jeunes convertis"), "Rétrograde": T("Rétrogrades"), "Membre": T("Membres") }[x.nom] || T("Dirigeants d'assemblée"), st.get(x.nom) || 0, x.couleur]);
  const typesJeune = [[T("Partiels"), jeunes.p, "var(--j-partiel)"], [T("Complets"), jeunes.c, "var(--j-complet)"]];
  $("#bilan").replaceChildren(
    blocBilan("effectifs", T("Membres"), ch.total, nbVilles ? T`dans ${pluriel(nbVilles, "ville")}, ${pluriel(nbPays, "pays", "pays")}` : T("aucune fiche"), barreParts(statuts, T("répartition par statut")), [
      ...statuts, [T("Assemblées de maison"), ETAT.assemblees.length]]),
    blocBilan("evangelisation", [T("Actions"), h("span", { class: "nav-long" }, T(" évangéliques"))], sorties.length, T`dont ${nombre(sorties.filter(x => jour(x.date_sortie).startsWith(an)).length)} en ${an}`, barresMois(sorties.map(x => ({ date: jour(x.date_sortie), n: 1 })), v => pluriel(v, "action")), [
      [T("Participants"), somme(sorties, "participants")], [T("Frères et sœurs"), somme(sorties, "equipe")], [T("Conversions"), somme(sorties, "conversions")], [T("Restaurations"), somme(sorties, "restaurations")], [T("Baptêmes"), somme(sorties, "baptemes")]]),
    blocBilan("prier", T("Prière"), `${fmtTotalH(totalHeures(temps))} h`, T`dont ${heuresDe(an)} en ${an}`, barresMois(temps.map(x => ({ date: x.date, n: x.h })), v => `${fmtH(v)} h`), [
      [T("Ce mois-ci"), heuresDe(moisCourant())], [T("Importunité"), T`${nombre(somme(ETAT.importunites, "nombre"))} fois`], [T("Temps d'importunité"), fmtDuree(somme(ETAT.importunites, "minutes"))], [T("Sujets en cours"), enCours.length], [T("Sujets exaucés"), prieres.length - enCours.length]]),
    blocBilan("jeune", T("Jeûnes effectués"), jeunes.p + jeunes.c, jeunes.personnes ? T`par ${pluriel(jeunes.personnes, "personne")}` : T("aucun pour l'instant"), barreParts(typesJeune, T("partiels et complets")), [
      ...typesJeune, [T("Jeûnes en cours"), jeunesEnCours().length], [T("Jeûnes terminés"), ETAT.temps_jeune.filter(jeuneFini).length], [T("Objectif en cours"), jeuneActuel?.nombre ? `${nombre(faitsJeune(jeuneActuel.id))} / ${nombre(jeuneActuel.nombre)}` : "—"]]));

  const remplir = (id, lignes, texte) => $(id).replaceChildren(...(lignes.length ? lignes : [h("p", { class: "muted-line" }, texte)]));
  const evenement = (iso, titre, detail, avenir) => h("div", { class: "evt" + (avenir ? " avenir" : "") }, boiteDate(iso), h("div", { class: "body" }, h("b", null, titre), h("div", { class: "pl-who" }, detail)));
  const prochaines = [
    ...retraites.filter(r => jour(r.date_fin || r.date_debut) >= auj).map(r => [r.date_debut, r.titre, [T("Retraite"), r.lieu].filter(Boolean).join(" · ")]),
    ...ETAT.reunions.filter(r => etatReunion(r) !== "passee").map(r => [r.debut_le, r.titre, [T("Réunion visio · "), etatReunion(r) === "encours" ? T("en cours") : fmtHeure(r.debut_le), visioOuverte(r) && [" · ", boutonVisio(r, "lien")]]])
  ].sort((a, b) => dateObj(a[0]) - dateObj(b[0])).slice(0, 3);
  /* Calendrier de Fabrice : ce qui est en cours, puis la suite. */
  remplir("#accFabrice", periodes(ETAT.calendrier).filter(p => p.fin >= auj).slice(0, 4).map(p => evenement(p.debut, p.texte,
    [h("i", { class: `puce t-${p.type[0]}` }), p.debut <= auj ? T`En ce moment${p.fin > auj ? T`, jusqu'au ${fmtCourt(p.fin)}` : ""}` : libelleJours(p), nbJours(p) > 1 ? T` · ${nbJours(p)} jours` : ""], true)),
    ETAT.calendrier.length ? T("Rien de prévu pour l'instant.") : T("Le calendrier est vide pour l'instant."));
  remplir("#accAgenda", [
    ...prochaines.map(p => evenement(...p, true)),
    ...sorties.slice().sort(recent("date_sortie")).slice(0, 4 - prochaines.length).map(x => evenement(x.date_sortie, x.en_ligne ? T("Action en ligne") : T`Action à ${x.ville}`, resumeAction(x)))
  ], T("Rien de prévu, et aucune action enregistrée."));

  /* Photos choisies dans config.js, sinon les plus récentes des retraites. */
  const photos = (CONFIG.photos.length ? CONFIG.photos : ETAT.retraites.slice().sort(recent("date_debut"))
    .flatMap(r => (Array.isArray(r.images) ? r.images : []).map(src => ({ src, cap: r.titre })))).filter(p => photoSure(p.src)).slice(0, 8);
  $("#galerieBloc").hidden = !photos.length;
  const sig = JSON.stringify(photos), g = $("#gallery");
  if (g._sig === sig) return;
  g._sig = sig;
  g.replaceChildren(...photos.map(p => h("a", { class: "shot", href: p.src, target: "_blank", rel: "noopener" },
    h("img", { src: p.src, alt: p.cap || T("Photo de l'équipe"), loading: "lazy" }), p.cap ? h("span", { class: "cap", "aria-hidden": "true" }, p.cap) : null)));
}

/* ======================= Effectifs ======================= */
let cartePays = "France";
const villesOuvertes = new Map();      // ville → ouverte ou non, choisi par l'utilisateur

function afficherEffectifs() {
  const vs = villes(), ch = chiffres(), partis = ch.partis, parPays = new Map();
  ch.villes.forEach((n, v) => parPays.set(paysDe(v), (parPays.get(paysDe(v)) || 0) + n));
  const mesVilles = compter(actifs(), "ville"), mesPays = compter(actifs(), m => paysDe(m.ville));       // fiches que je peux ouvrir
  const paysAsm = ETAT.assemblees.map(a => paysDe(a.ville)), pays = [...parPays.keys()].sort((a, b) => parPays.get(b) - parPays.get(a) || alpha(a, b));
  const total = ch.total, fr = parPays.get("France") || 0, st = ch.statuts;
  const anciennes = new Set([...ETAT.passages, ...ETAT.membres.filter(estParti)].map(x => x.ville));       // villes à retrouver même vides

  kpis("#kpiEffectifs", [
    [T("Personnes suivies"), total, pluriel(vs.filter(v => v.fiches).length, "ville active", "villes actives")],
    [T("En France"), fr, total ? T`${Math.round(fr / total * 100)} % du total` : "—"],
    [T("Autres pays"), total - fr, pluriel(pays.filter(p => p !== "France").length, "pays", "pays")],
    [T("Jeunes convertis"), st.get("Jeune converti") || 0, [pluriel(st.get("Rétrograde") || 0, "rétrograde"), partis ? pluriel(partis, "a quitté l'équipe", "ont quitté l'équipe") : ""].filter(Boolean).join(" · ")]
  ]);

  options($("#cartePays"), [[T("Monde entier"), ""], ...[...new Set(["France", ...pays, ...paysAsm, cartePays])].filter(Boolean).map(p => [nomPays(p), p])], cartePays);
  options($("#fPays"), [[T("Tous les pays"), ""], ...pays.filter(p => mesPays.has(p)).map(p => [`${nomPays(p)} (${mesPays.get(p)})`, p])], filtres.pays);
  options($("#fVille"), [[T("Toutes les villes"), ""], ...vs.filter(v => (mesVilles.has(v.nom) || anciennes.has(v.nom) || v.nom === filtres.ville) && (!filtres.pays || v.pays === filtres.pays)).map(v => [`${v.nom} (${mesVilles.get(v.nom) || 0})`, v.nom])], filtres.ville);
  options($("#fStatut"), [[T("Tous les statuts"), ""], ...STATUTS.map(x => [T(x.nom), x.nom]), [T(PARTI), PARTI]], filtres.statut);
  if ($("#fQ").value !== filtres.q) $("#fQ").value = filtres.q;

  $("#ongletFiches").textContent = suisAdmin() ? T("Fiches") : T("Mes fiches");
  $("#listeNote").hidden = suisAdmin();
  afficherCarte(vs);
  afficherBarres(vs);
  afficherAssemblees();
  afficherEvolution();
  afficherParAnnee();
  afficherListe(vs);
}

/* Onglets : carte, fiches, assemblées, évolution. La même carte montre les personnes ou les assemblées. */
let carteMode = "carte";
function ouvrirOnglet(nom) {
  $$("[data-volet]").forEach(n => { n.hidden = !n.dataset.volet.split(" ").includes(nom); });
  if ((nom === "carte" || nom === "assemblees") && nom !== carteMode) {
    carteMode = nom;
    $("#carteTitre").textContent = nom === "carte" ? T("Carte") : T("Carte des assemblées");
    deplacer(0, 0, 1);
  }
  $$("#ongletsEffectifs button").forEach(b => b.setAttribute("aria-pressed", b.dataset.onglet === nom));
}
$("#ongletsEffectifs").addEventListener("click", e => { const b = e.target.closest("button"); if (b) ouvrirOnglet(b.dataset.onglet); });

/* Ouvre la liste des fiches avec ces filtres, d'où que l'on vienne. */
function voirFiches(choix) {
  cacherTip();
  Object.assign(filtres, { q: "", statut: "", pays: "", ville: "" }, choix);
  villesOuvertes.clear();
  afficherEffectifs();
  ouvrirOnglet("fiches");
  if (vue !== "effectifs") allerVers("effectifs");
  $("#ongletsEffectifs").scrollIntoView({ block: "start" });
}
const voirVille = ville => voirFiches({ ville });

/* ---------- Assemblées de maison ---------- */
let assembleesDe = "";                 // ville choisie sur la carte
function voirAssemblees(ville) { assembleesDe = ville; cacherTip(); afficherAssemblees(); }
function afficherAssemblees() {
  evolutionAssemblees();
  const liste = ETAT.assemblees.slice().sort((a, b) => alpha(a.ville, b.ville) || alpha(a.nom, b.nom)), sans = chiffres().sans;
  if (!liste.some(a => a.ville === assembleesDe)) assembleesDe = "";
  $("#asmResume").textContent = liste.length ? T`${pluriel(liste.length, "assemblée")} dans ${pluriel(new Set(liste.map(a => a.ville)).size, "ville")}. ${sans ? T`${pluriel(sans, "personne")} sans assemblée indiquée.` : ""}` : "";
  $("#asmFiltre").hidden = !assembleesDe;
  $("#asmFiltre").replaceChildren(h("b", null, assembleesDe), " · ", h("button", { class: "lien", type: "button", onclick: () => voirAssemblees("") }, T("Voir toutes les villes")));
  $("#asmListe").replaceChildren(...(liste.length ? liste.filter(a => !assembleesDe || a.ville === assembleesDe).map(carteAssemblee)
    : [vide(T("Aucune assemblée de maison pour l'instant."), btnAjouter(T("Créer une assemblée"), "add-assemblee"))]));
}
/* Assemblées par année de création, jusqu'à l'année en cours. */
function assembleesParAnnee() {
  const datees = ETAT.assemblees.filter(a => a.annee_creation), compte = compter(datees, "annee_creation"), data = [];
  if (datees.length) {
    const max = Math.max(new Date().getFullYear(), ...compte.keys()), debut = Math.max(Math.min(...compte.keys()), max - 60);
    let val = datees.filter(a => a.annee_creation < debut).length;
    for (let y = debut; y <= max; y++) data.push({ annee: y, nb: compte.get(y) || 0, val: (val += compte.get(y) || 0) });
  }
  return data;
}
function evolutionAssemblees() {
  const data = assembleesParAnnee(), sans = ETAT.assemblees.filter(a => !a.annee_creation).length;
  courbe($("#asmEvoSvg"), data, d => [[T("Total"), nombre(d.val)], [T("Créées"), nombre(d.nb)]]);
  histogramme($("#asmAnSvg"), data, T("Assemblées créées"));
  $("#asmEvoTable").replaceChildren(tableau([T("Année"), T("Créées"), T("Total")], data.map(d => [d.annee, d.nb, d.val])));
  $("#asmSansDate").textContent = sans ? pluriel(sans, "assemblée sans date de création, non comptée ici.", "assemblées sans date de création, non comptées ici.") : "";
}
/* Dirigeants : ceux dont la fiche le dit, puis les noms écrits sur l'assemblée, sans répéter. */
const chefsFiches = a => !suisAdmin() && equipe ? equipe.dirigeants[a.id] || [] : membresAssemblee(a.id).filter(m => m.statut === "Dirigeant d'assemblée").map(nomComplet);
function dirigeants(a) {
  const noms = chefsFiches(a);
  (a.dirigeant || "").split(",").map(x => x.trim()).filter(Boolean).forEach(x => { if (!noms.some(n => norm(n) === norm(x))) noms.push(x); });
  return noms;
}
const detailsOuverts = new Set();
function carteAssemblee(a) {
  const gens = suisAdmin() ? membresAssemblee(a.id) : [], nb = chiffres().assemblees.get(a.id) || 0, chefs = dirigeants(a), mienne = maFiche()?.assemblee_id === a.id;
  const choisir = bouton(mienne ? T("La quitter") : T("C'est la mienne"), "sm", () => {
    const f = maFiche();
    if (!f) return informer(T("Complétez d'abord vos informations"), T("Cliquez sur votre nom, puis sur « Compléter mes informations » : vous pourrez y choisir votre assemblée."));
    ecrire(choisir, () => sb.from("membres").update({ assemblee_id: mienne ? null : a.id }).eq("id", f.id), ["membres"]);
  });
  const plus = h("details", { class: "chiffres", open: detailsOuverts.has(a.id), ontoggle: e => detailsOuverts[e.target.open ? "add" : "delete"](a.id) }, h("summary", null, pluriel(gens.length, "personne")),
    gens.map(m => h("button", { class: "member", type: "button", onclick: () => ouvrirFiche(m.id) }, avatar(nomComplet(m), m.compte_id), h("span", { class: "main" }, nomComplet(m)), h("span", { class: "right" }, badgeDe(m)))));
  return h("article", { class: "asm" }, h("div", { class: "asm-tete" },
    h("div", { class: "grow" }, h("h3", null, a.nom, mienne ? [" ", h("span", { class: "pill" }, T("La mienne"))] : null),
      h("div", { class: "sub" }, [a.ville, paysDe(a.ville) !== "France" ? nomPays(paysDe(a.ville)) : "", a.quartier].filter(Boolean).join(" · ")),
      a.annee_creation ? h("div", { class: "sub" }, a.date_creation ? T`Créée le ${fmtDate(a.date_creation)}` : T`Créée en ${a.annee_creation}`) : null,
      h("div", { class: "sub" }, chefs.length ? `${chefs.length > 1 ? T("Dirigeants") : T("Dirigeant")}${DEUXPTS}${chefs.join(", ")}` : T("Dirigeant non indiqué"))),
    h("div", { class: "act" }, choisir, peutCorriger(a.ajoute_par_id) ? [btnIcone("modifier", T("Modifier cette assemblée"), () => ouvrirAssemblee(a)), btnIcone("supprimer", T("Supprimer cette assemblée"), async () => {
      if (await confirmer(T`Supprimer « ${a.nom} » ?`, nb ? T`Les fiches des ${pluriel(nb, "personne")} restent, sans assemblée.` : T("Cette action est définitive."))) ecrire(null, () => sb.from("assemblees").delete().eq("id", a.id), ["assemblees", "membres"]);
    })] : null)), gens.length ? plus : h("div", { class: "sub" }, nb ? pluriel(nb, "personne") : T("Personne ne l'a encore choisie.")));
}
/* Liste des assemblées dans un formulaire : celles de la ville écrite d'abord. */
function remplirAssemblees(f, valeur = f.assemblee.value) {
  const ici = cleVille(f.ville.value), ordre = a => cleVille(a.ville) === ici ? 0 : 1;
  options(f.assemblee, [[T("Aucune, ou je ne sais pas"), ""], ...ETAT.assemblees.slice().sort((a, b) => ordre(a) - ordre(b) || alpha(a.ville, b.ville) || alpha(a.nom, b.nom)).map(a => [nomAssemblee(a), a.id]), [T("Créer une nouvelle assemblée…"), "__new"]], assemblee(valeur) ? valeur : "");
  f._assemblee = f.assemblee.value;
}
["membreForm", "infosForm"].forEach(id => {
  const f = $("#" + id);
  f.ville.addEventListener("choisie", () => remplirAssemblees(f));
  f.assemblee.addEventListener("change", () => {
    if (f.assemblee.value === "__new") ouvrirAssemblee(null, { modal: f.closest(".modal").id, form: f });
    else f._assemblee = f.assemblee.value;
  });
});
/* Créée depuis une fiche, l'assemblée y revient choisie, sans perdre la saisie. */
let assembleeEditee = null, retourAssemblee = null;
function ouvrirAssemblee(a, retour = null) {
  const f = $("#assembleeForm");
  f.reset();
  assembleeEditee = a?.id || null;
  retourAssemblee = retour;
  $("#mAssembleeT").textContent = a ? T("Modifier l'assemblée") : T("Nouvelle assemblée de maison");
  remplirVilles(f, a ? a.ville : retour ? retour.form.ville.value : "");
  if (a) { f.nom.value = a.nom; f.quartier.value = a.quartier; f.dirigeant.value = a.dirigeant || ""; f.date_creation.value = jour(a.date_creation); f.annee_creation.value = a.annee_creation || ""; }
  $(".err", f).textContent = "";
  const deja = a ? chefsFiches(a) : [];
  $("#dlDirigeants").replaceChildren(...[...new Set(actifs().map(nomComplet))].sort(alpha).map(n => h("option", { value: n })));
  $("#consigneDirigeant").textContent = deja.length ? T`Déjà indiqué par sa fiche : ${deja.join(", ")}.` : T("Même s'il n'a pas de fiche sur le site. S'ils sont plusieurs, séparez les noms par une virgule.");
  ouvrirModal("mAssemblee", "#assembleeForm [name=nom]");
}
function revenirAssemblee(id) {
  const r = retourAssemblee;
  retourAssemblee = null;
  $("#assembleeForm").reset();
  if (!r) return fermerTout();
  remplirAssemblees(r.form, id || r.form._assemblee);
  r.form.dataset.modifie = "1";
  ouvrirModal(r.modal, `#${r.form.id} [name=assemblee]`);
}
$("#assembleeAnnuler").addEventListener("click", () => revenirAssemblee());
$("#assembleeForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), btn = e.submitter, id = assembleeEditee, nom = f.nom.value.trim().replace(/\s+/g, " ");
  err.textContent = "";
  if (!nom) { err.textContent = T("Indiquez le nom de l'assemblée."); return; }
  btn.disabled = true;
  const choix = await villeChoisie(f).catch(x => ({ erreur: traduire(x) }));
  btn.disabled = false;
  if (choix.erreur) { err.textContent = choix.erreur; return; }
  if (ETAT.assemblees.some(a => a.id !== id && a.ville === choix.ville && norm(a.nom) === norm(nom))) { err.textContent = T`« ${nom} » existe déjà à ${choix.ville} : choisissez-la dans la liste.`; return; }
  const ligne = { nom, ville: choix.ville, quartier: f.quartier.value.trim(), dirigeant: f.dirigeant.value.trim().replace(/\s+/g, " "), date_creation: f.date_creation.value || null, annee_creation: entier(f.annee_creation.value) || null };
  const res = await ecrire(btn, () => id ? sb.from("assemblees").update(ligne).eq("id", id).select().single()
    : sb.from("assemblees").insert({ ...ligne, ajoute_par: moi.nom, ajoute_par_id: moi.id }).select().single(), ["villes", "assemblees"], err);
  if (!res) return;
  revenirAssemblee(res.data.id);
  toast(id ? T("Assemblée mise à jour.") : T("Assemblée enregistrée."));
});

/* ---------- Effectif par ville ---------- */
function afficherBarres(vs) {
  const liste = vs.filter(v => (v.fiches || v.effectif) && (!cartePays || v.pays === cartePays));
  const max = Math.max(1, ...liste.map(v => Math.max(v.fiches, v.effectif || 0)));
  $("#barresVilles").replaceChildren(...(liste.length ? liste.map(v => {
    const rec = v.effectif > v.fiches ? v.effectif : 0;
    return h("li", null, h("button", { type: "button", onclick: () => voirVille(v.nom), "aria-label": `${v.nom}${DEUXPTS}${pluriel(v.fiches, "fiche")}${rec ? T` sur ${rec} personnes recensées` : ""}` },
      h("span", { class: "b-nom" }, v.nom),
      h("span", { class: "b-piste" }, rec ? h("i", { class: "rec", style: `width:${rec / max * 100}%` }) : null, h("i", { style: `width:${v.fiches / max * 100}%` })),
      h("span", { class: "b-val" }, v.fiches, rec ? h("small", null, ` / ${rec}`) : null)));
  }) : [h("li", { class: "muted-line" }, T("Aucune fiche dans ce pays pour l'instant."))]));
}

/* ---------- Carte ---------- */
/* Zoom : k = agrandissement, (x, y) = décalage du fond, en unités du viewBox.
   Les bulles gardent leur taille : en zoomant, les villes proches se séparent. */
const zoom = { k: 1, x: 0, y: 0, max: 12, W: 460, H: 460, zone: null };

/* Projection simple (équirectangulaire), cadrée sur le pays choisi ou le monde. */
function afficherCarte(vs) {
  const asm = carteMode === "assemblees";
  if (asm) { const nb = compter(ETAT.assemblees, "ville"); vs = vs.map(v => ({ ...v, fiches: nb.get(v.nom) || 0, effectif: 0 })).sort((a, b) => b.fiches - a.fiches); }
  const svg = $("#mapSvg"), cible = MONDE.pays.find(p => p[0] === cartePays);
  let [o, su, e, n] = cible ? cible[1] : [-170, -56, 180, 78];
  const manque = Math.max(0, 1.2 - Math.max(e - o, n - su)) / 2;          // très petits pays (Monaco…)
  o -= manque; e += manque; su -= manque; n += manque;
  const kx = cible ? Math.cos((su + n) / 2 * Math.PI / 180) : .85, W = cible ? 460 : 640, PAD = cible ? 22 : 4;
  let ech = (W - 2 * PAD) / ((e - o) * kx), H = (n - su) * ech + 2 * PAD;
  if (H > 480) { ech *= (480 - 2 * PAD) / (H - 2 * PAD); H = 480; }
  H = Math.round(Math.max(H, cible ? 240 : 420));
  const ox = (W - (e - o) * kx * ech) / 2, oy = (H - (n - su) * ech) / 2;
  if (zoom.zone !== cartePays) Object.assign(zoom, { k: 1, x: 0, y: 0, zone: cartePays });
  Object.assign(zoom, { W, H, max: cible ? 12 : 40 });
  const px = lon => ((lon - o) * kx * ech + ox) * zoom.k + zoom.x, py = lat => ((n - lat) * ech + oy) * zoom.k + zoom.y;
  const u = Math.min(1.5, Math.max(1, W / (svg.clientWidth || W)));      // textes lisibles sur petit écran

  const actifs = new Set(vs.filter(v => v.fiches).map(v => v.pays));
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  if (svg._cadre !== cartePays + [...actifs]) {           // le fond ne change que rarement
    svg._cadre = cartePays + [...actifs];
    const fond = s("g", { class: "fond" });
    MONDE.pays.forEach(p => fond.append(s("path", { d: p[2], "data-pays": p[0], class: "pays" + ((cible ? p === cible : actifs.has(p[0])) ? " actif" : "") })));
    svg.replaceChildren(fond, s("g", { class: "bulles" }));
  }
  $(".fond", svg).setAttribute("transform", `translate(${px(0)} ${py(0)}) scale(${kx * ech * zoom.k} ${ech * zoom.k})`);
  svg.classList.toggle("zoome", zoom.k > 1);
  $("#zoomMoins").disabled = $("#zoomReset").disabled = zoom.k <= 1;
  $("#zoomPlus").disabled = zoom.k >= zoom.max;
  const bulles = $(".bulles", svg), noms = [];
  bulles.replaceChildren();
  $("#carteMonde").hidden = !cible;
  const ici = vs.filter(v => v.fiches && (!cible || v.pays === cartePays));
  const places = ici.filter(v => typeof v.lat === "number" && typeof v.lon === "number");
  const max = Math.max(1, ...places.map(v => v.fiches));
  const pts = places.map(v => ({ v, x: px(v.lon), y: py(v.lat), r: (cible ? 4 : 3) + Math.sqrt(v.fiches / max) * (cible ? 16 : 9) }));
  pts.forEach(p => bulles.append(avecTip(s("circle", { class: "bubble", cx: p.x.toFixed(1), cy: p.y.toFixed(1), r: p.r.toFixed(1) }), p.v.nom,
    [[asm ? T("Assemblées") : T("Fiches"), nombre(p.v.fiches)], ...(p.v.effectif ? [[T("Recensés"), nombre(p.v.effectif)]] : [])])));
  $$(".bubble", bulles).forEach((c, i) => c.addEventListener("click", () => cible ? (asm ? voirAssemblees : voirVille)(pts[i].v.nom) : voirPays(pts[i].v.pays)));
  /* Étiquettes : les plus grandes villes d'abord, autour de leur bulle, jamais l'une sur l'autre. */
  const touche = b => noms.some(a => b.x < a.x + a.w && b.x + b.w > a.x && b.y < a.y + a.h && b.y + b.h > a.y)
    || pts.some(p => p !== b.p && b.x < p.x + p.r * .8 && b.x + b.w > p.x - p.r * .8 && b.y < p.y + p.r * .8 && b.y + b.h > p.y - p.r * .8);
  pts.forEach(p => {
    if (p.x < 0 || p.x > W || p.y < 0 || p.y > H) return;
    const w = (p.v.nom.length * 5.9 + 2) * u, ht = 12 * u;
    const b = [[p.x + p.r + 3, p.y], [p.x - p.r - 3 - w, p.y], [p.x - w / 2, p.y - p.r - 2 - ht / 2], [p.x - w / 2, p.y + p.r + 2 + ht / 2]]
      .map(([x, y]) => ({ x, y: y - ht / 2, w, h: ht, p })).find(c => c.x > 0 && c.x + w < W && c.y > 0 && c.y + ht < H && !touche(c));
    if (!b) return;
    noms.push(b);
    bulles.append(s("text", { class: "bubble-label", x: b.x + w / 2, y: b.y + 9.5 * u, "font-size": 10.5 * u, "text-anchor": "middle" }, p.v.nom));
  });
  const hors = ici.filter(v => !places.includes(v));
  const nb = somme(ici, "fiches"), lieu = cible ? nomPays(cartePays) : T("Monde entier");
  $("#carteResume").textContent = nb ? `${lieu}${DEUXPTS}${pluriel(nb, asm ? "assemblée" : "fiche")}, ${pluriel(ici.length, "ville")}.` : asm ? T`${lieu} : aucune assemblée pour l'instant.` : T`${lieu} : aucune fiche pour l'instant.`;
  $("#carteConseil").textContent = !cible ? T("Cliquez sur un pays pour l'agrandir.") : places.length ? asm ? T("Cliquez sur une ville pour voir ses assemblées.") : T("Cliquez sur une ville pour voir ses fiches.") : "";
  $("#carteNote").textContent = hors.length ? T`Position inconnue, non placées sur la carte : ${hors.map(v => `${v.nom} (${v.fiches})`).join(", ")}.` : "";
}
/* Cadre la carte sur un pays (« » = le monde) et montre ses villes à côté. */
let changementZone = 0;
function voirPays(pays) {
  if (pays === cartePays) return;
  cartePays = pays;
  changementZone = Date.now();
  cacherTip();
  afficherEffectifs();
}
$("#cartePays").addEventListener("change", e => voirPays(e.target.value));
$("#carteMonde").addEventListener("click", () => { voirPays(""); $("#carteCadre").focus({ preventScroll: true }); });

/* Change l'agrandissement en gardant immobile le point (cx, cy) de la carte. */
function zoomer(facteur, cx = zoom.W / 2, cy = zoom.H / 2) {
  const k = Math.min(zoom.max, Math.max(1, zoom.k * facteur)), f = k / zoom.k;
  deplacer(cx - (cx - zoom.x) * f, cy - (cy - zoom.y) * f, k);
}
/* La carte ne sort jamais de son cadre. Un seul rendu par image affichée. */
let imageCarte = 0;
function deplacer(x, y, k = zoom.k) {
  zoom.k = k;
  zoom.x = Math.min(0, Math.max(zoom.W * (1 - k), x));
  zoom.y = Math.min(0, Math.max(zoom.H * (1 - k), y));
  cacherTip();
  cancelAnimationFrame(imageCarte);
  imageCarte = requestAnimationFrame(() => afficherCarte(villes()));
}
$("#zoomPlus").addEventListener("click", () => zoomer(1.7));
$("#zoomMoins").addEventListener("click", () => zoomer(1 / 1.7));
$("#zoomReset").addEventListener("click", () => { deplacer(0, 0, 1); $("#carteCadre").focus({ preventScroll: true }); });

{ /* Souris, doigts et clavier */
  const svg = $("#mapSvg"), cadre = $("#carteCadre"), doigts = new Map();
  let glisse = false, ecart = 0, tAide;
  const point = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) * zoom.W / r.width, (e.clientY - r.top) * zoom.H / r.height]; };
  const milieu = () => { const p = [...doigts.values()]; return [(p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2, Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1])]; };

  /* La molette seule fait défiler la page ; avec Ctrl (ou deux doigts sur un pavé tactile), elle zoome. */
  svg.addEventListener("wheel", e => {
    if (!e.ctrlKey && !e.metaKey) {
      $("#carteAide").classList.add("show");
      clearTimeout(tAide); tAide = setTimeout(() => $("#carteAide").classList.remove("show"), 1200);
      return;
    }
    e.preventDefault();
    zoomer(Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * .008), ...point(e));
  }, { passive: false });
  svg.addEventListener("dblclick", e => { if (Date.now() - changementZone > 600) zoomer(2, ...point(e)); });
  svg.addEventListener("click", e => { const p = e.target.dataset.pays; if (p) voirPays(p); });
  /* Nom et effectif du pays survolé (sauf celui déjà affiché en grand). */
  svg.addEventListener("mousemove", e => {
    const p = e.target.dataset.pays;
    if (!p || p === cartePays || doigts.size) { if (!e.target.classList.contains("bubble")) cacherTip(); return; }
    montrerTip(e, nomPays(p), [[T("Fiches"), nombre(somme(villes().filter(v => v.pays === p), "fiches"))]]);
  });
  svg.addEventListener("mouseleave", cacherTip);

  svg.addEventListener("pointerdown", e => {
    if (e.button) return;
    if (!doigts.size) glisse = false;
    doigts.set(e.pointerId, point(e));
    if (doigts.size === 2) { glisse = true; ecart = milieu()[2]; }
  });
  addEventListener("pointermove", e => {
    const avant = doigts.get(e.pointerId);
    if (!avant || doigts.size > 2) return;
    const ici = point(e);
    if (doigts.size === 2) {
      const [x0, y0] = milieu();
      doigts.set(e.pointerId, ici);
      const [x1, y1, d] = milieu(), k = Math.min(zoom.max, Math.max(1, zoom.k * d / (ecart || d))), f = k / zoom.k;
      ecart = d;
      deplacer(x1 - (x0 - zoom.x) * f, y1 - (y0 - zoom.y) * f, k);
    } else {
      if (!glisse && Math.hypot(ici[0] - avant[0], ici[1] - avant[1]) < 5) return;     // simple clic qui tremble
      glisse = true;
      doigts.set(e.pointerId, ici);
      if (zoom.k > 1) deplacer(zoom.x + ici[0] - avant[0], zoom.y + ici[1] - avant[1]);
    }
  });
  ["pointerup", "pointercancel"].forEach(t => addEventListener(t, e => doigts.delete(e.pointerId)));
  /* Après un glissement, ne pas ouvrir la ville qui se trouve sous le doigt. */
  svg.addEventListener("click", e => { if (glisse) { e.stopPropagation(); glisse = false; } }, true);

  cadre.addEventListener("keydown", e => {
    if (e.target !== cadre || e.ctrlKey || e.metaKey || e.altKey) return;
    const pas = 60, action = { "+": () => zoomer(1.7), "=": () => zoomer(1.7), "-": () => zoomer(1 / 1.7), "0": () => deplacer(0, 0, 1),
      ...(zoom.k > 1 ? { ArrowLeft: () => deplacer(zoom.x + pas, zoom.y), ArrowRight: () => deplacer(zoom.x - pas, zoom.y),
        ArrowUp: () => deplacer(zoom.x, zoom.y + pas), ArrowDown: () => deplacer(zoom.x, zoom.y - pas) } : {}) }[e.key];
    if (action) { e.preventDefault(); action(); }
  });
  /* La taille des textes dépend de la largeur affichée. */
  let largeur = 0;
  new ResizeObserver(() => { const l = svg.clientWidth; if (l && l !== largeur && moi?.valide) { largeur = l; afficherCarte(villes()); } }).observe(svg);
}

/* ---------- Graphiques par année ---------- */
/* Arrivée : l'année indiquée, sinon celle du premier contact. Un départ est déduit l'année où il a lieu. */
const anneeArrivee = m => m.annee_integration || parseInt((jour(m.date_rencontre) || jour(m.cree_le)).slice(0, 4), 10);
function parAnnee() {
  const { arrivees: compte, departs } = chiffres();
  const annees = [...compte.keys()].filter(Number.isFinite);
  if (!annees.length) return [];
  const out = [], max = Math.max(...annees, ...departs.keys());
  let cumul = 0;
  for (let y = Math.max(Math.min(...annees), max - 60); y <= max; y++) out.push({ annee: y, nb: compte.get(y) || 0, partis: departs.get(y) || 0, val: (cumul += (compte.get(y) || 0) - (departs.get(y) || 0)) });
  return out;
}
function graduations(max) {
  const brut = Math.max(1, max / 4), mag = Math.pow(10, Math.floor(Math.log10(brut)));
  const pas = [1, 2, 5, 10].map(m => m * mag).find(x => x >= brut), out = [];
  for (let v = 0; v <= max; v += pas) out.push(v);
  return out;
}
const GR = { W: 460, H: 230, L: 38, R: 14, T: 14, B: 28 };
function cadreGraphe(svg, maxV, xDe, annees) {
  svg.setAttribute("viewBox", `0 0 ${GR.W} ${GR.H}`);
  svg.replaceChildren();
  const y = v => GR.T + (GR.H - GR.T - GR.B) * (1 - v / maxV), saut = Math.ceil(annees.length / 12);
  graduations(maxV).forEach(t => svg.append(s("line", { class: "ch-grid", x1: GR.L, y1: y(t), x2: GR.W - GR.R, y2: y(t) }),
    s("text", { class: "ch-tick", x: GR.L - 7, y: y(t) + 3.5, "text-anchor": "end" }, nombre(t))));
  annees.forEach((a, i) => { if ((annees.length - 1 - i) % saut === 0) svg.append(s("text", { class: "ch-tick", x: xDe(i), y: GR.H - 8, "text-anchor": "middle" }, a)); });
  return y;
}
function grapheVide(svg, texte) {
  svg.setAttribute("viewBox", `0 0 ${GR.W} ${GR.H}`);
  svg.replaceChildren(s("text", { class: "ch-empty", x: 230, y: 115, "text-anchor": "middle" }, texte));
}
const tableau = (entetes, lignes) => h("table", null, h("thead", null, h("tr", null, entetes.map(x => h("th", { scope: "col" }, x)))),
  h("tbody", null, lignes.map(l => h("tr", null, l.map((c, i) => i ? h("td", null, nombre(c)) : h("th", { scope: "row" }, c))))));

function afficherEvolution() {
  const data = parAnnee();
  $("#evoTable").replaceChildren(tableau([T("Année"), T("Arrivées"), T("Départs"), T("Total")], data.map(d => [d.annee, d.nb, d.partis, d.val])));
  courbe($("#evoSvg"), data, d => [[T("Total"), nombre(d.val)], [T("Arrivées"), nombre(d.nb)], [T("Départs"), nombre(d.partis)]]);
}
/* Total de chaque année ; `detail` donne les lignes de l'infobulle. */
function courbe(svg, data, detail) {
  if (data.length < 2) return grapheVide(svg, data.length ? T("Une seule année de données pour l'instant.") : T("Pas encore de données datées."));
  const x = i => GR.L + (GR.W - GR.L - GR.R) * i / (data.length - 1);
  const y = cadreGraphe(svg, Math.max(1, ...data.map(d => d.val)), x, data.map(d => d.annee));
  const ligne = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(d.val).toFixed(1)}`).join(" ");
  svg.append(s("path", { class: "ch-area", d: `${ligne} L${x(data.length - 1)} ${y(0)} L${x(0)} ${y(0)} Z` }), s("path", { class: "ch-line", d: ligne }));
  data.forEach((d, i) => svg.append(avecTip(s("circle", { class: "ch-dot", cx: x(i), cy: y(d.val), r: 4 }), String(d.annee), detail(d))));
}
function afficherParAnnee() {
  const data = parAnnee();
  $("#yearTable").replaceChildren(tableau([T("Année"), T("Nouvelles personnes")], data.map(d => [d.annee, d.nb])));
  histogramme($("#yearSvg"), data, T("Nouvelles personnes"));
}
/* `ecrireValeur` met la valeur au-dessus de chaque barre, tant qu'il y a la place. */
function histogramme(svg, data, nom, ecrireValeur = null, placeMax = 7) {
  if (!data.length) return grapheVide(svg, T("Pas encore de données datées."));
  const bande = (GR.W - GR.L - GR.R) / data.length, bw = Math.min(46, bande * .62), cx = i => GR.L + bande * (i + .5);
  const y = cadreGraphe(svg, Math.max(1, ...data.map(d => d.nb)), cx, data.map(d => d.annee)), base = y(0);
  data.forEach((d, i) => {
    if (!d.nb) return;
    const bx = cx(i) - bw / 2, haut = y(d.nb), r = Math.min(3, bw / 2, base - haut);
    svg.append(avecTip(s("path", { class: "ch-bar", d: `M${bx} ${base} V${haut + r} Q${bx} ${haut} ${bx + r} ${haut} H${bx + bw - r} Q${bx + bw} ${haut} ${bx + bw} ${haut + r} V${base} Z` }),
      String(d.annee), [[nom, ecrireValeur ? ecrireValeur(d.nb) : nombre(d.nb)]]));
    if (ecrireValeur && data.length <= placeMax) svg.append(s("text", { class: "ch-val", x: cx(i), y: haut - 4, "text-anchor": "middle" }, ecrireValeur(d.nb)));
  });
}

/* ---------- Liste des fiches ---------- */
function afficherListe(vs) {
  const q = norm(filtres.q), actif = !!(q || filtres.pays || filtres.ville || filtres.statut);
  const prieres = new Map(), coms = compter(ETAT.commentaires, "membre_id"), pays = new Map(vs.map(v => [v.nom, v.pays]));
  ETAT.prieres.forEach(p => { if (p.membre_id && !p.exauce) prieres.set(p.membre_id, (prieres.get(p.membre_id) || 0) + 1); });
  const res = ETAT.membres.filter(m => (!filtres.pays || pays.get(m.ville) === filtres.pays) && (!filtres.ville || m.ville === filtres.ville) &&
    (estParti(m) ? filtres.statut === PARTI || (!!q && !filtres.statut) : !filtres.statut || m.statut === filtres.statut) && (!q || norm(`${nomComplet(m)} ${m.ville} ${pays.get(m.ville)} ${m.note}`).includes(q)));
  const parVille = new Map();
  res.forEach(m => { if (!parVille.has(m.ville)) parVille.set(m.ville, []); parVille.get(m.ville).push(m); });
  $("#resCount").textContent = `${pluriel(res.length, "fiche")} · ${pluriel(parVille.size, "ville")}`;
  $("#fEffacer").hidden = !actif;

  const hote = $("#list"), anciens = filtres.ville && !q && !filtres.statut ? blocAnciens(filtres.ville) : null;
  if (!ETAT.membres.length) return hote.replaceChildren(vide(suisAdmin() ? T("Aucune fiche pour l'instant. Enregistrez la première personne rencontrée.") : T("Vous n'avez pas encore de fiche. Enregistrez une personne rencontrée."), btnAjouter(T("Nouvelle fiche"), "add-membre")));
  if (!res.length) return hote.replaceChildren(vide(anciens ? T("Personne dans cette ville actuellement.") : suisAdmin() ? T("Aucune fiche ne correspond à ces filtres.") : T("Aucune de vos fiches ne correspond.")), anciens || "");

  const bloc = v => {
    const liste = parVille.get(v.nom).sort((a, b) => alpha(nomComplet(a), nomComplet(b))), k = compter(liste, "statut");
    const parDefaut = actif || res.length <= 30;
    let corps = null;
    const tete = h("button", { class: "city-head", type: "button" }, ico("chevron"), h("span", { class: "city-name" }, v.nom),
      h("span", { class: "city-meta" }, pluriel(liste.length, "fiche"),
        h("span", { class: "mini-stack", "aria-hidden": "true", title: STATUTS.filter(x => k.get(x.nom)).map(x => `${k.get(x.nom)} ${enMinuscule(T(x.nom))}`).join(" · ") },
          STATUTS.filter(x => k.get(x.nom)).map(x => h("i", { style: `background:${x.couleur};flex:${k.get(x.nom)}` })))));
    const n = h("div", { class: "city" }, tete);
    const ouvrir = oui => {                    // les lignes ne sont créées qu'à l'ouverture
      if (oui && !corps) n.append(corps = h("div", { class: "city-body" }, liste.map(m => ligneMembre(m, prieres.get(m.id), coms.get(m.id)))));
      n.classList.toggle("open", oui);
      tete.setAttribute("aria-expanded", oui);
    };
    tete.addEventListener("click", () => { const oui = !n.classList.contains("open"); villesOuvertes.set(v.nom, oui); ouvrir(oui); });
    ouvrir(villesOuvertes.get(v.nom) ?? parDefaut);
    return n;
  };
  const listees = vs.filter(v => parVille.has(v.nom)), groupes = [...new Set(listees.map(v => v.pays))];
  hote.replaceChildren(...groupes.flatMap(p => [groupes.length > 1 ? h("h3", { class: "titre-pays" }, nomPays(p)) : null, ...listees.filter(v => v.pays === p).map(bloc)]).filter(Boolean), anciens || "");
}
/* Qui était dans cette ville avant : partis ailleurs, ou partis de l'équipe. */
function blocAnciens(ville) {
  const lignes = [
    ...ETAT.passages.filter(p => p.ville === ville).map(p => [p.fin_le, membre(p.membre_id), periode(p.annee_debut, p.fin_le)]),
    ...ETAT.membres.filter(m => m.ville === ville && estParti(m)).map(m => [m.parti_le, m, periode(arriveeVille(m), m.parti_le)])
  ].filter(x => x[1]).sort((a, b) => b[0].localeCompare(a[0]));
  return lignes.length ? h("div", { class: "anciens" }, h("h3", { class: "titre-pays" }, T`Étaient à ${ville}`), lignes.map(([, m, quand]) =>
    h("button", { class: "member", type: "button", onclick: () => ouvrirFiche(m.id) }, avatar(nomComplet(m), m.compte_id, "lg"),
      h("span", { class: "main" }, h("span", { class: "name" }, nomComplet(m)), h("span", { class: "sub" }, quand)),
      h("span", { class: "right" }, estParti(m) ? badgeDe(m) : h("span", { class: "sub" }, T`maintenant à ${m.ville}`))))) : null;
}
const rencontreSeigneur = m => m.date_conversion ? fmtDate(m.date_conversion) : m.annee_conversion;
const fmtMois = iso => dateObj(jour(iso)).toLocaleDateString(LOC, { month: "long", year: "numeric" });
const periode = (debut, fin) => debut ? T`de ${debut} à ${fmtMois(fin)}` : T`jusqu'à ${fmtMois(fin)}`;
const arriveeVille = m => m.ville_depuis ? jour(m.ville_depuis).slice(0, 4) : passagesDe(m.id).length ? null : m.annee_integration;
const inscrit = m => !!m.compte_id && m.compte_id === m.ajoute_par_id;      // fiche créée par la personne elle-même
function ligneMembre(m, nPri, nCom) {
  return h("button", { class: "member", type: "button", onclick: () => ouvrirFiche(m.id) },
    avatar(nomComplet(m), m.compte_id, "lg"),
    h("span", { class: "main" }, h("span", { class: "name" }, nomComplet(m)), h("span", { class: "sub" }, `${fmtCourt(m.date_rencontre)} · ${inscrit(m) ? T("inscription sur le site") : T`ajouté par ${m.ajoute_par}`}`)),
    h("span", { class: "right" },
      nPri ? h("span", { class: "count-ico", title: T`${pluriel(nPri, "sujet")} de prière en cours` }, ico("prier"), nPri) : null,
      nCom ? h("span", { class: "count-ico", title: pluriel(nCom, "commentaire") }, ico("bulle"), nCom) : null,
      badgeDe(m)));
}
const badge = (texte, couleur) => h("span", { class: "badge", style: `--c:${couleur}` }, h("i"), texte);
const badgeDe = m => estParti(m) ? badge(T`${T(PARTI)} en ${jour(m.parti_le).slice(0, 4)}`, "var(--muted)") : badge(T(m.statut), couleurStatut(m.statut));

function filtrer(champ, valeur) { filtres[champ] = valeur; villesOuvertes.clear(); }
let tq;
$("#fQ").addEventListener("input", e => { filtrer("q", e.target.value); clearTimeout(tq); tq = setTimeout(() => afficherListe(villes()), 120); });
$("#fPays").addEventListener("change", e => {
  filtrer("pays", e.target.value); filtres.ville = "";
  if (filtres.pays) cartePays = filtres.pays;
  afficherEffectifs();
});
$("#fVille").addEventListener("change", e => { filtrer("ville", e.target.value); afficherListe(villes()); });
$("#fStatut").addEventListener("change", e => { filtrer("statut", e.target.value); afficherListe(villes()); });
$("#fEffacer").addEventListener("click", () => { Object.assign(filtres, { q: "", pays: "", ville: "", statut: "" }); villesOuvertes.clear(); afficherEffectifs(); $("#fQ").focus(); });

/* ======================= Fiche d'une personne ======================= */
function ouvrirFiche(id) {
  const m = membre(id);
  if (!m) return fermerTout();
  const deja = ficheOuverte === id, ancien = deja ? $("#dBody .sujet-neuf") : null, avaitFocus = ancien && document.activeElement === ancien;
  if (!deja) { memoriserFocus(); $("#cForm").reset(); }
  ficheOuverte = id;
  $("#dName").textContent = nomComplet(m);
  $("#dSub").textContent = [m.ville, paysDe(m.ville) !== "France" ? nomPays(paysDe(m.ville)) : ""].filter(Boolean).join(", ");

  const pri = prieresDe(id).sort((a, b) => (a.exauce - b.exauce) || recent("confie_le")(a, b));
  const coms = commentairesDe(id).sort(recent("cree_le"));

  const champ = h("input", { type: "text", class: "sujet-neuf", maxlength: "500", placeholder: T("Nouveau sujet de prière"), "aria-label": T("Nouveau sujet de prière") });
  if (ancien) champ.value = ancien.value;
  const ajouter = async () => {
    const texte = champ.value.trim();
    if (!texte) return champ.focus();
    if (await ecrire(btn, () => sb.from("prieres").insert({ membre_id: id, texte, auteur: moi.nom, auteur_id: moi.id, confie_le: aujourdhui() }))) {
      champ.value = "";
      await rafraichir("prieres");
    }
  };
  const btn = bouton(T("Ajouter"), "", ajouter);
  champ.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); ajouter(); } });

  const statut = h("select", { "aria-label": T("Statut") }, STATUTS.map(x => new Option(T(x.nom), x.nom, false, x.nom === m.statut)));
  statut.addEventListener("change", async () => {
    if (!await ecrire(statut, () => sb.from("membres").update({ statut: statut.value }).eq("id", id), ["membres"])) statut.value = m.statut;
  });
  const coord = (v, lien) => v ? h("a", { href: lien }, v) : null;
  const ligne = (k, v) => v ? h("div", null, h("dt", null, k), h("dd", null, v)) : null;
  const incomplet = !m.consentement && (m.nom || m.tel || m.email || m.note);
  const homonymes = m.nom ? ETAT.membres.filter(x => x.id !== id && norm(nomComplet(x)) === norm(nomComplet(m))) : [];
  const ici = arriveeVille(m), etape = (ville, quand, p) => h("li", null, h("b", null, ville), h("span", { class: "grow" }, quand),
    p && peutCorriger(p.ajoute_par_id) ? btnIcone("supprimer", T`Supprimer le passage à ${ville}`, async () => {
      if (await confirmer(T`Supprimer le passage à ${ville} ?`, T("La personne n'apparaîtra plus parmi les anciens de cette ville."))) ecrire(null, () => sb.from("passages").delete().eq("id", p.id), ["passages"]);
    }) : null);

  $("#dBody").replaceChildren(
    h("dl", { class: "meta-list" }, ligne(T("Statut"), statut),
      ligne(T("Téléphone"), coord(m.tel, "tel:" + (m.tel || "").replace(/[^\d+]/g, ""))), ligne(T("E-mail"), coord(m.email, "mailto:" + encodeURIComponent(m.email || "").replace("%40", "@"))),
      ligne(T("Assemblée de maison"), nomAssemblee(assemblee(m.assemblee_id))), ligne(T("Rencontre avec le Seigneur"), rencontreSeigneur(m)), ligne(T("Arrivée dans l'équipe"), m.annee_integration), m.parti_le ? ligne(T("Départ de l'équipe"), fmtDate(m.parti_le)) : null,
      ligne(T("Premier contact"), fmtDate(m.date_rencontre)), ligne(T("Contexte"), m.note),
      ligne(T("Accord"), m.consentement ? T`Recueilli le ${fmtDate(m.consentement_le)}${m.consentement_par ? T` par ${m.consentement_par}` : ""}` : T("Non recueilli")),
      inscrit(m) ? ligne(T("Origine"), T("Inscription sur le site")) : ligne(T("Ajouté par"), m.ajoute_par)),
    incomplet ? h("p", { class: "avis" }, T("Cette fiche contient des coordonnées sans accord enregistré. Demandez l'accord de la personne, puis enregistrez sa fiche avec « Modifier ».")) : "",
    homonymes.length ? h("p", { class: "avis" }, T("Une autre fiche porte ce nom : "), homonymes.map((x, i) => [i ? ", " : "", h("button", { class: "lien", type: "button", onclick: () => ouvrirFiche(x.id) }, x.ville)]).flat(),
      T(". S'il s'agit de la même personne, gardez une seule fiche et ajoutez-y sa ville précédente.")) : "",
    h("div", { class: "btn-ligne" }, h("button", { class: "btn sm", type: "button", onclick: () => ouvrirMembre(m) }, ico("modifier"), T("Modifier")),
      suisAdmin() ? h("button", { class: "btn sm", type: "button", onclick: () => exporterFiche(m) }, ico("telecharger"), T("Exporter")) : null,
      suisAdmin() ? h("button", { class: "btn sm danger", type: "button", onclick: e => supprimerFiche(m, e.currentTarget) }, ico("supprimer"), T("Supprimer")) : null),
    h("h3", null, T("Villes")),
    h("ul", { class: "journal" }, etape(m.ville, m.parti_le ? periode(ici, m.parti_le) : m.ville_depuis ? T`depuis ${fmtMois(m.ville_depuis)}` : ici ? T`depuis ${ici}` : T("actuellement")),
      passagesDe(id).map(p => etape(p.ville, periode(p.annee_debut, p.fin_le), p))),
    bouton(T("Ajouter une ville précédente"), "sm", () => ouvrirPassage(m)),
    suisAdmin() || pri.length ? h("h3", null, T("Sujets de prière")) : null,
    h("div", null, pri.map(p => lignePriere(p, null))),
    suisAdmin() ? h("div", { class: "line-form" }, champ, btn) : null,
    h("h3", null, T("Commentaires")),
    h("div", null, coms.length ? coms.map(c => h("div", { class: "comment" }, avatar(c.auteur, c.auteur_id, "lg"),
      h("div", { class: "grow" }, h("div", { class: "meta" }, h("b", null, c.auteur), ` · ${fmtDate(c.cree_le)}`), h("div", { class: "txt" }, c.texte)),
      peutCorriger(c.auteur_id) ? btnIcone("supprimer", T("Supprimer ce commentaire"), async () => {
        if (await confirmer(T("Supprimer ce commentaire ?"), c.texte.slice(0, 160))) ecrire(null, () => sb.from("commentaires").delete().eq("id", c.id), ["commentaires"]);
      }) : null)) : h("div", { class: "muted-line" }, T("Aucun commentaire pour l'instant."))));
  if (avaitFocus) champ.focus();

  if (!deja) {
    $$(".modal").forEach(x => { x.hidden = true; });
    $("#drawer").classList.add("show");
    $("#dBody").scrollTop = 0;
    majFond();
    $("#drawer [data-close]").focus({ preventScroll: true });
  }
}
async function supprimerFiche(m, btn) {
  if (!await confirmer(T`Supprimer la fiche de ${nomComplet(m)} ?`, T("La fiche, ses commentaires et ses sujets de prière seront effacés définitivement."))) return;
  if (!await ecrire(btn, () => sb.from("membres").delete().eq("id", m.id))) return;
  fermerTout();
  toast(T("Fiche supprimée."));
  rafraichir("membres", "commentaires", "prieres");
}

const cTexte = $("#cForm textarea");
$("#cForm").addEventListener("submit", async e => {
  e.preventDefault();
  const texte = cTexte.value.trim(), id = ficheOuverte;
  if (!texte || !id) return;
  if (await ecrire(e.submitter, () => sb.from("commentaires").insert({ membre_id: id, texte, auteur: moi.nom, auteur_id: moi.id }), ["commentaires"])) {
    if (ficheOuverte === id) { cTexte.value = ""; cTexte.style.height = "auto"; }
  }
});
cTexte.addEventListener("input", () => { cTexte.style.height = "auto"; cTexte.style.height = Math.min(130, cTexte.scrollHeight + 2) + "px"; });

/* ---------- Création / modification d'une fiche ---------- */
let ficheEditee = null;
$$("[data-annee]").forEach(n => { n.min = 1900; n.max = new Date().getFullYear(); });
/* Une autre ville choisie sur une fiche existante : déménagement (daté) ou correction ? */
function majDemenagement() {
  const f = $("#membreForm"), change = !!ficheEditee && !!f.ville.value.trim() && villeExacte(f)?.ville !== ficheEditee.ville;
  $("#champDemenage").hidden = !change;
  if (change) $("#demenageNote").textContent = T`Avec une date, le passage à ${ficheEditee.ville} reste noté. Laissez vide si c'est une simple correction. Pensez aussi à changer l'assemblée de maison.`;
  else f.demenage.value = "";
}
["membreForm", "passageForm", "sortieForm", "assembleeForm"].forEach(id => lierVilleLibre($("#" + id)));
["input", "choisie"].forEach(e => $("#membreForm").ville.addEventListener(e, majDemenagement));
/* Date complète connue : l'année suit. */
[["membreForm", "conversion"], ["infosForm", "conversion"], ["assembleeForm", "creation"]].forEach(([id, quoi]) => {
  const f = $("#" + id), date = f["date_" + quoi], annee = f["annee_" + quoi];
  date.max = aujourdhui();
  date.addEventListener("change", () => { if (date.value) annee.value = Number(date.value.slice(0, 4)); });
  annee.addEventListener("input", () => { if (date.value.slice(0, 4) !== annee.value) date.value = ""; });
});
/* La même personne, dans n'importe quelle ville : même nom, même téléphone ou même e-mail. */
function dejaConnue(s) {
  const tel = t => (t || "").replace(/\D/g, "").slice(-9), nom = norm(`${s.prenom} ${s.nom || ""}`);
  return ETAT.membres.find(x => (s.nom && norm(nomComplet(x)) === nom) || (s.email && norm(x.email) === norm(s.email)) || (tel(s.tel).length === 9 && tel(x.tel) === tel(s.tel)));
}
/* Un dirigeant : le nom de son assemblée. Les autres : leur statut et leur assemblée. */
function majDirigeant() {
  const f = $("#membreForm"), rep = f.dirigeant.value;
  $(".si-dirigeant", f).hidden = rep !== "oui";
  $(".si-membre", f).hidden = rep !== "non";
  /* Dirigeant déjà noté sans assemblée : on peut corriger sa fiche sans la connaître. */
  f.assembleeNom.required = rep === "oui" && !(ficheEditee?.statut === "Dirigeant d'assemblée" && !assemblee(ficheEditee.assemblee_id));
}
$$("[name=dirigeant]", $("#membreForm")).forEach(r => r.addEventListener("change", majDirigeant));
/* L'année n'est demandée que pour une assemblée à créer. */
function majAnneeAsm() {
  const f = $("#membreForm"), nom = norm(f.assembleeNom.value), avant = assemblee(ficheEditee?.assemblee_id);
  $("#champAnneeAsm").hidden = !!nom && ((!!avant && norm(avant.nom) === nom) || ETAT.assemblees.some(a => norm(a.nom) === nom && cleVille(a.ville) === cleVille(f.ville.value)));
}
["input", "choisie"].forEach(e => $("#membreForm").ville.addEventListener(e, majAnneeAsm));
$("#membreForm").assembleeNom.addEventListener("input", majAnneeAsm);
/* L'assemblée de ce nom dans cette ville, créée si besoin. Rend son id, ou null après avoir affiché l'erreur. */
async function assembleeNommee(btn, nom, ville, annee, err) {
  const trouver = () => ETAT.assemblees.find(a => a.ville === ville && norm(a.nom) === norm(nom));
  await rafraichir("assemblees");
  if (trouver()) return trouver().id;
  const res = await ecrire(btn, async () => {
    const r = await sb.from("assemblees").insert({ nom, ville, annee_creation: annee, ajoute_par: moi.nom, ajoute_par_id: moi.id }).select().single();
    if (r.error?.code !== "23505") return r;
    await rafraichir("assemblees");                      // créée par quelqu'un d'autre au même instant
    return trouver() ? { data: trouver() } : r;
  }, ["villes", "assemblees"], err);
  return res?.data.id || null;
}
function ouvrirMembre(m) {
  const f = $("#membreForm");
  f.reset();
  ficheEditee = m;
  $("#mMembreT").textContent = m ? T`Modifier ${nomComplet(m)}` : T("Nouvelle fiche");
  remplirVilles(f, m ? m.ville : filtres.ville);
  options($(".statut-choice", f), ["Jeune converti", "Membre", "Rétrograde"].map(x => [T(x), x]));
  const dirige = m?.statut === "Dirigeant d'assemblée";
  f.statut.value = dirige ? "Membre" : m ? m.statut : "Jeune converti";
  if (m) f.dirigeant.value = dirige ? "oui" : "non";
  f.assembleeNom.value = assemblee(m?.assemblee_id)?.nom || "";
  majDirigeant();
  majAnneeAsm();
  f.demenage.max = aujourdhui();
  if (m) f.parti_le.value = jour(m.parti_le);
  remplirAssemblees(f, m?.assemblee_id);
  if (m) f.nomComplet.value = nomComplet(m);
  if (m) ["tel", "email", "note", "date_conversion", "annee_conversion", "annee_integration"].forEach(k => { f[k].value = m[k] || ""; });
  $("#champPriere").hidden = !!m || !suisAdmin();
  $(".err", f).textContent = "";
  majDemenagement();
  ouvrirModal("mMembre");
}
$("#membreForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), g = k => f[k].value.trim(), m = ficheEditee;
  /* « Prénom et nom » : le premier mot est le prénom, sauf si la fiche a déjà un prénom composé. */
  const texte = g("nomComplet").replace(/\s+/g, " "), compose = m && (texte === m.prenom || texte.startsWith(m.prenom + " "));
  const prenom = compose ? m.prenom : texte.split(" ")[0], nom = texte.slice(prenom.length).trim();
  const seigneur = { date_conversion: g("date_conversion") || null, annee_conversion: entier(g("annee_conversion")) || null };
  const perso = { nom, tel: g("tel"), email: g("email"), note: g("note"), ...seigneur };
  /* La phrase au-dessus du bouton vaut confirmation de l'accord ; un prénom seul n'en demande pas. */
  const accord = !!m?.consentement || Object.values(perso).some(Boolean) || (!m && !!g("priere"));
  const dirige = f.dirigeant.value === "oui", asmNom = g("assembleeNom").replace(/\s+/g, " "), avant = assemblee(m?.assemblee_id);
  const saisie = { ...perso, prenom, statut: dirige ? "Dirigeant d'assemblée" : g("statut"), consentement: accord, assemblee_id: dirige ? null : f.assemblee.value || null,
    annee_integration: entier(g("annee_integration")) || null, parti_le: g("parti_le") || null };
  if (!saisie.prenom) { err.textContent = T("Indiquez le prénom et le nom."); return; }
  if (dirige && !asmNom && f.assembleeNom.required) { err.textContent = T("Indiquez le nom de son assemblée."); return; }
  if (saisie.parti_le && saisie.annee_integration > Number(saisie.parti_le.slice(0, 4))) { err.textContent = T("Le départ de l'équipe ne peut pas précéder l'arrivée."); return; }
  e.submitter.disabled = true;
  const choix = await villeChoisie(f).catch(x => ({ erreur: traduire(x) }));
  e.submitter.disabled = false;
  if (choix.erreur) { err.textContent = choix.erreur; return; }
  saisie.ville = choix.ville;
  if (m && choix.ville !== m.ville && g("demenage")) saisie.ville_depuis = g("demenage");
  const nomNeuf = norm(`${saisie.prenom} ${saisie.nom || ""}`);
  if (saisie.nom && ETAT.membres.some(x => x.id !== m?.id && x.ville === choix.ville && norm(nomComplet(x)) === nomNeuf)) {
    err.textContent = T`Une fiche existe déjà à ce nom pour ${choix.ville}.`; return;
  }
  const connue = !m && dejaConnue(saisie);
  if (connue) {
    const suite = await demander({ titre: T`${nomComplet(connue)} a déjà une fiche à ${connue.ville}`, oui: T("Ouvrir sa fiche"), non: T("C'est une autre personne"),
      texte: connue.compte_id ? T("Cette personne est inscrite sur le site. Si c'est bien elle, demandez-lui d'actualiser sa ville et son statut : clic sur son nom, puis « Modifier mes informations ». Vous pouvez aussi le faire sur sa fiche.")
        : T("Si c'est bien elle, ne créez pas une deuxième fiche. Sur la sienne, « Modifier » change sa ville, et « Ajouter une ville précédente » note où elle était avant.") });
    if (suite === null) return;
    if (suite) { f.reset(); ouvrirFiche(connue.id); return; }
  }
  if (dirige && asmNom) {
    saisie.assemblee_id = avant && norm(avant.nom) === norm(asmNom) ? avant.id : await assembleeNommee(e.submitter, asmNom, choix.ville, entier(f.assembleeAnnee.value) || null, err);
    if (!saisie.assemblee_id) return;
  }
  const res = await ecrire(e.submitter, () => m ? sb.from("membres").update(saisie).eq("id", m.id).select().single()
    : sb.from("membres").insert({ ...saisie, date_rencontre: aujourdhui(), ajoute_par: moi.nom, ajoute_par_id: moi.id }).select().single(), [], err);
  if (!res) return;
  if (!m && g("priere")) await ecrire(null, () => sb.from("prieres").insert({ membre_id: res.data.id, texte: g("priere"), auteur: moi.nom, auteur_id: moi.id, confie_le: aujourdhui() }));
  f.reset();
  fermerTout();
  await rafraichir("villes", "assemblees", "membres", "prieres", "passages");
  toast(m ? T("Fiche mise à jour.") : T("Fiche enregistrée."));
  ouvrirFiche(res.data.id);
});

/* ---------- Ville précédente ---------- */
let passageDe = null;
function ouvrirPassage(m) {
  const f = $("#passageForm");
  f.reset();
  passageDe = m.id;
  $("#mPassageT").textContent = T`Où était ${nomComplet(m)} avant ?`;
  remplirVilles(f, "");
  f.fin.max = aujourdhui();
  $(".err", f).textContent = "";
  ouvrirModal("mPassage");
}
$("#passageForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), btn = e.submitter, id = passageDe, debut = entier(f.annee.value) || null, fin = f.fin.value;
  err.textContent = "";
  if (debut > Number(fin.slice(0, 4))) { err.textContent = T("Le départ ne peut pas précéder l'arrivée."); return; }
  btn.disabled = true;
  const choix = await villeChoisie(f).catch(x => ({ erreur: traduire(x) }));
  btn.disabled = false;
  if (choix.erreur) { err.textContent = choix.erreur; return; }
  if (!await ecrire(btn, () => sb.from("passages").insert({ membre_id: id, ville: choix.ville, annee_debut: debut, fin_le: fin, ajoute_par: moi.nom, ajoute_par_id: moi.id }), [], err)) return;
  f.reset();
  fermerTout();
  await rafraichir("villes", "passages");
  toast(T("Ville précédente enregistrée."));
  ouvrirFiche(id);
});

/* ======================= Prier ======================= */
const importunite = id => somme(ETAT.importunites.filter(x => x.priere_id === id), "nombre");
const tempsImportunite = id => somme(ETAT.importunites.filter(x => x.priere_id === id), "minutes");
/* « 20 fois · 1 h 30 », sans la partie restée vide. */
const libelleImportunite = (fois, min) => [fois || !min ? T`${nombre(fois)} fois` : "", min ? fmtDuree(min) : ""].filter(Boolean).join(" · ");
/* « 120 / 1 000 fois · 1 h 30 » quand un objectif est fixé. */
function resumeImportunite(p) {
  const fois = importunite(p.id), min = tempsImportunite(p.id);
  return p.importunite_cible ? T`${nombre(fois)} / ${nombre(p.importunite_cible)} fois${min ? ` · ${fmtDuree(min)}` : ""}` : libelleImportunite(fois, min);
}
const avancementImportunite = p => barreObjectif(importunite(p.id), p.importunite_cible, n => T`${nombre(n)} fois`, T("Objectif d'importunité"));
/* Barre d'avancement d'un objectif compté en nombre. Rien sans objectif. */
function barreObjectif(fait, cible, unite, nom) {
  if (!cible) return null;
  const pct = Math.min(100, fait / cible * 100), atteint = fait >= cible;
  return h("div", { class: "imp-cible obj" + (atteint ? " reached" : "") },
    h("div", { class: "bar", role: "progressbar", "aria-label": nom, "aria-valuenow": Math.floor(pct), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${pct}%` })),
    h("span", { class: "obj-sous" }, atteint ? T("Objectif atteint") : T`${Math.floor(pct)} % · encore ${unite(cible - fait)}`));
}
/* Total prié : durée × participants. */
const heuresPriees = x => Number(x.heures) * (x.participants || 1);
/* Total global : les temps de prière et le temps d'importunité, chacun à sa date. */
const tousLesTemps = () => [...ETAT.priere_heures.map(x => ({ date: jour(x.date_priere), h: heuresPriees(x) })),
  ...ETAT.importunites.filter(x => x.minutes).map(x => ({ date: isoJour(new Date(x.cree_le)), h: x.minutes / 60 }))];
const totalHeures = l => l.reduce((t, x) => t + x.h, 0);
let sujetImportunite = null;
function ouvrirImportunite(p) {
  sujetImportunite = p.id;
  $("#impForm").reset();
  $("#impForm .err").textContent = $("#impCibleForm .err").textContent = "";
  voirCible(false);
  afficherImportunite();
  ouvrirModal("mImportunite", "#impForm [name=nombre]");
}
function afficherImportunite() {
  const p = ETAT.prieres.find(x => x.id === sujetImportunite);
  if (!p) return;
  const l = ETAT.importunites.filter(x => x.priere_id === p.id).sort(recent("cree_le"));
  $("#impSujet").textContent = p.texte;
  const maitre = suisAdmin(), cible = p.importunite_cible;
  $("#impObjectif").hidden = !cible && !maitre;
  $("#impObjectifTxt").textContent = cible ? T`Objectif : ${nombre(cible)} fois` : T("Aucun objectif fixé");
  $("#impAvance").replaceChildren(avancementImportunite(p) || "");
  $("#btnCible").hidden = !maitre || !$("#impCibleForm").hidden;
  $("#btnCible").textContent = cible ? T("Modifier") : T("Fixer un objectif");
  $("#impTotal").textContent = l.length ? T`Total : ${libelleImportunite(importunite(p.id), tempsImportunite(p.id))}, par ${pluriel(new Set(l.map(x => x.auteur_id || x.auteur)).size, "personne")}.` : "";
  $("#impListe").replaceChildren(...l.map(x => h("li", null, h("span", { class: "j-date" }, fmtCourt(x.cree_le)), h("b", null, libelleImportunite(x.nombre, x.minutes || 0)), h("span", { class: "grow" }, x.auteur),
    peutCorriger(x.auteur_id) ? btnIcone("supprimer", T`Supprimer ${libelleImportunite(x.nombre, x.minutes || 0)}, ${x.auteur}`, () => ecrire(null, () => sb.from("importunites").delete().eq("id", x.id), ["importunites"], $("#impForm .err"))) : null)));
}
function voirCible(oui) {
  const f = $("#impCibleForm");
  f.hidden = !oui;
  $("#btnCible").hidden = oui;
  f.reset();            // un objectif enregistré n'est plus une saisie à protéger
  if (oui) { f.cible.value = ETAT.prieres.find(x => x.id === sujetImportunite)?.importunite_cible || ""; f.cible.focus(); }
}
$("#btnCible").addEventListener("click", () => voirCible(true));
$("#impCibleForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), n = entier(f.cible.value);
  err.textContent = "";
  if (!await ecrire(e.submitter, () => sb.from("prieres").update({ importunite_cible: n || null }).eq("id", sujetImportunite), ["prieres"], err)) return;
  voirCible(false);
  afficherImportunite();
  toast(n ? T`Objectif : ${nombre(n)} fois.` : T("Objectif retiré."));
});
$("#impForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, nb = entier(f.nombre.value), minutes = entier(f.heures.value) * 60 + entier(f.minutes.value), id = sujetImportunite;
  if (!nb && !minutes) { $(".err", f).textContent = T("Indiquez un nombre de fois, un temps, ou les deux."); return; }
  if (!await ecrire(e.submitter, () => sb.from("importunites").insert({ priere_id: id, nombre: nb, minutes, auteur: moi.nom, auteur_id: moi.id }), ["importunites"], $(".err", f))) return;
  f.reset();
  fermerTout();
  toast(T`Importunité ajoutée : ${libelleImportunite(nb, minutes)}. Total : ${libelleImportunite(importunite(id), tempsImportunite(id))}.`);
});
function lignePriere(p, m) {
  const fait = !!p.exauce;
  const bEx = bouton(fait ? T("Rouvrir") : T("Exaucé"), "sm", () => ecrire(bEx, () => sb.from("prieres").update({ exauce: !fait, exauce_le: fait ? null : aujourdhui() }).eq("id", p.id), ["prieres"]));
  return h("div", { class: "pray-line" + (fait ? " done" : "") },
    h("div", { class: "body" }, h("div", { class: "txt" }, p.texte),
      h("div", { class: "pl-who" }, m ? [h("button", { class: "lien", type: "button", onclick: () => ouvrirFiche(m.id) }, nomComplet(m)), `, ${m.ville} · `] : p.membre_id ? null : T("Toute l'équipe · "),
        `${p.auteur}, ${fmtCourt(p.confie_le)}`, fait ? T` · exaucé le ${fmtCourt(p.exauce_le)}` : ""),
      fait ? h("button", { class: "imp", type: "button", "aria-label": T`Importunité : ${resumeImportunite(p)}. ${T("Voir le détail")}`, onclick: () => ouvrirImportunite(p) }, T("Importunité : "), h("b", null, resumeImportunite(p)))
        : h("div", { class: "imp-bilan" }, T("Déjà prié ensemble : "), h("b", null, resumeImportunite(p))),
      avancementImportunite(p)),
    h("div", { class: "act" }, fait ? null : bouton([ico("plus"), T("Faire mon compte rendu")], "primary imp-faire", () => ouvrirImportunite(p), { "aria-label": T("Faire mon compte rendu") + DEUXPTS + p.texte.slice(0, 80) }),
      suisAdmin() ? bEx : null, peutCorriger(p.auteur_id) ? btnIcone("supprimer", T("Supprimer ce sujet"), async () => {
      if (await confirmer(T("Supprimer ce sujet de prière ?"), p.texte.slice(0, 160))) ecrire(null, () => sb.from("prieres").delete().eq("id", p.id), ["prieres"]);
    }) : null));
}

/* Onglets d'une page : `barre` porte les boutons, les parties portent l'attribut `attr`. */
function lierOnglets(barre, attr) {
  const ouvrir = nom => {
    $$(`[${attr}]`).forEach(n => { n.hidden = n.getAttribute(attr) !== nom; });
    $$("button", barre).forEach(b => b.setAttribute("aria-pressed", b.dataset.onglet === nom));
  };
  barre.addEventListener("click", e => { const b = e.target.closest("button"); if (b) ouvrir(b.dataset.onglet); });
  return ouvrir;
}
const ouvrirOngletPrier = lierOnglets($("#ongletsPrier"), "data-volet-prier");
const ouvrirOngletActions = lierOnglets($("#ongletsActions"), "data-volet-action");
$$("[data-goto=evangelisation], [data-action=add-sortie]").forEach(b => b.addEventListener("click", () => ouvrirOngletActions("liste")));
$$("[data-goto=prier]").forEach(b => b.addEventListener("click", () => ouvrirOngletPrier("sujets")));

function afficherPrier() {
  const enCours = ETAT.prieres.filter(p => !p.exauce).sort(recent("confie_le")), exauces = ETAT.prieres.filter(p => p.exauce).sort(recent("exauce_le"));
  const heures = ETAT.priere_heures, tempsPrie = somme(ETAT.importunites, "minutes"), temps = tousLesTemps();
  kpis("#kpiPrier", [
    [T("Total global de prière"), `${fmtTotalH(totalHeures(temps))} h`, tempsPrie ? T`${fmtTotalH(totalHeures(temps) - tempsPrie / 60)} h de temps de prière + ${fmtDuree(tempsPrie)} d'importunité` : T`${pluriel(heures.length, "temps de prière", "temps de prière")}, durée × participants`],
    [T("Heures ce mois-ci"), `${fmtTotalH(totalHeures(temps.filter(x => x.date.slice(0, 7) === moisCourant())))} h`, new Date().toLocaleDateString(LOC, { month: "long", year: "numeric" })],
    [T("Importunité"), somme(ETAT.importunites, "nombre"), T`fois${tempsPrie ? T`, ${fmtDuree(tempsPrie)} de prière` : ""} · ${pluriel(enCours.length, "sujet en cours", "sujets en cours")}`],
    [T("Sujets exaucés"), exauces.length, exauces.length ? T`le dernier le ${fmtCourt(exauces[0].exauce_le)}` : T("aucun pour l'instant")]
  ]);
  $("#prayList").replaceChildren(...(enCours.length ? enCours.map(p => lignePriere(p, membre(p.membre_id))) : [vide(T("Aucun sujet en cours."))]));
  $("#prayDone").replaceChildren(...(exauces.length ? exauces.map(p => lignePriere(p, membre(p.membre_id))) : [vide(T("Aucun sujet exaucé pour l'instant."))]));

  if (!$("#mImportunite").hidden) afficherImportunite();

  const objs = ETAT.objectifs.slice().sort((a, b) => (a.cree_le || "").localeCompare(b.cree_le || "")), parObj = new Map();
  heures.forEach(x => parObj.set(x.objectif_id || "", (parObj.get(x.objectif_id || "") || 0) + heuresPriees(x)));
  options($("#heureObjectif"), [[T("Sans objectif"), ""], ...objs.map(o => [o.nom, o.id])]);
  options($("#objChoix"), [[T("Tous les objectifs"), ""], ...objs.map(o => [o.nom, o.id])]);
  $("#champObjChoix").hidden = !objs.length;
  const choisi = objs.find(o => o.id === $("#objChoix").value);
  $("#objList").replaceChildren(...(choisi ? [carteObjectif(choisi, parObj.get(choisi.id) || 0), h("button", { class: "lien", type: "button", onclick: () => choisirObjectif("") }, T("Voir tous les objectifs"))] : [ objs.length ? recapObjectifs(objs, parObj) : h("div", { class: "muted-line" }, T("Aucun objectif pour l'instant."))]));

  afficherHeuresAnnees();

  /* Chacun note ses propres heures ; un administrateur note aussi celles d'un groupe. */
  const admin = suisAdmin(), miennes = heures.filter(x => x.auteur_id === moi.id && (x.participants || 1) === 1).map(x => ({ date: jour(x.date_priere), h: Number(x.heures) }))
    .concat(ETAT.importunites.filter(x => x.auteur_id === moi.id && x.minutes).map(x => ({ date: isoJour(new Date(x.cree_le)), h: x.minutes / 60 })));
  $("#heureAide").textContent = admin ? T("Total prié = durée × nombre de participants. Le temps d'importunité s'y ajoute tout seul.")
    : T("Notez vos heures de prière : elles s'ajoutent à celles de toute l'équipe. Votre temps d'importunité est déjà compté, ne le notez pas ici.");
  $("#mesHeures").replaceChildren(T("Mes heures de prière : "), h("b", null, `${fmtH(Math.round(totalHeures(miennes) * 100) / 100)} h`), " · ", T`${fmtH(Math.round(totalHeures(miennes.filter(x => x.date.startsWith(moisCourant()))) * 100) / 100)} h ce mois-ci`);
  $("#champGens").hidden = !admin;
  fHeure.participants.required = admin;
  fHeure.classList.toggle("perso", !admin);
  $("#voirJournalTxt").textContent = admin ? T("Afficher le détail des temps de prière") : T("Afficher mes temps de prière");

  const derniers = heures.filter(x => admin || x.auteur_id === moi.id).sort((a, b) => recent("date_priere")(a, b) || recent("cree_le")(a, b)).slice(0, 12);
  $("#heureJournal").replaceChildren(...(derniers.length ? derniers.map(x => h("li", null,
    h("span", { class: "j-date" }, fmtCourt(x.date_priere)), h("b", null, `${fmtH(heuresPriees(x))} h`),
    h("span", { class: "grow" }, [admin ? `${pluriel(x.participants || 1, "participant")} × ${fmtH(Number(x.heures))} h` : "", x.debut_le && x.fin_le ? `${fmtHeure(x.debut_le)} – ${fmtHeure(x.fin_le)}` : "", objs.find(o => o.id === x.objectif_id)?.nom || "", admin ? x.auteur : ""].filter(Boolean).join(" · ")),
    peutCorriger(x.auteur_id) ? btnIcone("supprimer", T("Supprimer ce temps de prière"), async () => {
      if (await confirmer(T("Supprimer ce temps de prière ?"), T`${fmtH(heuresPriees(x))} h, le ${fmtDate(x.date_priere)}.`)) ecrire(null, () => sb.from("priere_heures").delete().eq("id", x.id), ["priere_heures"]);
    }) : null)) : [h("li", { class: "muted-line" }, T("Aucun temps de prière enregistré."))]));
  $("#btnResetHeures").hidden = !suisAdmin() || !heures.length;
}

/* Heures priées par objectif, les plus priés d'abord ; un clic ouvre l'objectif. */
let tousObjectifs = false;
const COURT = 6;
function recapObjectifs(objs, parObj) {
  const prie = o => parObj.get(o.id) || 0, sans = parObj.get("") || 0, imp = somme(ETAT.importunites, "minutes"), total = totalHeures(tousLesTemps());
  const tries = objs.slice().sort((a, b) => prie(b) - prie(a) || alpha(a.nom, b.nom));
  const ligne = o => {
    const heures = prie(o), cible = Number(o.cible) || 0, pct = cible ? Math.min(100, heures / cible * 100) : 0;
    return h("li", { class: cible && heures >= cible ? "obj reached" : "obj" }, h("button", { type: "button", onclick: () => choisirObjectif(o.id) },
      h("span", { class: "nom" }, o.nom), h("span", { class: "val" }, h("b", null, fmtH(heures)), cible ? ` / ${fmtH(cible)} h` : " h"),
      cible ? h("span", { class: "bar" }, h("i", { style: `width:${pct}%` })) : null, cible ? h("span", { class: "pct" }, `${Math.floor(pct)} %`) : null));
  };
  return h("div", { class: "recap" },
    h("p", { class: "recap-total" }, h("b", null, `${fmtH(total)} h`), T` priées, ${pluriel(objs.length, "objectif")}`),
    h("ul", null, (tousObjectifs ? tries : tries.slice(0, COURT)).map(ligne)),
    objs.length > COURT ? bouton(tousObjectifs ? T("Voir moins") : T`Voir les ${objs.length} objectifs`, "sm", () => { tousObjectifs = !tousObjectifs; afficherPrier(); }) : null,
    sans || imp ? h("p", { class: "consigne" }, T`Dont ${[sans ? T`${fmtH(sans)} h sans objectif` : "", imp ? T`${fmtDuree(imp)} d'importunité` : ""].filter(Boolean).join(T(" et "))}.`) : null);
}
function choisirObjectif(id) { $("#objChoix").value = id; afficherPrier(); $("#objChoix").focus({ preventScroll: true }); }
$("#objChoix").addEventListener("change", afficherPrier);
function voirFormObjectif(oui) {
  $("#objForm").hidden = !oui;
  $("#btnObjectif").setAttribute("aria-expanded", oui);
  if (oui) $("#objForm").nom.focus();
}
$("#btnObjectif").addEventListener("click", () => voirFormObjectif($("#objForm").hidden));
/* Heures priées, année par année, jusqu'à l'année en cours. */
function heuresParAnnee() {
  const l = tousLesTemps().map(x => ({ annee: Number(x.date.slice(0, 4)), h: x.h })).filter(x => x.annee), data = [];
  if (!l.length) return data;
  const annees = l.map(x => x.annee), max = Math.max(new Date().getFullYear(), ...annees);
  for (let y = Math.max(Math.min(...annees), max - 60); y <= max; y++) {
    const ici = l.filter(x => x.annee === y);
    data.push({ annee: y, nb: Math.round(ici.reduce((t, x) => t + x.h, 0) * 100) / 100, temps: ici.length });
  }
  return data;
}
function afficherHeuresAnnees() {
  const data = heuresParAnnee();
  $("#heuresAnnees").hidden = !data.length;
  if (!data.length) return;
  histogramme($("#heuresAnSvg"), data, T("Heures priées"), v => `${fmtH(v)} h`);
  $("#heuresAnTable").replaceChildren(tableau([T("Année"), T("Heures priées"), T("Temps de prière")], data.slice().reverse().map(d => [d.annee, d.nb, d.temps])));
}
function carteObjectif(o, heures) {
  const cible = Number(o.cible) || 0, pct = cible ? Math.min(100, heures / cible * 100) : 0, atteint = cible > 0 && heures >= cible;
  return h("div", { class: "obj" + (atteint ? " reached" : "") },
    h("div", { class: "obj-top" }, h("span", { class: "nom" }, o.nom), h("span", { class: "val" }, h("b", null, fmtH(heures)), cible ? ` / ${fmtH(cible)} h` : " h"),
      suisAdmin() ? btnIcone("supprimer", T`Supprimer l'objectif ${o.nom}`, async () => {
        if (await confirmer(T`Supprimer l'objectif « ${o.nom} » ?`, T("Les heures déjà comptées restent dans le total, sans objectif."))) ecrire(null, () => sb.from("objectifs").delete().eq("id", o.id), ["objectifs", "priere_heures"]);
      }) : null),
    cible ? h("div", { class: "bar", role: "progressbar", "aria-label": o.nom, "aria-valuenow": Math.round(pct), "aria-valuemin": 0, "aria-valuemax": 100 }, h("i", { style: `width:${pct}%` })) : null,
    cible ? h("div", { class: "obj-sous" }, atteint ? T("Objectif atteint") : T`${Math.floor(pct)} % · encore ${fmtH(cible - heures)} h`) : null);
}

$("#prForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = f.nextElementSibling, texte = f.texte.value.trim(), lie = norm(f.personne.value);
  err.textContent = "";
  if (!texte) return;
  let membre_id = null;
  if (lie) {
    const trouves = ETAT.membres.filter(x => norm(`${nomComplet(x)}, ${x.ville}`) === lie || norm(nomComplet(x)) === lie);
    if (!trouves.length) { err.textContent = T("Personne introuvable. Choisissez un nom dans la liste, ou laissez vide pour toute l'équipe."); return; }
    if (trouves.length > 1) { err.textContent = T("Plusieurs personnes portent ce nom : choisissez celle de la bonne ville dans la liste."); return; }
    membre_id = trouves[0].id;
  }
  if (await ecrire(e.submitter, () => sb.from("prieres").insert({ membre_id, texte, importunite_cible: entier(f.cible.value) || null, auteur: moi.nom, auteur_id: moi.id, confie_le: aujourdhui() }), ["prieres"], err)) { f.reset(); $("#prNouveau").open = false; }
});

$("#objForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, nom = f.nom.value.trim(), cible = parseFloat(f.cible.value);
  const res = nom && await ecrire(e.submitter, () => sb.from("objectifs").insert({ nom, cible: cible > 0 ? cible : null, cree_par: moi.nom, cree_par_id: moi.id }).select().single(), ["objectifs"], f.nextElementSibling);
  if (!res) return;
  f.reset();
  voirFormObjectif(false);
  choisirObjectif(res.data.id);
  toast(T("Objectif créé."));
});

$("#voirJournal").addEventListener("change", e => { $("#blocJournal").hidden = !e.target.checked; });
const fHeure = $("#heureForm");
fHeure.addEventListener("input", () => {
  const c = fHeure.debut.value && fHeure.fin.value ? creneau(fHeure.date.value || aujourdhui(), fHeure.debut.value, fHeure.fin.value) : null;
  const nb = parseFloat(fHeure.nb.value), duree = nb > 0 ? nb : c?.heures, gens = suisAdmin() ? entier(fHeure.participants.value) : 0, nuit = !(nb > 0) && c?.minuit ? T(", jusqu'au lendemain") : "";
  $("#heureLive").textContent = !duree ? "" : gens ? T`${fmtH(duree)} h × ${pluriel(gens, "participant")} = ${fmtH(duree * gens)} h de prière${nuit}` : T`Durée : ${fmtH(duree)} h${nuit}`;
});
fHeure.addEventListener("submit", async e => {
  e.preventDefault();
  const err = $("#heureLive").nextElementSibling, nb = parseFloat(fHeure.nb.value), d = fHeure.debut.value, f = fHeure.fin.value;
  const ligne = { date_priere: fHeure.date.value, objectif_id: fHeure.objectif.value || null, participants: suisAdmin() ? entier(fHeure.participants.value) : 1, auteur: moi.nom, auteur_id: moi.id };
  err.textContent = "";
  if (!ligne.participants) { err.textContent = T("Indiquez le nombre de participants."); return; }
  if (nb > 0) ligne.heures = nb;
  else if (d && f) {
    const c = creneau(ligne.date_priere, d, f);
    if (!c) { err.textContent = T("Le début et la fin sont identiques."); return; }
    Object.assign(ligne, { heures: Math.round(c.heures * 100) / 100, heure_debut: d, heure_fin: f, debut_le: c.debut.toISOString(), fin_le: c.fin.toISOString() });
  } else { err.textContent = T("Indiquez une heure de début et de fin, ou un nombre d'heures."); return; }
  if (!suisAdmin() && ligne.heures > 24) { err.textContent = T("Un temps de prière ne peut pas dépasser 24 heures."); return; }
  if (await ecrire(e.submitter, () => sb.from("priere_heures").insert(ligne), ["priere_heures"], err)) {
    toast(T`${fmtH(heuresPriees(ligne))} h de prière ajoutées.`);
    fHeure.participants.value = fHeure.nb.value = fHeure.debut.value = fHeure.fin.value = "";
    $("#heureLive").textContent = "";
  }
});
$("#btnResetHeures").addEventListener("click", async e => {
  const btn = e.currentTarget;
  if (await confirmer(T("Remettre toutes les heures à zéro ?"), T`${pluriel(ETAT.priere_heures.length, "temps de prière sera effacé", "temps de prière seront effacés")} définitivement, tous objectifs confondus. Le temps d'importunité est conservé.`, T("Tout effacer")))
    ecrire(btn, () => sb.from("priere_heures").delete().not("id", "is", null), ["priere_heures"]);
});

/* ======================= Jeûne ======================= */
/* Un jeûne n'a pas de dates : il est terminé quand son objectif est atteint.
   Les anciens, créés avec une date de fin, le sont aussi une fois cette date passée. */
const jeuneFini = j => !!(j.nombre && faitsJeune(j.id) >= j.nombre) || !!(j.date_fin && jour(j.date_fin) < aujourdhui());
const typeJeune = j => j.type ? (j.type === "Partiel" ? T("Jeûne partiel") : T("Jeûne complet")) : T("Jeûne partiel ou complet");
const jeunesEnCours = () => ETAT.temps_jeune.filter(j => !jeuneFini(j)).sort(recent("cree_le"));
const rapportsJeune = id => ETAT.jeune_inscrits.filter(x => x.jeune_id === id).sort(recent("cree_le"));
/* Seuls les jeûnes effectués avancent l'objectif, comme dans les totaux. */
const faitsJeune = id => { const l = rapportsJeune(id).filter(x => x.etat === "Effectué"); return somme(l, "partiels") + somme(l, "complets"); };
const barreJeune = j => barreObjectif(faitsJeune(j.id), j.nombre, n => pluriel(n, "jeûne"), T`Objectif du jeûne ${j.titre}`);
const resumeJeune = j => j.nombre ? `${nombre(faitsJeune(j.id))} / ${pluriel(j.nombre, "jeûne")}` : pluriel(faitsJeune(j.id), "jeûne effectué", "jeûnes effectués");
/* Une ligne par personne : ses comptes rendus additionnés. */
function jeuneurs(id) {
  const gens = new Map();
  rapportsJeune(id).forEach(x => { const k = x.auteur_id || x.auteur; gens.set(k, [...(gens.get(k) || []), x]); });
  return [...gens.values()].map(l => {
    const faits = l.filter(x => x.etat === "Effectué"), reste = l.filter(x => x.etat !== "Effectué");
    return { auteur: l[0].auteur, auteur_id: l[0].auteur_id, p: somme(faits, "partiels"), c: somme(faits, "complets"), rp: somme(reste, "partiels"), rc: somme(reste, "complets"),
      etat: l.some(x => x.etat === "En cours") ? "En cours" : faits.length ? "Effectué" : "À venir" };
  }).sort((a, b) => alpha(a.auteur, b.auteur));
}

/* « 2 partiels · 1 complet » */
const detailJeunes = (p, c) => [p ? pluriel(p, "partiel") : "", c ? pluriel(c, "complet") : ""].filter(Boolean).join(" · ");
const ETATS_JEUNE = { "À venir": "var(--st-converti)", "En cours": "var(--warning)", "Effectué": "var(--good)" };

/* Comptes rendus « Effectué » de toute l'équipe. */
function jeunesEffectues() {
  const faits = ETAT.jeune_inscrits.filter(x => x.etat === "Effectué");
  return { p: somme(faits, "partiels"), c: somme(faits, "complets"), personnes: new Set(faits.map(x => x.auteur_id || x.auteur)).size };
}
function afficherJeune() {
  const actuels = jeunesEnCours(), finis = ETAT.temps_jeune.filter(jeuneFini).sort(recent("cree_le")), proch = actuels[0], gens = proch ? jeuneurs(proch.id) : [];
  const { p, c } = jeunesEffectues();
  kpis("#kpiJeune", [
    [T("Jeûnes en cours"), actuels.length, proch ? (actuels.length > 1 ? T`le plus récent : ${proch.titre}` : proch.titre) : T("aucun pour l'instant")],
    [T("Participants"), gens.length, proch ? T`à « ${proch.titre} »` : T("aucun jeûne en cours")],
    [T("Objectif"), proch?.nombre ? `${Math.floor(Math.min(100, faitsJeune(proch.id) / proch.nombre * 100))} %` : "—", proch?.nombre ? T`${nombre(faitsJeune(proch.id))} sur ${pluriel(proch.nombre, "jeûne")}` : T("aucun objectif fixé")],
    [T("Jeûnes effectués"), p + c, detailJeunes(p, c) || T("aucun pour l'instant")]
  ]);
  afficherDiagJeune();
  if (!$("#mRapport").hidden) afficherRapport();
  $("#jeuneAvenir").replaceChildren(...(actuels.length ? actuels.map(carteJeune) : [vide(T("Aucun jeûne en cours pour l'instant."), suisAdmin() ? btnAjouter(T("Définir un jeûne"), "add-jeune") : "")]));
  $("#jeunesPasses").hidden = !finis.length;
  $("#jeunePasse").replaceChildren(...finis.map(carteJeune));
}
/* Diagramme : une barre par temps de jeûne, partiels puis complets. Les 12 plus récents. */
$("#diagEtat").addEventListener("change", afficherDiagJeune);
function afficherDiagJeune() {
  const sel = $("#diagEtat");
  options(sel, [[T("Tous les états"), ""], [T("Déjà effectués"), "Effectué"], [T("En cours"), "En cours"], [T("À venir"), "À venir"]]);
  const utiles = ETAT.jeune_inscrits.filter(x => x.partiels || x.complets), garde = utiles.filter(x => !sel.value || x.etat === sel.value);
  $("#diagJeune").hidden = !utiles.length;
  const data = ETAT.temps_jeune.slice().sort(recent("cree_le")).map(j => {
    const l = garde.filter(x => x.jeune_id === j.id);
    return { j, p: somme(l, "partiels"), c: somme(l, "complets"), n: new Set(l.map(x => x.auteur_id || x.auteur)).size };
  }).filter(d => d.p + d.c).slice(0, 12);
  const max = Math.max(1, ...data.map(d => d.p + d.c));
  const cle = (classe, nom, v) => h("span", null, h("i", { class: classe }), `${nom}${DEUXPTS}`, h("b", null, nombre(v)));
  $("#diagLegende").replaceChildren(cle("partiel", T("Partiels"), somme(data, "p")), cle("complet", T("Complets"), somme(data, "c")));
  $("#diagBarres").replaceChildren(...(data.length ? data.map(d => avecTip(h("li", null,
    h("span", { class: "dj-nom" }, d.j.titre),
    h("span", { class: "dj-piste", "aria-hidden": "true" }, h("span", { style: `width:${(d.p + d.c) / max * 100}%` },
      d.p ? h("i", { class: "partiel", style: `flex:${d.p}` }) : null, d.c ? h("i", { class: "complet", style: `flex:${d.c}` }) : null)),
    h("span", { class: "dj-val" }, detailJeunes(d.p, d.c))), d.j.titre,
    [[T("Partiels"), nombre(d.p)], [T("Complets"), nombre(d.c)], [T("Participants"), nombre(d.n)]])) : [h("li", { class: "muted-line" }, T("Aucun compte rendu dans cette catégorie."))]));
  $("#diagTable").replaceChildren(tableau([T("Jeûne"), T("Partiels"), T("Complets"), T("Total"), T("Participants")], data.map(d => [d.j.titre, d.p, d.c, d.p + d.c, d.n])));
}
function carteJeune(j) {
  const fini = jeuneFini(j), gens = jeuneurs(j.id), fait = faitsJeune(j.id);
  const lignes = h("ul", { class: "jc-liste" }, gens.map(x => {
    const reste = detailJeunes(x.rp, x.rc), faits = detailJeunes(x.p, x.c);
    return h("li", null, avatar(x.auteur, x.auteur_id), h("b", null, x.auteur), faits ? h("span", null, faits) : null,
      reste || !faits ? badge(reste ? `${x.etat === "En cours" ? T("en cours") : T("prévu")}${DEUXPTS}${reste}` : T("participe"), ETATS_JEUNE[x.etat]) : null);
  }));
  return h("article", { class: "jeune-carte" + (fini ? "" : " avenir") },
    h("header", null, h("div", { class: "date-box jeune", "aria-hidden": "true" }, ico("jeune")),
      h("div", { class: "main" }, h("h3", null, j.titre), h("div", { class: "lieu" }, [typeJeune(j), j.forme, T`Défini par ${j.ajoute_par}`].filter(Boolean).join(" · "))),
      suisAdmin() ? h("div", { class: "act" }, btnIcone("modifier", T("Modifier ce jeûne"), () => ouvrirJeune(j)), btnIcone("supprimer", T("Supprimer ce jeûne"), async () => {
        if (await confirmer(T`Supprimer « ${j.titre} » ?`, T("Il disparaîtra pour toute l'équipe, avec les comptes rendus des participants."))) ecrire(null, () => sb.from("temps_jeune").delete().eq("id", j.id), ["temps_jeune", "jeune_inscrits"]);
      })) : null),
    h("div", { class: "jc-corps" },
      h("div", { class: "jc-objectif" },
        j.note ? h("p", { class: "jc-objet" }, h("b", null, T("Objet : ")), j.note) : null,
        h("p", { class: "jc-total" }, h("b", null, nombre(fait)), j.nombre ? ` / ${pluriel(j.nombre, "jeûne")}` : fait > 1 ? T(" jeûnes effectués") : T(" jeûne effectué"),
          !j.nombre && suisAdmin() ? h("button", { class: "lien", type: "button", onclick: () => ouvrirJeune(j, "nombre") }, T("Fixer un objectif")) : null),
        barreJeune(j),
        bouton(T("Faire mon compte rendu"), fini ? "" : "primary", () => ouvrirRapport(j))),
      h("div", { class: "jc-gens" }, !gens.length ? h("p", { class: "muted-line" }, T("Aucun participant pour l'instant."))
        : fini || gens.length > 5 ? h("details", { class: "chiffres" }, h("summary", null, gens.length > 1 ? T`Voir les ${gens.length} participants` : T("Voir le participant")), lignes)
        : [h("h4", null, pluriel(gens.length, "participant")), lignes])));
}
let jeuneEdite = null;
function ouvrirJeune(j, champ) {
  const f = $("#jeuneForm");
  f.reset();
  jeuneEdite = j?.id || null;
  $("#mJeuneT").textContent = j ? T("Modifier le jeûne") : T("Nouveau jeûne");
  if (j) { ["titre", "type", "nombre", "note"].forEach(k => { f[k].value = j[k] || ""; }); }
  $(".err", f).textContent = "";
  ouvrirModal("mJeune", champ && `#jeuneForm [name=${champ}]`);
}
$("#jeuneForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, g = k => f[k].value.trim(), err = $(".err", f), id = jeuneEdite;
  err.textContent = "";
  if (!g("titre")) { err.textContent = T("Indiquez un titre."); return; }
  const ligne = { titre: g("titre"), type: f.type.value, nombre: entier(g("nombre")), note: g("note") };
  if (!await ecrire(e.submitter, () => id ? sb.from("temps_jeune").update(ligne).eq("id", id)
    : sb.from("temps_jeune").insert({ ...ligne, date_debut: aujourdhui(), ajoute_par: moi.nom, ajoute_par_id: moi.id }), ["temps_jeune"], err)) return;
  f.reset();
  fermerTout();
  toast(id ? T("Jeûne mis à jour.") : T("Jeûne enregistré."));
});

/* ---------- Comptes rendus : chacun ajoute les siens, ils s'additionnent ---------- */
let rapportDe = null;           // id du jeûne ouvert
function ouvrirRapport(j) {
  const f = $("#rapportForm");
  f.reset();
  rapportDe = j.id;
  f.etat.value = "Effectué";
  /* Un jeûne d'un seul type ne demande que ce nombre-là. */
  [["partiels", "Complet"], ["complets", "Partiel"]].forEach(([nom, autre]) => { const c = f[nom].closest(".inp"); c.hidden = j.type === autre; c.classList.toggle("full", !!j.type); });
  $(".err", f).textContent = "";
  aideRapport();
  afficherRapport();
  ouvrirModal("mRapport", `#rapportForm [name=${j.type === "Complet" ? "complets" : "partiels"}]`);
}
function aideRapport() {
  $("#rapportAide").textContent = $("#rapportForm").etat.value === "Effectué" ? T("Ajoutez seulement les nouveaux jeûnes : ils s'additionnent aux précédents. Toute l'équipe voit les comptes rendus.")
    : T("L'objectif avancera quand vous indiquerez que c'est effectué. Le nombre est facultatif pour l'instant.");
}
$("#rapportForm").etat.addEventListener("change", aideRapport);
function afficherRapport() {
  const j = ETAT.temps_jeune.find(x => x.id === rapportDe);
  if (!j) return;
  const l = rapportsJeune(j.id), err = $("#rapportForm .err");
  $("#rapportJeune").textContent = `${j.titre} · ${typeJeune(j).toLowerCase()}`;
  $("#rapportObjet").textContent = j.note ? T`Objet : ${j.note}` : "";
  $("#rapportObjectif").replaceChildren(h("b", null, resumeJeune(j)), barreJeune(j) || "");
  $("#rapportTotal").textContent = l.length ? T`Comptes rendus : ${pluriel(jeuneurs(j.id).length, "participant")}` : "";
  $("#rapportListe").replaceChildren(...l.map(x => {
    const mien = x.auteur_id === moi.id, detail = detailJeunes(x.partiels, x.complets) || "participe";
    const fini = mien && x.etat !== "Effectué" && x.partiels + x.complets ? bouton(T("C'est fait"), "sm", () => ecrire(fini, () => sb.from("jeune_inscrits").update({ etat: "Effectué" }).eq("id", x.id), ["jeune_inscrits"], err)) : null;
    return h("li", null, h("span", { class: "j-date" }, fmtCourt(x.cree_le)), h("span", { class: "grow" }, h("b", null, detail), h("br"), x.auteur, x.etat === "Effectué" ? "" : ` · ${enMinuscule(T(x.etat))}`), fini,
      peutCorriger(x.auteur_id) ? btnIcone("supprimer", T`Supprimer ${detail}, ${x.auteur}`, () => ecrire(null, () => sb.from("jeune_inscrits").delete().eq("id", x.id), ["jeune_inscrits"], err)) : null);
  }));
}
$("#rapportForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), id = rapportDe, ligne = { etat: f.etat.value, partiels: entier(f.partiels.value), complets: entier(f.complets.value) };
  err.textContent = "";
  const miens = rapportsJeune(id).filter(x => x.auteur_id === moi.id), nb = ligne.partiels + ligne.complets;
  if (!nb && ligne.etat === "Effectué") { err.textContent = T("Indiquez combien de jeûnes vous avez faits."); return; }
  if (!nb && miens.length) { err.textContent = T("Vous participez déjà à ce jeûne. Indiquez un nombre de jeûnes."); return; }
  // La simple inscription, sans nombre, devient le premier compte rendu.
  const inscrit = miens.find(x => !x.partiels && !x.complets);
  if (!await ecrire(e.submitter, () => inscrit ? sb.from("jeune_inscrits").update({ ...ligne, cree_le: new Date().toISOString() }).eq("id", inscrit.id)
    : sb.from("jeune_inscrits").insert({ ...ligne, jeune_id: id, auteur: moi.nom, auteur_id: moi.id }), ["jeune_inscrits"], err)) return;
  f.reset();
  fermerTout();
  const j = ETAT.temps_jeune.find(x => x.id === id);
  toast(!nb ? T("Votre participation est enregistrée.") : T`Compte rendu ajouté : ${detailJeunes(ligne.partiels, ligne.complets)}.${j && ligne.etat === "Effectué" ? T` Total : ${resumeJeune(j)}.` : ""}`);
});

/* ======================= Évangélisation ======================= */
const stat = (val, lab) => h("div", { class: val ? "stat" : "stat nul" }, h("b", null, nombre(val)), h("span", null, T(lab)));
const boiteDate = iso => { const d = dateObj(iso); return h("div", { class: "date-box" }, h("b", null, d ? d.getDate() : "—"), h("span", null, d ? d.toLocaleDateString(LOC, { month: "short" }) : ""), d && d.getFullYear() !== new Date().getFullYear() ? h("small", null, d.getFullYear()) : null); };

const endroitAction = x => x.en_ligne ? T("En ligne") : x.ville;
/* Les fruits d'une action. Les anciennes sorties gardent leurs rencontres et leurs décisions. */
const FRUITS = [["participants", "participant"], ["equipe", "frères et sœurs", "frères et sœurs"], ["restaurations", "restauration"], ["conversions", "conversion"], ["baptemes", "baptême"]];
const ANCIENS_FRUITS = [["contacts", "rencontre"], ["decisions", "décision"]];
const resumeAction = x => [...FRUITS, ...ANCIENS_FRUITS].filter(([k]) => entier(x[k])).slice(0, 3).map(([k, un, pl]) => pluriel(entier(x[k]), un, pl)).join(" · ") || T("aucun chiffre indiqué");

function afficherEvangelisation() {
  const liste = ETAT.sorties.slice().sort((a, b) => recent("date_sortie")(a, b) || recent("cree_le")(a, b)), nb = liste.length;
  const mois = liste.filter(x => jour(x.date_sortie).slice(0, 7) === moisCourant()), enLigne = liste.filter(x => x.en_ligne).length, nbVilles = new Set(liste.filter(x => !x.en_ligne).map(x => x.ville)).size;
  const ceMois = k => { const n = somme(mois, k); return n ? T`dont ${nombre(n)} ce mois-ci` : T("aucune ce mois-ci"); };
  kpis("#kpiSorties", [
    [T("Actions"), nb, nb ? [nbVilles ? T`dans ${pluriel(nbVilles, "ville")}` : "", enLigne ? T`${nombre(enLigne)} en ligne` : ""].filter(Boolean).join(" · ") : T("aucune enregistrée")],
    [T("Participants"), somme(liste, "participants"), T`${nombre(somme(liste, "equipe"))} frères et sœurs`],
    [T("Conversions"), somme(liste, "conversions"), ceMois("conversions")],
    [T("Restaurations"), somme(liste, "restaurations"), ceMois("restaurations")],
    [T("Baptêmes"), somme(liste, "baptemes"), ceMois("baptemes").replace("aucune", "aucun")]
  ]);
  afficherActionsAnnees();
  $("#sortieList").classList.toggle("liste-actions", nb > 0);
  $("#sortieList").replaceChildren(...(nb ? [teteActions(), ...liste.map(carteSortie)] : [vide(T("Aucune action enregistrée pour l'instant."), suisAdmin() && btnAjouter(T("Nouvelle action"), "add-sortie"))]));
}
/* Totaux de chaque année, jusqu'à l'année en cours. */
const MESURES = [[T("Actions"), "actions"], [T("Participants"), "participants"], [T("Frères et sœurs"), "equipe"], [T("Conversions"), "conversions"], [T("Restaurations"), "restaurations"], [T("Baptêmes"), "baptemes"]];
$("#actionMesure").addEventListener("change", afficherActionsAnnees);
function actionsParAnnee() {
  const l = ETAT.sorties.map(x => ({ ...x, actions: 1, annee: Number(jour(x.date_sortie).slice(0, 4)) })).filter(x => x.annee), data = [];
  if (l.length) {
    const annees = l.map(x => x.annee), max = Math.max(new Date().getFullYear(), ...annees);
    for (let y = Math.max(Math.min(...annees), max - 60); y <= max; y++) { const ici = l.filter(x => x.annee === y); data.push({ annee: y, ...Object.fromEntries(MESURES.map(([, k]) => [k, somme(ici, k)])) }); }
  }
  return data;
}
function afficherActionsAnnees() {
  const sel = $("#actionMesure"), data = actionsParAnnee();
  options(sel, MESURES);
  histogramme($("#actionAnSvg"), data.map(d => ({ annee: d.annee, nb: d[sel.value] })), MESURES.find(m => m[1] === sel.value)[0], nombre);
  $("#actionAnTable").replaceChildren(...(data.length ? data.slice().reverse().map(d => h("section", { class: "bilan" }, h("h3", null, d.annee),
    d.actions ? h("div", { class: "stats" }, MESURES.map(([nom, k]) => stat(d[k], nom))) : h("p", { class: "muted-line" }, T("Aucune action cette année-là.")))) : [h("div", { class: "muted-line" }, T("Aucune action enregistrée pour l'instant."))]));
}
/* Grand écran : les noms des colonnes une seule fois, en haut de la liste. */
const teteActions = () => h("div", { class: "tete-actions", "aria-hidden": "true" }, h("span", null, T("Date")), h("span", null, T("Lieu")),
  h("div", null, FRUITS.map(([, un, pl]) => h("span", null, (t => t[0].toUpperCase() + t.slice(1))(T(pl || un + "s"))))));
function carteSortie(x) {
  const anciens = ANCIENS_FRUITS.filter(([k]) => entier(x[k])).map(([k, un, pl]) => { const n = entier(x[k]); return `${nombre(n)} ${n > 1 ? pl || un + "s" : un}`; });
  return h("article", { class: "sortie action" }, boiteDate(x.date_sortie),
    h("div", { class: "main" }, h("h3", null, endroitAction(x)), h("div", { class: "lieu" }, [x.lieu, ...anciens, T`ajouté par ${x.ajoute_par}`].filter(Boolean).join(" · "))),
    suisAdmin() ? h("div", { class: "act" }, btnIcone("modifier", T("Modifier cette action"), () => ouvrirSortie(x)), btnIcone("supprimer", T("Supprimer cette action"), async () => {
      if (await confirmer(T("Supprimer cette action ?"), T`${endroitAction(x)}, le ${fmtDate(x.date_sortie)}.`)) ecrire(null, () => sb.from("sorties").delete().eq("id", x.id), ["sorties"]);
    })) : null,
    h("div", { class: "stats" }, FRUITS.map(([k, un, pl]) => { const n = entier(x[k]); return stat(n, n > 1 ? pl || un + "s" : un); })),
    x.note ? h("p", { class: "note-txt" }, x.note) : null);
}
let sortieEditee = null;
/* En ligne : pas de ville, et le lieu devient la plateforme. */
function majEndroit() {
  const f = $("#sortieForm"), ligne = f.endroit.value === "ligne";
  $("#actionVille").hidden = ligne;
  f.ville.required = !ligne;
  if (ligne) $(".ville-pays", f).hidden = true; else majPaysVille(f);
  $("#actionLieu").classList.toggle("full", ligne);
  $("#actionLieu span").textContent = ligne ? T("Plateforme (facultatif)") : T("Lieu (facultatif)");
  f.lieu.placeholder = ligne ? T("Zoom, WhatsApp, Facebook…") : T("Quartier, place, campus…");
}
$$("[name=endroit]", $("#sortieForm")).forEach(r => r.addEventListener("change", majEndroit));
function ouvrirSortie(x) {
  const f = $("#sortieForm");
  f.reset();
  sortieEditee = x?.id || null;
  $("#mSortieT").textContent = x ? T("Modifier l'action") : T("Nouvelle action");
  remplirVilles(f, x?.ville);
  f.endroit.value = x?.en_ligne ? "ligne" : "ville";
  majEndroit();
  f.date.value = x ? jour(x.date_sortie) : aujourdhui();
  if (x) ["lieu", "note", ...FRUITS.map(k => k[0])].forEach(k => { f[k].value = x[k] || ""; });
  $(".err", f).textContent = "";
  ouvrirModal("mSortie");
}
$("#sortieForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), g = k => f[k].value.trim(), en_ligne = f.endroit.value === "ligne";
  e.submitter.disabled = true;
  const choix = en_ligne ? { ville: "" } : await villeChoisie(f).catch(x => ({ erreur: traduire(x) }));
  e.submitter.disabled = false;
  if (choix.erreur) { err.textContent = choix.erreur; return; }
  const ligne = { date_sortie: g("date"), en_ligne, ville: choix.ville, lieu: g("lieu"), note: g("note"), ...Object.fromEntries(FRUITS.map(([k]) => [k, entier(g(k))])) };
  if (!await ecrire(e.submitter, () => sortieEditee ? sb.from("sorties").update(ligne).eq("id", sortieEditee)
    : sb.from("sorties").insert({ ...ligne, ajoute_par: moi.nom, ajoute_par_id: moi.id }), ["villes", "sorties"], err)) return;
  f.reset();
  fermerTout();
  toast(sortieEditee ? T("Action mise à jour.") : T("Action enregistrée."));
});

/* ======================= Retraites ======================= */
function afficherRetraites() {
  const auj = aujourdhui(), fin = r => r.date_fin || r.date_debut;
  const avenir = ETAT.retraites.filter(r => fin(r) >= auj).sort((a, b) => a.date_debut.localeCompare(b.date_debut)), passees = ETAT.retraites.filter(r => fin(r) < auj).sort(recent("date_debut"));
  const total = ETAT.retraites.length, proch = avenir[0];
  kpis("#kpiRetraites", [
    [T("Prochaine retraite"), proch ? fmtCourt(proch.date_debut) : "—", proch ? [proch.titre, proch.lieu].filter(Boolean).join(" · ") : T("à planifier")],
    [T("Retraites vécues"), passees.length, passees.length ? T`${nombre(somme(passees, "participants"))} participations` : T("aucune pour l'instant")],
    [T("Conversions"), somme(passees, "conversions"), T("pendant les retraites")],
    [T("Baptêmes"), somme(passees, "baptemes"), T("pendant les retraites")]
  ]);
  afficherDossiers();
  $("#avenirPanel").hidden = !avenir.length;
  $("#retraiteAvenir").replaceChildren(...avenir.map((r, i) => carteRetraite(r, i === 0)));
  $("#retraitePasse").replaceChildren(...(passees.length ? passees.map(r => carteRetraite(r, false))
    : [total ? vide(T("Aucune retraite passée pour l'instant.")) : vide(T("Aucune retraite enregistrée pour l'instant."), suisAdmin() && btnAjouter(T("Nouvelle retraite"), "add-retraite"))]));
}
/* ---------- Photos : un dossier par retraite ---------- */
const photosDe = r => (Array.isArray(r.images) ? r.images : []).filter(photoSure);
let tousDossiers = false, albumId = null, photoVue = null;     // photoVue : adresse de la photo en grand
function afficherDossiers() {
  const l = ETAT.retraites.filter(r => photosDe(r).length).sort(recent("date_debut")), court = 8;
  $("#dossiersPanel").hidden = !l.length;
  $("#dossiersPhotos").replaceChildren(...(tousDossiers ? l : l.slice(0, court)).map(r => {
    const p = photosDe(r);
    return h("button", { class: "dossier", type: "button", onclick: () => ouvrirAlbum(r.id) },
      h("span", { class: "dos-image" }, h("img", { src: p[0], alt: "", loading: "lazy" })),
      h("b", null, r.titre || T("Retraite")), h("small", null, `${fmtDate(r.date_debut)} · ${pluriel(p.length, "photo")}`));
  }), ...(l.length > court ? [h("button", { class: "lien", type: "button", onclick: () => { tousDossiers = !tousDossiers; afficherDossiers(); } }, tousDossiers ? T("Voir moins") : T`Voir les ${l.length} dossiers`)] : []));
  if (!$("#mPhotos").hidden) afficherAlbum();
}
function ouvrirAlbum(id) {
  albumId = id; photoVue = null;
  $("#mPhotosErr").textContent = "";
  afficherAlbum();
  ouvrirModal("mPhotos");
}
function voirPhoto(url, cible = ".al-suiv") {
  const avant = photoVue;
  photoVue = url;
  $("#mPhotosErr").textContent = "";
  afficherAlbum();
  const vignettes = $$("#albumCorps .al-grille button");
  (url ? $(cible, $("#albumCorps")) || $(".al-retour", $("#albumCorps")) : vignettes.find(b => b.dataset.url === avant) || $("#mPhotos [data-close]"))?.focus();
}
function pasPhoto(n) {
  const p = photosDe(ETAT.retraites.find(x => x.id === albumId) || {});
  if (p.length > 1) voirPhoto(p[(p.indexOf(photoVue) + n + p.length) % p.length], n < 0 ? ".al-prec" : ".al-suiv");
}
function afficherAlbum() {
  const r = ETAT.retraites.find(x => x.id === albumId);
  if (!r) return fermerTout();
  const p = photosDe(r), i = p.indexOf(photoVue), droit = suisAdmin();
  if (i < 0) photoVue = null;
  $("#mPhotosT").textContent = r.titre || T("Retraite");
  $("#mPhotosInfo").textContent = [fmtDate(r.date_debut), r.lieu, pluriel(p.length, "photo")].filter(Boolean).join(" · ");
  $("#albumCorps").replaceChildren(...(photoVue ? [
    h("div", { class: "al-grande" }, h("img", { src: photoVue, alt: T`${r.titre}, photo ${i + 1}` })),
    h("div", { class: "al-barre" },
      bouton([ico("dossier"), T("Retour au dossier")], "sm al-retour", () => voirPhoto(null)),
      p.length > 1 ? h("div", { class: "al-nav" }, btnIcone("chevron", T("Photo précédente"), () => pasPhoto(-1), "al-prec"), h("span", { role: "status" }, `${i + 1} / ${p.length}`), btnIcone("chevron", T("Photo suivante"), () => pasPhoto(1), "al-suiv")) : null,
      h("a", { class: "btn sm", href: `${photoVue}?download=${nomDossier(r.titre, r.date_debut)}-${i + 1}.jpg`, target: "_blank", rel: "noopener" }, ico("telecharger"), T("Télécharger")),
      droit ? btnIcone("supprimer", T("Supprimer cette photo"), () => supprimerPhoto(r, photoVue)) : null)
  ] : [
    p.length ? h("div", { class: "al-grille" }, p.map((url, n) => h("button", { type: "button", "data-url": url, "aria-label": T`Voir la photo ${n + 1}`, onclick: () => voirPhoto(url) }, h("img", { src: url, alt: "", loading: "lazy" })))) : vide(T("Ce dossier est vide.")),
    droit ? h("div", { class: "al-ajout" }, bouton([ico("plus"), T("Ajouter des photos")], "primary", () => $("#albumFichiers").click(), { id: "btnAlbumAjout" }), h("p", { class: "consigne" }, T("JPEG, PNG ou WebP. La position GPS est retirée avant l'envoi. Assurez-vous que les personnes visibles sont d'accord."))) : null
  ]).filter(Boolean));
}
async function supprimerPhoto(r, url) {
  if (!await confirmer(T("Supprimer cette photo ?"), T("Cette action est définitive."))) return;
  const p = photosDe(r), suite = p[p.indexOf(url) + 1] || p[p.indexOf(url) - 1] || null;
  if (!await ecrire(null, () => sb.from("retraites").update({ images: r.images.filter(x => x !== url) }).eq("id", r.id), ["retraites"], $("#mPhotosErr"))) return;
  effacerPhotos([url]);
  if (!$("#mPhotos").hidden && albumId === r.id) voirPhoto(suite);
}
$("#albumFichiers").addEventListener("change", async e => {
  const fichiers = [...e.target.files], r = ETAT.retraites.find(x => x.id === albumId), nouvelles = [], btn = $("#btnAlbumAjout");
  e.target.value = "";
  if (!fichiers.length || !r) return;
  btn.textContent = T("Envoi des photos…");
  const ok = await ecrire(btn, async () => {
    await envoyerPhotos(fichiers, nouvelles, dossierPhotos(r, r.titre, r.date_debut));
    const actuelles = ETAT.retraites.find(x => x.id === r.id)?.images;
    return sb.from("retraites").update({ images: [...(Array.isArray(actuelles) ? actuelles : []), ...nouvelles] }).eq("id", r.id);
  }, ["retraites"], $("#mPhotosErr"));
  if (ok) toast(T`${pluriel(nouvelles.length, "photo ajoutée", "photos ajoutées")} au dossier.`); else effacerPhotos(nouvelles);
  if (!$("#mPhotos").hidden) afficherAlbum();
});
document.addEventListener("keydown", e => {
  if ($("#mPhotos").hidden || !photoVue || !$("#mQuestion").hidden) return;
  if (e.key === "ArrowLeft") pasPhoto(-1);
  if (e.key === "ArrowRight") pasPhoto(1);
});
/* Dans le stockage aussi : un dossier par retraite, « 2025-04-18-retraite-de-paques-1a2b3c4d ». */
const nomDossier = (titre, date) => `${jour(date)}-${(titre || "").normalize("NFD").replace(/[^\w\s-]/g, "").trim().toLowerCase().replace(/[\s_-]+/g, "-").slice(0, 50) || "retraite"}`;
function dossierPhotos(r, titre, date) {
  const base = CONFIG.url + "/storage/v1/object/public/retraites/", deja = photosDe(r || {}).find(u => u.startsWith(base) && u.slice(base.length).includes("/"));
  return deja ? deja.slice(base.length).split("/")[0] : `${nomDossier(titre, date)}-${crypto.randomUUID().slice(0, 8)}`;
}

function carteRetraite(r, prochaine) {
  const periode = r.date_fin && r.date_fin !== r.date_debut ? T`Du ${fmtDate(r.date_debut)} au ${fmtDate(r.date_fin)}` : fmtDate(r.date_debut);
  const chiffres = [["participants", r.participants], [T("invités"), r.invites], ["conversions", r.conversions], [T("baptêmes"), r.baptemes]].filter(([, v]) => Number(v) > 0);
  const photos = photosDe(r);
  return h("article", { class: "retraite" + (prochaine ? " prochaine" : "") },
    h("div", { class: "top" }, boiteDate(r.date_debut),
      h("div", { class: "main" }, prochaine ? h("span", { class: "pill" }, T("Prochaine retraite")) : null, h("h3", null, r.titre || T("Retraite")), h("div", { class: "meta" }, [periode, r.lieu].filter(Boolean).join(" · "))),
      suisAdmin() ? h("div", { class: "act" }, btnIcone("modifier", T("Modifier cette retraite"), () => ouvrirRetraite(r)), btnIcone("supprimer", T("Supprimer cette retraite"), async () => {
        if (!await confirmer(T`Supprimer « ${r.titre} » ?`, photos.length ? T("Ses photos seront effacées aussi.") : T("Cette action est définitive."))) return;
        if (await ecrire(null, () => sb.from("retraites").delete().eq("id", r.id), ["retraites"])) effacerPhotos(photos);
      })) : null),
    r.theme ? h("p", { class: "theme" }, h("b", null, T("Thème : ")), r.theme) : null,
    r.note ? h("p", { class: "rnote" }, r.note) : null,
    chiffres.length ? h("div", { class: "stats" }, chiffres.map(([l, v]) => stat(v, l))) : null,
    photos.length ? bouton([ico("dossier"), T("Dossier photos"), h("small", null, pluriel(photos.length, "photo"))], "ouvre-dossier", () => ouvrirAlbum(r.id)) : null,
    h("div", { class: "foot" }, T`ajouté par ${r.ajoute_par}`));
}

let retraiteEditee = null, photosGardees = [];
function ouvrirRetraite(r) {
  const f = $("#retraiteForm");
  f.reset();
  retraiteEditee = r;
  photosGardees = r && Array.isArray(r.images) ? [...r.images] : [];
  $("#mRetraiteT").textContent = r ? T("Modifier la retraite") : T("Nouvelle retraite");
  f.debut.value = r ? jour(r.date_debut) : "";
  if (r) { f.fin.value = jour(r.date_fin); ["titre", "lieu", "participants", "invites", "conversions", "baptemes", "theme", "note"].forEach(k => { f[k].value = r[k] || ""; }); }
  afficherPhotosGardees();
  $(".err", f).textContent = "";
  ouvrirModal("mRetraite");
}
function afficherPhotosGardees() {
  const visibles = photosGardees.filter(photoSure);
  $("#photosActuellesWrap").hidden = !visibles.length;
  $("#photosActuelles").replaceChildren(...visibles.map(url => h("div", { class: "edit-photo" }, h("img", { src: url, alt: "", loading: "lazy" }),
    h("button", { type: "button", "aria-label": T("Retirer cette photo"), title: T("Retirer cette photo"), onclick: () => { photosGardees = photosGardees.filter(x => x !== url); $("#retraiteForm").dataset.modifie = "1"; afficherPhotosGardees(); } }, ico("fermer")))));
}

async function lirePhoto(fichier) {
  try { return await createImageBitmap(fichier, { imageOrientation: "from-image" }); }
  catch (e) { throw new Error(T`« ${fichier.name} » n'est pas une photo lisible. Utilisez JPEG, PNG ou WebP.`); }
}
const enJpeg = c => new Promise((ok, non) => c.toBlob(b => b ? ok(b) : non(new Error(T("Photo illisible."))), "image/jpeg", .85));
/* Redessine la photo : 2 000 px au plus, et plus aucune métadonnée (date, GPS…). */
async function preparerPhoto(fichier) {
  const img = await lirePhoto(fichier);
  const k = Math.min(1, 2000 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const x = c.getContext("2d");
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(img, 0, 0, c.width, c.height);
  img.close();
  return enJpeg(c);
}
async function envoyerPhotos(fichiers, urls, dossier) {
  for (const fichier of fichiers) {
    const chemin = `${dossier}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from("retraites").upload(chemin, await preparerPhoto(fichier), { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw error;
    urls.push(sb.storage.from("retraites").getPublicUrl(chemin).data.publicUrl);
  }
}
/* Une photo retirée du site doit aussi disparaître du stockage. */
async function effacerPhotos(urls) {
  const base = CONFIG.url + "/storage/v1/object/public/retraites/", noms = urls.filter(u => typeof u === "string" && u.startsWith(base)).map(u => decodeURIComponent(u.slice(base.length)));
  if (!noms.length) return;
  const { error } = await sb.storage.from("retraites").remove(noms);
  if (error) console.warn(T("Photos non effacées du stockage"), error);
}
$("#retraiteForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, g = k => f[k].value.trim(), err = $(".err", f), btn = e.submitter, r = retraiteEditee, nouvelles = [];
  err.textContent = "";
  if (g("fin") && g("fin") < g("debut")) { err.textContent = T("La date de fin doit suivre la date de début."); return; }
  const libelle = btn.textContent;
  if (f.images.files.length) btn.textContent = T("Envoi des photos…");
  const ok = await ecrire(btn, async () => {
    await envoyerPhotos([...f.images.files], nouvelles, dossierPhotos(r, g("titre"), g("debut")));
    const ligne = { titre: g("titre"), lieu: g("lieu"), date_debut: g("debut"), date_fin: g("fin") || null, participants: entier(g("participants")), invites: entier(g("invites")),
      conversions: entier(g("conversions")), baptemes: entier(g("baptemes")), theme: g("theme"), note: g("note"), images: [...photosGardees, ...nouvelles] };
    return r ? sb.from("retraites").update(ligne).eq("id", r.id) : sb.from("retraites").insert({ ...ligne, ajoute_par: moi.nom, ajoute_par_id: moi.id });
  }, ["retraites"], err);
  btn.textContent = libelle;
  if (!ok) { effacerPhotos(nouvelles); return; }
  if (r) effacerPhotos((Array.isArray(r.images) ? r.images : []).filter(u => !photosGardees.includes(u)));
  f.reset();
  fermerTout();
  toast(r ? T("Retraite mise à jour.") : T("Retraite enregistrée."));
});

/* ======================= Réunions visio ======================= */
/* La salle elle-même est dans visio.js. */
const DUREES = [30, 45, 60, 90, 120, 180, 240, 480];
const fmtDuree = m => m < 60 ? T`${m} min` : `${Math.floor(m / 60)} h${m % 60 ? " " + String(m % 60).padStart(2, "0") : ""}`;
const finReunion = r => new Date(r.debut_le).getTime() + r.duree * 60000;
const etatReunion = r => Date.now() >= finReunion(r) ? "passee" : Date.now() >= new Date(r.debut_le) ? "encours" : "avenir";

/* Mêmes horaires que la fonction rejoindre_visio de la base, qui a le dernier mot. */
const visioOuverte = r => Date.now() >= new Date(r.debut_le) - 15 * 60000 && Date.now() < finReunion(r) + 60 * 60000;
const boutonVisio = (r, classe) => visioOuverte(r) && h("button", { class: classe, type: "button", "aria-label": T`Rejoindre la réunion ${r.titre}`, onclick: () => ouvrirVisio(r) }, T("Rejoindre"));

let etatsAffiches = "";
const etatsReunions = () => ETAT.reunions.map(r => r.id + etatReunion(r) + visioOuverte(r)).join();
function afficherReunions() {
  etatsAffiches = etatsReunions();
  const debut = r => new Date(r.debut_le), passees = ETAT.reunions.filter(r => etatReunion(r) === "passee").sort((a, b) => debut(b) - debut(a));
  const avenir = ETAT.reunions.filter(r => etatReunion(r) !== "passee").sort((a, b) => debut(a) - debut(b));
  $("#reunionAvenir").replaceChildren(...(avenir.length ? avenir.map(carteReunion) : [vide(T("Aucune réunion prévue pour l'instant."), btnAjouter(T("Planifier une réunion"), "add-reunion"))]));
  $("#reunionsPassees").hidden = !passees.length;
  $("#reunionPasse").replaceChildren(...passees.map(carteReunion));
}
/* « En cours » et « Passées » changent avec l'heure, sans qu'aucune donnée n'arrive. */
setInterval(() => { if (moi?.valide && etatsReunions() !== etatsAffiches) { afficherReunions(); afficherAccueil(); } }, 20000);

function carteReunion(r) {
  const etat = etatReunion(r), d = dateObj(r.debut_le);
  return h("article", { class: "sortie reunion" + (etat === "passee" ? "" : " avenir") }, boiteDate(r.debut_le),
    h("div", { class: "main" }, etat === "encours" ? h("span", { class: "pill" }, T("En cours")) : null, h("h3", null, r.titre),
      h("div", { class: "lieu" }, [`${d.toLocaleDateString(LOC, { weekday: "long" })}, ${fmtHeure(r.debut_le)}`, fmtDuree(r.duree), T`organisée par ${r.ajoute_par}`].join(" · "))),
    visioOuverte(r) ? boutonVisio(r, "btn primary") : etat === "avenir" ? h("span", { class: "ouverture" }, T("Ouvre 15 min avant")) : null,
    peutCorriger(r.ajoute_par_id) ? h("div", { class: "act" }, btnIcone("modifier", T("Modifier cette réunion"), () => ouvrirReunion(r)), btnIcone("supprimer", T("Supprimer cette réunion"), async () => {
      if (await confirmer(T`Supprimer « ${r.titre} » ?`, T("Elle disparaîtra pour toute l'équipe."))) ecrire(null, () => sb.from("reunions").delete().eq("id", r.id), ["reunions"]);
    })) : null,
    r.note ? h("p", { class: "note-txt" }, r.note) : null);
}

let reunionEditee = null;
function ouvrirReunion(r) {
  const f = $("#reunionForm"), d = r && new Date(r.debut_le);
  f.reset();
  reunionEditee = r?.id || null;
  $("#mReunionT").textContent = r ? T("Modifier la réunion") : T("Nouvelle réunion");
  options(f.duree, [...new Set([...DUREES, r?.duree || 60])].sort((a, b) => a - b).map(m => [fmtDuree(m), String(m)]), String(r?.duree || 60));
  f.date.value = r ? isoJour(d) : aujourdhui();
  if (r) { f.heure.value = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; ["titre", "note"].forEach(k => { f[k].value = r[k] || ""; }); }
  $(".err", f).textContent = "";
  ouvrirModal("mReunion");
}
$("#btnVisioDirecte").addEventListener("click", async e => {
  const res = await ecrire(e.currentTarget, () => sb.from("reunions").insert({ titre: T`Réunion de ${moi.nom.split(" ")[0]}`, debut_le: new Date().toISOString(), duree: 60, note: "", ajoute_par: moi.nom, ajoute_par_id: moi.id }).select().single(), ["reunions"]);
  if (res?.data) ouvrirVisio(res.data);
});
$("#reunionForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, g = k => f[k].value.trim(), err = $(".err", f), id = reunionEditee, debut = new Date(`${g("date")}T${g("heure")}`);
  err.textContent = "";
  if (!g("titre")) { err.textContent = T("Indiquez un titre."); return; }
  if (isNaN(debut)) { err.textContent = T("Vérifiez la date et l'heure."); return; }
  const ligne = { titre: g("titre"), debut_le: debut.toISOString(), duree: Number(f.duree.value), note: g("note") };
  if (!id && etatReunion(ligne) === "passee") { err.textContent = T("Cette date est déjà passée."); return; }
  if (!await ecrire(e.submitter, () => id ? sb.from("reunions").update(ligne).eq("id", id)
    : sb.from("reunions").insert({ ...ligne, ajoute_par: moi.nom, ajoute_par_id: moi.id }), ["reunions"], err)) return;
  f.reset();
  fermerTout();
  toast(id ? T("Réunion mise à jour.") : T("Réunion enregistrée."));
});
