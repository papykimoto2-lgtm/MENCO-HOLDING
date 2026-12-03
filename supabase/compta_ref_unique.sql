-- Référence de pièce comptable unique (garantie côté base). NON APPLIQUÉ : à jouer par le responsable, dans l'ordre ci-dessous.
-- Contexte : prochainNumeroRef calcule le numéro sur la copie locale ; deux postes (ou un poste hors ligne) peuvent produire la même référence
-- (JL-2026-00001, JL-2026-D2-00001, ENC-ACQ-2026-0001…). Les références automatiques qui se répètent légitimement (BO-2026, AN-2026, lignes d'une même
-- pièce) ne suivent pas ce format et sont exclues de l'index.
-- ORDRE : 1) publier l'application (v14.216+) : elle renumérote une pièce refusée au lieu de la mettre en quarantaine ;
--         2) exécuter le diagnostic A : il doit renvoyer 0 ligne ; sinon corriger les doublons existants (diagnostic B) ;
--         3) créer l'index.
-- A. Doublons existants (format numéroté seulement)
--   select data->>'ref' as ref, count(*) as nb, array_agg(id order by created_at) as ids
--     from public.pi_ecritures
--    where data->>'ref' ~ '^[A-Z-]+-[0-9]{4}-(D[0-9]+-)?[0-9]+$'
--    group by 1 having count(*) > 1 order by nb desc;
-- B. Pièces concernées (pour décider laquelle renuméroter : la plus récente)
--   select id, data->>'ref' ref, data->>'date' date, data->>'libelle' libelle, data->>'division' division
--     from public.pi_ecritures
--    where data->>'ref' in (select data->>'ref' from public.pi_ecritures
--                            where data->>'ref' ~ '^[A-Z-]+-[0-9]{4}-(D[0-9]+-)?[0-9]+$'
--                            group by 1 having count(*) > 1)
--    order by 2, 3;
create unique index if not exists uq_pi_ecritures_ref
  on public.pi_ecritures ((data->>'ref'))
  where data->>'ref' ~ '^[A-Z-]+-[0-9]{4}-(D[0-9]+-)?[0-9]+$';
-- Retour arrière : drop index public.uq_pi_ecritures_ref;
