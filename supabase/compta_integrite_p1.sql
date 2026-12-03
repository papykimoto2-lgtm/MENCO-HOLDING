-- ═══════════════════════════════════════════════════════════════════════════
-- Comptabilité — durcissement P1 (revue du 03/12/2026)  ·  SCRIPT PRÉPARÉ, NON APPLIQUÉ
--
-- Remplace chk_ecriture() de compta_integrite.sql (à jouer APRÈS lui, ou seul : il redéfinit tout).
--
-- P1-1  Le journal « CLO » / « AN » (ou type « cloture ») sortait AVANT tous les contrôles.
--       Désormais : un journal spécial ne s'attribue plus à une pièce ordinaire, et inversement.
--       Une pièce CLO/AN reste équilibrée et ne s'écrit pas dans un exercice clos.
--       Seule la SUPPRESSION d'une pièce CLO/AN reste libre (la réouverture d'exercice les supprime).
-- P1-2  Sur UPDATE, l'exercice clos est contrôlé sur l'ANCIENNE date ET la nouvelle
--       (une pièce de 2025 clos ne peut plus être déplacée en 2026). Idem pour la division.
-- P1-3  Garde sur pi_params (état de clôture) :
--         · une clé « cloture_AAAA[-division] » ABSENTE de la nouvelle valeur alors qu'elle valait « true »
--           (poste périmé qui écrase les paramètres) est RESTAURÉE ;
--         · toute levée explicite (true → false) est JOURNALISÉE dans pi_audit_log
--           (action srv_cloture_levee, avec l'indication « pièces de clôture encore présentes »).
--
-- LIMITE (à dire au cabinet) : la base reste ouverte à la clé anon publique (docs/RLS_PHASE1.md).
-- Tant que la clôture / réouverture ne passent pas par une Edge Function à clé de service, un porteur de la
-- clé anon peut encore lever explicitement un verrou ou supprimer des pièces CLO/AN. Ce script supprime les
-- contournements SILENCIEUX et rend les autres TRAÇABLES ; il ne remplace pas la phase B (voir bas de fichier).
--
-- Ne touche ni RLS ni droits. Idempotent. Aucune donnée modifiée.
-- ORDRE : 1) sauvegarde  2) jouer sur une COPIE (branche Supabase)  3) recette ci-dessous  4) production.
-- ═══════════════════════════════════════════════════════════════════════════
begin;

-- Exercice clos pour une date et une division (consolidé ou division). Absence de paramètre = ouvert.
create or replace function public.exercice_clos(p_date text, p_div text)
returns boolean language sql stable as $$
  select coalesce((
    select (p.data->>('cloture_' || substr(p_date,1,4))) = 'true'
        or (coalesce(p_div,'') <> '' and (p.data->>('cloture_' || substr(p_date,1,4) || '-' || p_div)) = 'true')
      from public.pi_params p where p.id = 'main'
  ), false)
  where substr(coalesce(p_date,''),1,4) ~ '^[0-9]{4}$'
$$;

create or replace function public.chk_ecriture() returns trigger
language plpgsql as $$
declare
  d numeric := 0; c numeric := 0; sig_old text; sig_new text;
  spec_old boolean := false; spec_new boolean := false;
begin
  if TG_OP <> 'INSERT' then
    spec_old := coalesce(old.data->>'journal','') in ('CLO','AN') or coalesce(old.data->>'type','') = 'cloture';
  end if;
  if TG_OP <> 'DELETE' then
    spec_new := coalesce(new.data->>'journal','') in ('CLO','AN') or coalesce(new.data->>'type','') = 'cloture';
  end if;

  -- P1-1 : un journal de clôture / à-nouveaux ne se pose pas sur une pièce ordinaire (et ne s'en retire pas).
  if TG_OP = 'UPDATE' and spec_old is distinct from spec_new then
    raise exception 'Journal CLO/AN réservé aux écritures de clôture : changement interdit' using errcode = 'P0001';
  end if;

  -- Suppression d'une pièce CLO/AN : autorisée (réouverture d'exercice) ; l'audit serveur la trace.
  if TG_OP = 'DELETE' and spec_old then
    return old;
  end if;

  -- P1-2 : exercice clos — ancienne date (UPDATE, DELETE) et nouvelle date (INSERT, UPDATE).
  if TG_OP in ('UPDATE','DELETE') and public.exercice_clos(old.data->>'date', old.data->>'division') then
    raise exception 'Exercice % clôturé : écriture verrouillée', substr(old.data->>'date',1,4) using errcode = 'P0001';
  end if;
  if TG_OP in ('INSERT','UPDATE') and public.exercice_clos(new.data->>'date', new.data->>'division') then
    raise exception 'Exercice % clôturé : écriture verrouillée', substr(new.data->>'date',1,4) using errcode = 'P0001';
  end if;

  if TG_OP = 'DELETE' then
    if old.data->>'valide_le' is not null then
      raise exception 'Pièce visée : suppression interdite (contre-passer)' using errcode = 'P0001';
    end if;
    return old;
  end if;

  -- Équilibre D/C (tolérance < 1 F pour les données historiques) — pièces CLO/AN comprises.
  if jsonb_typeof(new.data->'lignes') = 'array' then
    select coalesce(sum((l->>'montant')::numeric) filter (where l->>'sens' = 'D'), 0),
           coalesce(sum((l->>'montant')::numeric) filter (where l->>'sens' = 'C'), 0)
      into d, c from jsonb_array_elements(new.data->'lignes') l;
    if abs(d - c) >= 1 then
      raise exception 'Écriture déséquilibrée : débit % ≠ crédit %', d, c using errcode = 'P0001';
    end if;
  end if;

  -- Pièce visée : contenu comptable immuable (date, comptes, sens, montants)
  if TG_OP = 'UPDATE' and old.data->>'valide_le' is not null then
    select coalesce(old.data->>'date','') || '|' || coalesce(string_agg((l->>'compte')||':'||(l->>'sens')||':'||round(coalesce((l->>'montant')::numeric,0)), ';' order by ord),'')
      into sig_old from jsonb_array_elements(coalesce(old.data->'lignes','[]'::jsonb)) with ordinality as t(l, ord);
    select coalesce(new.data->>'date','') || '|' || coalesce(string_agg((l->>'compte')||':'||(l->>'sens')||':'||round(coalesce((l->>'montant')::numeric,0)), ';' order by ord),'')
      into sig_new from jsonb_array_elements(coalesce(new.data->'lignes','[]'::jsonb)) with ordinality as t(l, ord);
    if new.data->>'valide_le' is null or sig_old is distinct from sig_new then
      raise exception 'Pièce visée : modification interdite (contre-passer)' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists t_chk_ecriture on public.pi_ecritures;
