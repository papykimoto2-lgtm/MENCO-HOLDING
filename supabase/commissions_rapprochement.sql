-- Commissions : règlement refusé si fiche liée disparue (complète chk_commission).
-- Testé sur branche Supabase le 2026-12-14 : 9 cas OK.
-- NON APPLIQUÉ en production. Prérequis : commissions_integrite.sql.
-- Règle : au passage à « payee » (statut précédent différent), exiger
--   · client_id existant dans pi_clients ;
--   · versement_id renseigné et existant dans pi_versements ;
--   · apporteur_id (si renseigné) existant dans pi_apporteurs.
-- Jamais bloqué : insertions, annulations, mises à jour neutres, commissions déjà payées.
-- Production 2026-12-14 : 121 à payer sans client, 164 sans versement, 21 sans apporteur, 3 sans versement_id : non touchées, seul leur règlement est refusé.
-- Erreur : P0001. Aucune donnée modifiée. Idempotent.
-- Retour arrière : réappliquer commissions_integrite.sql (remplace la fonction).

create or replace function public.chk_commission() returns trigger
language plpgsql set search_path = public as $$
declare d jsonb := new.data; m numeric; st text := coalesce(d->>'statut','');
begin
  if TG_OP = 'UPDATE' and coalesce(old.data->>'montant_comm','') = coalesce(d->>'montant_comm','')
     and coalesce(old.data->>'statut','') = st then return new; end if;

  begin m := nullif(d->>'montant_comm','')::numeric; exception when others then m := null; end;
  if m is null or m <= 0 then
    raise exception 'Commission refusée : montant invalide (doit être > 0)' using errcode = 'P0001';
  end if;
  if st not in ('a_payer','payee','annulee') then
    raise exception 'Commission refusée : statut invalide (%)', coalesce(nullif(st,''),'vide') using errcode = 'P0001';
  end if;
  if st = 'payee' and coalesce(d->>'date_paiement','') = '' then
    raise exception 'Commission refusée : règlement sans date de paiement' using errcode = 'P0001';
  end if;
  if TG_OP = 'UPDATE' and coalesce(old.data->>'statut','') = 'payee' then
    if coalesce(old.data->>'montant_comm','') <> coalesce(d->>'montant_comm','') then
      raise exception 'Commission déjà payée : montant non modifiable' using errcode = 'P0001';
    end if;
    if st = 'annulee' then
      raise exception 'Commission déjà payée : annulation interdite (extourner le règlement)' using errcode = 'P0001';
    end if;
  end if;
  if st = 'payee' and (TG_OP = 'INSERT' or coalesce(old.data->>'statut','') <> 'payee') then
    if not exists (select 1 from public.pi_clients where id = d->>'client_id') then
      raise exception 'Règlement refusé : souscripteur absent' using errcode = 'P0001';
    end if;
    if coalesce(d->>'versement_id','') = ''
       or not exists (select 1 from public.pi_versements where id = d->>'versement_id') then
      raise exception 'Règlement refusé : versement absent ou non rattaché' using errcode = 'P0001';
    end if;
    if coalesce(d->>'apporteur_id','') <> ''
       and not exists (select 1 from public.pi_apporteurs where id = d->>'apporteur_id') then
      raise exception 'Règlement refusé : apporteur absent' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
