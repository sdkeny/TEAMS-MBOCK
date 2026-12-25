"use strict";
/* =======================================================================
   TEAMS MBOCK — compte, administration, temps réel, connexion, démarrage
   ======================================================================= */

/* ======================= En-tête & rendu global ======================= */
const enAttente = p => p.valide === false && !p.ferme_le;
function afficherEntete() {
  $("#meName").textContent = moi.nom;
  const pastille = avatar(moi.nom, moi.id);
  pastille.id = "meAv";
  $("#meAv").replaceWith(pastille);
  $$(".admin-only").forEach(n => { n.hidden = !suisAdmin(); });
  $$(".super-only").forEach(n => { n.hidden = !suisSuper(); });
  options($("#dlNoms"), ETAT.membres.map(m => `${nomComplet(m)}, ${m.ville}`).sort(alpha).map(n => [n, n]));

  const attente = suisAdmin() ? ETAT.profils.filter(enAttente).length : 0;
  $("#meBadge").hidden = !attente;
  $("#meBadge").textContent = attente;
  $(".who").setAttribute("aria-label", T("Compte et données") + (attente ? T`, ${pluriel(attente, "demande")} d'accès en attente` : ""));
  const b = $("#bandeau");
  b.hidden = baseAJour;
  if (!baseAJour) b.replaceChildren(h("span", null, suisAdmin()
    ? T("La base de données n'est pas à jour : relancez le script supabase/installation.sql dans Supabase. D'ici là, certaines actions seront refusées.")
    : T`Une mise à jour est en cours : certaines actions peuvent être refusées. Prévenez ${CONFIG.superAdmin}.`));
}

function afficherPresence() {
  const gens = enLigne.slice().sort((a, b) => alpha(a.nom, b.nom));
  $("#live").className = "presence-dot " + liaison;
  $("#presenceTxt").textContent = liaison === "off" ? T("Hors ligne") : liaison === "wait" ? T("Connexion…") : gens.length ? T`${gens.length} en ligne` : T("En direct");
  $("#presencePop").replaceChildren(
    liaison === "off" ? h("p", null, T("La liaison en direct est coupée. Vos saisies restent possibles ; celles des autres apparaîtront au retour de la liaison.")) : "",
    ...(gens.length ? gens.map(p => h("div", { class: "pp-row" }, avatar(p.nom, p.id), p.nom, moi && p.id === moi.id ? h("small", null, "vous") : null))
      : [h("p", null, T("Aucun membre en ligne à afficher."))]));
}
function ouvrirPresence(oui) { $("#presencePop").hidden = !oui; $("#presenceBtn").setAttribute("aria-expanded", oui); }
$("#presenceBtn").addEventListener("click", () => ouvrirPresence($("#presencePop").hidden));
document.addEventListener("click", e => { if (!e.target.closest("#presence")) ouvrirPresence(false); });
document.addEventListener("keydown", e => { if (e.key === "Escape") ouvrirPresence(false); });

function toutAfficher() {
  if (!moi?.valide) return;
  afficherEntete();
  afficherPresence();
  afficherAccueil();
  afficherEffectifs();
  afficherPrier();
  afficherJeune();
  afficherEvangelisation();
  afficherRetraites();
  afficherReunions();
  afficherCalendrier();
  afficherArchives();
  if (!$("#mData").hidden) afficherDonnees();
  if (ficheOuverte) membre(ficheOuverte) ? ouvrirFiche(ficheOuverte) : fermerTout();
}
/* Une rafale d'événements temps réel ne provoque qu'un seul rendu. */
let rendu = null;
const planifierRendu = () => { clearTimeout(rendu); rendu = setTimeout(toutAfficher, 80); };

/* ======================= Compte et données ======================= */
async function ouvrirDonnees() {
  afficherDonnees();
  ouvrirModal("mData", "#btnMdp");
  if (suisAdmin()) { await Promise.all([chargerComptes(), charger("profils").catch(() => {})]); if (!$("#mData").hidden) { afficherEntete(); afficherDonnees(); } }
}
function afficherDonnees() {
  const aPhoto = !!ETAT.profils.find(p => p.id === moi.id)?.photo;
  $("#accPhoto").replaceChildren(avatar(moi.nom, moi.id, "xl"));
  $("#btnPhoto").textContent = aPhoto ? T("Changer la photo") : T("Ajouter une photo");
  $("#btnPhotoRetirer").hidden = !aPhoto;
  $("#accNom").textContent = moi.nom;
  $("#accMail").textContent = moi.email || "";
  $("#accRole").textContent = suisSuper() ? T("Administrateur principal") : suisAdmin() ? T("Administrateur") : T("Membre");
  const fiche = maFiche(), complet = !!fiche?.tel;
  $("#accInfos").textContent = fiche ? [`${fiche.ville}, ${nomPays(paysDe(fiche.ville))}`, T(fiche.statut || ""), nomAssemblee(assemblee(fiche.assemblee_id)) && T`assemblée ${nomAssemblee(assemblee(fiche.assemblee_id))}`, fiche.tel || T("téléphone à compléter")].filter(Boolean).join(" · ") : T("Votre ville et votre statut ne sont pas renseignés : vous n'êtes pas encore sur la carte.");
  $("#btnInfos").textContent = complet ? T("Modifier mes informations") : T("Compléter mes informations");
  $("#btnInfos").classList.toggle("primary", !complet);
  if (!suisAdmin()) return;
  afficherComptes();
  afficherConservation();
}

