-- Caisse : garde-fous serveur (K3 mouvements, K6 sessions clôturées).
-- Retour arrière : drop trigger zz_chk_caisse_mouvement on public.pi_caisse_mouvements;
--                  drop trigger zz_chk_caisse_session_cloturee on public.pi_caisse_sessions;
-- Pré-contrôle : 0 mouvement montant<=0 / type invalide (vérifié en production).

create or replace function public.chk_caisse_mouvement() returns trigger
language plpgsql security definer set search_path = public as $$
declare m numeric;
begin
  if TG_OP = 'UPDATE'
     and NEW.data->'montant' is not distinct from OLD.data->'montant'
     and NEW.data->'type' is not distinct from OLD.data->'type'
     and NEW.data->'caisse_id' is not distinct from OLD.data->'caisse_id' then
    return NEW;  -- mise à jour neutre (validation, ventilation, tombstone…)
  end if;
  if coalesce(NEW.data->>'montant','') !~ '^[0-9]+(\.[0-9]+)?$' then
    raise exception 'Caisse : montant invalide' using errcode='P0001';
  end if;
  m := (NEW.data->>'montant')::numeric;
  if m <= 0 then raise exception 'Caisse : montant doit être > 0' using errcode='P0001'; end if;
  if coalesce(NEW.data->>'type','') not in ('entree','sortie') then
    raise exception 'Caisse : type doit être entree ou sortie' using errcode='P0001';
  end if;
  if coalesce(NEW.data->>'caisse_id','') = '' then
    raise exception 'Caisse : caisse_id obligatoire' using errcode='P0001';
  end if;
  return NEW;
end $$;
revoke all on function public.chk_caisse_mouvement() from public, anon, authenticated;
drop trigger if exists zz_chk_caisse_mouvement on public.pi_caisse_mouvements;
create trigger zz_chk_caisse_mouvement before insert or update on public.pi_caisse_mouvements
  for each row execute function public.chk_caisse_mouvement();

-- Une session clôturée ne se rouvre pas et son comptage/auteur de clôture sont figés.
-- (Recalculs de fond_cloture_theorique / ecart et régularisation restent permis.)
create or replace function public.chk_caisse_session_cloturee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if OLD.data->>'statut' = 'cloturee' then
    if NEW.data->>'statut' is distinct from 'cloturee'
       or NEW.data->'fond_cloture_reel' is distinct from OLD.data->'fond_cloture_reel'
       or NEW.data->'cloturee_par' is distinct from OLD.data->'cloturee_par'
       or NEW.data->'cloturee_le' is distinct from OLD.data->'cloturee_le' then
      raise exception 'Caisse : session déjà clôturée, clôture non modifiable' using errcode='P0001';
    end if;
  end if;
  return NEW;
end $$;
revoke all on function public.chk_caisse_session_cloturee() from public, anon, authenticated;
drop trigger if exists zz_chk_caisse_session_cloturee on public.pi_caisse_sessions;
create trigger zz_chk_caisse_session_cloturee before update on public.pi_caisse_sessions
  for each row execute function public.chk_caisse_session_cloturee();
