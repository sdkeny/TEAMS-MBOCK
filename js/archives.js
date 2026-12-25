"use strict";
/* =======================================================================
   TEAMS MBOCK — archives : ce que l'équipe a vécu, année par année
   Rien n'est recopié : chaque donnée est rangée dans son année d'après sa date.
   ======================================================================= */
let anArchive = null;                   // année choisie ; null = la dernière année passée
let anAffiche = 0;
const archivesOuvertes = new Set();     // parties dépliées, gardées quand la page se met à jour
const jourLocal = iso => isoJour(new Date(iso));
const jourJeune = j => jour(j.date_debut) || jourLocal(j.cree_le);
const faitsDates = () => ETAT.jeune_inscrits.filter(x => x.etat === "Effectué").map(x => ({ ...x, date: jourLocal(x.cree_le) }));

function anneesArchives() {
  const ceci = new Date().getFullYear();
  const dates = [...ETAT.sorties.map(x => x.date_sortie), ...ETAT.retraites.map(x => x.date_debut), ...tousLesTemps().map(x => x.date), ...ETAT.importunites.map(x => jourLocal(x.cree_le)),
    ...ETAT.temps_jeune.map(jourJeune), ...faitsDates().map(x => x.date), ...ETAT.prieres.map(x => x.exauce_le), ...ETAT.reunions.map(x => jourLocal(x.debut_le))].map(d => Number(jour(d).slice(0, 4)));
  const ch = chiffres();
  return [...new Set([ceci, ...dates, ...ch.arrivees.keys(), ...ch.departs.keys(), ...ETAT.assemblees.map(a => a.annee_creation)])].filter(a => a > 1900 && a <= ceci).sort((a, b) => b - a);
}
/* Tout ce qui porte une date de l'année `an`, du plus récent au plus ancien. */
function anneeArchive(an) {
  const dans = d => jour(d).slice(0, 4) === String(an), tri = (l, cle) => l.slice().sort((a, b) => cle(b).localeCompare(cle(a)));
  const evo = parAnnee().filter(d => d.annee <= an).pop(), faits = faitsDates().filter(x => dans(x.date)), asm = ETAT.assemblees.filter(a => a.annee_creation);
  return {
    an, personnes: evo?.val || 0, arrivees: evo?.annee === an ? evo.nb : 0, departs: evo?.annee === an ? evo.partis : 0,
    asmTotal: asm.filter(a => a.annee_creation <= an).length, asmCreees: asm.filter(a => a.annee_creation === an).sort((a, b) => alpha(a.nom, b.nom)),
    sorties: tri(ETAT.sorties.filter(x => dans(x.date_sortie)), x => jour(x.date_sortie)), retraites: tri(ETAT.retraites.filter(x => dans(x.date_debut)), x => jour(x.date_debut)),
    temps: tousLesTemps().filter(x => dans(x.date)), importunites: ETAT.importunites.filter(x => dans(jourLocal(x.cree_le))),
    confies: ETAT.prieres.filter(x => dans(x.confie_le)).length, exauces: tri(ETAT.prieres.filter(x => x.exauce && dans(x.exauce_le)), x => jour(x.exauce_le)),
    faits, partiels: somme(faits, "partiels"), complets: somme(faits, "complets"), jeunes: tri(ETAT.temps_jeune.filter(j => dans(jourJeune(j)) || faits.some(x => x.jeune_id === j.id)), jourJeune),
    reunions: tri(ETAT.reunions.filter(x => dans(jourLocal(x.debut_le)) && etatReunion(x) === "passee"), x => x.debut_le)
  };
}
/* « +3 par rapport à 2024 » ; rien tant que l'année d'avant est vide. */
function ecartArchive(n, avant, an, ecrire = nombre) {
  if (!avant) return n ? "" : T("aucune donnée cette année-là");
  const e = n - avant;
  return Math.abs(e) < .01 ? T`autant qu'en ${an - 1}` : T`${(e > 0 ? "+" : "−") + ecrire(Math.abs(e))} par rapport à ${an - 1}`;
}
const detailJeuneArchive = (a, j) => { const l = a.faits.filter(x => x.jeune_id === j.id); return { p: somme(l, "partiels"), c: somme(l, "complets"), gens: new Set(l.map(x => x.auteur_id || x.auteur)).size }; };