function afficherComptes() {
  const mails = new Map(comptes.map(c => [c.id, c]));
  const liste = ETAT.profils.map(p => ({ ...mails.get(p.id), ...p })), admins = liste.filter(p => p.role !== "membre").length;
  $("#adminCount").textContent = pluriel(liste.length, "compte");
  $("#chkValidation").checked = ETAT.parametres.find(p => p.cle === "validation_comptes")?.valeur !== "non";
  const rang = p => enAttente(p) ? 0 : p.ferme_le ? 4 : p.role === "super" ? 1 : p.role === "admin" ? 2 : 3;
  const limite = Date.now() - 365 * 864e5;

  $("#comptesListe").replaceChildren(...liste.sort((a, b) => rang(a) - rang(b) || alpha(a.nom, b.nom)).map(p => {
    const fiche = ETAT.membres.find(m => m.compte_id === p.id);
    const inactif = p.vu_le && new Date(p.vu_le) < limite, moiMeme = p.id === moi.id, agir = !moiMeme && p.role !== "super" && (p.role === "membre" || suisSuper());
    const etat = enAttente(p) ? T("En attente") : p.valide === false ? T("Accès fermé") : { super: T("Principal"), admin: T("Admin") }[p.role];
    const rpc = (texte, classe, question, fn, args, fait) => {
      const b = bouton(texte, "sm " + classe, async () => {
        if (question && !await confirmer(...question)) return;
        if (!await ecrire(b, () => sb.rpc(fn, args))) return;
        if (fn === "supprimer_compte") effacerPhotoProfil(p.photo);
        toast(fait);
        await chargerComptes();
        rafraichir("profils", "membres");
      });
      return b;
    };
    const actions = !agir ? [] : p.valide === false ? [
      rpc(T("Ouvrir l'accès"), "primary", null, "definir_acces", { cible: p.id, ouvert: true }, T`${p.nom} peut maintenant se connecter.`),
      rpc("Supprimer", "danger", [T`Supprimer le compte de ${p.nom} ?`, enAttente(p) ? T("Sa demande et la fiche créée à l'inscription seront effacées.") : T("Ses saisies éventuelles restent, signées de son nom.")], "supprimer_compte", { cible: p.id }, T("Compte supprimé."))
    ] : [
      suisSuper() ? boutonRole(p, admins) : null,
      bouton(T("Mot de passe"), "sm", () => reinitMdp(p)),
      p.role === "membre" ? rpc(T("Fermer l'accès"), "danger", [T`Fermer l'accès de ${p.nom} ?`, T("Cette personne ne pourra plus rien lire ni écrire. Vous pourrez rouvrir son accès à tout moment."), T("Fermer l'accès")],
        "definir_acces", { cible: p.id, ouvert: false }, T("Accès fermé.")) : null
    ];
    return h("div", { class: "adm-row" }, avatar(p.nom, p.id, "lg"),
      h("div", { class: "grow" }, h("b", null, p.nom), etat ? h("span", { class: "pill" + (p.valide === false ? " alerte" : "") }, etat) : null, moiMeme ? h("small", null, " vous") : null,
        h("div", { class: "adm-sous" }, [p.email, fiche ? `${fiche.ville}, ${nomPays(paysDe(fiche.ville))}` : "", T(fiche?.statut || ""), nomAssemblee(assemblee(fiche?.assemblee_id)), inactif ? T`inactif depuis le ${fmtDate(p.vu_le)}` : p.vu_le ? T`vu le ${fmtCourt(p.vu_le)}` : "", p.valide === false && p.cree_le ? T`inscrit le ${fmtCourt(p.cree_le)}` : ""].filter(Boolean).join(" · "))),
      h("div", { class: "act" }, actions));
  }));
}
function boutonRole(p, admins) {
  const estAdmin = p.role === "admin", plein = !estAdmin && admins >= CONFIG.maxAdmins;
  const b = bouton(estAdmin ? T("Retirer admin") : T("Nommer admin"), "sm", async () => {
    if (!await demander(estAdmin ? { titre: T`Retirer le rôle d'administrateur à ${p.nom} ?`, texte: T("Son compte de membre reste actif."), oui: T("Retirer le rôle") }
      : { titre: T`Nommer ${p.nom} administrateur ?`, texte: T("Cette personne pourra exporter les données, valider des comptes, supprimer des fiches et saisir les heures de prière d'un groupe."), oui: T("Nommer administrateur") })) return;
    ecrire(b, () => sb.from("profils").update({ role: estAdmin ? "membre" : "admin" }).eq("id", p.id), ["profils"]);
  }, { disabled: plein, title: plein ? T`Maximum atteint : ${CONFIG.maxAdmins} administrateurs.` : null });
  return b;
}
$("#chkValidation").addEventListener("change", async e => {
  const c = e.target;
  if (!c.checked && !await confirmer(T("Ne plus valider les nouveaux comptes ?"), T("Toute personne qui trouve l'adresse du site pourra créer un compte et lire aussitôt le nom des membres, les sujets de prière et les comptes rendus."), T("Ne plus valider"))) { c.checked = true; return; }
  const ok = await ecrire(c, () => sb.from("parametres").upsert({ cle: "validation_comptes", valeur: c.checked ? "oui" : "non", maj_par: moi.nom, maj_le: new Date().toISOString() }, { onConflict: "cle" }), ["parametres"]);
  if (!ok) c.checked = !c.checked;
});

function mdpProvisoire() {
  const tire = (t, n) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => t[x % t.length]).join("");
  return `${tire("abcdefghjkmnpqrstuvwxyz", 4)}-${tire("abcdefghjkmnpqrstuvwxyz", 4)}-${tire("23456789", 4)}`;
}
async function reinitMdp(p) {
  const nouveau = await demander({ titre: T`Nouveau mot de passe pour ${p.nom}`, oui: T("Enregistrer"), controle: erreurMdp,
    texte: T("Un mot de passe provisoire est proposé ; vous pouvez le modifier. Les appareils de cette personne seront déconnectés."), champ: { label: T("Mot de passe provisoire"), valeur: mdpProvisoire() } });
  if (!nouveau || !await ecrire(null, () => sb.rpc("admin_reinit_mdp", { cible: p.id, nouveau }))) return;
  await demander({ titre: T("Mot de passe enregistré"), oui: T("Fermer"), info: true, champ: { label: T`À transmettre à ${p.nom}`, valeur: nouveau },
    texte: T("Transmettez-le de vive voix ou par message privé, et demandez-lui de le changer depuis son compte. Il ne sera plus affiché.") });
}
$("#btnMdp").addEventListener("click", async () => {
  const nouveau = await demander({ titre: T("Changer mon mot de passe"), texte: T("Au moins 10 caractères, avec des lettres et des chiffres."), oui: T("Enregistrer"), controle: erreurMdp,
    champ: { label: T("Nouveau mot de passe"), type: "password" } });
  if (nouveau && await ecrire($("#btnMdp"), () => sb.auth.updateUser({ password: nouveau }))) toast(T("Mot de passe modifié."));
});

