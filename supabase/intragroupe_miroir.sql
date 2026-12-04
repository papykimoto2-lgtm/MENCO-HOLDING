-- Opération intragroupe : écritures miroir atomiques (une pièce par division). NON APPLIQUÉ : à jouer sur une copie, puis en production.
-- Équivalent serveur de l'assistant « Comptabilité → Intragroupe → ➕ Opération intragroupe » (menko-immo.html, igEnregistrer).
-- Garanties : deux pièces ou aucune ; même date, montant, libellé ; intra_id commun ; numérotation JL-AAAA-Dn-nnnnn par division
-- sans doublon (verrou consultatif) ; pièces en brouillard (pas de valide_le) ; RLS et triggers (chk_ecriture : équilibre, exercice clos) appliqués.
-- Prérequis : compta_integrite.sql. Idempotent. Aucune donnée modifiée à l'installation.
-- Retour arrière : drop function public.passer_operation_intragroupe(text,date,text,text,numeric,text,text,text,text,text,text,text,text,numeric,text,text);
--                  drop view public.v_intragroupe_reciprocite;

create or replace function public.passer_operation_intragroupe(
  p_type    text,            -- 'treso' | 'refact'
  p_date    date,
  p_div_a   text,            -- division émettrice (payeur / facturant)
  p_div_b   text,            -- division bénéficiaire
  p_montant numeric,         -- HT pour 'refact'
  p_libelle text,
  p_piece   text default null,
  p_liaison_a text default '451',
  p_liaison_b text default '451',
  p_treso_a text default null,   -- treso : trésorerie chez A (crédit)
  p_treso_b text default null,   -- treso : trésorerie chez B (débit)
  p_produit_a text default null, -- refact : produit chez A
  p_charge_b  text default null, -- refact : charge chez B
  p_taux    numeric default 0,   -- refact : taux de TVA en %
  p_tva_coll_a text default null,
  p_tva_ded_b  text default null
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  mt numeric := round(p_montant);
  tva numeric := 0; ttc numeric;
  an text := to_char(p_date, 'YYYY');
  iid text := 'ig_' || replace(gen_random_uuid()::text, '-', '');
  id_a text := 'ecr_ig_' || replace(gen_random_uuid()::text, '-', '');
  id_b text := 'ecr_ig_' || replace(gen_random_uuid()::text, '-', '');
  lig_a jsonb; lig_b jsonb; ref_a text; ref_b text; nom_a text; nom_b text;
begin
  if (auth.jwt() ->> 'app_role') is null then raise exception 'Droit Comptabilité requis' using errcode = '42501'; end if;
  if p_type not in ('treso','refact') then raise exception 'Nature inconnue : %', p_type using errcode = 'P0001'; end if;
  if p_date is null or p_date > current_date then raise exception 'Date requise, non future' using errcode = 'P0001'; end if;
  if coalesce(p_div_a,'') = '' or coalesce(p_div_b,'') = '' or p_div_a = p_div_b then
    raise exception 'Deux divisions différentes requises' using errcode = 'P0001'; end if;
  if mt is null or mt <= 0 then raise exception 'Montant positif requis' using errcode = 'P0001'; end if;
  if coalesce(trim(p_libelle),'') = '' then raise exception 'Libellé requis' using errcode = 'P0001'; end if;
  if coalesce(p_liaison_a,'') = '' or coalesce(p_liaison_b,'') = '' then raise exception 'Comptes de liaison requis' using errcode = 'P0001'; end if;

  select data->>'nom' into nom_a from public.pi_divisions where id = p_div_a;
  select data->>'nom' into nom_b from public.pi_divisions where id = p_div_b;
  if nom_a is null or nom_b is null then raise exception 'Division inconnue' using errcode = 'P0001'; end if;

  if p_type = 'treso' then
    if coalesce(p_treso_a,'') = '' or coalesce(p_treso_b,'') = '' then raise exception 'Comptes de trésorerie requis' using errcode = 'P0001'; end if;
    ttc := mt;
    lig_a := jsonb_build_array(jsonb_build_object('compte',p_liaison_a,'sens','D','montant',mt), jsonb_build_object('compte',p_treso_a,'sens','C','montant',mt));
    lig_b := jsonb_build_array(jsonb_build_object('compte',p_treso_b,'sens','D','montant',mt), jsonb_build_object('compte',p_liaison_b,'sens','C','montant',mt));
  else
    if coalesce(p_produit_a,'') = '' or coalesce(p_charge_b,'') = '' then raise exception 'Comptes de produit (A) et de charge (B) requis' using errcode = 'P0001'; end if;
    tva := round(mt * coalesce(p_taux,0) / 100); ttc := mt + tva;
    if tva > 0 and (coalesce(p_tva_coll_a,'') = '' or coalesce(p_tva_ded_b,'') = '') then raise exception 'Comptes de TVA requis' using errcode = 'P0001'; end if;
    lig_a := jsonb_build_array(jsonb_build_object('compte',p_liaison_a,'sens','D','montant',ttc), jsonb_build_object('compte',p_produit_a,'sens','C','montant',mt));
    lig_b := jsonb_build_array(jsonb_build_object('compte',p_charge_b,'sens','D','montant',mt));
    if tva > 0 then
      lig_a := lig_a || jsonb_build_object('compte',p_tva_coll_a,'sens','C','montant',tva);
      lig_b := lig_b || jsonb_build_object('compte',p_tva_ded_b,'sens','D','montant',tva);
    end if;
    lig_b := lig_b || jsonb_build_object('compte',p_liaison_b,'sens','C','montant',ttc);
  end if;

  -- Numérotation par division, sans doublon (verrou tenu jusqu'à la fin de la transaction)
  ref_a := public._ig_prochaine_ref(an, p_div_a);
  ref_b := public._ig_prochaine_ref(an, p_div_b);

  insert into public.pi_ecritures(id, data) values
  (id_a, jsonb_build_object('id',id_a,'ref',ref_a,'date',p_date,'journal','OD','type','od','piece',coalesce(nullif(p_piece,''),ref_a),
     'libelle',p_libelle||' — avec '||nom_b,'lignes',lig_a,'source','intragroupe','intra_id',iid,'intra_role','A','intra_nature',p_type,
     'intra_contrepartie',id_b,'division',p_div_a,'compte',lig_a->0->>'compte','compte_debit',lig_a->0->>'compte','compte_credit',lig_a->1->>'compte',
     'montant',ttc,'created_at',current_date)),
  (id_b, jsonb_build_object('id',id_b,'ref',ref_b,'date',p_date,'journal','OD','type','od','piece',coalesce(nullif(p_piece,''),ref_b),
     'libelle',p_libelle||' — avec '||nom_a,'lignes',lig_b,'source','intragroupe','intra_id',iid,'intra_role','B','intra_nature',p_type,
     'intra_contrepartie',id_a,'division',p_div_b,'compte',lig_b->0->>'compte','compte_debit',lig_b->0->>'compte','compte_credit',lig_b->(jsonb_array_length(lig_b)-1)->>'compte',
     'montant',ttc,'created_at',current_date));

  return jsonb_build_object('intra_id',iid,'ref_a',ref_a,'id_a',id_a,'ref_b',ref_b,'id_b',id_b,'montant',ttc);
end $$;

-- Prochaine référence JL-AAAA-D<num_ref>-nnnnn (aligné sur prochainNumeroRef et l'index uq_pi_ecritures_ref)
create or replace function public._ig_prochaine_ref(p_an text, p_div text) returns text
language plpgsql security invoker set search_path = public as $$
declare pfx text; mx int; num text;
begin
  select data->>'num_ref' into num from public.pi_divisions where id = p_div;
  if num is null then raise exception 'Division % sans numéro de référence (ouvrir la division dans l''application)', p_div using errcode = 'P0001'; end if;
  pfx := 'JL-' || p_an || '-D' || num || '-';
  perform pg_advisory_xact_lock(hashtext('ig_ref:' || pfx));
  select coalesce(max(substr(data->>'ref', length(pfx)+1)::int), 0) into mx
    from public.pi_ecritures
   where data->>'ref' like pfx || '%' and substr(data->>'ref', length(pfx)+1) ~ '^[0-9]+$';
  return pfx || lpad((mx + 1)::text, 5, '0');
end $$;

revoke all on function public.passer_operation_intragroupe(text,date,text,text,numeric,text,text,text,text,text,text,text,text,numeric,text,text) from public, anon;
grant execute on function public.passer_operation_intragroupe(text,date,text,text,numeric,text,text,text,text,text,text,text,text,numeric,text,text) to authenticated;
revoke all on function public._ig_prochaine_ref(text,text) from public, anon;
grant execute on function public._ig_prochaine_ref(text,text) to authenticated;

-- Contrôle de réciprocité : une ligne par intra_id en anomalie (pièce orpheline, montants ou dates différents, divisions identiques)
create or replace view public.v_intragroupe_reciprocite with (security_invoker = true) as
select data->>'intra_id' as intra_id,
       count(*) as nb_pieces,
       count(distinct data->>'division') as nb_divisions,
       count(distinct data->>'montant') as nb_montants,
       count(distinct data->>'date') as nb_dates,
       array_agg(data->>'ref' order by data->>'ref') as refs
  from public.pi_ecritures
 where data->>'source' = 'intragroupe' and data->>'intra_id' is not null
 group by 1
having count(*) <> 2 or count(distinct data->>'division') <> 2 or count(distinct data->>'montant') <> 1 or count(distinct data->>'date') <> 1;

-- Usage :
--   select public.passer_operation_intragroupe('treso', '2026-12-04', 'dA', 'dB', 1000000, 'Avance de trésorerie', null,
--          '4512', '4511', '521', '521');
--   select public.passer_operation_intragroupe('refact', '2026-12-04', 'dA', 'dB', 500000, 'Refacturation loyer', 'FNE-0042',
--          '4512', '4511', null, null, '706', '622', 18, '4431', '4451');
--   select * from public.v_intragroupe_reciprocite;   -- doit renvoyer 0 ligne