function partieArchive(cle, icone, titre, nb, contenu) {
  if (!nb) return null;
  return h("details", { class: "panel arc-partie", open: archivesOuvertes.has(cle), ontoggle: e => archivesOuvertes[e.target.open ? "add" : "delete"](cle) },
    h("summary", null, ico(icone), h("h2", null, titre), h("b", null, nombre(nb)), ico("chevron")), h("div", { class: "arc-liste" }, contenu));
}
const ligneArchive = (iso, titre, detail, note) => h("div", { class: "evt" }, boiteDate(iso), h("div", { class: "body" }, h("b", null, titre), h("div", { class: "pl-who" }, detail), note ? h("p", { class: "arc-note" }, note) : null));

function afficherArchives() {
  const annees = anneesArchives(), ceci = new Date().getFullYear();
  if (!annees.includes(anArchive)) anArchive = null;
  const an = anArchive ?? (annees.find(a => a < ceci) || ceci), a = anneeArchive(an), av = anneeArchive(an - 1);
  $("#arcAnnees").replaceChildren(...annees.map(y => h("button", { type: "button", "aria-pressed": String(y === an), onclick: () => { anArchive = y; afficherArchives(); $("#arcAnnees [aria-pressed=true]")?.focus({ preventScroll: true }); } },
    y, y === ceci ? h("small", null, T("en cours")) : null)));
  anAffiche = an;
  $("#arcTitre").textContent = T`L'année ${an}`;
  const heures = totalHeures(a.temps), faits = a.partiels + a.complets, types = [[T("Partiels"), a.partiels, "var(--j-partiel)"], [T("Complets"), a.complets, "var(--j-complet)"]];
  $("#arcBilan").replaceChildren(
    blocBilan("effectifs", T("Équipe"), a.personnes, an === ceci ? T("personnes aujourd'hui") : T("personnes en fin d'année"), null, [
      [T("Arrivées"), a.arrivees], [T("Départs"), a.departs], [T("Assemblées de maison"), a.asmTotal], [T("Assemblées créées"), a.asmCreees.length]]),
    blocBilan("evangelisation", T("Actions"), a.sorties.length, ecartArchive(a.sorties.length, av.sorties.length, an), barresMois(a.sorties.map(x => ({ date: jour(x.date_sortie), n: 1 })), v => pluriel(v, "action"), an),
      MESURES.slice(1).map(([nom, k]) => [nom, somme(a.sorties, k)])),
    blocBilan("prier", T("Prière"), `${fmtTotalH(heures)} h`, ecartArchive(heures, totalHeures(av.temps), an, n => `${fmtTotalH(n)} h`), barresMois(a.temps.map(x => ({ date: x.date, n: x.h })), v => `${fmtH(v)} h`, an), [
      [T("Importunité"), T`${nombre(somme(a.importunites, "nombre"))} fois`], [T("Temps d'importunité"), fmtDuree(somme(a.importunites, "minutes"))], [T("Sujets confiés"), a.confies], [T("Sujets exaucés"), a.exauces.length]]),
    blocBilan("jeune", T("Jeûnes effectués"), faits, ecartArchive(faits, av.partiels + av.complets, an), barresMois(a.faits.map(x => ({ date: x.date, n: (x.partiels || 0) + (x.complets || 0) })), v => pluriel(v, "jeûne"), an), [
      ...types, [T("Participants"), new Set(a.faits.map(x => x.auteur_id || x.auteur)).size]]));
  const parties = [
    partieArchive("actions", "evangelisation", T("Actions évangéliques"), a.sorties.length, a.sorties.map(x => ligneArchive(x.date_sortie, [endroitAction(x), x.lieu].filter(Boolean).join(" · "),
      [...FRUITS, ...ANCIENS_FRUITS].filter(([k]) => entier(x[k])).map(([k, un, pl]) => pluriel(entier(x[k]), un, pl)).join(" · ") || T("aucun chiffre indiqué"), x.note))),
    partieArchive("retraites", "retraites", T("Retraites"), a.retraites.length, a.retraites.map(r => carteRetraite(r, false))),
    partieArchive("jeunes", "jeune", T("Jeûnes"), a.jeunes.length, a.jeunes.map(j => { const d = detailJeuneArchive(a, j); return ligneArchive(jourJeune(j), j.titre, [detailJeunes(d.p, d.c), pluriel(d.gens, "participant")].filter(Boolean).join(" · "), j.note); })),
    partieArchive("exauces", "prier", T("Sujets exaucés"), a.exauces.length, a.exauces.map(p => ligneArchive(p.exauce_le, p.texte, T`Importunité : ${resumeImportunite(p)}`))),
    partieArchive("assemblees", "accueil", T("Assemblées créées"), a.asmCreees.length, a.asmCreees.map(x => h("div", { class: "evt" }, h("div", { class: "body" }, h("b", null, x.nom), h("div", { class: "pl-who" }, x.ville))))),
    partieArchive("reunions", "reunions", T("Réunions"), a.reunions.length, a.reunions.map(r => ligneArchive(r.debut_le, r.titre, `${fmtHeure(r.debut_le)} · ${fmtDuree(r.duree)}`)))
  ].filter(Boolean);
  $("#arcParties").replaceChildren(...(parties.length ? parties : [vide(T("Pas de détail enregistré pour cette année."))]));
}

