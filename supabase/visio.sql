-- =====================================================================
--  TEAMS MBOCK — brancher la visio (à exécuter une fois)
--
--  1. Lancez d'abord installation.sql.
--  2. Sur https://cloud.livekit.io : créez un projet, puis Settings ▸ API keys.
--  3. Collez ce fichier dans Supabase ▸ SQL Editor, remplacez-y les trois
--     valeurs, puis « Run ».
--
--  ATTENTION : remplacez les valeurs dans Supabase, PAS dans ce fichier.
--  Le dépôt est public : le secret permettrait à n'importe qui d'ouvrir des
--  réunions à vos frais.
-- =====================================================================
do $$
declare
  v_url    text := trim('COLLER_ICI_URL');          -- ex. wss://teams-mbock-abc123.livekit.cloud
  v_cle    text := trim('COLLER_ICI_API_KEY');      -- commence par API
  v_secret text := trim('COLLER_ICI_API_SECRET');
begin
  if v_url !~ '^wss://[a-z0-9.-]+\.livekit\.cloud/?$' then raise exception 'URL incorrecte : elle ressemble à wss://votre-projet.livekit.cloud'; end if;
  if v_cle like 'COLLER_ICI%' or v_secret like 'COLLER_ICI%' or length(v_secret) < 20 then raise exception 'Remplacez aussi la clé et le secret.'; end if;
  insert into prive.livekit (url, cle, secret) values (v_url, v_cle, v_secret)
  on conflict (id) do update set url = excluded.url, cle = excluded.cle, secret = excluded.secret;
end;
$$;

select 'Visio branchée sur ' || url as resultat from prive.livekit;
