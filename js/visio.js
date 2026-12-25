"use strict";
/* =======================================================================
   TEAMS MBOCK — réunions visio dans le site
   L'image et le son passent par un serveur LiveKit, chiffrés pendant le trajet.
   C'est la base qui ouvre la salle : elle vérifie le compte et l'horaire, puis
   signe un accès de quelques minutes (fonction rejoindre_visio).
   ======================================================================= */
const LIVEKIT = { url: "https://cdn.jsdelivr.net/npm/livekit-client@2.26.3/dist/livekit-client.umd.js", integrity: "sha384-g+JnYDMRw2v8aUuqGfwPsYxX6Zm+G0OyBebeLZJV60vNdvpbiNvrywpMOVpM5j0b" };
const SEUL_MAX = 20;                 // minutes : un onglet oublié ne doit pas vider le forfait

let appel = null;                    // { reunion, room, tuiles, seul, veille, retour }
let livekitPret = null;
const chargerLivekit = () => livekitPret ||= new Promise((ok, non) => {
  const n = h("script", { src: LIVEKIT.url, integrity: LIVEKIT.integrity, crossorigin: "anonymous" });
  n.onload = ok;
  n.onerror = () => { n.remove(); livekitPret = null; non(new Error(T("Le module vidéo n'a pas pu être chargé. Vérifiez votre connexion Internet."))); };
  document.head.append(n);
});

/* ---------- Ouverture et fermeture ---------- */
function ouvrirVisio(r) {
  if (appel) return;
  fermerTout();
  appel = { reunion: r, room: null, tuiles: new Map(), seul: null, veille: null, retour: document.activeElement };
  $("#visioTitre").textContent = r.titre;
  $("#visioErr").textContent = "";
  etapeVisio("accueil");
  $("#visio").hidden = false;
  majFond();
  $("#visioEntree .btn").focus();
}
function etapeVisio(etape) {         // "accueil" | "connexion" | "salle"
  $("#visioEntree").hidden = etape === "salle";
  $("#visioGrille").hidden = $("#visioBarre").hidden = etape !== "salle";
  $$("#visioEntree [data-entree]").forEach(b => { b.disabled = etape === "connexion"; });
  $("#visioEtat").textContent = etape === "connexion" ? T("Connexion…") : "";
}
function fermerVisio(message) {
  if (!appel) return;
  const a = appel;
  appel = null;
  clearTimeout(a.seul);
  a.veille?.release().catch(() => {});
  a.room?.disconnect();
  $("#visioGrille").replaceChildren();
  $("#visioSons").replaceChildren();
  $("#visioSon").hidden = true;
  $("#visio").hidden = true;
  majFond();
  if (a.retour?.isConnected) a.retour.focus({ preventScroll: true });
  if (message) informer(T("Réunion quittée"), message);
}

/* ---------- Connexion ---------- */
const erreurMateriel = (e, quoi) => /NotAllowed|Permission/i.test(e?.name) ? T`${quoi} : accès refusé. Autorisez-le dans votre navigateur (icône à gauche de l'adresse du site).`
  : /NotFound|Overconstrained/i.test(e?.name) ? T`${quoi} : aucun appareil trouvé.`
  : /NotReadable|Abort/i.test(e?.name) ? T`${quoi} : déjà utilisé par une autre application.` : T`${quoi} : activation impossible.`;

/* Un refus vient des réglages (visio.sql), pas du réseau de la personne. */
function erreurSalle(e) {
  const code = [e.reasonName, e.status].filter(Boolean).join(" ");
  console.warn("LiveKit :", code, e.message);
  return e.reasonName === "NotAllowed" || e.status === 401 || e.status === 403
    ? T`Le serveur vidéo refuse l'accès : l'adresse, la clé et le secret enregistrés avec visio.sql ne vont pas ensemble. Prévenez ${CONFIG.superAdmin}. (Réponse de LiveKit : ${e.message})`
    : T`La salle est injoignable${code ? ` (${code})` : ""}. Vérifiez votre connexion Internet, puis réessayez.`;
}