/* ---------- L'année en PDF, pour les administrateurs ---------- */
$("#btnArcPdf").addEventListener("click", () => {
  const an = anAffiche, a = anneeArchive(an), heures = totalHeures(a.temps), faits = a.partiels + a.complets;
  const mois = (titre, lignes) => rapGraphe(T`${titre}, par mois`, svg => histogramme(svg, douzeMois(lignes, an), titre, v => nombre(Math.round(v)), 12));
  imprimerRapport(T`L'année ${an}`, T("Archives de l'équipe"),
    rapKpis([[T("Équipe"), nombre(a.personnes), `${pluriel(a.arrivees, "arrivée")}, ${pluriel(a.departs, "départ")}`], [T("Assemblées"), nombre(a.asmTotal), T`dont ${nombre(a.asmCreees.length)} en ${an}`],
      [T("Actions"), nombre(a.sorties.length), pluriel(somme(a.sorties, "conversions"), "conversion")], [T("Prière"), `${fmtTotalH(heures)} h`, T`${nombre(somme(a.importunites, "nombre"))} fois en importunité`], [T("Jeûnes"), nombre(faits), detailJeunes(a.partiels, a.complets)]]),
    rapPartie(T("En un coup d'œil"), "", rapDuo(mois(T("Actions évangéliques"), a.sorties.map(x => ({ date: jour(x.date_sortie), n: 1 }))), mois(T("Heures priées"), a.temps.map(x => ({ date: x.date, n: x.h }))),
      mois(T("Jeûnes effectués"), a.faits.map(x => ({ date: x.date, n: (x.partiels || 0) + (x.complets || 0) }))), mois(T("Importunité"), a.importunites.map(x => ({ date: jourLocal(x.cree_le), n: x.nombre || 0 }))))),
    a.sorties.length ? rapPartie(T("Actions évangéliques"), pluriel(a.sorties.length, "action"), rapTableActions(a.sorties)) : null,
    a.retraites.length ? rapPartie(T("Retraites"), pluriel(a.retraites.length, "retraite"), rapTableRetraites(a.retraites)) : null,
    a.jeunes.length ? rapPartie(T("Jeûnes"), "", rapTable([T("Jeûne"), T("Participants"), T("Partiels"), T("Complets"), T("Total")], a.jeunes.map(j => { const d = detailJeuneArchive(a, j); return [j.titre, d.gens, d.p, d.c, d.p + d.c]; }))) : null,
    a.exauces.length ? rapPartie(T("Sujets exaucés"), "", rapTable([T("Sujet"), T("Exaucé le")], a.exauces.map(p => [p.texte, fmtDate(p.exauce_le)]))) : null,
    a.asmCreees.length ? rapPartie(T("Assemblées créées"), "", rapTable([T("Assemblée"), T("Ville")], a.asmCreees.map(x => [x.nom, x.ville]))) : null);
});
