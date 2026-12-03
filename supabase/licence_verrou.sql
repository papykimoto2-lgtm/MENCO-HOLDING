-- ═══════════════════════════════════════════════════════════════════════════
-- LICENCE — VERROU « LECTURE SEULE » (facture impayée)
--
-- Principe : un déclencheur BEFORE INSERT/UPDATE/DELETE sur chaque table pi_*
-- refuse l'écriture des rôles anon/authenticated tant que pi_licence.mode =
-- 'lecture_seule'. Le verrou est SERVEUR : contourner le client ne sert à rien.
-- Lecture et export : jamais bloqués (aucun déclencheur sur SELECT).
--
-- Exceptions (écritures TOUJOURS permises) :
--   · Paie          : pi_employes, pi_bulletins, pi_quinzainiers, pi_pointages,
--                     pi_conges_rh, pi_mobilites_rh
--   · Déclarations  : pi_declarations (fiscales/sociales), pi_params (taux, plan)
--   · Technique     : pi_users, pi_logs_connexion, pi_audit_log, pi_licence
-- Les rôles privilégiés (postgres, service_role, edge functions, fonctions
-- SECURITY DEFINER du portail) ne sont pas concernés.
--
-- Erreur renvoyée : HTTP 403, message « LICENCE_LECTURE_SEULE » (SQLSTATE PT403).
-- Le client la reconnaît : l'entrée reste en file, rien n'est perdu, et tout
-- repart à la levée du verrou.
--
-- ACTIVER   : select public.licence_verrouiller('Facture impayée > 90 jours');
-- LEVER     : select public.licence_deverrouiller();
-- NOUVELLES TABLES pi_* : rejouer  select public.licence_poser_gardes();
-- ═══════════════════════════════════════════════════════════════════════════

create table if not exists public.pi_licence (
  id         text primary key default 'main' check (id = 'main'),
  mode       text not null default 'normal' check (mode in ('normal','lecture_seule')),
  motif      text,
  depuis     timestamptz,
  updated_at timestamptz not null default now()
);
insert into public.pi_licence (id) values ('main') on conflict (id) do nothing;

alter table public.pi_licence enable row level security;
drop policy if exists pi_licence_lecture on public.pi_licence;
create policy pi_licence_lecture on public.pi_licence
  for select to anon, authenticated using (true);
-- Aucune politique d'écriture : seuls postgres/service_role (bypass RLS) modifient.
revoke insert, update, delete, truncate on public.pi_licence from anon, authenticated;
grant select on public.pi_licence to anon, authenticated;

-- Liste unique des exceptions (modifiable ici, puis rejouer licence_poser_gardes()).
create or replace function public.licence_tables_exemptees()
returns text[] language sql immutable as $$
  select array[
    'pi_employes','pi_bulletins','pi_quinzainiers','pi_pointages','pi_conges_rh','pi_mobilites_rh',
    'pi_declarations','pi_params',
    'pi_users','pi_logs_connexion','pi_audit_log','pi_licence'
  ];
$$;

create or replace function public.licence_garde()
returns trigger language plpgsql as $$
declare v_mode text;
begin
  -- Rôles privilégiés (service_role, postgres, fonctions DEFINER) : jamais bloqués.
  if current_user not in ('anon','authenticated') then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  select mode into v_mode from public.pi_licence where id = 'main';
  if v_mode = 'lecture_seule' then
    raise exception 'LICENCE_LECTURE_SEULE'
      using errcode = 'PT403',
            detail  = 'Licence en lecture seule (facture impayée). Consultation et export restent disponibles.',
            hint    = 'Régulariser la facture auprès de la comptabilité.';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

-- Pose (idempotente) le déclencheur sur toutes les tables pi_* non exemptées,
-- et retire celui des tables devenues exemptées.
create or replace function public.licence_poser_gardes()
returns integer language plpgsql as $$
declare r record; n integer := 0;
begin
  for r in
    select c.relname
      from pg_class c join pg_namespace s on s.oid = c.relnamespace
     where s.nspname = 'public' and c.relkind in ('r','p') and c.relname like 'pi\_%'
  loop
    execute format('drop trigger if exists trg_licence_garde on public.%I', r.relname);
    if not (r.relname = any (public.licence_tables_exemptees())) then
      execute format(
        'create trigger trg_licence_garde before insert or update or delete on public.%I
           for each row execute function public.licence_garde()', r.relname);
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;

create or replace function public.licence_verrouiller(p_motif text default 'Facture impayée')
returns void language sql security invoker as $$
  update public.pi_licence
     set mode = 'lecture_seule', motif = p_motif, depuis = now(), updated_at = now()
   where id = 'main';
$$;

create or replace function public.licence_deverrouiller()
returns void language sql security invoker as $$
  update public.pi_licence
     set mode = 'normal', motif = null, depuis = null, updated_at = now()
   where id = 'main';
$$;

-- Ces fonctions de pilotage ne doivent pas être appelables depuis le navigateur.
revoke all on function public.licence_verrouiller(text) from public, anon, authenticated;
revoke all on function public.licence_deverrouiller()   from public, anon, authenticated;
revoke all on function public.licence_poser_gardes()    from public, anon, authenticated;

select public.licence_poser_gardes();   -- pose les gardes (mode reste « normal » : sans effet tant que non verrouillé)

-- ── Recette (à exécuter dans l'éditeur SQL, rôle postgres) ──────────────────
--   select public.licence_verrouiller('test');
--   set local role anon;  insert into pi_incidents(id,data) values ('t','{}');  -- ⛔ PT403
--   update pi_bulletins set data = data where false;                            -- ✅ exempté
--   reset role;
--   select public.licence_deverrouiller();
-- ── Retour arrière complet ──────────────────────────────────────────────────
--   select public.licence_deverrouiller();   -- suffit à tout rouvrir
