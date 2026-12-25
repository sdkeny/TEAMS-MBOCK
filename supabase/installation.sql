-- =====================================================================
--  TEAMS MBOCK — installation ET mise à jour de la base Supabase
--
--  Supabase ▸ SQL Editor ▸ New query ▸ coller tout ce fichier ▸ « Run ».
--  Nouveau projet : un seul passage suffit.
--  Projet existant : relancez tout le fichier après chaque nouvelle version ;
--  il ajoute ce qui manque et conserve toutes les données.
--
--  Il remplace, en un seul fichier, les anciens scripts : schema.sql,
--  sorties.sql, retraites.sql, retraite_photos.sql, priere.sql,
--  objectifs.sql, admin_only.sql et reinit_mdp.sql.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- =====================================================================
--  1. TABLES
-- =====================================================================

-- Un profil par compte. Le rôle décide des droits (membre / admin / super).
create table if not exists public.profils (
  id       uuid primary key references auth.users on delete cascade,
  nom      text not null,
  role     text not null default 'membre' check (role in ('membre', 'admin', 'super')),
  cree_le  timestamptz not null default now()
);
-- Accès ouvert par un administrateur. Les comptes déjà créés gardent leur accès ;
-- les suivants attendent une validation (voir creer_profil).
alter table public.profils add column if not exists valide boolean not null default true;
alter table public.profils alter column valide set default false;
alter table public.profils add column if not exists ferme_le timestamptz;   -- accès fermé par un administrateur
alter table public.profils add column if not exists photo text;              -- chemin dans l'espace « profils »

-- Villes de l'équipe : coordonnées et effectif recensé.
create table if not exists public.villes (
  nom       text primary key,
  lat       double precision,
  lon       double precision,
  effectif  integer not null default 0
);
alter table public.villes add column if not exists pays text not null default 'France';

-- Personnes suivies.
create table if not exists public.membres (
  id              uuid primary key default gen_random_uuid(),
  prenom          text not null,
  nom             text not null,
  ville           text not null,
  statut          text not null default 'Jeune converti'
                  check (statut in ('Jeune converti', 'Membre', 'Dirigeant d''assemblée', 'Rétrograde')),
  tel             text not null default '',
  email           text not null default '',
  date_rencontre  date not null default current_date,
  note            text not null default '',
  ajoute_par      text not null,
  ajoute_par_id   uuid references auth.users on delete set null,
  cree_le         timestamptz not null default now()
);

-- Accord de la personne pour que ses coordonnées soient conservées (RGPD).
alter table public.membres add column if not exists consentement     boolean not null default false;
alter table public.membres add column if not exists consentement_le  date;
alter table public.membres add column if not exists consentement_par text;
alter table public.membres add column if not exists maj_le           timestamptz;
-- Compte de la personne, si elle s'est inscrite elle-même sur le site.
alter table public.membres add column if not exists compte_id        uuid references auth.users on delete set null;
-- Parcours : conversion, arrivée dans l'équipe, arrivée dans la ville actuelle, départ de l'équipe.
alter table public.membres add column if not exists annee_conversion  integer check (annee_conversion between 1900 and 2100);
-- Rencontre avec le Seigneur : la date, ou seulement l'année si le jour est inconnu.
alter table public.membres add column if not exists date_conversion   date;
alter table public.membres add column if not exists annee_integration integer check (annee_integration between 1900 and 2100);
alter table public.membres add column if not exists ville_depuis      date;
alter table public.membres add column if not exists parti_le          date;

-- Version 9 : trois statuts. Les anciens sont convertis :
--   Nouveau, En intégration → Jeune converti ; À relancer → Rétrograde.
alter table public.membres drop constraint if exists membres_statut_check;
update public.membres set statut = case statut when 'À relancer' then 'Rétrograde' else 'Jeune converti' end
 where statut in ('Nouveau', 'En intégration', 'À relancer');
alter table public.membres alter column statut set default 'Jeune converti';
alter table public.membres add constraint membres_statut_check check (statut in ('Jeune converti', 'Membre', 'Dirigeant d''assemblée', 'Rétrograde'));

-- Assemblées de maison. Pas d'adresse : la ville, et au plus le quartier.
create table if not exists public.assemblees (
  id             uuid primary key default gen_random_uuid(),
  nom            text not null check (trim(nom) <> ''),
  ville          text not null,
  quartier       text not null default '',
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now()
);
create unique index if not exists idx_assemblees_nom on public.assemblees (lower(nom), ville);
-- Création de l'assemblée : la date si elle est connue, sinon l'année seule.
alter table public.assemblees add column if not exists date_creation  date;
alter table public.assemblees add column if not exists annee_creation integer check (annee_creation between 1900 and 2100);
-- Dirigeant écrit à la main, quand il n'a pas de fiche.
alter table public.assemblees add column if not exists dirigeant text not null default '' check (length(dirigeant) <= 200);
alter table public.membres add column if not exists assemblee_id uuid references public.assemblees on delete set null;
create index if not exists idx_membres_assemblee on public.membres (assemblee_id);

-- Villes où la personne était avant : l'ancienne ville garde la trace de son passage.
create table if not exists public.passages (
  id             uuid primary key default gen_random_uuid(),
  membre_id      uuid not null references public.membres on delete cascade,
  ville          text not null,
  annee_debut    integer check (annee_debut between 1900 and 2100),      -- vide = inconnue
  fin_le         date not null,
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now()
);

-- Fil de suivi d'une personne.
create table if not exists public.commentaires (
  id         uuid primary key default gen_random_uuid(),
  membre_id  uuid not null references public.membres on delete cascade,
  texte      text not null,
  auteur     text not null,
  auteur_id  uuid references auth.users on delete set null,
  cree_le    timestamptz not null default now()
);

-- Sujets de prière : liés à une personne, ou sujets d'équipe (membre_id vide).
create table if not exists public.prieres (
  id         uuid primary key default gen_random_uuid(),
  membre_id  uuid references public.membres on delete cascade,
  texte      text not null,
  auteur     text not null,
  auteur_id  uuid references auth.users on delete set null,
  confie_le  date not null default current_date,
  exauce     boolean not null default false,
  exauce_le  date
);

-- Sorties d'évangélisation.
create table if not exists public.sorties (
  id             uuid primary key default gen_random_uuid(),
  date_sortie    date not null default current_date,
  ville          text not null,
  lieu           text not null default '',
  equipe         integer not null default 0,     -- évangélistes présents
  contacts       integer not null default 0,     -- personnes rencontrées
  decisions      integer not null default 0,
  note           text not null default '',
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now()
);

-- Actions évangéliques (version 18) : en ville ou en ligne, avec leurs fruits.
-- « equipe » compte les frères et sœurs ; contacts et decisions restent pour les anciennes sorties.
alter table public.sorties add column if not exists en_ligne      boolean not null default false;
alter table public.sorties add column if not exists participants  integer not null default 0 check (participants  between 0 and 1000000);
alter table public.sorties add column if not exists restaurations integer not null default 0 check (restaurations between 0 and 1000000);
alter table public.sorties add column if not exists conversions   integer not null default 0 check (conversions   between 0 and 1000000);
alter table public.sorties add column if not exists baptemes      integer not null default 0 check (baptemes      between 0 and 1000000);
alter table public.sorties drop constraint if exists sorties_endroit;
alter table public.sorties add constraint sorties_endroit check (en_ligne or trim(ville) <> '') not valid;