/* ---------- Mes informations : pays, ville, statut ---------- */
const maFiche = () => ETAT.membres.filter(m => m.compte_id === moi.id).sort((a, b) => (a.cree_le || "").localeCompare(b.cree_le || ""))[0];
$("#btnInfos").addEventListener("click", async () => {
  const f = $("#infosForm"), m = maFiche();
  f.reset();
  $(".err", f).textContent = "";
  $("#infosDemenage").hidden = !m;
  f.demenage.max = aujourdhui();
  if (m) f.pays.value = paysDe(m.ville);
  ouvrirModal("mInfos", "#infosForm [name=pays]");
  await remplirVillesDe(f, m?.ville);
  remplirAssemblees(f, m?.assemblee_id);
  if (m) {
    f.statut.value = m.statut;                       // « Rétrograde » n'est pas proposé : la personne choisit
    if (f.statut.selectedIndex < 0) f.statut.value = "";
    separerTel(f, m.tel);
    f.accord.checked = m.consentement;
    ["date_conversion", "annee_conversion", "annee_integration"].forEach(k => { f[k].value = m[k] || ""; });
  }
});
$("#infosAnnuler").addEventListener("click", () => { $("#infosForm").reset(); ouvrirDonnees(); });
$("#infosForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, err = $(".err", f), btn = e.submitter;
  err.textContent = "";
  btn.disabled = true;
  const infos = await infosDeclarees(f);
  btn.disabled = false;
  if (infos.erreur) { err.textContent = infos.erreur; return; }
  if (!await ecrire(btn, () => sb.rpc("completer_ma_fiche", { infos: { ...infos, statut: f.statut.value, accord: f.accord.checked,
    demenage_le: f.demenage.value, assemblee_id: f.assemblee.value, date_conversion: f.date_conversion.value, annee_conversion: f.annee_conversion.value, annee_integration: f.annee_integration.value } }), ["villes", "membres", "passages"], err)) return;
  f.reset();
  if (!$("#mInfos").hidden) ouvrirDonnees();
  toast(T("Vos informations sont enregistrées."));
});