create trigger t_chk_ecriture before insert or update or delete on public.pi_ecritures
  for each row execute function public.chk_ecriture();

-- P1-3 : garde de l'état de clôture dans pi_params.
create or replace function public.garde_params_cloture() returns trigger
language plpgsql as $$
declare
  k text; an int; suf text; restaurer jsonb := '{}'::jsonb; reste boolean;
begin
  if TG_OP <> 'UPDATE' or jsonb_typeof(old.data) <> 'object' then return new; end if;
  for k in
    select key from jsonb_each(old.data)
     where key ~ '^cloture_[0-9]{4}(-.+)?$' and value = 'true'::jsonb
  loop
    if new.data->k is null then
      -- clé disparue (poste périmé ou paramètres vides écrasés) : on la rétablit.
      restaurer := restaurer || jsonb_build_object(k, true);
      begin
        insert into public.pi_audit_log(id, data) values ('srv_' || gen_random_uuid()::text, jsonb_build_object(
          'entite','params','entite_id', k, 'action','srv_cloture_restauree', 'date', now(),
          'user', coalesce(auth.jwt()->>'sub','anon')));
      exception when others then null; end;
    elsif new.data->>k <> 'true' then
      -- levée explicite : autorisée (réouverture), mais tracée.
      an := substr(k,9,4)::int; suf := substr(k,13);
      select exists (select 1 from public.pi_ecritures e
                      where e.data->>'reference' in ('CLOTURE-' || an || suf, 'AN-' || (an+1) || suf))
        into reste;
      begin
        insert into public.pi_audit_log(id, data) values ('srv_' || gen_random_uuid()::text, jsonb_build_object(
          'entite','params','entite_id', k, 'action','srv_cloture_levee', 'date', now(),
          'pieces_cloture_presentes', reste, 'user', coalesce(auth.jwt()->>'sub','anon')));
      exception when others then null; end;
    end if;
  end loop;
  if restaurer <> '{}'::jsonb then
    new.data := new.data || restaurer;
  end if;
  return new;
end $$;

drop trigger if exists t_garde_params_cloture on public.pi_params;
create trigger t_garde_params_cloture before update on public.pi_params
  for each row execute function public.garde_params_cloture();

commit;

-- ── Recette (éditeur SQL, sur une COPIE) ────────────────────────────────────
--  1) set local role anon;  -- journal réservé sur pièce ordinaire :
--     update pi_ecritures set data = data || '{"journal":"AN"}' where id = '<id pièce ordinaire>';   -- ⛔ P0001
--  2) -- déplacement hors exercice clos (2025 clos) :
--     update pi_ecritures set data = data || '{"date":"2026-01-05"}' where id = '<id pièce 2025>';   -- ⛔ P0001
--  3) -- pièce CLO déséquilibrée :
--     insert into pi_ecritures(id,data) values ('t', '{"journal":"CLO","date":"2030-12-31","lignes":[{"compte":"601","sens":"D","montant":10}]}');  -- ⛔ déséquilibre
--  4) -- paramètres écrasés par un poste périmé :
--     update pi_params set data = data - 'cloture_2025' where id='main';  select data->>'cloture_2025' from pi_params where id='main';  -- 'true'
--  5) -- réouverture normale depuis l'application : supprimer les pièces CLO/AN puis lever le verrou → OK, ligne srv_cloture_levee au journal.
--  6) -- clôture normale depuis l'application d'un exercice test : CLO + AN créés, verrou posé → OK.
-- ── Retour arrière ──────────────────────────────────────────────────────────
--   drop trigger if exists t_garde_params_cloture on public.pi_params;
--   puis rejouer compta_integrite.sql (ancienne chk_ecriture).
--
-- ── Phase B (non couverte ici, nécessite le code) ───────────────────────────
--   Clôture / réouverture via une Edge Function (clé de service, jeton du hub) ; table pi_clotures écrite par
--   le seul service_role ; révocation de l'écriture des clés cloture_* dans pi_params pour anon/authenticated.