-- Retraites d'équipe.
create table if not exists public.retraites (
  id             uuid primary key default gen_random_uuid(),
  titre          text not null default '',
  lieu           text not null default '',
  date_debut     date not null default current_date,
  date_fin       date,                            -- vide = un seul jour
  participants   integer not null default 0,
  invites        integer not null default 0,
  conversions    integer not null default 0,
  baptemes       integer not null default 0,
  theme          text not null default '',
  note           text not null default '',
  images         jsonb not null default '[]'::jsonb,   -- URLs des photos
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now()
);

-- Réunions visio, tenues dans le site (voir rejoindre_visio).
create table if not exists public.reunions (
  id             uuid primary key default gen_random_uuid(),
  titre          text not null,
  debut_le       timestamptz not null,
  duree          integer not null default 60 check (duree between 5 and 1440),   -- minutes
  note           text not null default '',
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now()
);
alter table public.reunions drop column if exists lien;      -- essai de la version 7 : lien vers Zoom, Meet…

-- Temps de jeûne de l'équipe, et ceux qui y participent.
create table if not exists public.temps_jeune (
  id             uuid primary key default gen_random_uuid(),
  titre          text not null,
  date_debut     date not null,
  date_fin       date,                            -- vide = un seul jour
  forme          text not null default '',        -- « de 6 h à 18 h », « Daniel »…
  note           text not null default '',        -- sujets de prière
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now(),
  check (date_fin >= date_debut)
);
alter table public.temps_jeune add column if not exists type text not null default '' check (type in ('', 'Partiel', 'Complet'));      -- vide = non précisé
create table if not exists public.jeune_inscrits (
  id         uuid primary key default gen_random_uuid(),
  jeune_id   uuid not null references public.temps_jeune on delete cascade,
  auteur     text not null,
  auteur_id  uuid references auth.users on delete set null,
  cree_le    timestamptz not null default now()
);
-- Chacun ajoute autant de comptes rendus qu'il veut : ils s'additionnent.
alter table public.jeune_inscrits drop constraint if exists jeune_inscrits_jeune_id_auteur_id_key;
create index if not exists idx_jeune_inscrits_jeune on public.jeune_inscrits (jeune_id);
-- L'administrateur fixe le nombre de jeûnes ; chacun rend compte des siens.
alter table public.temps_jeune    add column if not exists nombre   integer;
-- « nombre » : objectif commun, tous participants réunis.
alter table public.temps_jeune    drop constraint if exists temps_jeune_nombre_check;
alter table public.temps_jeune    add constraint temps_jeune_nombre_check check (nombre between 1 and 1000000);
alter table public.jeune_inscrits add column if not exists partiels integer not null default 0 check (partiels between 0 and 366);
alter table public.jeune_inscrits add column if not exists complets integer not null default 0 check (complets between 0 and 366);
alter table public.jeune_inscrits add column if not exists etat     text not null default 'À venir' check (etat in ('À venir', 'En cours', 'Effectué'));

-- Accès au serveur vidéo LiveKit, rempli par visio.sql. Ce schéma n'est pas exposé
-- par l'API et personne n'y a de droit : seule rejoindre_visio lit le secret.
create schema if not exists prive;
revoke all on schema prive from public, anon, authenticated;
create table if not exists prive.livekit (
  id      boolean primary key default true check (id),      -- une seule ligne
  url     text not null,
  cle     text not null,
  secret  text not null
);
alter table prive.livekit enable row level security;
revoke all on prive.livekit from public, anon, authenticated;

-- Objectifs d'heures de prière (nommés, avec un nombre d'heures visé).
create table if not exists public.objectifs (
  id          uuid primary key default gen_random_uuid(),
  nom         text not null,
  cible       numeric(8,2),
  cree_par    text,
  cree_par_id uuid references auth.users on delete set null,
  cree_le     timestamptz not null default now()
);

-- Heures de prière, rattachées (ou non) à un objectif.
create table if not exists public.priere_heures (
  id           uuid primary key default gen_random_uuid(),
  heures       numeric(6,2) not null check (heures > 0),
  heure_debut  time,
  heure_fin    time,
  date_priere  date not null default current_date,
  note         text not null default '',
  objectif_id  uuid references public.objectifs on delete set null,
  auteur       text not null,
  auteur_id    uuid references auth.users on delete set null,
  cree_le      timestamptz not null default now()
);

-- Instants réels de début et de fin : affichés à l'heure locale de chacun.
alter table public.priere_heures add column if not exists debut_le timestamptz;
alter table public.priere_heures add column if not exists fin_le   timestamptz;
-- « heures » est la durée ; le total prié est la durée multipliée par les participants.
alter table public.priere_heures add column if not exists participants integer not null default 1 check (participants between 1 and 100000);

-- Objectif d'importunité d'un sujet, en nombre de fois. Vide : pas d'objectif.
alter table public.prieres add column if not exists importunite_cible integer check (importunite_cible between 1 and 10000000);

-- Importunité : combien de fois chacun a prié pour un sujet. Les nombres s'additionnent.
create table if not exists public.importunites (
  id         uuid primary key default gen_random_uuid(),
  priere_id  uuid not null references public.prieres on delete cascade,
  nombre     integer not null check (nombre between 1 and 100000),
  auteur     text not null,
  auteur_id  uuid references auth.users on delete set null,
  cree_le    timestamptz not null default now()
);
-- Temps passé, en minutes. Une saisie porte un nombre de fois, un temps, ou les deux.
alter table public.importunites add column if not exists minutes integer not null default 0 check (minutes between 0 and 6000000);
alter table public.importunites drop constraint if exists importunites_nombre_check;
alter table public.importunites drop constraint if exists importunites_saisie_check;
alter table public.importunites add constraint importunites_saisie_check check (nombre between 0 and 100000 and (nombre > 0 or minutes > 0));
create index if not exists idx_importunites_priere on public.importunites (priere_id);

-- Calendrier de Fabrice MBOCK : une ligne par jour. Seuls les administrateurs l'écrivent.
create table if not exists public.calendrier (
  id             uuid primary key default gen_random_uuid(),
  jour           date not null,
  texte          text not null check (trim(texte) <> '' and length(texte) <= 200),
  ajoute_par     text not null,
  ajoute_par_id  uuid references auth.users on delete set null,
  cree_le        timestamptz not null default now()
);
create index if not exists idx_calendrier_jour on public.calendrier (jour);

-- Paramètres d'équipe (clé / valeur).
create table if not exists public.parametres (
  id      uuid primary key default gen_random_uuid(),
  cle     text unique not null,
  valeur  text not null default '',
  maj_par text,
  maj_le  timestamptz not null default now()
);

create index if not exists idx_membres_ville       on public.membres (ville);
create index if not exists idx_passages_membre     on public.passages (membre_id);
create index if not exists idx_commentaires_membre on public.commentaires (membre_id);
create index if not exists idx_prieres_membre      on public.prieres (membre_id);
create index if not exists idx_sorties_date        on public.sorties (date_sortie);
create index if not exists idx_retraites_debut     on public.retraites (date_debut);
create index if not exists idx_heures_objectif     on public.priere_heures (objectif_id);

-- =====================================================================
--  2. FONCTIONS
-- =====================================================================