async function entrerVisio(micro, camera) {
  const a = appel;
  $("#visioErr").textContent = "";
  etapeVisio("connexion");
  let room;
  try {
    const [acces] = await Promise.all([avecDelai(sb.rpc("rejoindre_visio", { reunion: a.reunion.id }), T("Ouverture de la réunion")), chargerLivekit()]);
    if (acces.error) throw acces.error;
    if (appel !== a) return;                                     // fermée pendant la connexion
    const { Room, VideoPresets } = LivekitClient;
    /* Qualité adaptée à chacun : seules les images affichées sont reçues, à la bonne taille. */
    room = a.room = new Room({ adaptiveStream: true, dynacast: true, videoCaptureDefaults: { resolution: VideoPresets.h540.resolution } });
    ecouterSalle(a, room);
    await room.connect(acces.data.url, acces.data.jeton);
  } catch (e) {
    if (appel !== a) return;
    a.room = null;
    room?.disconnect();
    etapeVisio("accueil");
    $("#visioErr").textContent = e?.name === "ConnectionError" ? erreurSalle(e) : traduire(e);
    return;
  }
  if (appel !== a) { room.disconnect(); return; }
  etapeVisio("salle");
  majVisio();
  $("#visioMicro").focus();
  garderEcranAllume(a);
  if (micro) await activer("Microphone", true);
  if (camera && appel === a) await activer("Camera", true);
}
/* Le téléphone ne doit pas se mettre en veille pendant la réunion. */
async function garderEcranAllume(a) {
  try { const v = await navigator.wakeLock?.request("screen"); if (appel === a) a.veille = v; else v?.release(); } catch (e) {}
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && appel?.room) garderEcranAllume(appel); });

function ecouterSalle(a, room) {
  const { RoomEvent: E, Track, DisconnectReason: D } = LivekitClient;
  const si = f => (...x) => { if (appel === a) f(...x); };
  [E.ParticipantConnected, E.ParticipantDisconnected, E.TrackPublished, E.TrackUnpublished, E.TrackMuted, E.TrackUnmuted, E.LocalTrackPublished, E.LocalTrackUnpublished]
    .forEach(ev => room.on(ev, si(majVisio)));
  room.on(E.TrackSubscribed, si(t => { if (t.kind === Track.Kind.Audio) $("#visioSons").append(t.attach()); majVisio(); }));
  room.on(E.TrackUnsubscribed, si(t => { t.detach().forEach(n => n.remove()); majVisio(); }));
  room.on(E.ActiveSpeakersChanged, si(gens => {
    const ids = new Set(gens.map(p => p.identity));
    a.tuiles.forEach((n, cle) => n.classList.toggle("parle", ids.has(cle)));
  }));
  room.on(E.Reconnecting, si(() => { $("#visioEtat").textContent = T("Reconnexion…"); }));
  room.on(E.Reconnected, si(majVisio));
  room.on(E.AudioPlaybackStatusChanged, si(() => { $("#visioSon").hidden = room.canPlaybackAudio; }));
  room.on(E.Disconnected, si(raison => {
    if ($("#visioBarre").hidden) return;                         // échec de connexion : déjà traité
    fermerVisio(raison === D.DUPLICATE_IDENTITY ? T("Vous avez rejoint cette réunion depuis un autre appareil ou un autre onglet.") : T("La connexion a été coupée. Vous pouvez rejoindre de nouveau la réunion."));
  }));
}

