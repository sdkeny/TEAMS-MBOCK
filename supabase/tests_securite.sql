-- =====================================================================
--  TEAMS MBOCK — tests des règles de sécurité
--
--  SQL Editor ▸ New query ▸ coller tout ce fichier ▸ « Run ».
--  Vérifie, rôle par rôle, ce qui est permis et refusé. Tout est annulé à
--  la fin (rollback) : aucune donnée n'est modifiée. À lancer de préférence
--  sur le projet de recette, après chaque modification d'installation.sql.
--
--  Résultat attendu : « Tous les tests de sécurité sont passés. »
--  En cas d'échec, la requête s'arrête sur « ÉCHEC : … ».
-- =====================================================================
begin;

-- Exécute une commande en tant que ce compte, et vérifie l'issue.
--   attendu = 'ok' (au moins une ligne touchée), 'rien' (aucune) ou 'refus' (erreur).
create function pg_temp.essai(quoi text, qui uuid, commande text, attendu text) returns void language plpgsql as $$
declare n integer; issue text;
begin
  perform set_config('request.jwt.claim.sub', coalesce(qui::text, ''), true);
  perform set_config('request.jwt.claims', case when qui is null then '' else json_build_object('sub', qui, 'role', 'authenticated')::text end, true);
  execute format('set local role %I', case when qui is null then 'anon' else 'authenticated' end);
  begin
    execute commande;
    get diagnostics n = row_count;
    issue := case when n > 0 then 'ok' else 'rien' end;
  exception when others then issue := 'refus'; commande := commande || ' → ' || sqlerrm;
  end;
  reset role;
  perform set_config('request.jwt.claim.sub', '', true);
  perform set_config('request.jwt.claims', '', true);
  if issue <> attendu then raise exception 'ÉCHEC : % (attendu : %, obtenu : %) %', quoi, attendu, issue, commande; end if;
end;
$$;

do $$
declare
  sup uuid := gen_random_uuid(); adm uuid := gen_random_uuid(); ali uuid := gen_random_uuid();
  bob uuid := gen_random_uuid(); att uuid := gen_random_uuid();
  fiche uuid; sortie uuid; reunion uuid; jeune uuid; asm uuid; com uuid; t text; chemin text; ins uuid := gen_random_uuid(); n integer;