/* ---------- Photo de profil ---------- */
/* cadre : l'image choisie, le point visé (x, y, en pixels de l'image) et le zoom. */
let cadre = null;
const coteCadre = () => Math.min(cadre.img.width, cadre.img.height) / cadre.zoom;
function dessinerCadre(c = $("#photoCadre")) {
  if (!cadre) return;
  const cote = coteCadre(), borne = (v, max) => Math.min(Math.max(v, cote / 2), max - cote / 2);
  cadre.x = borne(cadre.x, cadre.img.width);
  cadre.y = borne(cadre.y, cadre.img.height);
  const x = c.getContext("2d");
  x.imageSmoothingQuality = "high";
  x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
  x.drawImage(cadre.img, cadre.x - cote / 2, cadre.y - cote / 2, cote, cote, 0, 0, c.width, c.height);
}
function zoomerCadre(z) {
  if (!cadre) return;
  cadre.zoom = Math.min(4, Math.max(1, z));
  $("#photoZoom").value = cadre.zoom;
  dessinerCadre();
}
async function effacerPhotoProfil(chemin) {
  if (!chemin) return;
  const { error } = await sb.storage.from("profils").remove([chemin]);
  if (error) console.warn(T("Photo de profil non effacée du stockage"), error);
}
$("#btnPhoto").addEventListener("click", () => $("#fichierPhoto").click());
$("#fichierPhoto").addEventListener("change", async e => {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier) return;
  let img;
  try { img = await lirePhoto(fichier); } catch (x) { return informer(T("Photo non lisible"), x.message); }
  if (!moi?.valide) return img.close();
  cadre?.img.close();
  cadre = { img, x: img.width / 2, y: img.height / 2, zoom: 1 };
  $("#mPhoto .err").textContent = "";
  ouvrirModal("mPhoto", "#photoZoom");
  zoomerCadre(1);
});
$("#photoZoom").addEventListener("input", e => zoomerCadre(Number(e.target.value)));
$("#photoCadre").addEventListener("wheel", e => { e.preventDefault(); zoomerCadre(cadre.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
$("#photoCadre").addEventListener("pointerdown", e => e.currentTarget.setPointerCapture(e.pointerId));
$("#photoCadre").addEventListener("pointermove", e => {
  if (!cadre || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
  const k = coteCadre() / e.currentTarget.clientWidth;
  cadre.x -= e.movementX * k;
  cadre.y -= e.movementY * k;
  dessinerCadre();
});
$("#photoCadre").addEventListener("keydown", e => {
  const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (!d || !cadre) return;
  e.preventDefault();
  cadre.x += d[0] * coteCadre() / 20;
  cadre.y += d[1] * coteCadre() / 20;
  dessinerCadre();
});
$("#photoAnnuler").addEventListener("click", ouvrirDonnees);
/* Redessinée en 320 px : légère, et sans aucune métadonnée (date, GPS…). */
$("#photoEnregistrer").addEventListener("click", async e => {
  if (!cadre) return;
  const c = h("canvas", { width: 320, height: 320 }), ancienne = ETAT.profils.find(p => p.id === moi.id)?.photo, chemin = `${moi.id}/${crypto.randomUUID()}.jpg`;
  dessinerCadre(c);
  const ok = await ecrire(e.currentTarget, async () => {
    const { error } = await sb.storage.from("profils").upload(chemin, await enJpeg(c), { contentType: "image/jpeg", cacheControl: "31536000" });
    return error ? { error } : sb.rpc("definir_photo", { chemin });
  }, ["profils"], $("#mPhoto .err"));
  if (!ok) { effacerPhotoProfil(chemin); return; }
  effacerPhotoProfil(ancienne);
  if (!$("#mPhoto").hidden) ouvrirDonnees();
  toast(T("Photo de profil enregistrée."));
});
$("#btnPhotoRetirer").addEventListener("click", async e => {
  const b = e.currentTarget, ancienne = ETAT.profils.find(p => p.id === moi.id)?.photo;
  if (!await confirmer(T("Retirer votre photo ?"), T("Vos initiales s'afficheront à la place."), T("Retirer"))) return;
  if (!await ecrire(b, () => sb.rpc("definir_photo", { chemin: null }), ["profils"])) return;
  effacerPhotoProfil(ancienne);
  toast(T("Photo de profil retirée."));
});

/* ---------- Conservation : fiches sans activité ---------- */
function derniereActivite(m) {
  return [m.date_rencontre, m.cree_le, m.maj_le, ...commentairesDe(m.id).map(c => c.cree_le), ...prieresDe(m.id).flatMap(p => [p.confie_le, p.exauce_le])].filter(Boolean).map(jour).sort().at(-1) || "";
}
function afficherConservation() {
  const d = new Date();
  d.setMonth(d.getMonth() - CONFIG.conservation);
  const limite = isoJour(d), vieilles = ETAT.membres.map(m => [m, derniereActivite(m)]).filter(([, a]) => a && a < limite).sort((a, b) => a[1].localeCompare(b[1]));
  const sansAccord = ETAT.membres.filter(m => !m.consentement && (m.nom || m.tel || m.email || m.note));
  $("#conservation").replaceChildren(
    h("p", { class: "m-hint" }, vieilles.length ? T`${pluriel(vieilles.length, "fiche")} sans activité depuis plus de ${CONFIG.conservation} mois : ouvrez-les pour les mettre à jour ou les supprimer.` : T`Aucune fiche sans activité depuis plus de ${CONFIG.conservation} mois.`),
    ...vieilles.slice(0, 20).map(([m, a]) => h("div", { class: "adm-row" }, h("button", { class: "lien grow", type: "button", onclick: () => ouvrirFiche(m.id) }, nomComplet(m)), h("span", { class: "adm-sous" }, `${m.ville} · ${fmtDate(a)}`))),
    sansAccord.length ? h("p", { class: "m-hint" }, T`${pluriel(sansAccord.length, "fiche contient", "fiches contiennent")} des coordonnées sans accord enregistré.`) : "");
}

/* ---------- Export et restauration ---------- */
function telecharger(nom, texte, type) {
  const url = URL.createObjectURL(new Blob([texte], { type }));
  h("a", { href: url, download: nom }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
$("#btnExportJson").addEventListener("click", () => {
  if (!suisAdmin()) return;
  const { parametres, ...donnees } = ETAT;
  telecharger(`teams-mbock-${aujourdhui()}.json`, JSON.stringify({ application: "teams-mbock", version: VERSION_BASE, exporte_le: new Date().toISOString(), ...donnees }, null, 2), "application/json");
});
/* Excel exécuterait une cellule qui commence par = + - @ : on la neutralise.
   Un numéro de téléphone est écrit ="06…" pour garder son zéro et son +. */
function cellule(v, tel) {
  let t = String(v ?? "");
  if (tel && /^\+?[\d\s().-]+$/.test(t)) t = `="${t}"`;
  else if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
  return `"${t.replace(/"/g, '""')}"`;
}
$("#btnExportCsv").addEventListener("click", () => {
  if (!suisAdmin()) return;
  const entete = [T("Prénom"), T("Nom"), T("Ville"), T("Pays"), T("Statut"), T("Téléphone"), T("E-mail"), T("Premier contact"), T("Rencontre avec le Seigneur"), T("Arrivée dans l'équipe"), T("Départ de l'équipe"), T("Villes précédentes"), T("Assemblée de maison"), T("Accord recueilli le"), T("Ajouté par"), T("Contexte"), T("Sujets de prière en cours"), T("Sujets exaucés"), T("Commentaires")];
  const lignes = ETAT.membres.slice().sort((a, b) => alpha(a.ville, b.ville) || alpha(nomComplet(a), nomComplet(b))).map(m => {
    const p = prieresDe(m.id);
    return [m.prenom, m.nom, m.ville, nomPays(paysDe(m.ville)), T(m.statut || ""), m.tel, m.email, jour(m.date_rencontre), jour(m.date_conversion) || m.annee_conversion, m.annee_integration, jour(m.parti_le),
      passagesDe(m.id).map(x => `${x.ville} (${periode(x.annee_debut, x.fin_le)})`).join(" | "), nomAssemblee(assemblee(m.assemblee_id)), m.consentement_le, m.ajoute_par, m.note,
      p.filter(x => !x.exauce).map(x => x.texte).join(" | "), p.filter(x => x.exauce).map(x => x.texte).join(" | "), commentairesDe(m.id).length].map((v, i) => cellule(v, i === 5)).join(";");
  });
  telecharger(`fiches-teams-mbock-${aujourdhui()}.csv`, "﻿" + [entete.map(x => cellule(x)).join(";"), ...lignes].join("\r\n"), "text/csv;charset=utf-8");
});
/* Droit d'accès : tout ce que l'équipe conserve sur une personne. */
function exporterFiche(m) {
  const { id, ajoute_par_id, ...fiche } = m;
  telecharger(`fiche-${norm(nomComplet(m)).replace(/[^a-z0-9]+/g, "-")}.json`, JSON.stringify({ fiche, assemblee_de_maison: nomAssemblee(assemblee(m.assemblee_id)),
    villes_precedentes: passagesDe(m.id).map(p => ({ ville: p.ville, annee_debut: p.annee_debut, fin_le: p.fin_le })),
    jeunes: m.compte_id ? ETAT.jeune_inscrits.filter(x => x.auteur_id === m.compte_id).map(x => [x, ETAT.temps_jeune.find(j => j.id === x.jeune_id)]).filter(x => x[1]).map(([x, j]) => ({ titre: j.titre, compte_rendu_le: x.cree_le, etat: x.etat, partiels: x.partiels, complets: x.complets })) : [],
    commentaires: commentairesDe(m.id).map(c => ({ date: c.cree_le, auteur: c.auteur, texte: c.texte })),
    prieres: prieresDe(m.id).map(p => ({ confie_le: p.confie_le, texte: p.texte, exauce_le: p.exauce_le, importunite: importunite(p.id), importunite_minutes: tempsImportunite(p.id), importunite_objectif: p.importunite_cible || null })) }, null, 2), "application/json");
}
$("#btnImport").addEventListener("click", () => $("#fichierImport").click());
$("#fichierImport").addEventListener("change", async e => {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier) return;
  let d;
  try { d = JSON.parse(await fichier.text()); } catch (x) { d = null; }
  if (!d || !Array.isArray(d.membres) || !Array.isArray(d.villes)) return informer(T("Fichier non reconnu"), T("Choisissez une sauvegarde JSON exportée depuis ce site."));
  if (!await demander({ titre: T("Restaurer cette sauvegarde ?"), oui: T("Restaurer"),
    texte: T`${fichier.name} contient ${pluriel(d.membres.length, "fiche")}. Ce qui manque dans la base sera ajouté ; rien de ce qui existe ne sera modifié. Les fiches supprimées depuis cette sauvegarde reviendront.` })) return;
  const { profils, parametres, ...donnees } = d;
  const res = await ecrire($("#btnImport"), () => sb.rpc("importer_sauvegarde", { donnees }), TABLES);
  if (res) informer(T("Restauration terminée"), res.data ? `${pluriel(res.data, "élément ajouté", "éléments ajoutés")}.` : T("Tout était déjà dans la base : rien n'a été ajouté."));
});

/* ======================= Temps réel ======================= */
let canal = null, canalPresence = null;
function appliquer(table, ev) {
  const liste = ETAT[table], k = cleDe(table);
  if (ev.eventType === "DELETE") ETAT[table] = liste.filter(x => x[k] !== ev.old[k]);
  else {
    const i = liste.findIndex(x => x[k] === ev.new[k]);
    if (i >= 0) liste[i] = ev.new; else liste.push(ev.new);
  }
  if (table === "profils") { const avant = suisAdmin(); majMoi(); if (moi && (!moi.valide || suisAdmin() !== avant)) location.reload(); }   // les droits ont changé
}
function annoncer(table, n) {
  if (n.ajoute_par_id === moi.id || n.auteur_id === moi.id) return;
  const b = t => h("b", null, t), m = membre(n.membre_id);
  ({
    membres: () => n.compte_id ? (suisAdmin() && enAttente(ETAT.profils.find(p => p.id === n.compte_id) || {}) ? null : toast(b(nomComplet(n)), T` vient de s'inscrire, ${n.ville}.`)) : toast(b(n.ajoute_par), T(" a ajouté "), b(nomComplet(n)), `, ${n.ville}.`),
    prieres: () => toast(T("Nouveau sujet de prière"), m ? [T(" pour "), b(nomComplet(m))] : "", "."),
    commentaires: () => toast(b(n.auteur), T(" a commenté"), m ? [T(" la fiche de "), b(nomComplet(m))] : "", "."),
    assemblees: () => toast(b(n.ajoute_par), T(" a créé l'assemblée de maison "), b(n.nom), `, ${n.ville}.`),
    temps_jeune: () => toast(b(n.ajoute_par), T(" a défini un jeûne : "), b(n.titre), "."),
    sorties: () => toast(b(n.ajoute_par), T(" a enregistré une action évangélique, "), b(endroitAction(n)), "."),
    retraites: () => toast(b(n.ajoute_par), T(" a ajouté la retraite "), b(n.titre), "."),
    reunions: () => toast(b(n.ajoute_par), ...(etatReunion(n) === "encours" ? [T(" a démarré la réunion "), b(n.titre), "."] : [T(" a prévu la réunion "), b(n.titre), T`, le ${fmtCourt(n.debut_le)} à ${fmtHeure(n.debut_le)}.`])),
    profils: () => { if (suisAdmin() && n.valide === false) { toast(b(n.nom), T(" demande un accès.")); chargerComptes(); } }
  })[table]?.();
}
function ecouter() {
  arreterEcoute();
  canal = sb.channel("teams-mbock");
  TABLES.filter(t => !tablesAbsentes.has(t)).forEach(table => canal.on("postgres_changes", { event: "*", schema: "public", table }, ev => {
    appliquer(table, ev);
    if (ev.eventType === "INSERT") annoncer(table, ev.new);
    planifierRendu();
  }));
  let coupe = false;
  canal.subscribe(st => {
    liaison = st === "SUBSCRIBED" ? "on" : /ERROR|TIMED_OUT|CLOSED/.test(st) ? "off" : "wait";
    afficherPresence();
    if (liaison === "off") coupe = true;
    else if (liaison === "on" && coupe) { coupe = false; resynchroniser(); }   // rattrape ce qui a été manqué
  });

  /* Canal privé : seuls les comptes validés y voient les noms. */
  const p = canalPresence = sb.channel("presence-mbock", { config: { private: true, presence: { key: moi.id } } });
  p.on("presence", { event: "sync" }, () => {
    const vus = new Map();
    Object.values(p.presenceState()).flat().forEach(x => { if (x.id) vus.set(x.id, ETAT.profils.find(q => q.id === x.id)?.nom || x.nom || T("Membre")); });
    enLigne = [...vus].map(([id, nom]) => ({ id, nom }));
    afficherPresence();
  });
  p.subscribe(st => { if (st === "SUBSCRIBED") p.track({ id: moi.id, nom: moi.nom }); });
}
function arreterEcoute() {
  if (canal) sb.removeChannel(canal);
  if (canalPresence) sb.removeChannel(canalPresence);
  canal = canalPresence = null;
  enLigne = [];
}
/* Un onglet en veille peut manquer des événements : on resynchronise au retour. */
let dernierSync = 0;
async function resynchroniser() {
  if (!moi?.valide || Date.now() - dernierSync < 20000) return;
  dernierSync = Date.now();
  try { await chargerTout(); if (moi && !moi.valide) return location.reload(); toutAfficher(); } catch (e) { console.warn(e); }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") resynchroniser(); });
addEventListener("online", resynchroniser);

/* ======================= Authentification ======================= */
const form = nom => $(`#lock [data-form="${nom}"]`);
function ongletAuth(nom) {
  $$("#lock [data-form]").forEach(f => { f.hidden = f.dataset.form !== nom; $(".err", f).textContent = ""; $(".err", f).className = "err"; });
  $$("#authTabs .tab").forEach(t => { t.classList.toggle("on", t.dataset.auth === nom); t.setAttribute("aria-pressed", t.dataset.auth === nom); });
  $("#authTabs").hidden = nom === "reset" || nom === "attente";
  $("#attente").hidden = nom !== "attente";
  if (nom === "signup") { if (!form(nom).ville.value) remplirVillesDe(form(nom)); chargerAssembleesInscription(); }
  (nom === "attente" ? $("#attenteVerifier") : $("input", form(nom))).focus();
}
/* Inscription : un dirigeant nomme son assemblée, les autres choisissent la leur. */
let assembleesInscription = null, listeEssayee = false;
function majInscription() {
  const f = form("signup"), rep = f.dirigeant.value, oui = rep === "oui", non = rep === "non";
  $(".si-dirigeant", f).hidden = !oui;
  $(".si-membre", f).hidden = !non;
  f.assembleeNom.required = oui;
  f.statut.required = f.assemblee.required = non;
  const ici = cleVille(f.ville.value), ordre = a => cleVille(a.ville.replace(/ \(.*\)$/, "")) === ici ? 0 : 1;
  options(f.assemblee, [[listeEssayee ? T("Choisir…") : T("Chargement…"), ""], ...(assembleesInscription || []).slice().sort((a, b) => ordre(a) - ordre(b) || alpha(a.ville, b.ville) || alpha(a.nom, b.nom)).map(a => [nomAssemblee(a), a.id]),
    [T("Je n'en ai pas, ou elle n'est pas dans la liste"), "aucune"]], f.assemblee.value);
}
async function chargerAssembleesInscription() {
  majInscription();
  if (assembleesInscription || !sb) return;
  const { data } = await sb.rpc("assemblees_inscription").then(r => r, () => ({}));
  assembleesInscription = data || null;                 // échec : nouvel essai à la prochaine ouverture
  listeEssayee = true;
  majInscription();
}
$$("[name=dirigeant]", form("signup")).forEach(r => r.addEventListener("change", majInscription));
form("signup").ville.addEventListener("choisie", majInscription);
form("signup").ville.addEventListener("blur", majInscription);
form("signup").addEventListener("reset", () => setTimeout(majInscription));
$("#lock").addEventListener("click", e => {
  const b = e.target.closest("[data-auth]");
  if (!b) return;
  const mail = form("login").mail.value.trim();
  ongletAuth(b.dataset.auth);
  if (b.dataset.auth === "oubli" && mail) form("oubli").mail.value = mail;
});
["signup", "reset"].forEach(n => form(n).pwd.addEventListener("input", () => {
  const r = reglesMdp(form(n).pwd.value);
  $$(".rules li", form(n)).forEach(li => li.classList.toggle("ok", r[li.dataset.rule]));
}));

/* Bouton occupé pendant une requête d'authentification. L'action renvoie un message d'erreur, ou rien. */
async function occupe(e, texte, action) {
  e.preventDefault();
  const f = e.target, b = $(".lock-go", f), avant = b.textContent, err = $(".err", f);
  err.textContent = ""; err.className = "err";
  b.disabled = true; b.textContent = texte;
  let pb;
  try { pb = await action(f, err); } catch (x) { pb = traduire(x); }
  b.disabled = false; b.textContent = avant;
  if (pb) err.textContent = pb;
}
form("login").addEventListener("submit", e => occupe(e, T("Vérification…"), async f => {
  const { error } = await sb.auth.signInWithPassword({ email: f.mail.value.trim(), password: f.pwd.value });
  if (error) return traduire(error);
  f.pwd.value = "";
}));
form("signup").addEventListener("submit", e => occupe(e, T("Création…"), async f => {
  const nom = f.nom.value.trim().replace(/\s+/g, " "), mail = f.mail.value.trim();
  if (nom.split(" ").length < 2) return T("Indiquez votre prénom et votre nom.");
  const infos = await infosDeclarees(f);
  if (infos.erreur) return infos.erreur;
  if (erreurMdp(f.pwd.value)) return erreurMdp(f.pwd.value);
  const oui = f.dirigeant.value === "oui", assembleeNom = f.assembleeNom.value.trim();
  if (oui && !assembleeNom) return T("Indiquez le nom de votre assemblée.");
  const declare = oui ? { statut: "Dirigeant d'assemblée", assemblee_nom: assembleeNom, assemblee_annee: f.assembleeAnnee.value } : { statut: f.statut.value, assemblee_id: f.assemblee.value === "aucune" ? "" : f.assemblee.value };
  const { data, error } = await sb.auth.signUp({ email: mail, password: f.pwd.value, options: { data: { nom, ...infos, ...declare, accord: f.accord.checked }, emailRedirectTo: location.origin + location.pathname } });
  if (error) return traduire(error);
  f.reset();
  remplirVillesDe(f);
  if (!data.session) {
    ongletAuth("login");
    form("login").mail.value = mail;
    const err = $(".err", form("login"));
    err.className = "err ok";
    err.textContent = T("Compte créé. Ouvrez l'e-mail de confirmation que vous venez de recevoir, puis connectez-vous.");
  }
}));
form("oubli").addEventListener("submit", e => occupe(e, T("Envoi…"), async (f, err) => {
  /* Le lien ramène sur cette page : l'adresse doit figurer dans Supabase → Authentication → URL Configuration. */
  const { error } = await sb.auth.resetPasswordForEmail(f.mail.value.trim(), { redirectTo: location.origin + location.pathname });
  if (error) return traduire(error);
  err.className = "err ok";
  return T("Si un compte existe pour cette adresse, un e-mail vient d'être envoyé. Pensez à regarder dans les indésirables.");
}));
form("reset").addEventListener("submit", e => occupe(e, T("Enregistrement…"), async f => {
  if (erreurMdp(f.pwd.value)) return erreurMdp(f.pwd.value);
  if (f.pwd.value !== f.pwd2.value) return T("Les deux mots de passe ne correspondent pas.");
  const { error } = await sb.auth.updateUser({ password: f.pwd.value });
  if (error) return traduire(error);
  modeRecup = false;
  f.reset();
  toast(T("Mot de passe modifié."));
  appliquerSession((await sb.auth.getSession()).data.session);
}));
const quitter = portee => sb.auth.signOut({ scope: portee });
$("#btnLogout").addEventListener("click", () => quitter("local"));
$("#attenteQuitter").addEventListener("click", () => quitter("local"));
$("#btnLogoutTous").addEventListener("click", async () => {
  if (await demander({ titre: T("Déconnecter tous vos appareils ?"), texte: T("Il faudra vous reconnecter partout, y compris ici. Utile si vous avez perdu un téléphone."), oui: T("Tout déconnecter") })) quitter("global");
});
$("#attenteVerifier").addEventListener("click", async () => {
  const id = moi?.id;
  moi = null;                       // force un nouveau chargement
  await appliquerSession((await sb.auth.getSession()).data.session);
  if (moi?.id === id && !moi.valide) toast(T("Votre demande est toujours en attente."));
});

/* ======================= Démarrage ======================= */
/* Retour depuis un lien reçu par e-mail : lu avant que supabase-js n'efface l'ancre. */
const ancre = new URLSearchParams(location.hash.replace(/^#/, ""));
let modeRecup = ancre.get("type") === "recovery";
let erreurLien = ancre.get("error_code") || ancre.get("error") || "";
const vueDemandee = VUES[location.hash.slice(1)] ? location.hash.slice(1) : "accueil";
if (erreurLien) history.replaceState(null, "", location.pathname + location.search);

function ecran(quoi) {          // "boot" | "lock" | "app"
  $("#boot").hidden = quoi !== "boot";
  $("#lock").hidden = quoi !== "lock";
  $("#top").hidden = $("#app").hidden = quoi !== "app";
  if (quoi !== "app") $("#bandeau").hidden = true;
}
function panne(titre, detail, secours) {
  ecran("boot");
  $("#bootSpin").hidden = true;
  $("#bootTitle").textContent = titre;
  $("#bootMsg").textContent = detail;
  $("#bootActions").hidden = false;
  $("#bootReset").hidden = !secours;
}
$("#bootReload").addEventListener("click", () => location.reload());
/* Une session enregistrée corrompue bloque le démarrage : on repart à zéro. */
$("#bootReset").addEventListener("click", async e => {
  e.currentTarget.disabled = true;
  try { await avecDelai(sb.auth.signOut({ scope: "local" }), T("Déconnexion")); } catch (err) {}
  try { Object.keys(localStorage).filter(k => k.startsWith("sb-")).forEach(k => localStorage.removeItem(k)); } catch (err) {}
  location.reload();
});

let sessionTraitee = false, enCours = false, suivante;
async function appliquerSession(session) {
  sessionTraitee = true;
  if (enCours) { suivante = { session }; return; }      // ne perd pas une déconnexion arrivée pendant le chargement
  enCours = true;
  try { await ouvrirSession(session); }
  catch (e) { panne(T("Base inaccessible"), traduire(e), true); }
  finally {
    enCours = false;
    if (suivante) { const n = suivante; suivante = undefined; appliquerSession(n.session); }
  }
}
async function ouvrirSession(session) {
  if (!session?.user) {
    moi = null;
    equipe = null;
    TABLES.forEach(t => { ETAT[t] = []; });             // rien ne reste en mémoire après la déconnexion
    comptes = [];
    oublierPhotosProfil();
    arreterEcoute();
    fermerVisio();
    fermerTout();
    $("#toasts").replaceChildren();
    ecran("lock");
    document.title = T("TEAMS MBOCK — Connexion");
    if (erreurLien) {
      ongletAuth("oubli");
      $(".err", form("oubli")).textContent = T("Ce lien n'est plus valable (déjà utilisé ou expiré). Demandez-en un nouveau ci-dessous.");
      erreurLien = "";
    } else ongletAuth("login");
    return;
  }
  const u = session.user;
  if (modeRecup) { ecran("lock"); ongletAuth("reset"); return; }
  /* supabase-js signale à nouveau la connexion à chaque retour sur l'onglet : rien à refaire. */
  if (moi?.id === u.id && moi.valide) return;
  if (u.last_sign_in_at && Date.now() - new Date(u.last_sign_in_at) > CONFIG.sessionMax * 864e5) { await quitter("local"); return; }

  moi = { id: u.id, nom: u.user_metadata?.nom || u.email, role: "membre", valide: false, email: u.email };
  const [profil, version] = await avecDelai(Promise.all([sb.from("profils").select("*").eq("id", u.id).maybeSingle(), sb.rpc("version_base")]), T("Connexion"));
  if (profil.error) throw profil.error;
  baseAJour = !version.error && version.data >= VERSION_BASE;
  if (profil.data) Object.assign(moi, { nom: profil.data.nom, role: profil.data.role, valide: profil.data.valide !== false });
  /* La langue suit le compte d'un appareil à l'autre ; un choix fait ici est gardé dans le compte. */
  const langueCompte = u.user_metadata?.langue;
  if (langueChoisie()) {
    const garde = () => localStorage.removeItem("teams-mbock-langue-choix");
    if (langueCompte === LANGUE) garde();
    else sb.auth.updateUser({ data: { langue: LANGUE } }).then(r => { if (!r.error) garde(); }, () => {});
  } else if (LANGUES[langueCompte] && langueCompte !== LANGUE) {
    choisirLangue(langueCompte, false);
    if (langueLocale() === langueCompte) return;
  }
  if (!moi.valide) {
    $("#attenteNom").textContent = moi.nom;
    ecran("lock");
    ongletAuth("attente");
    return;
  }
  await chargerTout();
  dernierSync = Date.now();
  ecran("app");
  fHeure.date.value = aujourdhui();
  toutAfficher();
  allerVers(vueDemandee, { historique: false });
  ecouter();
}

$$(".choix-langue").forEach(sel => {
  options(sel, Object.entries(LANGUES).map(([code, [nom]]) => [nom, code]), LANGUE);
  $(".langue-nom", sel.parentNode).textContent = LANGUES[LANGUE][0];
  $(".langue-code", sel.parentNode).textContent = LANGUE.toUpperCase();
  sel.addEventListener("change", async () => {
    const l = sel.value;
    sel.value = LANGUE;
    if (!appel || await demander({ titre: T("Quitter la réunion"), oui: T("Quitter") })) choisirLangue(l);      // la page se recharge
  });
});
async function demarrer() {
  lierPaysVille(form("signup"));
  lierPaysVille($("#infosForm"));
  options($("#dlPays"), MONDE.pays.map(p => [nomPays(p[0]), nomPays(p[0])]));
  $$(".super-name").forEach(n => { n.textContent = CONFIG.superAdmin; });
  $(".rgpd-responsable").textContent = CONFIG.responsable || T`L'association porteuse de l'équipe Mbock, représentée sur ce site par ${CONFIG.superAdmin}.`;
  $(".rgpd-contact").textContent = CONFIG.contactDonnees ? T`Écrivez à ${CONFIG.contactDonnees}.` : T`Adressez-vous à ${CONFIG.superAdmin} ou à un administrateur.`;
  $("#btnCopierMessage").addEventListener("click", () => navigator.clipboard.writeText($("#messageType").textContent.replace(/\s+/g, " ").trim())
    .then(() => toast(T("Message copié.")), () => toast(T("Copie impossible : sélectionnez le texte à la main."))));

  if (!/^https:\/\/.+/.test(CONFIG.url || "") || !CONFIG.key || /COLLER_ICI/.test(CONFIG.url + CONFIG.key))
    return panne(T("Configuration manquante"), T("L'adresse et la clé du projet Supabase ne sont pas renseignées dans config.js. Suivez l'étape 4 d'INSTALLATION.md."));
  if (!window.supabase) return panne(T("Site non chargé"), T("Un fichier nécessaire n'a pas pu être téléchargé. Vérifiez votre connexion Internet puis rechargez la page."));

  /* Un projet Supabase gratuit mis en pause ne répond plus du tout. */
  try { await avecDelai(fetch(CONFIG.url + "/auth/v1/health", { headers: { apikey: CONFIG.key } }), T("Serveur")); }
  catch (e) {
    return panne(navigator.onLine ? T("Service momentanément indisponible") : T("Pas de connexion Internet"), navigator.onLine
      ? T`La base de l'équipe ne répond pas. Réessayez dans quelques minutes. Si cela dure, prévenez ${CONFIG.superAdmin} : le projet Supabase est peut-être en pause (bouton « Restore project » sur supabase.com/dashboard).`
      : T("Vérifiez votre réseau, puis rechargez la page."));
  }

  sb = window.supabase.createClient(CONFIG.url, CONFIG.key);
  /* supabase-js tient un verrou pendant ce rappel : toute requête lancée
     directement ici bloquerait. On sort donc de la pile d'appel d'abord. */
  sb.auth.onAuthStateChange((evenement, session) => {
    if (evenement === "PASSWORD_RECOVERY") modeRecup = true;
    if (evenement === "TOKEN_REFRESHED" || evenement === "USER_UPDATED") return;
    setTimeout(() => appliquerSession(session), 0);
  });
  /* Secours si aucun événement n'arrive. */
  setTimeout(async () => {
    if (sessionTraitee) return;
    try { appliquerSession((await sb.auth.getSession()).data.session); }
    catch (e) { panne(T("Base inaccessible"), traduire(e), true); }
  }, 4000);
}

/* Filet de sécurité : l'écran de chargement ne tourne jamais sans fin. */
setTimeout(() => {
  if (!$("#boot").hidden && !$("#bootSpin").hidden) panne(T("Connexion trop longue"), T("La base n'a pas répondu. Cela vient souvent d'une session enregistrée devenue invalide."), true);
}, 25000);

demarrer();
