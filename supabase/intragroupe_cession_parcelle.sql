-- Cession interne d'une parcelle (stock) entre deux divisions : ex. Menko SARL (foncier) -> Menko Building (construction).
-- v1 APPLIQUÉ le 2026-12-14 : branche de test (5 cas + refus validés) puis production MENCO HOLDING (migration intragroupe_cession_parcelle). Comptes et TVA à valider par l'expert-comptable.
-- v2 (plusieurs biens : lots, îlots, parcelles non morcelées en une opération, paramètre p_biens) : NON APPLIQUÉE. Remplace la v1 (drop de l'ancienne signature : sans cela, appel ambigu).
--   Tant que la v2 n'est pas appliquée, l'ERP envoie p_biens, reçoit 404 et enregistre localement (non atomique) les cessions de plusieurs biens.
-- Complète intragroupe_miroir.sql (même convention : deux pièces ou aucune, intra_id commun, brouillard, numérotation JL-AAAA-Dn).
-- Pièce A (cédant)    : D tiers groupe TTC / C 7013 produit HT / C TVA collectée ; D 603x variation / C 3x stock (coût de revient sorti)
-- Pièce B (acquéreur) : D 6013 achat HT / D TVA déductible / C tiers groupe TTC ; D 3x stock / C 603x variation (entrée au prix de cession)
-- La marge interne (prix - coût) est tracée sur les deux pièces (intra_marge) : à éliminer en consolidation tant que le stock n'est pas vendu hors groupe.
-- Prérequis : compta_integrite.sql, intragroupe_miroir.sql. Idempotent. Aucune donnée modifiée à l'installation.
-- Retour arrière : drop function public.passer_cession_interne_parcelle(date,text,text,text,text,numeric,numeric,numeric,numeric,text,text,text,text,text,text,text,text,text,text,text,jsonb); puis recréer la v1 (voir l'historique git).
--                  drop view public.v_intragroupe_marge_stock;

drop function if exists public.passer_cession_interne_parcelle(date,text,text,text,text,numeric,numeric,numeric,numeric,text,text,text,text,text,text,text,text,text,text,text);

create or replace function public.passer_cession_interne_parcelle(
  p_date        date,
  p_div_a       text,            -- division cédante (propriétaire actuel du stock)
  p_div_b       text,            -- division acquéreuse
  p_parcelle_id text,            -- parcelle ou lot cédé (traçabilité)
  p_designation text,
  p_prix_ht     numeric,         -- prix de cession HT (prix de marché : parties liées)
  p_cout        numeric,         -- coût de revient sorti du stock du cédant
  p_taux        numeric default 0,    -- TVA en %
  p_surface     numeric default null, -- m² cédés (information)
  p_piece       text default null,
  p_tiers_a     text default '451',   -- créance sur le groupe (cédant)
  p_tiers_b     text default '451',   -- dette envers le groupe (acquéreur)
  p_produit_a   text default '7013',  -- ventes de marchandises aux entités du groupe
  p_achat_b     text default '6013',  -- achats de marchandises aux entités du groupe
  p_stock_a     text default null,    -- stock de terrains chez A (classe 3)
  p_var_a       text default '6031',  -- variation de stocks chez A
  p_stock_b     text default null,    -- stock de terrains chez B (classe 3)
  p_var_b       text default '6031',  -- variation de stocks chez B
  p_tva_coll_a  text default null,
  p_tva_ded_b   text default null,
  p_biens       jsonb default null    -- plusieurs biens : [{"id":..,"surface":..,"cout":..}], somme des coûts = p_cout
) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare
  ht numeric := round(p_prix_ht);
  cout numeric := round(p_cout);
  tva numeric; ttc numeric;
  an text := to_char(p_date, 'YYYY');
  iid text := 'ig_' || replace(gen_random_uuid()::text, '-', '');
  id_a text := 'ecr_ig_' || replace(gen_random_uuid()::text, '-', '');
  id_b text := 'ecr_ig_' || replace(gen_random_uuid()::text, '-', '');
  lig_a jsonb; lig_b jsonb; ref_a text; ref_b text; nom_a text; nom_b text;
  marge numeric; lib text;
begin
  if (auth.jwt() ->> 'app_role') is null then raise exception 'Droit Comptabilité requis' using errcode = '42501'; end if;
  if p_date is null or p_date > current_date then raise exception 'Date requise, non future' using errcode = 'P0001'; end if;
  if coalesce(p_div_a,'') = '' or coalesce(p_div_b,'') = '' or p_div_a = p_div_b then
    raise exception 'Deux divisions différentes requises' using errcode = 'P0001'; end if;
  if coalesce(trim(p_parcelle_id),'') = '' then raise exception 'Parcelle ou lot requis' using errcode = 'P0001'; end if;
  if ht is null or ht <= 0 then raise exception 'Prix de cession positif requis' using errcode = 'P0001'; end if;
  if cout is null or cout <= 0 then raise exception 'Coût de revient requis : parcelle sans coût de stock' using errcode = 'P0001'; end if;
  if p_biens is not null then
    if jsonb_typeof(p_biens) <> 'array' or jsonb_array_length(p_biens) = 0 then raise exception 'Liste de biens invalide' using errcode = 'P0001'; end if;
    if exists (select 1 from jsonb_array_elements(p_biens) b where coalesce(trim(b->>'id'),'') = '' or coalesce((b->>'surface')::numeric,0) <= 0 or coalesce((b->>'cout')::numeric,0) <= 0) then
      raise exception 'Chaque bien : identifiant, surface et coût positifs requis' using errcode = 'P0001'; end if;
    if (select coalesce(sum(round((b->>'cout')::numeric)),0) from jsonb_array_elements(p_biens) b) <> cout then
      raise exception 'Le coût total ne correspond pas à la somme des coûts des biens' using errcode = 'P0001'; end if;
  end if;
  if p_taux is null or p_taux < 0 or p_taux > 100 then raise exception 'Taux de TVA invalide' using errcode = 'P0001'; end if;
  if coalesce(p_stock_a,'') = '' or coalesce(p_stock_b,'') = '' then raise exception 'Comptes de stock requis (cédant et acquéreur)' using errcode = 'P0001'; end if;
  if left(p_stock_a,1) <> '3' or left(p_stock_b,1) <> '3' then raise exception 'Compte de stock : classe 3 attendue' using errcode = 'P0001'; end if;
  if left(p_var_a,3) <> '603' or left(p_var_b,3) <> '603' then raise exception 'Variation de stock : compte 603x attendu' using errcode = 'P0001'; end if;
  if left(p_produit_a,2) <> '70' then raise exception 'Produit : compte 70x attendu' using errcode = 'P0001'; end if;
  if left(p_achat_b,2) <> '60' then raise exception 'Achat : compte 60x attendu' using errcode = 'P0001'; end if;
  if left(p_tiers_a,1) <> '4' or left(p_tiers_b,1) <> '4' then raise exception 'Compte de liaison : classe 4 attendue' using errcode = 'P0001'; end if;

  select data->>'nom' into nom_a from public.pi_divisions where id = p_div_a;
  select data->>'nom' into nom_b from public.pi_divisions where id = p_div_b;
  if nom_a is null or nom_b is null then raise exception 'Division inconnue' using errcode = 'P0001'; end if;

  tva := round(ht * coalesce(p_taux,0) / 100); ttc := ht + tva; marge := ht - cout;
  if tva > 0 and (coalesce(p_tva_coll_a,'') = '' or coalesce(p_tva_ded_b,'') = '') then raise exception 'Comptes de TVA requis' using errcode = 'P0001'; end if;

  lig_a := jsonb_build_array(
    jsonb_build_object('compte',p_tiers_a,'sens','D','montant',ttc),
    jsonb_build_object('compte',p_produit_a,'sens','C','montant',ht));
  if tva > 0 then lig_a := lig_a || jsonb_build_object('compte',p_tva_coll_a,'sens','C','montant',tva); end if;
  lig_a := lig_a || jsonb_build_object('compte',p_var_a,'sens','D','montant',cout) || jsonb_build_object('compte',p_stock_a,'sens','C','montant',cout);

  lig_b := jsonb_build_array(jsonb_build_object('compte',p_achat_b,'sens','D','montant',ht));
  if tva > 0 then lig_b := lig_b || jsonb_build_object('compte',p_tva_ded_b,'sens','D','montant',tva); end if;
  lig_b := lig_b || jsonb_build_object('compte',p_tiers_b,'sens','C','montant',ttc)
                 || jsonb_build_object('compte',p_stock_b,'sens','D','montant',ht) || jsonb_build_object('compte',p_var_b,'sens','C','montant',ht);

  ref_a := public._ig_prochaine_ref(an, p_div_a);
  ref_b := public._ig_prochaine_ref(an, p_div_b);
  lib := 'Cession interne parcelle ' || p_designation;

  insert into public.pi_ecritures(id, data) values
  (id_a, jsonb_build_object('id',id_a,'ref',ref_a,'date',p_date,'journal','OD','type','od','piece',coalesce(nullif(p_piece,''),ref_a),
     'libelle',lib||' — à '||nom_b,'lignes',lig_a,'source','intragroupe','intra_id',iid,'intra_role','A','intra_nature','cession_stock',
     'intra_contrepartie',id_b,'intra_marge',marge,'parcelle_id',p_parcelle_id,'surface',p_surface,'biens',p_biens,'division',p_div_a,
     'compte',p_tiers_a,'compte_debit',p_tiers_a,'compte_credit',p_produit_a,'montant',ttc,'created_at',current_date)),
  (id_b, jsonb_build_object('id',id_b,'ref',ref_b,'date',p_date,'journal','OD','type','od','piece',coalesce(nullif(p_piece,''),ref_b),
     'libelle',lib||' — de '||nom_a,'lignes',lig_b,'source','intragroupe','intra_id',iid,'intra_role','B','intra_nature','cession_stock',
     'intra_contrepartie',id_a,'intra_marge',marge,'parcelle_id',p_parcelle_id,'surface',p_surface,'biens',p_biens,'division',p_div_b,
     'compte',p_achat_b,'compte_debit',p_achat_b,'compte_credit',p_tiers_b,'montant',ttc,'created_at',current_date));

  return jsonb_build_object('intra_id',iid,'ref_a',ref_a,'id_a',id_a,'ref_b',ref_b,'id_b',id_b,'ht',ht,'tva',tva,'ttc',ttc,'marge_interne',marge,
                            'alerte', case when marge < 0 then 'Cession sous le coût de revient : justifier le prix' end);
end $$;

revoke all on function public.passer_cession_interne_parcelle(date,text,text,text,text,numeric,numeric,numeric,numeric,text,text,text,text,text,text,text,text,text,text,text,jsonb) from public, anon;
grant execute on function public.passer_cession_interne_parcelle(date,text,text,text,text,numeric,numeric,numeric,numeric,text,text,text,text,text,text,text,text,text,text,text,jsonb) to authenticated;

-- Marge interne à éliminer en consolidation, par exercice et par parcelle (côté cédant : une ligne par cession interne)
create or replace view public.v_intragroupe_marge_stock with (security_invoker = true) as
select substr(data->>'date',1,4) as exercice,
       data->>'parcelle_id'       as parcelle_id,
       data->>'intra_id'          as intra_id,
       data->>'division'          as division_cedante,
       (data->>'intra_marge')::numeric as marge_interne
  from public.pi_ecritures
 where data->>'source' = 'intragroupe' and data->>'intra_nature' = 'cession_stock' and data->>'intra_role' = 'A';

-- Usage :
--   select public.passer_cession_interne_parcelle('2026-12-14','dSarl','dBuilding','parc_001','Îlot 12 lot 3', 30000000, 21000000, 0, 450,
--          null, '4512','4511','7013','6013','3111','6031','3111','6031');
--   select * from public.v_intragroupe_reciprocite;     -- doit renvoyer 0 ligne
--   select exercice, sum(marge_interne) from public.v_intragroupe_marge_stock group by 1;
