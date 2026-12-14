-- Versements : garde-fous SERVEUR (validation à l'écriture), doublonnent les contrôles du navigateur.
-- APPLIQUÉ en production le 2026-12-14 (migration versements_integrite). Testé sur branche Supabase le 2026-12-14 : 23 cas OK (montant ≤ 0 ou texte, date future/format/hors bornes/inexistante, type, client inconnu ou absent, exercice clos, ref en double, mises à jour neutres, donnée historique invalide, suppression non bloquée, droits anon/authenticated).
-- Pourquoi : savePaiement() contrôle montant, date et exercice côté navigateur uniquement. Un autre poste, une
--            synchronisation tardive ou un appel direct à l'API contournent tout.
-- Règles (insertion, ou mise à jour qui change montant / date / client / type) :
--   · montant > 0 ;
--   · date au format AAAA-MM-JJ, ≥ 2000-01-01 et ≤ aujourd'hui + 1 jour (marge de fuseau) ;
--   · type renseigné ;
--   · client existant (pi_clients) ;
--   · exercice non clôturé (pi_params 'main' : cloture_AAAA = true).
-- Une mise à jour qui ne touche aucun de ces champs (référence, notes, mois…) n'est jamais bloquée par une ancienne donnée.
-- Erreur remontée : P0001 (même convention que les autres garde-fous ; l'ERP met l'écriture en quarantaine).
-- Numérotation (V11) : l'index unique pi_versements_ref_unique (ref) existe déjà en production — rien à ajouter.
-- Contrôle préalable (production, 2026-12-14) : 671 versements, 0 montant ≤ 0, 0 date future/invalide, 0 client orphelin, 0 sans type.
-- Prérequis : tables pi_versements, pi_clients, pi_params. Idempotent. Aucune donnée modifiée à l'installation.
-- Vérifié en production : 1 fonction, anon/authenticated sans droit d'exécution, 5 triggers sur pi_versements, 671 versements inchangés.
-- Retour arrière : drop trigger zz_chk_versement on public.pi_versements; drop function public.chk_versement();

create or replace function public.chk_versement() returns trigger
language plpgsql security definer set search_path = public as $$
declare d jsonb := new.data; m numeric; dt text := d->>'date'; an text; clos boolean;
begin
  if TG_OP = 'UPDATE' and
     coalesce(old.data->>'montant','') = coalesce(d->>'montant','') and coalesce(old.data->>'date','') = coalesce(dt,'')
     and coalesce(old.data->>'client_id','') = coalesce(d->>'client_id','') and coalesce(old.data->>'type','') = coalesce(d->>'type','')
  then return new; end if;

  begin m := nullif(d->>'montant','')::numeric; exception when others then m := null; end;
  if m is null or m <= 0 then
    raise exception 'Versement refusé : montant invalide (doit être > 0)' using errcode = 'P0001';
  end if;
  if dt is null or dt !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'Versement refusé : date invalide (%)', coalesce(dt,'vide') using errcode = 'P0001';
  end if;
  begin
    if dt::date < date '2000-01-01' or dt::date > current_date + 1 then
      raise exception 'Versement refusé : date hors bornes (%)', dt using errcode = 'P0001';
    end if;
  exception when datetime_field_overflow or invalid_datetime_format then
    raise exception 'Versement refusé : date invalide (%)', dt using errcode = 'P0001';
  end;
  if coalesce(d->>'type','') = '' then
    raise exception 'Versement refusé : type manquant' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.pi_clients c where c.id = d->>'client_id') then
    raise exception 'Versement refusé : souscripteur inconnu (%)', coalesce(d->>'client_id','vide') using errcode = 'P0001';
  end if;
  an := substr(dt, 1, 4);
  select coalesce((p.data->>('cloture_' || an)) = 'true', false) into clos from public.pi_params p where p.id = 'main';
  if coalesce(clos, false) then
    raise exception 'Exercice % clôturé : versement verrouillé', an using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke all on function public.chk_versement() from public, anon, authenticated;

drop trigger if exists zz_chk_versement on public.pi_versements;
create trigger zz_chk_versement before insert or update on public.pi_versements
  for each row execute function public.chk_versement();