-- Version de la base : le site vérifie qu'elle est à jour, et la tâche
-- planifiée l'appelle pour garder le projet actif. Ne révèle aucune donnée.
create or replace function public.version_base()
returns integer language sql stable set search_path = '' as $$ select 25 $$;

create or replace function public.base64url(octets bytea)
returns text language sql immutable set search_path = '' as $$ select translate(encode(octets, 'base64'), E'+/=\n', '-_') $$;

-- Retrouve la ville indiquée, ou l'ajoute avec son pays et sa position.
create or replace function public.ville_declaree(infos jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_pays  text := left(trim(coalesce(infos->>'pays', '')), 60);
  v_ville text := left(trim(coalesce(infos->>'ville', '')), 60);
  la double precision; lo double precision; trouvee text;
begin
  if v_pays = '' or v_ville = '' then return null; end if;
  select nom into trouvee from public.villes where pays = v_pays and lower(nom) in (lower(v_ville), lower(v_ville || ' (' || v_pays || ')')) limit 1;
  if trouvee is not null then return trouvee; end if;
  if exists (select 1 from public.villes where lower(nom) = lower(v_ville)) then v_ville := v_ville || ' (' || v_pays || ')'; end if;   -- homonyme
  if jsonb_typeof(infos->'lat') = 'number' and jsonb_typeof(infos->'lon') = 'number' then
    la := (infos->>'lat')::double precision;  lo := (infos->>'lon')::double precision;
    if abs(la) > 90 or abs(lo) > 180 then la := null;  lo := null; end if;
  end if;
  insert into public.villes (nom, pays, lat, lon) values (v_ville, v_pays, la, lo) on conflict (nom) do nothing;
  return v_ville;
end;
$$;

-- Assemblée déclarée à l'inscription : un dirigeant donne le nom de la sienne (créée
-- si elle n'existe pas dans sa ville), les autres en choisissent une dans la liste.
create or replace function public.assemblee_declaree(infos jsonb, lieu text, compte uuid, qui text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_nom text := left(regexp_replace(trim(coalesce(infos->>'assemblee_nom', '')), '\s+', ' ', 'g'), 80);
  trouvee uuid;
begin
  if infos->>'statut' = 'Dirigeant d''assemblée' and v_nom <> '' then
    insert into public.assemblees (nom, ville, annee_creation, ajoute_par, ajoute_par_id)
    values (v_nom, lieu, case when infos->>'assemblee_annee' ~ '^(19|20)[0-9]{2}$' then (infos->>'assemblee_annee')::integer end, qui, compte) on conflict do nothing;
    select id into trouvee from public.assemblees where lower(nom) = lower(v_nom) and ville = lieu;
  else
    select id into trouvee from public.assemblees where id::text = infos->>'assemblee_id';
  end if;
  return trouvee;
end;
$$;

-- Import d'un fichier : remplace en une fois les années qu'il contient, ou rien.
create or replace function public.remplacer_calendrier(lignes jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not public.est_admin() then raise exception 'Réservé aux administrateurs.'; end if;
  if jsonb_typeof(lignes) is distinct from 'array' or jsonb_array_length(lignes) not between 1 and 3000 then raise exception 'Calendrier vide ou trop long.'; end if;
  delete from public.calendrier c
   where extract(year from c.jour) in (select extract(year from (x->>'jour')::date) from jsonb_array_elements(lignes) x);
  insert into public.calendrier (jour, texte, ajoute_par, ajoute_par_id)
  select (x->>'jour')::date, trim(x->>'texte'), (select nom from public.profils where id = auth.uid()), auth.uid() from jsonb_array_elements(lignes) x;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Liste proposée à l'inscription, donc lisible sans compte : le nom et la ville, rien
-- d'autre. Une assemblée créée par un compte pas encore validé n'y figure pas.
create or replace function public.assemblees_inscription()
returns table (id uuid, nom text, ville text) language sql stable security definer set search_path = '' as $$
  select a.id, a.nom, a.ville from public.assemblees a
   where a.ajoute_par_id is null or exists (select 1 from public.profils p where p.id = a.ajoute_par_id and p.valide)
   order by a.ville, a.nom limit 1000;
$$;

-- Crée la fiche de la personne qui s'inscrit : pays, ville, statut. Elle apparaît
-- aussitôt sur la carte. Ces informations viennent d'un visiteur : tout est borné.
create or replace function public.creer_fiche_inscription(compte uuid, courriel text, infos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  complet text := left(regexp_replace(trim(coalesce(infos->>'nom', '')), '\s+', ' ', 'g'), 80);
  v_statut text := infos->>'statut';
  accord  boolean := coalesce(infos->>'accord', '') = 'true';
  v_tel   text := left(trim(coalesce(infos->>'tel', '')), 30);
  trouvee text; fiche uuid; asm uuid;
begin
  if complet = '' then return; end if;
  if v_tel !~ '^\+[0-9 ]{7,29}$' then v_tel := ''; end if;
  if v_statut is null or v_statut not in ('Jeune converti', 'Membre', 'Dirigeant d''assemblée') then v_statut := 'Jeune converti'; end if;

  trouvee := public.ville_declaree(infos);
  if trouvee is null then return; end if;

  asm := public.assemblee_declaree(infos, trouvee, compte, case when accord then complet else split_part(complet, ' ', 1) end);

  -- Déjà suivie par l'équipe : on relie sa fiche au compte, sans rien y changer
  -- (son statut et son assemblée sont repris à la validation, voir definir_acces).
  select id into fiche from public.membres
   where compte_id is null and ville = trouvee and lower(trim(prenom || ' ' || nom)) = lower(complet) limit 1;
  if fiche is not null then
    update public.membres set compte_id = compte where id = fiche;
    return;
  end if;
  insert into public.membres (prenom, nom, ville, assemblee_id, statut, email, tel, ajoute_par, ajoute_par_id, compte_id, consentement, consentement_le, consentement_par)
  values (split_part(complet, ' ', 1),
          case when accord then trim(substr(complet, length(split_part(complet, ' ', 1)) + 1)) else '' end,
          trouvee, asm, v_statut, case when accord then coalesce(left(courriel, 120), '') else '' end, case when accord then v_tel else '' end,
          case when accord then complet else split_part(complet, ' ', 1) end, compte, compte,
          accord, case when accord then current_date end, case when accord then complet end);
end;
$$;

-- « Mes informations » : un membre complète ou corrige sa propre fiche.
-- Le nom et l'e-mail viennent de son compte, jamais du navigateur.
create or replace function public.completer_ma_fiche(infos jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid(); fiche uuid; lieu text; complet text; courriel text;
begin
  if not public.est_valide() then raise exception 'Compte non validé.'; end if;
  if coalesce(infos->>'accord', '') <> 'true' then raise exception 'Votre accord est nécessaire pour enregistrer ces informations.'; end if;
  if coalesce(infos->>'statut', '') not in ('Jeune converti', 'Membre', 'Dirigeant d''assemblée') then raise exception 'Choisissez votre statut.'; end if;
  if coalesce(infos->>'tel', '') !~ '^\+[0-9 ]{7,29}$' then raise exception 'Indiquez votre numéro de téléphone avec son indicatif.'; end if;
  lieu := public.ville_declaree(infos);
  if lieu is null then raise exception 'Indiquez votre pays et votre ville.'; end if;
  select p.nom, u.email into complet, courriel from public.profils p join auth.users u on u.id = p.id where p.id = moi;

  perform set_config('mbock.import', 'oui', true);      -- ces champs sont déjà contrôlés ici
  select id into fiche from public.membres where compte_id = moi order by cree_le limit 1;
  if fiche is null then
    perform public.creer_fiche_inscription(moi, courriel, infos || jsonb_build_object('nom', complet));
    select id into fiche from public.membres where compte_id = moi order by cree_le limit 1;
  end if;
  update public.membres set ville = lieu, statut = infos->>'statut', tel = infos->>'tel', maj_le = now(),
    -- Date de déménagement : seulement si la ville change (voir noter_passage).
    ville_depuis      = case when ville <> lieu then coalesce(nullif(infos->>'demenage_le', '')::date, ville_depuis) else ville_depuis end,
    assemblee_id      = case when infos ? 'assemblee_id'      then nullif(infos->>'assemblee_id', '')::uuid         else assemblee_id end,
    date_conversion   = case when infos ? 'date_conversion'   then nullif(infos->>'date_conversion', '')::date      else date_conversion end,
    annee_conversion  = case when infos ? 'annee_conversion'  then nullif(infos->>'annee_conversion', '')::integer  else annee_conversion end,
    annee_integration = case when infos ? 'annee_integration' then nullif(infos->>'annee_integration', '')::integer else annee_integration end,
    consentement = true, consentement_le = coalesce(consentement_le, current_date), consentement_par = coalesce(consentement_par, complet)
   where id = fiche;
  perform set_config('mbock.import', '', true);
end;
$$;

-- Crée le profil à l'inscription, avec le nom saisi sur le site.
-- Le compte attend la validation d'un administrateur, sauf si le réglage
-- « validation_comptes » vaut « non ».
create or replace function public.creer_profil()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profils (id, nom, valide)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data->>'nom'), ''), new.email), 80),
          exists (select 1 from public.parametres where cle = 'validation_comptes' and valeur = 'non'))
  on conflict (id) do nothing;
  -- Un problème sur la fiche ne doit jamais empêcher de créer le compte.
  begin
    perform public.creer_fiche_inscription(new.id, new.email, new.raw_user_meta_data);
  exception when others then
    raise warning 'Fiche d''inscription non créée : %', sqlerrm;
  end;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.creer_profil();

