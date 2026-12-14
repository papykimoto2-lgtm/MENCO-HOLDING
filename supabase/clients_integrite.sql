-- Souscripteurs : garde-fou serveur sur pi_clients (CL6).
-- Retour arrière : drop trigger zz_chk_client on public.pi_clients; drop function public.chk_client();
-- Pré-contrôle (production) : 0 nom vide, 0 montant négatif, 0 apport > montant.
create or replace function public.chk_client() returns trigger
language plpgsql security definer set search_path = public as $$
declare mt numeric; ap numeric;
begin
  if TG_OP = 'UPDATE'
     and NEW.data->'nom' is not distinct from OLD.data->'nom'
     and NEW.data->'montant_total' is not distinct from OLD.data->'montant_total'
     and NEW.data->'apport' is not distinct from OLD.data->'apport'
     and NEW.montant_total is not distinct from OLD.montant_total then
    return NEW;  -- mise à jour neutre
  end if;
  if btrim(coalesce(NEW.data->>'nom','')) = '' then
    raise exception 'Souscripteur : nom obligatoire' using errcode='P0001';
  end if;
  if NEW.montant_total is not null and NEW.montant_total < 0 then
    raise exception 'Souscripteur : montant total négatif' using errcode='P0001';
  end if;
  if coalesce(NEW.data->>'montant_total','') <> '' then
    if NEW.data->>'montant_total' !~ '^-?[0-9]+(\.[0-9]+)?$' then
      raise exception 'Souscripteur : montant total invalide' using errcode='P0001';
    end if;
    mt := (NEW.data->>'montant_total')::numeric;
    if mt < 0 then raise exception 'Souscripteur : montant total négatif' using errcode='P0001'; end if;
  end if;
  if coalesce(NEW.data->>'apport','') <> '' then
    if NEW.data->>'apport' !~ '^-?[0-9]+(\.[0-9]+)?$' then
      raise exception 'Souscripteur : apport invalide' using errcode='P0001';
    end if;
    ap := (NEW.data->>'apport')::numeric;
    if ap < 0 then raise exception 'Souscripteur : apport négatif' using errcode='P0001'; end if;
    if coalesce(mt,0) > 0 and ap > mt then
      raise exception 'Souscripteur : apport supérieur au montant total' using errcode='P0001';
    end if;
  end if;
  return NEW;
end $$;
revoke all on function public.chk_client() from public, anon, authenticated;
drop trigger if exists zz_chk_client on public.pi_clients;
create trigger zz_chk_client before insert or update on public.pi_clients
  for each row execute function public.chk_client();