begin
  update public.profils set role = 'membre' where role <> 'membre';
  delete from public.parametres where cle in ('validation_comptes', 'test');
  insert into auth.users (id, email, raw_user_meta_data) values
    (sup, 'sup@test.invalid', '{"nom":"Super Test"}'), (adm, 'adm@test.invalid', '{"nom":"Admin Test"}'),
    (ali, 'ali@test.invalid', '{"nom":"Alice Test"}'), (bob, 'bob@test.invalid', '{"nom":"Bob Test"}'),
    (att, 'att@test.invalid', '{"nom":"En Attente"}');
  if exists (select 1 from public.profils where id = att and valide) then raise exception 'ÉCHEC : un nouveau compte ne doit pas être validé d''office'; end if;
  update public.profils set valide = true where id in (sup, adm, ali, bob);
  update public.profils set role = 'super' where id = sup;
  update public.profils set role = 'admin' where id = adm;

  insert into public.membres (prenom, nom, ville, tel, ajoute_par, ajoute_par_id) values ('Paul', 'Ancien', 'Lyon', '0600', 'Alice Test', ali) returning id into fiche;
  insert into public.sorties (ville, ajoute_par, ajoute_par_id) values ('Lyon', 'Alice Test', ali) returning id into sortie;
  insert into public.commentaires (membre_id, texte, auteur, auteur_id) values (fiche, 'x', 'Alice Test', ali) returning id into com;
  insert into public.prieres (texte, auteur, auteur_id) values ('x', 'Alice Test', ali);
  insert into public.retraites (titre, ajoute_par, ajoute_par_id) values ('x', 'Alice Test', ali);
  insert into public.reunions (titre, debut_le, ajoute_par, ajoute_par_id) values ('x', now(), 'Alice Test', ali) returning id into reunion;
  insert into public.passages (membre_id, ville, fin_le, ajoute_par, ajoute_par_id) values (fiche, 'Nice', '2024-06-01', 'Alice Test', ali);
  insert into public.temps_jeune (titre, date_debut, ajoute_par, ajoute_par_id) values ('x', current_date, 'Alice Test', ali) returning id into jeune;
  insert into public.jeune_inscrits (jeune_id, auteur, auteur_id) values (jeune, 'Alice Test', ali);
  insert into public.assemblees (nom, ville, ajoute_par, ajoute_par_id) values ('Maison Test', 'Lyon', 'Alice Test', ali) returning id into asm;
  insert into public.objectifs (nom) values ('x');
  insert into public.calendrier (jour, texte, ajoute_par) values ('2026-03-01', 'Ancien', 'x'), ('2025-03-01', 'Autre année', 'x');
  insert into public.prieres (texte, auteur, auteur_id) values ('Sujet importunité', 'Alice Test', ali);
  insert into public.importunites (priere_id, nombre, auteur, auteur_id) select id, 40, 'Alice Test', ali from public.prieres where texte = 'Sujet importunité';
  insert into public.priere_heures (heures, auteur) values (1, 'x');
  insert into public.parametres (cle, valeur) values ('test', 'x');

  -- Visiteur : rien. Compte en attente : rien. Membre validé : lecture, avec ici ses propres saisies.
  foreach t in array array['profils','villes','membres','commentaires','prieres','sorties','retraites','reunions','objectifs','priere_heures','parametres','passages','temps_jeune','jeune_inscrits','assemblees','importunites','calendrier'] loop
    perform pg_temp.essai('visiteur lit ' || t, null, format('select 1 from public.%I', t), 'refus');
    if t <> 'profils' then perform pg_temp.essai('compte en attente lit ' || t, att, format('select 1 from public.%I', t), 'rien'); end if;
    perform pg_temp.essai('membre lit ' || t, ali, format('select 1 from public.%I', t), 'ok');
  end loop;
  perform pg_temp.essai('compte en attente voit les autres profils', att, format('select 1 from public.profils where id <> %L', att), 'rien');
  perform pg_temp.essai('compte en attente voit le sien', att, 'select 1 from public.profils', 'ok');
  perform pg_temp.essai('compte en attente écrit', att, 'insert into public.prieres (texte, auteur) values (''x'', ''x'')', 'refus');
  perform pg_temp.essai('compte en attente se valide', att, 'update public.profils set valide = true', 'refus');
  perform pg_temp.essai('compte en attente se valide par fonction', att, format('select public.definir_acces(%L, true)', att), 'refus');

  -- Consentement.
  perform pg_temp.essai('fiche sans accord avec téléphone', ali, 'insert into public.membres (prenom, nom, ville, tel, ajoute_par) values (''A'', '''', ''Lyon'', ''06'', ''x'')', 'refus');
  perform pg_temp.essai('fiche sans accord, prénom et ville', ali, 'insert into public.membres (prenom, nom, ville, ajoute_par) values (''TestA'', '''', ''Lyon'', ''x'')', 'ok');
  perform pg_temp.essai('fiche avec accord', ali, 'insert into public.membres (prenom, nom, ville, tel, consentement, ajoute_par) values (''TestB'', ''B'', ''Lyon'', ''06'', true, ''x'')', 'ok');
  if not exists (select 1 from public.membres where prenom = 'TestB' and consentement_par = 'Alice Test' and consentement_le = current_date) then raise exception 'ÉCHEC : accord non daté ou non signé'; end if;
  perform pg_temp.essai('retrait de l''accord', ali, 'update public.membres set consentement = false where prenom = ''TestB''', 'ok');
  if exists (select 1 from public.membres where prenom = 'TestB' and (tel <> '' or nom <> '')) then raise exception 'ÉCHEC : coordonnées conservées après retrait de l''accord'; end if;
  perform pg_temp.essai('ancienne fiche : changer le statut', ali, format('update public.membres set statut = ''Membre'' where id = %L', fiche), 'ok');

  -- Données personnelles : personne ne voit ni ne modifie la fiche d'un autre.
  insert into public.prieres (membre_id, texte, auteur, auteur_id) values (fiche, 'Sujet personnel', 'Alice Test', ali);
  perform pg_temp.essai('lire la fiche enregistrée par un autre', bob, format('select 1 from public.membres where id = %L', fiche), 'rien');
  perform pg_temp.essai('modifier la fiche d''un autre', bob, format('update public.membres set statut = ''Membre'' where id = %L', fiche), 'rien');
  perform pg_temp.essai('lire les commentaires d''une autre fiche', bob, format('select 1 from public.commentaires where membre_id = %L', fiche), 'rien');
  perform pg_temp.essai('lire les villes d''une autre fiche', bob, format('select 1 from public.passages where membre_id = %L', fiche), 'rien');
  perform pg_temp.essai('lire un sujet personnel', bob, 'select 1 from public.prieres where texte = ''Sujet personnel''', 'rien');
  perform pg_temp.essai('lire un sujet d''équipe', bob, 'select 1 from public.prieres where texte = ''Sujet importunité''', 'ok');
  perform pg_temp.essai('commenter une autre fiche', bob, format('insert into public.commentaires (membre_id, texte, auteur) values (%L, ''x'', ''x'')', fiche), 'refus');
  perform pg_temp.essai('passage sur une autre fiche', bob, format('insert into public.passages (membre_id, ville, fin_le, ajoute_par) values (%L, ''Dijon'', ''2023-01-01'', ''x'')', fiche), 'refus');
  perform pg_temp.essai('sujet sur une autre fiche', bob, format('insert into public.prieres (membre_id, texte, auteur) values (%L, ''x'', ''x'')', fiche), 'refus');
  perform pg_temp.essai('importunité sur un sujet caché', bob, format('insert into public.importunites (priere_id, nombre, auteur) values (%L, 5, ''x'')', (select id from public.prieres where texte = 'Sujet personnel')), 'refus');
  perform pg_temp.essai('modifier le sujet d''un autre', bob, 'update public.prieres set exauce = true where texte = ''Sujet importunité''', 'rien');
  perform pg_temp.essai('admin lit toutes les fiches', adm, format('select 1 from public.membres where id = %L', fiche), 'ok');
  perform pg_temp.essai('admin modifie une fiche', adm, format('update public.membres set statut = ''Membre'' where id = %L', fiche), 'ok');
  perform pg_temp.essai('admin modifie un sujet', adm, 'update public.prieres set exauce = false where texte = ''Sujet importunité''', 'ok');
  perform pg_temp.essai('membre relie la fiche d''un autre à son compte', bob, format('update public.membres set compte_id = %L where id = %L', bob, fiche), 'rien');
  perform pg_temp.essai('relier une fiche enregistrée à son compte', ali, format('update public.membres set compte_id = %L where id = %L', ali, fiche), 'ok');
  if exists (select 1 from public.membres where id = fiche and compte_id is not null) then raise exception 'ÉCHEC : lien de compte falsifiable'; end if;
  update public.membres set compte_id = bob where id = fiche;
  perform pg_temp.essai('détacher le compte d''un autre', ali, format('update public.membres set compte_id = null where id = %L', fiche), 'ok');
  if not exists (select 1 from public.membres where id = fiche and compte_id = bob) then raise exception 'ÉCHEC : compte détaché de sa fiche'; end if;
  perform pg_temp.essai('lire sa propre fiche', bob, format('select 1 from public.membres where id = %L', fiche), 'ok');
  perform pg_temp.essai('modifier sa propre fiche', bob, format('update public.membres set statut = ''Membre'' where id = %L', fiche), 'ok');
  update public.membres set compte_id = null where id = fiche;
  perform pg_temp.essai('membre lit les totaux', bob, 'select public.chiffres_equipe()', 'ok');
  perform pg_temp.essai('compte en attente lit les totaux', att, 'select public.chiffres_equipe()', 'refus');
  perform pg_temp.essai('visiteur lit les totaux', null, 'select public.chiffres_equipe()', 'refus');

  -- Auteur : impossible de signer pour un autre ou de s'approprier une saisie.
  perform pg_temp.essai('commentaire', ali, format('insert into public.commentaires (membre_id, texte, auteur, auteur_id) values (%L, ''usurpation'', ''Bob Test'', %L)', fiche, bob), 'ok');
  if exists (select 1 from public.commentaires where texte = 'usurpation' and (auteur <> 'Alice Test' or auteur_id <> ali)) then raise exception 'ÉCHEC : commentaire signé au nom d''un autre'; end if;
  perform pg_temp.essai('s''approprier une fiche', bob, format('update public.membres set ajoute_par_id = %L, ajoute_par = ''Bob'' where id = %L', bob, fiche), 'rien');
  if exists (select 1 from public.membres where id = fiche and ajoute_par_id <> ali) then raise exception 'ÉCHEC : fiche appropriée'; end if;
  perform pg_temp.essai('modifier la sortie d''un autre', bob, format('update public.sorties set ajoute_par_id = %L where id = %L', bob, sortie), 'rien');
  perform pg_temp.essai('supprimer la sortie d''un autre', bob, format('delete from public.sorties where id = %L', sortie), 'rien');
  perform pg_temp.essai('supprimer le commentaire d''un autre', bob, format('delete from public.commentaires where id = %L', com), 'rien');
  perform pg_temp.essai('membre supprime une fiche', ali, format('delete from public.membres where id = %L', fiche), 'rien');
  perform pg_temp.essai('membre modifie une action', ali, format('update public.sorties set contacts = 3 where id = %L', sortie), 'rien');
  perform pg_temp.essai('membre ajoute une action', ali, 'insert into public.sorties (ville, ajoute_par) values (''Lyon'', ''x'')', 'refus');
  perform pg_temp.essai('membre ajoute une retraite', ali, 'insert into public.retraites (titre, ajoute_par) values (''x'', ''x'')', 'refus');
  perform pg_temp.essai('membre modifie sa retraite', ali, 'update public.retraites set titre = ''y''', 'rien');
  perform pg_temp.essai('membre supprime sa retraite', ali, 'delete from public.retraites', 'rien');
  perform pg_temp.essai('membre confie un sujet', ali, 'insert into public.prieres (texte, auteur) values (''x'', ''x'')', 'refus');
  perform pg_temp.essai('admin confie un sujet', adm, 'insert into public.prieres (texte, importunite_cible, auteur) values (''Sujet admin'', 50, ''x'')', 'ok');
  perform pg_temp.essai('admin ajoute une retraite', adm, 'insert into public.retraites (titre, ajoute_par) values (''x'', ''x'')', 'ok');
  perform pg_temp.essai('admin modifie une action', adm, format('update public.sorties set contacts = 3 where id = %L', sortie), 'ok');
  perform pg_temp.essai('action en ligne', adm, 'insert into public.sorties (en_ligne, ville, participants, conversions, ajoute_par) values (true, '''', 12, 2, ''x'')', 'ok');
  perform pg_temp.essai('action sans ville ni en ligne', adm, 'insert into public.sorties (ville, ajoute_par) values ('''', ''x'')', 'refus');
  perform pg_temp.essai('nombre négatif', adm, 'insert into public.sorties (ville, baptemes, ajoute_par) values (''Lyon'', -1, ''x'')', 'refus');
  perform pg_temp.essai('membre supprime une action', ali, format('delete from public.sorties where id = %L', sortie), 'rien');
  perform pg_temp.essai('admin supprime une action', adm, format('delete from public.sorties where id = %L', sortie), 'ok');

  -- Réunions visio : chacun les siennes ; la salle, aux seuls membres validés.
  perform pg_temp.essai('membre crée une réunion', bob, 'insert into public.reunions (titre, debut_le, ajoute_par) values (''Réunion Bob'', now(), ''Alice Test'')', 'ok');
  if not exists (select 1 from public.reunions where titre = 'Réunion Bob' and ajoute_par = 'Bob Test' and ajoute_par_id = bob) then raise exception 'ÉCHEC : réunion mal signée'; end if;
  perform pg_temp.essai('compte en attente crée une réunion', att, 'insert into public.reunions (titre, debut_le, ajoute_par) values (''x'', now(), ''x'')', 'refus');
  perform pg_temp.essai('modifier la réunion d''un autre', bob, format('update public.reunions set titre = ''pirate'' where id = %L', reunion), 'rien');
  perform pg_temp.essai('supprimer la réunion d''un autre', bob, format('delete from public.reunions where id = %L', reunion), 'rien');
  perform pg_temp.essai('auteur modifie sa réunion', ali, format('update public.reunions set duree = 90 where id = %L', reunion), 'ok');
  delete from prive.livekit;
  perform pg_temp.essai('visio pas encore branchée', ali, format('select public.rejoindre_visio(%L)', reunion), 'refus');
  insert into prive.livekit (url, cle, secret) values ('wss://test.livekit.cloud', 'APItest', 'secret-de-test');
  perform pg_temp.essai('membre rejoint la visio', bob, format('select public.rejoindre_visio(%L)', reunion), 'ok');
  perform pg_temp.essai('compte en attente rejoint la visio', att, format('select public.rejoindre_visio(%L)', reunion), 'refus');
  perform pg_temp.essai('visiteur rejoint la visio', null, format('select public.rejoindre_visio(%L)', reunion), 'refus');
  perform pg_temp.essai('membre lit le secret LiveKit', ali, 'select * from prive.livekit', 'refus');
  perform pg_temp.essai('admin lit le secret LiveKit', adm, 'select * from prive.livekit', 'refus');
  update public.reunions set debut_le = now() + interval '1 day' where id = reunion;
  perform pg_temp.essai('visio trop tôt', ali, format('select public.rejoindre_visio(%L)', reunion), 'refus');
  update public.reunions set debut_le = now() - interval '1 day' where id = reunion;
  perform pg_temp.essai('visio terminée', ali, format('select public.rejoindre_visio(%L)', reunion), 'refus');
  perform pg_temp.essai('admin supprime une réunion', adm, format('delete from public.reunions where id = %L', reunion), 'ok');

  -- Parcours : un déménagement daté garde l'ancienne ville, une correction non.
  update public.membres set annee_integration = 2025 where id = fiche;
  perform pg_temp.essai('corriger la ville', ali, format('update public.membres set ville = ''Nancy'' where id = %L', fiche), 'ok');
  if (select count(*) from public.passages where membre_id = fiche) <> 1 then raise exception 'ÉCHEC : une correction ne doit pas créer de passage'; end if;
  perform pg_temp.essai('déménagement', ali, format('update public.membres set ville = ''Lyon'', ville_depuis = ''2026-06-15'' where id = %L', fiche), 'ok');
  if not exists (select 1 from public.passages where membre_id = fiche and ville = 'Nancy' and annee_debut = 2025 and fin_le = '2026-06-15' and ajoute_par = 'Alice Test' and ajoute_par_id = ali) then raise exception 'ÉCHEC : passage non gardé'; end if;
  perform pg_temp.essai('ajouter une ville précédente', ali, format('insert into public.passages (membre_id, ville, fin_le, ajoute_par, ajoute_par_id) values (%L, ''Dijon'', ''2023-01-01'', ''Bob Test'', %L)', fiche, bob), 'ok');
  if exists (select 1 from public.passages where ville = 'Dijon' and membre_id = fiche and ajoute_par_id <> ali) then raise exception 'ÉCHEC : passage signé au nom d''un autre'; end if;
  perform pg_temp.essai('compte en attente ajoute un passage', att, format('insert into public.passages (membre_id, ville, fin_le, ajoute_par) values (%L, ''Dijon'', ''2023-01-01'', ''x'')', fiche), 'refus');
  perform pg_temp.essai('supprimer le passage saisi par un autre', bob, 'delete from public.passages where ville = ''Nice''', 'rien');
  perform pg_temp.essai('noter un départ', ali, format('update public.membres set parti_le = current_date where id = %L', fiche), 'ok');
  perform pg_temp.essai('année de conversion sans accord', ali, format('update public.membres set annee_conversion = 2020 where id = %L', fiche), 'refus');
  perform pg_temp.essai('date de conversion sans accord', ali, format('update public.membres set date_conversion = ''2020-05-01'' where id = %L', fiche), 'refus');
  perform pg_temp.essai('ancien statut', ali, format('update public.membres set statut = ''Nouveau'' where id = %L', fiche), 'refus');

  -- Assemblées de maison : chacun peut en créer une et choisir la sienne.
  perform pg_temp.essai('créer une assemblée', bob, format('insert into public.assemblees (nom, ville, ajoute_par, ajoute_par_id) values (''Maison Bob'', ''Lyon'', ''Alice Test'', %L)', ali), 'ok');
  if not exists (select 1 from public.assemblees where nom = 'Maison Bob' and ajoute_par_id = bob) then raise exception 'ÉCHEC : assemblée mal signée'; end if;
  perform pg_temp.essai('créer deux fois la même', bob, 'insert into public.assemblees (nom, ville, ajoute_par) values (''maison bob'', ''Lyon'', ''x'')', 'refus');
  perform pg_temp.essai('compte en attente crée une assemblée', att, 'insert into public.assemblees (nom, ville, ajoute_par) values (''x'', ''Lyon'', ''x'')', 'refus');
  perform pg_temp.essai('modifier l''assemblée d''un autre', bob, format('update public.assemblees set nom = ''pirate'' where id = %L', asm), 'rien');
  perform pg_temp.essai('nommer le dirigeant de son assemblée', bob, 'update public.assemblees set dirigeant = ''Jean Test'' where nom = ''Maison Bob''', 'ok');
  perform pg_temp.essai('nommer le dirigeant chez un autre', bob, format('update public.assemblees set dirigeant = ''pirate'' where id = %L', asm), 'rien');
  perform pg_temp.essai('supprimer l''assemblée d''un autre', bob, format('delete from public.assemblees where id = %L', asm), 'rien');
  perform pg_temp.essai('choisir une assemblée, dirigeant', ali, format('update public.membres set assemblee_id = %L, statut = ''Dirigeant d''''assemblée'' where id = %L', asm, fiche), 'ok');
  perform pg_temp.essai('admin supprime une assemblée', adm, format('delete from public.assemblees where id = %L', asm), 'ok');
  if not exists (select 1 from public.membres where id = fiche and assemblee_id is null) then raise exception 'ÉCHEC : fiche perdue avec son assemblée'; end if;

  -- Importunité : chacun ajoute les siennes, au nom de personne d'autre.
  perform pg_temp.essai('ajouter ses importunités', bob, format('insert into public.importunites (priere_id, nombre, auteur, auteur_id) select id, 25, ''Alice Test'', %L from public.prieres where texte = ''Sujet importunité''', ali), 'ok');
  if not exists (select 1 from public.importunites where nombre = 25 and auteur_id = bob) then raise exception 'ÉCHEC : importunité mal signée'; end if;
  perform pg_temp.essai('nombre nul', bob, 'insert into public.importunites (priere_id, nombre, auteur) select id, 0, ''x'' from public.prieres where texte = ''Sujet importunité''', 'refus');
  perform pg_temp.essai('membre fixe l''objectif de son sujet', ali, 'update public.prieres set importunite_cible = 1000 where texte = ''Sujet importunité''', 'rien');
  perform pg_temp.essai('objectif d''importunité', adm, 'update public.prieres set importunite_cible = 1000 where texte = ''Sujet importunité''', 'ok');
  perform pg_temp.essai('objectif nul', adm, 'update public.prieres set importunite_cible = 0 where texte = ''Sujet importunité''', 'refus');
  perform pg_temp.essai('compte en attente fixe un objectif', att, 'update public.prieres set importunite_cible = 5', 'rien');
  perform pg_temp.essai('temps seul', bob, 'insert into public.importunites (priere_id, nombre, minutes, auteur) select id, 0, 90, ''x'' from public.prieres where texte = ''Sujet importunité''', 'ok');
  perform pg_temp.essai('temps négatif', bob, 'insert into public.importunites (priere_id, nombre, minutes, auteur) select id, 5, -1, ''x'' from public.prieres where texte = ''Sujet importunité''', 'refus');
  perform pg_temp.essai('compte en attente ajoute', att, format('insert into public.importunites (priere_id, nombre, auteur) values (%L, 5, ''x'')', (select id from public.prieres where texte = 'Sujet importunité')), 'refus');
  perform pg_temp.essai('modifier celles d''un autre', bob, 'update public.importunites set nombre = 1 where nombre = 40', 'rien');
  perform pg_temp.essai('supprimer celles d''un autre', bob, 'delete from public.importunites where nombre = 40', 'rien');
  perform pg_temp.essai('supprimer les siennes', bob, 'delete from public.importunites where nombre = 25', 'ok');
  perform pg_temp.essai('admin saisit des participants', adm, 'insert into public.priere_heures (heures, participants, auteur) values (2, 10, ''x'')', 'ok');
  perform pg_temp.essai('zéro participant', adm, 'insert into public.priere_heures (heures, participants, auteur) values (2, 0, ''x'')', 'refus');

  -- Calendrier : tout le monde le lit, les administrateurs l'écrivent.
  perform pg_temp.essai('membre ajoute au calendrier', bob, 'insert into public.calendrier (jour, texte, ajoute_par) values (''2026-05-01'', ''x'', ''x'')', 'refus');
  perform pg_temp.essai('membre efface le calendrier', bob, 'delete from public.calendrier', 'rien');
  perform pg_temp.essai('membre importe un calendrier', bob, 'select public.remplacer_calendrier(''[{"jour":"2026-01-01","texte":"x"}]'')', 'refus');
  perform pg_temp.essai('visiteur importe un calendrier', null, 'select public.remplacer_calendrier(''[{"jour":"2026-01-01","texte":"x"}]'')', 'refus');
  perform pg_temp.essai('admin importe une date fausse', adm, 'select public.remplacer_calendrier(''[{"jour":"2026-02-31","texte":"x"}]'')', 'refus');
  if not exists (select 1 from public.calendrier where texte = 'Ancien') then raise exception 'ÉCHEC : import raté, ancien calendrier perdu'; end if;
  perform pg_temp.essai('admin importe un calendrier', adm, 'select public.remplacer_calendrier(''[{"jour":"2026-01-01","texte":"Nouveau"},{"jour":"2026-01-02","texte":"Nouveau"}]'')', 'ok');
  if (select count(*) from public.calendrier where jour >= '2026-01-01') <> 2 or not exists (select 1 from public.calendrier where texte = 'Autre année') then raise exception 'ÉCHEC : import du calendrier'; end if;

  -- Jeûne : chacun participe pour lui-même.
  perform pg_temp.essai('participer au jeûne', bob, format('insert into public.jeune_inscrits (jeune_id, auteur, auteur_id) values (%L, ''Alice Test'', %L)', jeune, ali), 'ok');
  if not exists (select 1 from public.jeune_inscrits where jeune_id = jeune and auteur_id = bob and auteur = 'Bob Test') then raise exception 'ÉCHEC : inscription au jeûne au nom d''un autre'; end if;
  perform pg_temp.essai('deuxième compte rendu', bob, format('insert into public.jeune_inscrits (jeune_id, auteur) values (%L, ''x'')', jeune), 'ok');
  perform pg_temp.essai('objectif trop petit', adm, format('update public.temps_jeune set nombre = 0 where id = %L', jeune), 'refus');
  perform pg_temp.essai('compte en attente rend compte', att, format('insert into public.jeune_inscrits (jeune_id, auteur, partiels) values (%L, ''x'', 1)', jeune), 'refus');
  perform pg_temp.essai('rendre compte', bob, format('update public.jeune_inscrits set etat = ''En cours'', partiels = 2, complets = 1 where auteur_id = %L', bob), 'ok');
  perform pg_temp.essai('état inconnu', bob, format('update public.jeune_inscrits set etat = ''x'' where auteur_id = %L', bob), 'refus');
  perform pg_temp.essai('modifier le compte rendu d''un autre', bob, format('update public.jeune_inscrits set complets = 9 where auteur_id = %L', ali), 'rien');
  perform pg_temp.essai('admin modifie le compte rendu d''un autre', adm, format('update public.jeune_inscrits set complets = 9 where auteur_id = %L', ali), 'rien');
  perform pg_temp.essai('retirer la participation d''un autre', bob, format('delete from public.jeune_inscrits where auteur_id = %L', ali), 'rien');
  perform pg_temp.essai('retirer la sienne', bob, format('delete from public.jeune_inscrits where auteur_id = %L', bob), 'ok');
  perform pg_temp.essai('modifier le jeûne d''un autre', bob, format('update public.temps_jeune set titre = ''pirate'' where id = %L', jeune), 'rien');
  perform pg_temp.essai('supprimer le jeûne d''un autre', bob, format('delete from public.temps_jeune where id = %L', jeune), 'rien');
  perform pg_temp.essai('compte en attente propose un jeûne', att, 'insert into public.temps_jeune (titre, date_debut, ajoute_par) values (''x'', current_date, ''x'')', 'refus');
  perform pg_temp.essai('membre définit un jeûne', ali, 'insert into public.temps_jeune (titre, date_debut, ajoute_par) values (''x'', current_date, ''x'')', 'refus');
  perform pg_temp.essai('membre modifie un jeûne', ali, format('update public.temps_jeune set nombre = 3 where id = %L', jeune), 'rien');
  perform pg_temp.essai('membre supprime un jeûne', ali, format('delete from public.temps_jeune where id = %L', jeune), 'rien');
  perform pg_temp.essai('admin définit un jeûne', adm, 'insert into public.temps_jeune (titre, date_debut, nombre, ajoute_par) values (''Jeûne admin'', current_date, 5, ''x'')', 'ok');
  perform pg_temp.essai('admin modifie un jeûne', adm, format('update public.temps_jeune set nombre = 3 where id = %L', jeune), 'ok');
  perform pg_temp.essai('jeûne partiel', adm, format('update public.temps_jeune set type = ''Partiel'' where id = %L', jeune), 'ok');
  perform pg_temp.essai('type de jeûne inconnu', adm, format('update public.temps_jeune set type = ''x'' where id = %L', jeune), 'refus');
  perform pg_temp.essai('admin supprime un jeûne', adm, format('delete from public.temps_jeune where id = %L', jeune), 'ok');

  -- Réservé aux administrateurs.
  perform pg_temp.essai('membre note ses heures', ali, 'insert into public.priere_heures (heures, auteur, note) values (1, ''x'', ''heures-ali'')', 'ok');
  perform pg_temp.essai('membre note les heures d''un groupe', ali, 'insert into public.priere_heures (heures, participants, auteur) values (1, 10, ''x'')', 'refus');
  perform pg_temp.essai('membre note plus de 24 h', ali, 'insert into public.priere_heures (heures, auteur) values (25, ''x'')', 'refus');
  perform pg_temp.essai('membre modifie ses heures', ali, 'update public.priere_heures set participants = 50 where note = ''heures-ali''', 'rien');
  perform pg_temp.essai('membre supprime les heures d''un autre', ali, 'delete from public.priere_heures where note <> ''heures-ali''', 'rien');
  perform pg_temp.essai('membre supprime ses heures', ali, 'delete from public.priere_heures where note = ''heures-ali''', 'ok');
  perform pg_temp.essai('membre crée un objectif', ali, 'insert into public.objectifs (nom) values (''x'')', 'refus');
  perform pg_temp.essai('membre modifie un objectif', ali, 'update public.objectifs set cible = 1', 'rien');
  perform pg_temp.essai('membre modifie un réglage', ali, 'update public.parametres set valeur = ''non''', 'rien');
  perform pg_temp.essai('membre liste les e-mails des comptes', ali, 'select * from public.liste_comptes()', 'refus');
  perform pg_temp.essai('membre restaure une sauvegarde', ali, 'select public.importer_sauvegarde(''{}'')', 'refus');
  perform pg_temp.essai('membre change un mot de passe', ali, format('select public.admin_reinit_mdp(%L, ''Motdepasse123'')', bob), 'refus');
  perform pg_temp.essai('membre ajoute une ville', ali, 'insert into public.villes (nom, pays) values (''Ville Test'', ''Belgique'')', 'ok');
  perform pg_temp.essai('membre modifie une ville', ali, 'update public.villes set effectif = 99', 'rien');
  perform pg_temp.essai('admin ajoute des heures', adm, 'insert into public.priere_heures (heures, auteur) values (4, ''x'')', 'ok');
  perform pg_temp.essai('admin supprime une fiche', adm, 'delete from public.membres where prenom = ''TestA''', 'ok');

  -- Rôles.
  perform pg_temp.essai('membre se nomme admin', ali, format('update public.profils set role = ''admin'' where id = %L', ali), 'rien');
  perform pg_temp.essai('admin nomme un admin', adm, format('update public.profils set role = ''admin'' where id = %L', ali), 'rien');
  perform pg_temp.essai('admin change le mot de passe du principal', adm, format('select public.admin_reinit_mdp(%L, ''Motdepasse123'')', sup), 'refus');
  perform pg_temp.essai('mot de passe trop court', adm, format('select public.admin_reinit_mdp(%L, ''Court123'')', ali), 'refus');
  perform pg_temp.essai('admin change le mot de passe d''un membre', adm, format('select public.admin_reinit_mdp(%L, ''Motdepasse123'')', ali), 'ok');
  perform pg_temp.essai('principal crée un second principal', sup, format('update public.profils set role = ''super'' where id = %L', ali), 'refus');
  perform pg_temp.essai('3e administrateur', sup, format('update public.profils set role = ''admin'' where id = %L', ali), 'ok');
  perform pg_temp.essai('4e administrateur', sup, format('update public.profils set role = ''admin'' where id = %L', bob), 'ok');
  perform pg_temp.essai('admin valide un compte', adm, format('select public.definir_acces(%L, true)', att), 'ok');
  perform pg_temp.essai('5e administrateur', sup, format('update public.profils set role = ''admin'' where id = %L', att), 'refus');
  perform pg_temp.essai('admin supprime un compte actif', adm, format('select public.supprimer_compte(%L)', att), 'refus');
  perform pg_temp.essai('retirer un administrateur', sup, format('update public.profils set role = ''membre'' where id = %L', ali), 'ok');

  -- Photo de profil : la sienne seulement, dans un espace privé.
  if exists (select 1 from storage.buckets where id = 'profils' and public) then raise exception 'ÉCHEC : les photos de profil ne doivent pas être publiques'; end if;
  update public.profils set valide = false where id = att;
  chemin := bob || '/' || gen_random_uuid() || '.jpg';
  perform pg_temp.essai('membre dépose sa photo', bob, format('insert into storage.objects (bucket_id, name) values (''profils'', %L)', chemin), 'ok');
  perform pg_temp.essai('membre dépose une photo chez un autre', ali, format('insert into storage.objects (bucket_id, name) values (''profils'', %L)', bob || '/x.jpg'), 'refus');
  perform pg_temp.essai('compte en attente dépose une photo', att, format('insert into storage.objects (bucket_id, name) values (''profils'', %L)', att || '/x.jpg'), 'refus');
  perform pg_temp.essai('membre choisit sa photo', bob, format('select public.definir_photo(%L)', chemin), 'ok');
  if (select photo from public.profils where id = bob) is distinct from chemin then raise exception 'ÉCHEC : photo non enregistrée'; end if;
  perform pg_temp.essai('membre prend la photo d''un autre', ali, format('select public.definir_photo(%L)', chemin), 'refus');
  perform pg_temp.essai('membre met une adresse extérieure', ali, 'select public.definir_photo(''https://exemple.invalid/x.jpg'')', 'refus');
  perform pg_temp.essai('compte en attente choisit une photo', att, 'select public.definir_photo(null)', 'refus');
  perform pg_temp.essai('visiteur choisit une photo', null, 'select public.definir_photo(null)', 'refus');
  perform pg_temp.essai('membre écrit la photo d''un autre', ali, format('update public.profils set photo = null where id = %L', bob), 'refus');
  perform pg_temp.essai('membre voit les photos', ali, 'select 1 from storage.objects where bucket_id = ''profils''', 'ok');
  perform pg_temp.essai('compte en attente voit les photos', att, 'select 1 from storage.objects where bucket_id = ''profils''', 'rien');
  perform pg_temp.essai('visiteur voit les photos', null, 'select 1 from storage.objects where bucket_id = ''profils''', 'rien');

  -- Inscription avec pays, ville et statut : la fiche est créée et placée.
  insert into auth.users (id, email, raw_user_meta_data) values (ins, 'ins@test.invalid',
    '{"nom":"Inès Marie Test","pays":"Pays Test","ville":"Ville Inscription","lat":4.5,"lon":9.5,"statut":"Membre","tel":"+237 6 11 22 33 44","accord":true}');
  select count(*) into n from public.membres m join public.villes v on v.nom = m.ville
   where m.compte_id = ins and m.prenom = 'Inès' and m.nom = 'Marie Test' and m.statut = 'Membre' and m.email = 'ins@test.invalid' and m.tel = '+237 6 11 22 33 44' and m.consentement and v.pays = 'Pays Test' and v.lat = 4.5;
  if n <> 1 then raise exception 'ÉCHEC : fiche d''inscription absente ou incomplète'; end if;
  if (select valide from public.profils where id = ins) then raise exception 'ÉCHEC : l''inscription ne doit pas ouvrir l''accès'; end if;
  perform pg_temp.essai('inscrit en attente lit les fiches', ins, 'select 1 from public.membres', 'rien');
  perform pg_temp.essai('appel direct de la création de fiche', bob, format('select public.creer_fiche_inscription(%L, ''x'', ''{}'')', bob), 'refus');
  update public.membres set compte_id = null where compte_id = bob;
  if public.est_admin() or (select role from public.profils where id = bob) <> 'admin' then raise exception 'ÉCHEC : Bob devrait être administrateur ici'; end if;
  perform pg_temp.essai('administrateur relie une fiche à son compte', bob, format('update public.membres set compte_id = %L where id = %L', bob, fiche), 'ok');
  if exists (select 1 from public.membres where compte_id = bob) then raise exception 'ÉCHEC : lien de compte falsifiable'; end if;
  perform pg_temp.essai('admin refuse la demande', adm, format('select public.supprimer_compte(%L)', ins), 'ok');
  if exists (select 1 from public.membres where prenom = 'Inès' and nom = 'Marie Test') then raise exception 'ÉCHEC : la fiche d''une demande refusée doit disparaître'; end if;
  -- Assemblée de maison à l'inscription.
  ins := gen_random_uuid();
  insert into auth.users (id, email, raw_user_meta_data) values (ins, 'dir@test.invalid',
    '{"nom":"Dina Dirige","pays":"France","ville":"Lyon","statut":"Dirigeant d''assemblée","assemblee_nom":"  Maison   Dina ","assemblee_annee":"2018","tel":"+33 6 11 22 33 44","accord":true}');
  select id into asm from public.assemblees where nom = 'Maison Dina' and ville = 'Lyon' and annee_creation = 2018 and ajoute_par_id = ins;
  if asm is null or not exists (select 1 from public.membres where compte_id = ins and assemblee_id = asm and statut = 'Dirigeant d''assemblée') then raise exception 'ÉCHEC : assemblée du dirigeant non créée'; end if;
  if exists (select 1 from public.assemblees_inscription() x where x.id = asm) then raise exception 'ÉCHEC : assemblée d''un compte en attente visible à l''inscription'; end if;
  perform pg_temp.essai('admin refuse le dirigeant', adm, format('select public.supprimer_compte(%L)', ins), 'ok');
  if exists (select 1 from public.assemblees where id = asm) then raise exception 'ÉCHEC : l''assemblée d''une demande refusée doit disparaître'; end if;
  insert into public.assemblees (nom, ville, ajoute_par, ajoute_par_id) values ('Maison Alice', 'Lyon', 'Alice Test', ali) returning id into asm;
  perform pg_temp.essai('visiteur lit la liste d''inscription', null, 'select * from public.assemblees_inscription()', 'ok');
  perform pg_temp.essai('visiteur crée une assemblée', null, 'select public.assemblee_declaree(''{}'', ''Lyon'', null, ''x'')', 'refus');
  ins := gen_random_uuid();
  insert into auth.users (id, email, raw_user_meta_data) values (ins, 'mb@test.invalid', jsonb_build_object('nom', 'Max Membre', 'pays', 'France', 'ville', 'Lyon', 'statut', 'Membre', 'assemblee_id', asm, 'accord', true));
  if not exists (select 1 from public.membres where compte_id = ins and assemblee_id = asm) then raise exception 'ÉCHEC : assemblée choisie non reprise'; end if;
  -- Une année absurde ne bloque pas l'inscription.
  ins := gen_random_uuid();
  insert into auth.users (id, email, raw_user_meta_data) values (ins, 'an@test.invalid', '{"nom":"Anne Absurde","pays":"France","ville":"Lyon","statut":"Dirigeant d''assemblée","assemblee_nom":"Maison Anne","assemblee_annee":"99999x","accord":true}');
  if not exists (select 1 from public.assemblees where nom = 'Maison Anne' and annee_creation is null) then raise exception 'ÉCHEC : année absurde'; end if;
  -- Personne déjà suivie : sa fiche ne change qu'à la validation.
  insert into public.membres (prenom, nom, ville, statut, ajoute_par, ajoute_par_id) values ('Déjà', 'Suivie', 'Lyon', 'Membre', 'Alice Test', ali);
  ins := gen_random_uuid();
  insert into auth.users (id, email, raw_user_meta_data) values (ins, 'ds@test.invalid', '{"nom":"Déjà Suivie","pays":"France","ville":"Lyon","statut":"Dirigeant d''assemblée","assemblee_nom":"maison alice","accord":true}');
  if not exists (select 1 from public.membres where compte_id = ins and statut = 'Membre' and assemblee_id is null) then raise exception 'ÉCHEC : fiche changée avant validation'; end if;
  perform pg_temp.essai('admin valide la personne déjà suivie', adm, format('select public.definir_acces(%L, true)', ins), 'ok');
  if not exists (select 1 from public.membres where compte_id = ins and statut = 'Dirigeant d''assemblée' and assemblee_id = asm) then raise exception 'ÉCHEC : déclaration non reprise à la validation'; end if;
  -- « Mes informations » : sa propre fiche seulement.
  perform pg_temp.essai('membre complète sa fiche', bob, 'select public.completer_ma_fiche(''{"pays":"Pays Test","ville":"Ville Bob","lat":1,"lon":2,"statut":"Membre","tel":"+33 6 11 22 33 44","accord":true,"nom":"Faux Nom"}'')', 'ok');
  perform pg_temp.essai('… puis la corrige', bob, 'select public.completer_ma_fiche(''{"pays":"France","ville":"lyon","statut":"Jeune converti","tel":"+33 6 99 88 77 66","accord":true,"demenage_le":"2026-09-01","date_conversion":"2019-04-21","annee_conversion":"2019","annee_integration":"2024"}'')', 'ok');
  if not exists (select 1 from public.passages p join public.membres m on m.id = p.membre_id where m.compte_id = bob and p.ville = 'Ville Bob' and p.fin_le = '2026-09-01' and p.ajoute_par = 'Bob Test' and m.date_conversion = '2019-04-21' and m.annee_conversion = 2019 and m.annee_integration = 2024) then raise exception 'ÉCHEC : déménagement non gardé'; end if;
  select count(*) into n from public.membres where compte_id = bob and prenom = 'Bob' and nom = 'Test' and ville = 'Lyon' and statut = 'Jeune converti' and tel = '+33 6 99 88 77 66' and email = 'bob@test.invalid' and consentement_par = 'Bob Test' and ajoute_par = 'Bob Test';
  if n <> 1 or (select count(*) from public.membres where compte_id = bob) <> 1 then raise exception 'ÉCHEC : fiche personnelle incorrecte'; end if;
  perform pg_temp.essai('sans téléphone', bob, 'select public.completer_ma_fiche(''{"pays":"France","ville":"Lyon","statut":"Membre","accord":true}'')', 'refus');
  perform pg_temp.essai('statut interdit', bob, 'select public.completer_ma_fiche(''{"pays":"France","ville":"Lyon","statut":"super","tel":"+33 6 99 88 77 66","accord":true}'')', 'refus');
  perform pg_temp.essai('sans accord', ali, 'select public.completer_ma_fiche(''{"pays":"France","ville":"Lyon","statut":"Membre","tel":"+33 6 99 88 77 66"}'')', 'refus');
  perform pg_temp.essai('compte en attente complète sa fiche', att, 'select public.completer_ma_fiche(''{"pays":"France","ville":"Lyon","statut":"Membre","accord":true}'')', 'refus');
  perform pg_temp.essai('visiteur complète une fiche', null, 'select public.completer_ma_fiche(''{}'')', 'refus');
  perform pg_temp.essai('appel direct de ville_declaree', bob, 'select public.ville_declaree(''{"pays":"X","ville":"Y"}'')', 'refus');

  -- Valeurs piégées : le compte est créé, la fiche reste correcte.
  ins := gen_random_uuid();
  insert into auth.users (id, email, raw_user_meta_data) values (ins, 'ins2@test.invalid',
    '{"nom":"Pirate Test","pays":"Pays Test","ville":"Ville Piège","lat":9999,"lon":"x","statut":"super"}');
  if not exists (select 1 from public.membres where compte_id = ins and statut = 'Jeune converti' and nom = '' and email = '' and not consentement) then raise exception 'ÉCHEC : inscription sans accord'; end if;
  if exists (select 1 from public.villes where nom = 'Ville Piège' and lat is not null) then raise exception 'ÉCHEC : coordonnées invalides acceptées'; end if;

  -- Suppression d'un compte : ses saisies restent, signées de son nom.
  perform pg_temp.essai('principal supprime un compte', sup, format('select public.supprimer_compte(%L)', ali), 'ok');
  if not exists (select 1 from public.membres where id = fiche and ajoute_par = 'Alice Test' and ajoute_par_id is null) then raise exception 'ÉCHEC : fiche perdue avec son auteur'; end if;

  -- Sauvegarde : restaure en gardant les auteurs d'origine.
  perform pg_temp.essai('admin restaure', adm, format('select public.importer_sauvegarde(%L)',
    jsonb_build_object('membres', jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'prenom', 'Restaurée',
      'nom', 'Fiche', 'ville', 'Lyon', 'statut', 'À relancer', 'ajoute_par', 'Ancien Auteur', 'ajoute_par_id', gen_random_uuid())))), 'ok');
  if not exists (select 1 from public.membres where prenom = 'Restaurée' and statut = 'Rétrograde' and ajoute_par = 'Ancien Auteur') then raise exception 'ÉCHEC : sauvegarde non restaurée'; end if;
end;
$$;

rollback;
select 'Tous les tests de sécurité sont passés.' as resultat;
