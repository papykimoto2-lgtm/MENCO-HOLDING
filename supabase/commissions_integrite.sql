-- Commissions : garde-fous SERVEUR (validation à l'écriture).
-- APPLIQUÉ en production le 2026-12-14 (migration commissions_integrite). Testé sur branche Supabase le 2026-12-14 : 22 cas OK (montant ≤ 0, absent ou texte ; statut inconnu ou absent ; payée sans date ; payée non modifiable ni annulable ; mises à jour neutres ; donnée historique invalide ; suppression non bloquée).
-- Pourquoi : montant, statut et règlement ne sont contrôlés que dans le navigateur ; un autre poste, une synchronisation
--            tardive ou un appel direct à l'API les contournent.
-- Règles (insertion, ou mise à jour qui change montant_comm / statut) :
--   · montant_comm numérique > 0 ;
--   · statut ∈ {a_payer, payee, annulee} ;
--   · statut « payee » : date_paiement renseignée ;
--   · une commission déjà payée ne change plus de montant et ne passe pas « annulee » (extourne du règlement obligatoire).
-- Volontairement ABSENT :
--   · existence du client : 121 commissions de production visent un client absent de pi_clients (fiches supprimées) ;
--   · unicité (versement, type, bénéficiaire) : l'ERP annule l'ancienne commission puis en crée une nouvelle ; deux
--     synchronisations en parallèle peuvent arriver dans l'ordre inverse et seraient refusées à tort. 1 doublon historique existe
--     (versement mtr877f2e1ma5, apporteur mt8jh3ymgwakw : 40 000 et 25 000), à régulariser à la main.
-- Une mise à jour qui ne touche ni montant ni statut (notes, ecriture_id, bordereau…) n'est jamais bloquée par une ancienne donnée.
-- Erreur remontée : P0001 (l'ERP met l'écriture en quarantaine).
-- Contrôle préalable (production, 2026-12-14) : 741 commissions, 0 montant ≤ 0, 0 statut inconnu, 0 payée sans date.
-- Prérequis : table pi_commissions. Idempotent. Aucune donnée modifiée à l'installation.
-- Vérifié en production : 1 fonction, 4 triggers sur pi_commissions, 741 commissions inchangées, 0 hors règles.
-- Retour arrière : drop trigger zz_chk_commission on public.pi_commissions; drop function public.chk_commission();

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
  return new;
end $$;

drop trigger if exists zz_chk_commission on public.pi_commissions;
create trigger zz_chk_commission before insert or update on public.pi_commissions
  for each row execute function public.chk_commission();