-- Rôles (security definer : évite une récursion dans les règles RLS).
create or replace function public.est_valide()
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.profils where id = auth.uid() and valide);
$$;

create or replace function public.est_admin()
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.profils where id = auth.uid() and valide and role in ('admin', 'super'));
$$;

create or replace function public.est_super()
returns boolean language sql security definer set search_path = '' stable as $$
  select exists (select 1 from public.profils where id = auth.uid() and valide and role = 'super');
$$;

-- Totaux de l'équipe pour tous les membres : des nombres, et le nom des dirigeants
-- d'assemblée. Aucune fiche n'est révélée (voir les règles « membres » plus bas).
create or replace function public.chiffres_equipe()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.est_valide() then raise exception 'Compte non validé.'; end if;
  return (
    with m as (
      select statut, ville, assemblee_id, prenom, nom, (parti_le is not null and parti_le <= current_date) as parti, parti_le,
             coalesce(annee_integration, extract(year from date_rencontre)::integer) as arrivee
        from public.membres),
    a as (select * from m where not parti)
    select jsonb_build_object(
      'total',      (select count(*) from a),
      'partis',     (select count(*) from m where parti),
      'sans',       (select count(*) from a where assemblee_id is null),
      'statuts',    (select coalesce(jsonb_object_agg(k, n), '{}') from (select statut k, count(*) n from a group by 1) x),
      'villes',     (select coalesce(jsonb_object_agg(k, n), '{}') from (select ville k, count(*) n from a group by 1) x),
      'assemblees', (select coalesce(jsonb_object_agg(k, n), '{}') from (select assemblee_id k, count(*) n from a where assemblee_id is not null group by 1) x),
      'dirigeants', (select coalesce(jsonb_object_agg(k, n), '{}') from (select assemblee_id k, jsonb_agg(trim(prenom || ' ' || nom) order by prenom, nom) n
                       from a where assemblee_id is not null and statut = 'Dirigeant d''assemblée' group by 1) x),
      'arrivees',   (select coalesce(jsonb_object_agg(k, n), '{}') from (select arrivee k, count(*) n from m where arrivee is not null group by 1) x),
      'departs',    (select coalesce(jsonb_object_agg(k, n), '{}') from (select greatest(arrivee, extract(year from parti_le)::integer) k, count(*) n from m where parti group by 1) x)));
end;
$$;

