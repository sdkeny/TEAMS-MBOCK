-- =====================================================================
--  TEAMS MBOCK — devenir administrateur principal
--  À exécuter UNE fois, APRÈS avoir créé votre compte sur le site.
--  Remplacez l'adresse ci-dessous par celle de votre compte, puis « Run ».
-- =====================================================================

update public.profils set role = 'super', valide = true
where id = (select id from auth.users where lower(email) = lower('VOTRE@EMAIL.COM'));

-- Vérification : vous devez apparaître avec le rôle « super » et valide = true.
select p.nom, p.role, p.valide, u.email
from public.profils p join auth.users u on u.id = p.id
order by p.role desc, p.nom;
