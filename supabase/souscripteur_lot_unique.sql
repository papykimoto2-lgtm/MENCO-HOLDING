-- Souscripteurs : un lot ne peut être rattaché qu'à UN souscripteur actif (anti double attribution, côté serveur).
-- APPLIQUÉ en production le 2026-12-14 (migration souscripteur_lot_unique), après test sur branche Supabase : 14 cas OK (refus sur lot_id et lot_ids, ajout par mise à jour, résiliation, réactivation, doublon historique, fiches sans lot).
-- Non testé : deux transactions réellement simultanées (verrou consultatif pg_advisory_xact_lock par lot).
-- Pourquoi : le contrôle « lot déjà rattaché » n'existe que dans le navigateur. Deux postes ou une synchronisation tardive
--            peuvent enregistrer deux fiches sur le même lot.
-- Règle : lots d'une fiche = data.lot_id + data.lot_ids. Une fiche « resilie » ne retient plus ses lots.
-- Mises à jour : le contrôle ne joue que si l'ensemble des lots ou le statut change (une ancienne donnée en doublon n'empêche pas
--                de modifier un téléphone). Verrou consultatif par lot : deux transactions simultanées sur le même lot s'ordonnent.
-- Effet côté ERP : l'écriture refusée remonte une erreur P0001 « Lot déjà rattaché à un autre souscripteur ».
-- Prérequis : table pi_clients. Idempotent. Aucune donnée modifiée à l'installation.
-- Contrôle préalable (production, 2026-12-14) : 451 fiches, 0 lot en double.
-- Retour arrière : drop trigger zz_client_lot_unique on public.pi_clients; drop function public.chk_client_lots();
--                  drop index public.ix_pi_clients_lots; drop function public._client_lots(jsonb);

create or replace function public._client_lots(d jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(distinct x) filter (where x <> ''), '{}'::text[])
    from unnest(array[coalesce(d->>'lot_id','')]
                || coalesce(array(select jsonb_array_elements_text(case when jsonb_typeof(d->'lot_ids') = 'array' then d->'lot_ids' else '[]'::jsonb end)), '{}'::text[])) x
$$;

create index if not exists ix_pi_clients_lots on public.pi_clients using gin (public._client_lots(data));

-- security definer : le contrôle doit voir TOUTES les fiches, quelle que soit la RLS de l'appelant.
create or replace function public.chk_client_lots() returns trigger
language plpgsql security definer set search_path = public as $$
declare lots text[]; l text; autre text;
begin
  if coalesce(new.data->>'statut','') = 'resilie' then return new; end if;
  lots := public._client_lots(new.data);
  if coalesce(array_length(lots,1),0) = 0 then return new; end if;
  if TG_OP = 'UPDATE' and coalesce(old.data->>'statut','') <> 'resilie' and public._client_lots(old.data) @> lots then return new; end if;
  for l in select x from unnest(lots) x order by x loop
    perform pg_advisory_xact_lock(hashtext('lot_client:' || l));
  end loop;
  select c.id into autre from public.pi_clients c
   where c.id <> new.id and coalesce(c.data->>'statut','') <> 'resilie' and public._client_lots(c.data) && lots limit 1;
  if autre is not null then
    raise exception 'Lot déjà rattaché à un autre souscripteur (fiche %)', autre using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.chk_client_lots() from public, anon, authenticated;

-- Nom en « zz_ » : s'exécute après les gardes existants (attestation_garde, tombstone, LWW, horodatage).
drop trigger if exists zz_client_lot_unique on public.pi_clients;
create trigger zz_client_lot_unique before insert or update on public.pi_clients
  for each row execute function public.chk_client_lots();

-- Anomalies existantes (doit renvoyer 0 ligne avant installation) :
--   select l, count(*) from public.pi_clients c, unnest(public._client_lots(c.data)) l
--    where coalesce(c.data->>'statut','') <> 'resilie' group by l having count(*) > 1;