-- Changement de rôle : seul le principal, jamais vers « super », 4 administrateurs
-- au plus. (Depuis l'éditeur SQL, auth.uid() est vide : tout reste possible.)
create or replace function public.controler_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.role is distinct from old.role and auth.uid() is not null then
    if not public.est_super() then
      raise exception 'Seul l''administrateur principal peut changer un rôle.';
    end if;
    if old.role = 'super' or new.role = 'super' then
      raise exception 'Le rôle d''administrateur principal ne se change pas depuis le site.';
    end if;
    if new.role = 'admin' then
      perform pg_advisory_xact_lock(20260722);   -- deux nominations simultanées
      if (select count(*) from public.profils where role in ('admin', 'super')) >= 4 then
        raise exception 'Maximum atteint : 4 administrateurs.';
      end if;
      if not new.valide then
        raise exception 'Validez d''abord l''accès de ce compte.';
      end if;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists profils_role on public.profils;
create trigger profils_role before update on public.profils
  for each row execute function public.controler_role();

-- Signature des saisies : l'auteur est celui du compte connecté, et ne change
-- plus ensuite. Le navigateur ne peut donc pas écrire au nom d'un autre.
-- Exception : la restauration d'une sauvegarde (importer_sauvegarde).
create or replace function public.signer()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  qui text;
begin
  if auth.uid() is null or coalesce(current_setting('mbock.import', true), '') = 'oui' then
    return new;
  end if;
  if tg_op = 'INSERT' then
    select nom into qui from public.profils where id = auth.uid();
    if tg_argv[0] = 'ajoute_par' then
      new.ajoute_par := qui;  new.ajoute_par_id := auth.uid();
    else
      new.auteur := qui;  new.auteur_id := auth.uid();
    end if;
  elsif tg_argv[0] = 'ajoute_par' then
    new.ajoute_par := old.ajoute_par;
    -- Si le compte de l'auteur vient d'être supprimé, la référence se vide.
    if old.ajoute_par_id is null then new.ajoute_par_id := null;
    elsif exists (select 1 from auth.users where id = old.ajoute_par_id) then new.ajoute_par_id := old.ajoute_par_id; end if;
  else
    new.auteur := old.auteur;
    if old.auteur_id is null then new.auteur_id := null;
    elsif exists (select 1 from auth.users where id = old.auteur_id) then new.auteur_id := old.auteur_id; end if;
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['membres','assemblees','passages','sorties','retraites','reunions','temps_jeune','calendrier'] loop
    execute format('drop trigger if exists a_signer on public.%I', t);
    execute format('create trigger a_signer before insert or update on public.%I for each row execute function public.signer(''ajoute_par'')', t);
  end loop;
  foreach t in array array['commentaires','prieres','priere_heures','jeune_inscrits','importunites'] loop
    execute format('drop trigger if exists a_signer on public.%I', t);
    execute format('create trigger a_signer before insert or update on public.%I for each row execute function public.signer(''auteur'')', t);
  end loop;
end;
$$;

-- Changement de ville : l'ancienne est gardée dans « passages » quand une nouvelle
-- date d'arrivée est donnée. Sans date, c'est une simple correction.
create or replace function public.noter_passage()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ville <> old.ville and new.ville_depuis is not null and new.ville_depuis is distinct from old.ville_depuis then
    insert into public.passages (membre_id, ville, annee_debut, fin_le, ajoute_par, ajoute_par_id)
    values (new.id, old.ville, coalesce(extract(year from old.ville_depuis)::integer, old.annee_integration), new.ville_depuis,
            coalesce((select nom from public.profils where id = auth.uid()), new.ajoute_par), auth.uid());
  end if;
  return null;
end;
$$;
drop trigger if exists c_passage on public.membres;
create trigger c_passage after update on public.membres
  for each row execute function public.noter_passage();

-- Accord de la personne : sans lui, seuls le prénom et la ville sont conservés.
-- Les fiches antérieures à cette règle restent telles quelles, à régulariser.
create or replace function public.controler_consentement()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or coalesce(current_setting('mbock.import', true), '') = 'oui' then
    return new;
  end if;
  new.maj_le := now();
  -- Le lien avec un compte ne se pose qu'à l'inscription.
  if tg_op = 'INSERT' then new.compte_id := null;
  elsif new.compte_id is not null or exists (select 1 from auth.users where id = old.compte_id) then new.compte_id := old.compte_id; end if;
  if new.consentement and (tg_op = 'INSERT' or not old.consentement) then
    new.consentement_le := current_date;
    select nom into new.consentement_par from public.profils where id = auth.uid();
  elsif new.consentement then
    new.consentement_le := old.consentement_le;  new.consentement_par := old.consentement_par;
  elsif tg_op = 'UPDATE' and old.consentement then      -- accord retiré : on efface
    new.nom := '';  new.tel := '';  new.email := '';  new.note := '';  new.annee_conversion := null;  new.date_conversion := null;
    new.consentement_le := null;  new.consentement_par := null;
  else
    new.consentement_le := null;  new.consentement_par := null;
    if (tg_op = 'INSERT' and ((new.nom || new.tel || new.email || new.note) <> '' or new.annee_conversion is not null or new.date_conversion is not null))
       or (tg_op = 'UPDATE' and ((new.nom <> old.nom and new.nom <> '') or (new.tel <> old.tel and new.tel <> '')
           or (new.email <> old.email and new.email <> '') or (new.note <> old.note and new.note <> '')
           or (new.annee_conversion is distinct from old.annee_conversion and new.annee_conversion is not null)
           or (new.date_conversion is distinct from old.date_conversion and new.date_conversion is not null))) then
      raise exception 'Sans l''accord de la personne, seuls le prénom et la ville peuvent être enregistrés.';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists b_consentement on public.membres;
create trigger b_consentement before insert or update on public.membres
  for each row execute function public.controler_consentement();

-- ---------- Gestion des comptes (administrateurs) ----------

-- Vérifie que l'appelant peut agir sur ce compte ; renvoie le rôle de la cible.
create or replace function public.verifier_cible(cible uuid)
returns text language plpgsql security definer set search_path = '' stable as $$
declare
  role_cible text;
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs.';
  end if;
  select role into role_cible from public.profils where id = cible;
  if role_cible is null then
    raise exception 'Compte introuvable.';
  end if;
  if role_cible in ('admin', 'super') and not public.est_super() then
    raise exception 'Seul l''administrateur principal peut agir sur un administrateur.';
  end if;
  return role_cible;
end;
$$;

-- Comptes avec e-mail et dernière connexion : pour savoir qui l'on valide.
create or replace function public.liste_comptes()
returns table (id uuid, nom text, role text, valide boolean, email text, cree_le timestamptz, vu_le timestamptz)
language plpgsql security definer set search_path = '' stable as $$
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs.';
  end if;
  return query
    select p.id, p.nom, p.role, p.valide, u.email::text, p.cree_le, u.last_sign_in_at
    from public.profils p join auth.users u on u.id = p.id;
end;
$$;

-- Ouvre ou suspend l'accès d'un compte. Effet immédiat.
create or replace function public.definir_acces(cible uuid, ouvert boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.verifier_cible(cible) <> 'membre' then
    raise exception 'Retirez d''abord le rôle d''administrateur.';
  end if;
  -- Première validation d'une personne déjà suivie : ce qu'elle a déclaré complète sa fiche.
  if ouvert and exists (select 1 from public.profils where id = cible and not valide and ferme_le is null) then
    update public.membres m
       set assemblee_id = coalesce(m.assemblee_id, public.assemblee_declaree(u.raw_user_meta_data, m.ville, cible, p.nom)),
           statut = case when u.raw_user_meta_data->>'statut' = 'Dirigeant d''assemblée' then 'Dirigeant d''assemblée' else m.statut end
      from auth.users u join public.profils p on p.id = u.id
     where u.id = cible and m.compte_id = cible and m.ajoute_par_id is distinct from cible;
  end if;
  update public.profils set valide = ouvert, ferme_le = case when ouvert then null else now() end where id = cible;
end;
$$;

-- Supprime un compte. Un administrateur : seulement une demande en attente.
-- Les saisies de la personne restent, signées de son nom. Si la demande n'a jamais
-- été acceptée, la fiche créée par son inscription disparaît avec elle.
create or replace function public.supprimer_compte(cible uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.verifier_cible(cible) <> 'membre' then
    raise exception 'Retirez d''abord le rôle d''administrateur.';
  end if;
  if not public.est_super() and (select valide from public.profils where id = cible) then
    raise exception 'Seul l''administrateur principal peut supprimer un compte actif.';
  end if;
  delete from public.membres m using public.profils p
   where p.id = cible and not p.valide and p.ferme_le is null and m.compte_id = cible and m.ajoute_par_id = cible;
  delete from public.assemblees a using public.profils p
   where p.id = cible and not p.valide and p.ferme_le is null and a.ajoute_par_id = cible
     and not exists (select 1 from public.membres m where m.assemblee_id = a.id);
  delete from auth.users where id = cible;
end;
$$;

-- Photo de profil : chacun change la sienne, et rien d'autre de son profil.
-- Le fichier est dans l'espace « profils », sous un dossier à son identifiant.
create or replace function public.definir_photo(chemin text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.est_valide() then
    raise exception 'Compte non validé.';
  end if;
  if chemin is not null and chemin !~ ('^' || auth.uid()::text || '/[0-9a-f-]{36}\.jpg$') then
    raise exception 'Photo non reconnue.';
  end if;
  update public.profils set photo = chemin where id = auth.uid();
end;
$$;

-- Nouveau mot de passe donné par un administrateur, sans e-mail.
-- Le principal réinitialise tout le monde ; un admin, seulement les membres.
create or replace function public.admin_reinit_mdp(cible uuid, nouveau text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform public.verifier_cible(cible);
  if length(nouveau) < 10 or nouveau !~ '[A-Za-zÀ-ÿ]' or nouveau !~ '[0-9]' then
    raise exception 'Le mot de passe doit faire au moins 10 caractères et mêler lettres et chiffres.';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(nouveau, extensions.gen_salt('bf')), updated_at = now()
   where id = cible;
  -- Les appareils déjà connectés devront se reconnecter.
  begin
    delete from auth.sessions where user_id = cible;
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- Ouvre la salle de visio : vérifie le compte et l'horaire, puis signe un accès
-- LiveKit (jeton JWT, HS256) valable 10 minutes, pour cette seule salle.
create or replace function public.rejoindre_visio(reunion uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  r public.reunions; k prive.livekit; qui text; corps text;
  maintenant bigint := extract(epoch from now())::bigint;
begin
  if not public.est_valide() then raise exception 'Compte non validé.'; end if;
  select * into r from public.reunions x where x.id = reunion;
  if not found then raise exception 'Cette réunion n''existe plus.'; end if;
  if now() < r.debut_le - interval '15 minutes' then raise exception 'La salle ouvre 15 minutes avant le début.'; end if;
  if now() > r.debut_le + make_interval(mins => r.duree + 60) then raise exception 'Cette réunion est terminée.'; end if;
  select * into k from prive.livekit;
  if not found then raise exception 'La visio n''est pas encore branchée : l''administrateur principal doit exécuter visio.sql dans Supabase.'; end if;
  select nom into qui from public.profils where id = auth.uid();
  corps := public.base64url(convert_to('{"alg":"HS256","typ":"JWT"}', 'UTF8')) || '.' || public.base64url(convert_to(jsonb_build_object(
    'iss', k.cle, 'sub', auth.uid(), 'name', qui, 'nbf', maintenant - 60, 'exp', maintenant + 600,
    'video', jsonb_build_object('room', r.id, 'roomJoin', true, 'canPublish', true, 'canSubscribe', true))::text, 'UTF8'));
  return jsonb_build_object('url', k.url, 'jeton', corps || '.' || public.base64url(extensions.hmac(convert_to(corps, 'UTF8'), convert_to(k.secret, 'UTF8'), 'sha256')));
end;
$$;

-- Restaure une sauvegarde JSON exportée depuis le site. Ajoute ce qui manque,
-- ne modifie ni n'écrase rien d'existant. Tout passe, ou rien.
create or replace function public.importer_sauvegarde(donnees jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  t text;  ligne jsonb;  cols text;  cle text;  n integer;  total integer := 0;
begin
  if not public.est_admin() then
    raise exception 'Réservé aux administrateurs.';
  end if;
  perform set_config('mbock.import', 'oui', true);
  foreach t in array array['villes','assemblees','membres','commentaires','prieres','importunites','sorties','retraites','objectifs','priere_heures','reunions','passages','temps_jeune','jeune_inscrits','calendrier'] loop
    if jsonb_typeof(donnees->t) is distinct from 'array' then continue; end if;
    for ligne in select * from jsonb_array_elements(donnees->t) loop
      foreach cle in array array['ajoute_par_id','auteur_id','cree_par_id','compte_id'] loop
        if ligne ? cle and not exists (select 1 from auth.users where id::text = ligne->>cle) then
          ligne := jsonb_set(ligne, array[cle], 'null');
        end if;
      end loop;
      if t = 'membres' and ligne->>'statut' in ('Nouveau', 'En intégration', 'À relancer') then      -- sauvegarde d'avant la version 9
        ligne := jsonb_set(ligne, '{statut}', case ligne->>'statut' when 'À relancer' then '"Rétrograde"'::jsonb else '"Jeune converti"'::jsonb end);
      end if;
      if t = 'membres' and ligne->>'assemblee_id' is not null and not exists (select 1 from public.assemblees where id::text = ligne->>'assemblee_id') then
        ligne := jsonb_set(ligne, '{assemblee_id}', 'null');
      end if;
      select string_agg(quote_ident(column_name), ', ') into cols
        from information_schema.columns
       where table_schema = 'public' and table_name = t and ligne ? column_name;
      if cols is null then raise exception 'Fichier de sauvegarde non reconnu.'; end if;
      execute format('insert into public.%I (%s) select %s from jsonb_populate_record(null::public.%I, $1) on conflict do nothing', t, cols, cols, t)
        using ligne;
      get diagnostics n = row_count;
      total := total + n;
    end loop;
  end loop;
  perform set_config('mbock.import', '', true);
  return total;
end;
$$;

-- =====================================================================
--  3. DROITS D'ACCÈS PAR L'API
--     Larges ici ; c'est le RLS (section 4) qui filtre ligne par ligne.
--     Un visiteur sans compte (anon) n'a accès à aucune table.
-- =====================================================================
grant usage on schema public to anon, authenticated;
revoke all on
  public.profils, public.villes, public.membres, public.commentaires, public.prieres,
  public.sorties, public.retraites, public.reunions, public.objectifs, public.priere_heures, public.parametres,
  public.passages, public.temps_jeune, public.jeune_inscrits, public.assemblees, public.importunites, public.calendrier
  from anon, authenticated;
grant select, insert, update, delete on
  public.villes, public.membres, public.commentaires, public.prieres,
  public.sorties, public.retraites, public.reunions, public.objectifs, public.priere_heures, public.parametres,
  public.passages, public.temps_jeune, public.jeune_inscrits, public.assemblees, public.importunites, public.calendrier
  to authenticated;
grant select, update (nom, role) on public.profils to authenticated;

revoke all on function
  public.creer_profil(), public.creer_fiche_inscription(uuid, text, jsonb), public.ville_declaree(jsonb), public.completer_ma_fiche(jsonb), public.controler_role(), public.signer(), public.controler_consentement(), public.noter_passage(),
  public.est_valide(), public.est_admin(), public.est_super(), public.chiffres_equipe(), public.verifier_cible(uuid),
  public.liste_comptes(), public.definir_acces(uuid, boolean), public.supprimer_compte(uuid),
  public.admin_reinit_mdp(uuid, text), public.importer_sauvegarde(jsonb), public.definir_photo(text),
  public.rejoindre_visio(uuid), public.base64url(bytea),
  public.assemblee_declaree(jsonb, text, uuid, text), public.assemblees_inscription(), public.remplacer_calendrier(jsonb)
  from public, anon, authenticated;
grant execute on function
  public.est_valide(), public.est_admin(), public.est_super(), public.chiffres_equipe(),
  public.liste_comptes(), public.definir_acces(uuid, boolean), public.supprimer_compte(uuid),
  public.admin_reinit_mdp(uuid, text), public.importer_sauvegarde(jsonb), public.definir_photo(text), public.completer_ma_fiche(jsonb), public.rejoindre_visio(uuid), public.remplacer_calendrier(jsonb)
  to authenticated;
grant execute on function public.version_base(), public.assemblees_inscription() to anon, authenticated;

-- =====================================================================
--  4. RÈGLES PAR LIGNE (Row Level Security)
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['profils','villes','membres','commentaires','prieres',
                           'sorties','retraites','reunions','objectifs','priere_heures','parametres',
                           'passages','temps_jeune','jeune_inscrits','assemblees','importunites','calendrier'] loop
    execute format('alter table public.%I enable row level security', t);
    -- Tout compte validé peut lire ; les données personnelles sont restreintes juste après.
    execute format('drop policy if exists %I on public.%I', t || '_lecture', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.est_valide()))', t || '_lecture', t);
  end loop;
end;
$$;

-- Données personnelles : chacun ne voit que sa fiche et celles qu'il a enregistrées ;
-- les administrateurs voient tout. Commentaires, villes précédentes et sujets de
-- prière d'une personne suivent sa fiche (« exists » applique la règle de membres).
drop policy if exists membres_lecture on public.membres;
create policy membres_lecture on public.membres for select to authenticated
  using ((select public.est_valide()) and ((select public.est_admin()) or compte_id = (select auth.uid()) or ajoute_par_id = (select auth.uid())));
drop policy if exists commentaires_lecture on public.commentaires;
create policy commentaires_lecture on public.commentaires for select to authenticated
  using ((select public.est_valide()) and exists (select 1 from public.membres m where m.id = membre_id));
drop policy if exists passages_lecture on public.passages;
create policy passages_lecture on public.passages for select to authenticated
  using ((select public.est_valide()) and exists (select 1 from public.membres m where m.id = membre_id));
drop policy if exists prieres_lecture on public.prieres;
create policy prieres_lecture on public.prieres for select to authenticated
  using ((select public.est_valide()) and (membre_id is null or auteur_id = (select auth.uid()) or exists (select 1 from public.membres m where m.id = membre_id)));

-- Profils : chacun voit le sien, même en attente de validation.
-- Seul le principal distribue les rôles (limites : trigger profils_role).
drop policy if exists profils_soi on public.profils;
create policy profils_soi on public.profils for select to authenticated using (id = auth.uid());
drop policy if exists profils_maj_soi on public.profils;
drop policy if exists profils_roles_super on public.profils;
create policy profils_roles_super on public.profils for update to authenticated
  using ((select public.est_super())) with check ((select public.est_super()));

-- Villes : chacun peut ajouter une ville ; les administrateurs corrigent.
drop policy if exists villes_ecriture on public.villes;
create policy villes_ecriture on public.villes for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
drop policy if exists villes_ajout on public.villes;
create policy villes_ajout on public.villes for insert to authenticated
  with check ((select public.est_valide()) and effectif = 0);

-- Saisies : tout compte validé ajoute (l'auteur est fixé par le trigger a_signer).
do $$
declare t text;
begin
  foreach t in array array['membres','assemblees','reunions','jeune_inscrits'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ajout', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.est_valide()))', t || '_ajout', t);
  end loop;
  -- Actions évangéliques et retraites : les administrateurs seulement.
  foreach t in array array['sorties','retraites'] loop
    execute format('drop policy if exists %I on public.%I', t || '_ajout', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.est_admin()))', t || '_ajout', t);
    execute format('drop policy if exists %I on public.%I', t || '_maj', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.est_admin())) with check ((select public.est_admin()))', t || '_maj', t);
    execute format('drop policy if exists %I on public.%I', t || '_suppr', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.est_admin()))', t || '_suppr', t);
  end loop;
end;
$$;

-- On n'ajoute rien sur une fiche que l'on ne voit pas.
drop policy if exists commentaires_ajout on public.commentaires;
create policy commentaires_ajout on public.commentaires for insert to authenticated
  with check ((select public.est_valide()) and exists (select 1 from public.membres m where m.id = membre_id));
drop policy if exists passages_ajout on public.passages;
create policy passages_ajout on public.passages for insert to authenticated
  with check ((select public.est_valide()) and exists (select 1 from public.membres m where m.id = membre_id));
drop policy if exists prieres_ajout on public.prieres;
create policy prieres_ajout on public.prieres for insert to authenticated
  with check ((select public.est_admin()));
drop policy if exists importunites_ajout on public.importunites;
create policy importunites_ajout on public.importunites for insert to authenticated
  with check ((select public.est_valide()) and exists (select 1 from public.prieres p where p.id = priere_id));

-- Fiches : la personne elle-même, qui l'a enregistrée, ou un administrateur.
drop policy if exists membres_maj on public.membres;
create policy membres_maj on public.membres for update to authenticated
  using ((select public.est_valide()) and ((select public.est_admin()) or compte_id = (select auth.uid()) or ajoute_par_id = (select auth.uid())))
  with check ((select public.est_valide()) and ((select public.est_admin()) or compte_id = (select auth.uid()) or ajoute_par_id = (select auth.uid())));
-- Sujets de prière et leur objectif : les administrateurs. Chacun peut encore effacer un sujet qu'il a confié.
drop policy if exists prieres_maj on public.prieres;
create policy prieres_maj on public.prieres for update to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

-- Réunions : corrigées par leur auteur ou un administrateur.
drop policy if exists reunions_maj on public.reunions;
create policy reunions_maj on public.reunions for update to authenticated
  using ((select public.est_valide()) and (ajoute_par_id = auth.uid() or (select public.est_admin())));

-- Jeûnes : définis par les administrateurs ; chacun ne corrige que son compte rendu.
drop policy if exists temps_jeune_ajout on public.temps_jeune;
create policy temps_jeune_ajout on public.temps_jeune for insert to authenticated with check ((select public.est_admin()));
drop policy if exists temps_jeune_maj on public.temps_jeune;
create policy temps_jeune_maj on public.temps_jeune for update to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
drop policy if exists jeune_inscrits_maj on public.jeune_inscrits;
create policy jeune_inscrits_maj on public.jeune_inscrits for update to authenticated
  using ((select public.est_valide()) and auteur_id = auth.uid()) with check ((select public.est_valide()) and auteur_id = auth.uid());

-- Suppression : l'auteur ou un administrateur (fiches : administrateurs seulement).
drop policy if exists membres_suppr on public.membres;
create policy membres_suppr on public.membres for delete to authenticated using ((select public.est_admin()));
drop policy if exists commentaires_suppr on public.commentaires;
create policy commentaires_suppr on public.commentaires for delete to authenticated
  using ((select public.est_valide()) and (auteur_id = auth.uid() or (select public.est_admin())));
drop policy if exists prieres_suppr on public.prieres;
create policy prieres_suppr on public.prieres for delete to authenticated
  using ((select public.est_valide()) and (auteur_id = auth.uid() or (select public.est_admin())));
drop policy if exists reunions_suppr on public.reunions;
create policy reunions_suppr on public.reunions for delete to authenticated
  using ((select public.est_valide()) and (ajoute_par_id = auth.uid() or (select public.est_admin())));

drop policy if exists assemblees_maj on public.assemblees;
create policy assemblees_maj on public.assemblees for update to authenticated
  using ((select public.est_valide()) and (ajoute_par_id = auth.uid() or (select public.est_admin())));
drop policy if exists assemblees_suppr on public.assemblees;
create policy assemblees_suppr on public.assemblees for delete to authenticated
  using ((select public.est_valide()) and (ajoute_par_id = auth.uid() or (select public.est_admin())));
drop policy if exists passages_suppr on public.passages;
create policy passages_suppr on public.passages for delete to authenticated
  using ((select public.est_valide()) and (ajoute_par_id = auth.uid() or (select public.est_admin())));
drop policy if exists temps_jeune_suppr on public.temps_jeune;
create policy temps_jeune_suppr on public.temps_jeune for delete to authenticated using ((select public.est_admin()));
drop policy if exists jeune_inscrits_suppr on public.jeune_inscrits;
create policy jeune_inscrits_suppr on public.jeune_inscrits for delete to authenticated
  using ((select public.est_valide()) and (auteur_id = auth.uid() or (select public.est_admin())));

drop policy if exists importunites_suppr on public.importunites;
create policy importunites_suppr on public.importunites for delete to authenticated
  using ((select public.est_valide()) and (auteur_id = auth.uid() or (select public.est_admin())));

-- Objectifs et paramètres : écriture réservée aux administrateurs. Heures de prière :
-- chaque membre ajoute et supprime les siennes ; celles d'un groupe, les administrateurs.
drop policy if exists objectifs_admin on public.objectifs;
create policy objectifs_admin on public.objectifs for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
drop policy if exists heures_admin on public.priere_heures;
create policy heures_admin on public.priere_heures for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
drop policy if exists heures_soi_ajout on public.priere_heures;
create policy heures_soi_ajout on public.priere_heures for insert to authenticated
  with check ((select public.est_valide()) and auteur_id = auth.uid() and participants = 1 and heures <= 24);
drop policy if exists heures_soi_suppr on public.priere_heures;
create policy heures_soi_suppr on public.priere_heures for delete to authenticated
  using ((select public.est_valide()) and auteur_id = auth.uid());
drop policy if exists calendrier_admin on public.calendrier;
create policy calendrier_admin on public.calendrier for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));
drop policy if exists parametres_admin on public.parametres;
create policy parametres_admin on public.parametres for all to authenticated
  using ((select public.est_admin())) with check ((select public.est_admin()));

-- =====================================================================
--  5. TEMPS RÉEL — changements diffusés à tous les navigateurs ouverts
-- =====================================================================
do $$
declare t text;
begin
  foreach t in array array['profils','villes','membres','commentaires','prieres',
                           'sorties','retraites','reunions','objectifs','priere_heures','parametres',
                           'passages','temps_jeune','jeune_inscrits','assemblees','importunites','calendrier'] loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception
      when duplicate_object then null;   -- déjà actif
      when undefined_object then raise notice 'Publication supabase_realtime absente : activez-la dans Database ▸ Publications';
    end;
  end loop;
end;
$$;

-- Membres en ligne : canal privé, réservé aux comptes validés.
do $$
begin
  drop policy if exists mbock_presence_lecture on realtime.messages;
  create policy mbock_presence_lecture on realtime.messages for select to authenticated
    using ((select public.est_valide()) and extension = 'presence' and (select realtime.topic()) = 'presence-mbock');
  drop policy if exists mbock_presence_envoi on realtime.messages;
  create policy mbock_presence_envoi on realtime.messages for insert to authenticated
    with check ((select public.est_valide()) and extension = 'presence' and (select realtime.topic()) = 'presence-mbock');
exception
  when undefined_table or undefined_function or undefined_column or insufficient_privilege then
    raise notice 'Canal privé indisponible : la liste des membres en ligne restera vide.';
end;
$$;

-- =====================================================================
--  6. PHOTOS (Supabase Storage)
--     Retraites :
--     JPEG, PNG et WebP, 5 Mo au plus. Une photo s'ouvre avec son lien
--     (impossible à deviner) ; la liste des photos est réservée à l'équipe.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('retraites', 'retraites', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists retraites_photos_read on storage.objects;
create policy retraites_photos_read on storage.objects
  for select to authenticated using (bucket_id = 'retraites' and (select public.est_valide()));
drop policy if exists retraites_photos_upload on storage.objects;
create policy retraites_photos_upload on storage.objects
  for insert to authenticated with check (bucket_id = 'retraites' and (select public.est_admin()));
drop policy if exists retraites_photos_delete on storage.objects;
create policy retraites_photos_delete on storage.objects
  for delete to authenticated using (bucket_id = 'retraites' and (select public.est_admin()));

-- Photos de profil : espace privé, lisible par les seuls comptes validés.
-- Chacun dépose dans son dossier ; un administrateur peut aussi y effacer.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profils', 'profils', false, 1048576, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists profils_photos_read on storage.objects;
create policy profils_photos_read on storage.objects
  for select to authenticated using (bucket_id = 'profils' and (select public.est_valide()));
drop policy if exists profils_photos_upload on storage.objects;
create policy profils_photos_upload on storage.objects
  for insert to authenticated with check (bucket_id = 'profils' and (select public.est_valide())
    and split_part(name, '/', 1) = (select auth.uid())::text);
drop policy if exists profils_photos_delete on storage.objects;
create policy profils_photos_delete on storage.objects
  for delete to authenticated using (bucket_id = 'profils' and (select public.est_valide())
    and (split_part(name, '/', 1) = (select auth.uid())::text or (select public.est_admin())));

-- =====================================================================
--  7. LES 22 VILLES DE L'ÉQUIPE (fichier Excel de l'équipe)
-- =====================================================================
-- Orthographe corrigée sur les bases installées avec l'ancienne liste.
do $$
declare r record;
begin
  for r in select * from (values ('IDF', 'Île-de-France'), ('Aix en Provence', 'Aix-en-Provence'),
      ('Compiegne', 'Compiègne'), ('Nimes', 'Nîmes'), ('Chambery', 'Chambéry')) as v(ancien, nouveau) loop
    if not exists (select 1 from public.villes where nom = r.nouveau) then
      update public.villes set nom = r.nouveau where nom = r.ancien;
    end if;
    update public.membres set ville = r.nouveau where ville = r.ancien;
    update public.sorties set ville = r.nouveau where ville = r.ancien;
  end loop;
end;
$$;

insert into public.villes (nom, lat, lon, effectif) values
  ('Grenoble',        45.1842335,  5.7155400, 40),
  ('Lyon',            45.7579507,  4.8351239, 21),
  ('Marseille',       43.2803390,  5.3806376, 15),
  ('Île-de-France',   48.6807825,  2.5026637, 12),
  ('Bordeaux',        44.8637178, -0.5860121,  9),
  ('Aix-en-Provence', 43.5360054,  5.3879121,  9),
  ('Nancy',           48.6880574,  6.1734322,  8),
  ('Annemasse',       46.1890335,  6.2476091,  7),
  ('Valence',         44.9234167,  4.9163851,  6),
  ('Dijon',           47.3318698,  5.0322191,  6),
  ('Lille',           50.6310806,  3.0468401,  4),
  ('Nice',            43.7031953,  7.2528120,  3),
  ('Strasbourg',      48.5690969,  7.7620787,  2),
  ('Compiègne',       49.4006159,  2.8546645,  2),
  ('Rennes',          48.1159343, -1.6884477,  1),
  ('Poitiers',        46.5846304,  0.3714621,  1),
  ('Nîmes',           43.8321558,  4.3428586,  1),
  ('Nevers',          46.9852047,  3.1597652,  1),
  ('Montpellier',     43.6100081,  3.8741693,  1),
  ('Laval',           48.0577943, -0.7691828,  1),
  ('Chambéry',        45.5822346,  5.9063526,  1),
  ('Angers',          47.4818960, -0.5629347,  1)
on conflict (nom) do nothing;

-- =====================================================================
--  C'EST FINI. Prochaine étape : créez votre compte sur le site, puis
--  exécutez le fichier « devenir_admin.sql » pour devenir
--  administrateur principal.
-- =====================================================================