/* ---------- Affichage ---------- */
function majVisio() {
  const a = appel, room = a?.room;
  if (!room) return;
  const { Source } = LivekitClient.Track, moiP = room.localParticipant;
  const gens = [moiP, ...[...room.remoteParticipants.values()].sort((x, y) => (x.joinedAt || 0) - (y.joinedAt || 0))], vues = [];
  gens.forEach(p => {
    const ecran = p.getTrackPublication(Source.ScreenShare), cam = p.getTrackPublication(Source.Camera);
    if (ecran?.track && !ecran.isMuted) vues.unshift([p.identity + "|ecran", p, ecran.track, true]);
    vues.push([p.identity, p, cam?.track && !cam.isMuted ? cam.track : null, false]);
  });

  const grille = $("#visioGrille"), cles = new Set(vues.map(v => v[0])), lacher = n => { const v = $("video", n); if (n._piste && v) n._piste.detach(v); };
  a.tuiles.forEach((n, cle) => { if (!cles.has(cle)) { lacher(n); n.remove(); a.tuiles.delete(cle); } });
  vues.forEach(([cle, p, piste, ecran], i) => {
    let n = a.tuiles.get(cle);
    if (!n) {
      n = h("div", { class: "tuile" + (ecran ? " ecran" : "") }, h("div", { class: "tuile-vue" }), h("div", { class: "tuile-nom" }));
      a.tuiles.set(cle, n);
    }
    if (grille.children[i] !== n) grille.insertBefore(n, grille.children[i] || null);
    const nom = p.name || T("Membre"), local = p === moiP, zone = n.firstChild;
    if (n._piste !== piste || !zone.firstChild) {
      lacher(n);
      n._piste = piste;
      if (piste) { const v = piste.attach(); v.className = local && !ecran ? "miroir" : ""; zone.replaceChildren(v); }
      else zone.replaceChildren(avatar(nom, p.identity, "xl"));
    }
    const muet = !ecran && !p.isMicrophoneEnabled;
    n.lastChild.replaceChildren(...[muet && ico("micro-off"), h("span", null, ecran ? T`Écran de ${nom}` : local ? T`${nom} (vous)` : nom), muet && h("span", { class: "invisible" }, T(", micro coupé"))].filter(Boolean));
  });
  const nb = gens.length;
  grille.style.setProperty("--col", Math.ceil(Math.sqrt(nb)));
  grille.style.setProperty("--col-tel", nb > 2 ? 2 : 1);
  grille.classList.toggle("partage", vues.some(v => v[3]));
  $("#visioEtat").textContent = pluriel(nb, "participant");

  etatBouton("#visioMicro", moiP.isMicrophoneEnabled, "micro", T("Micro"), T("Couper le micro"), T("Activer le micro"));
  etatBouton("#visioCamera", moiP.isCameraEnabled, "reunions", T("Caméra"), T("Couper la caméra"), T("Activer la caméra"));
  $("#visioEcran").classList.toggle("actif", moiP.isScreenShareEnabled);
  $("#visioEcran").setAttribute("aria-label", moiP.isScreenShareEnabled ? T("Arrêter le partage d'écran") : T("Partager mon écran"));

  if (nb > 1) { clearTimeout(a.seul); a.seul = null; }
  else a.seul ||= setTimeout(() => { if (appel === a) fermerVisio(T`Vous étiez seul dans la réunion depuis ${SEUL_MAX} minutes.`); }, SEUL_MAX * 60000);
}
function etatBouton(id, actif, icone, texte, couper, activerTexte) {
  const b = $(id);
  b.classList.toggle("coupe", !actif);
  b.setAttribute("aria-label", actif ? couper : activerTexte);
  b.replaceChildren(ico(actif ? icone : icone + "-off"), h("span", null, texte));
}

/* ---------- Commandes ---------- */
async function activer(source, oui) {
  const room = appel?.room;
  if (!room) return;
  const b = $({ Microphone: "#visioMicro", Camera: "#visioCamera", ScreenShare: "#visioEcran" }[source]);
  b.disabled = true;
  try { await room.localParticipant[source === "ScreenShare" ? "setScreenShareEnabled" : `set${source}Enabled`](oui); }
  catch (e) {
    /* Fermer la fenêtre de choix d'écran n'est pas une erreur. */
    if (appel?.room === room && source !== "ScreenShare") toast(erreurMateriel(e, source === "Microphone" ? T("Micro") : T("Caméra")));
  }
  b.disabled = false;
  majVisio();
}
$("#visioEntree").addEventListener("click", e => {
  const b = e.target.closest("[data-entree]");
  if (b) entrerVisio(b.dataset.entree !== "ecoute", b.dataset.entree === "camera");
});
$("#visioMicro").addEventListener("click", () => activer("Microphone", !appel.room.localParticipant.isMicrophoneEnabled));
$("#visioCamera").addEventListener("click", () => activer("Camera", !appel.room.localParticipant.isCameraEnabled));
$("#visioEcran").addEventListener("click", () => activer("ScreenShare", !appel.room.localParticipant.isScreenShareEnabled));
$("#visioEcran").hidden = !navigator.mediaDevices?.getDisplayMedia;       // absent des téléphones
$("#visioSon").addEventListener("click", () => appel?.room?.startAudio());
$("#visioQuitter").addEventListener("click", () => fermerVisio());
$("#visioAnnuler").addEventListener("click", () => fermerVisio());
