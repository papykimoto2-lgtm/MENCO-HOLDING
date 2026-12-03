-- ═══════════════════════════════════════════════════════════════════════════
-- Comptabilité — diagnostic des pièces SANS DIVISION  ·  LECTURE SEULE
--
-- Chiffre le constat D2 de la revue « divisions et comptabilité » : combien de pièces (et quels montants)
-- n'appartiennent à aucune division, d'où elles viennent, lesquelles se rattachent sans ambiguïté.
-- Aucune écriture, aucune fonction créée, aucune donnée modifiée.
--
-- Mode d'emploi : éditeur SQL Supabase, UNE requête à la fois (l'éditeur n'affiche que le dernier résultat).
-- Confirmer l'organisation ET le projet avant de lancer. Données de comptabilité : ne pas partager les résultats.
-- ═══════════════════════════════════════════════════════════════════════════

-- 0) Contexte : combien de divisions ? (une seule division ⇒ le constat D2 perd son sens)
select count(*) as nb_divisions,
       string_agg(coalesce(d.data->>'raisonSociale', d.data->>'nom', d.id), ' | ' order by d.id) as divisions
  from public.pi_divisions d;

-- 1) Synthèse par exercice : pièces sans division
with e as (
  select p.id, p.data,
         substr(coalesce(p.data->>'date',''),1,4) as an,
         coalesce(nullif(p.data->>'division',''), '') as division,
         coalesce((select sum((l->>'montant')::numeric)
                     from jsonb_array_elements(case when jsonb_typeof(p.data->'lignes')='array' then p.data->'lignes' else '[]'::jsonb end) l
                    where l->>'sens' = 'D' and (l->>'montant') ~ '^-?[0-9]+(\.[0-9]+)?$'), 0) as debit
    from public.pi_ecritures p
   where coalesce(p.data->>'journal','') not in ('CLO','AN')
     and coalesce(p.data->>'type','') <> 'cloture'
)
select an as exercice,
       count(*)                                          as pieces,
       count(*) filter (where division = '')             as sans_division,
       round(100.0 * count(*) filter (where division = '') / nullif(count(*),0), 1) as pct_sans_division,
       round(sum(debit))                                 as montant_total_fcfa,
       round(coalesce(sum(debit) filter (where division = ''), 0)) as montant_sans_division_fcfa
  from e
 group by an
 order by an;

-- 2) Origine des pièces sans division (source, génération automatique, sinon préfixe d'identifiant)
select coalesce(nullif(data->>'source',''), nullif(data->>'_auto',''), nullif(split_part(id,'_',1) || '_' || split_part(id,'_',2), '_'), 'saisie manuelle') as origine,
       coalesce(data->>'journal','(auto)') as journal,
       count(*) as pieces,
       min(data->>'date') as de, max(data->>'date') as a
  from public.pi_ecritures
 where coalesce(nullif(data->>'division',''),'') = ''
   and coalesce(data->>'journal','') not in ('CLO','AN')
   and coalesce(data->>'type','') <> 'cloture'
 group by 1, 2
 order by pieces desc;

-- 3) Rattachement possible : division déduite du programme, du client ou du lot de la pièce
with sans as (
  select p.id, p.data from public.pi_ecritures p
   where coalesce(nullif(p.data->>'division',''),'') = ''
     and coalesce(p.data->>'journal','') not in ('CLO','AN') and coalesce(p.data->>'type','') <> 'cloture'
), cand as (
  select s.id,
         coalesce(
           (select nullif(g.data->>'division_id','') from public.pi_programmes g where g.id = s.data->>'programme_id'),
           (select nullif(g.data->>'division_id','') from public.pi_programmes g
              join public.pi_clients c on c.data->>'programme_id' = g.id where c.id = s.data->>'client_id'),
           (select nullif(g.data->>'division_id','') from public.pi_programmes g
              join public.pi_lots l on l.data->>'programme_id' = g.id where l.id = s.data->>'lot_id')
         ) as division_deduite
    from sans s
)
select count(*)                                              as pieces_sans_division,
       count(*) filter (where division_deduite is not null)  as rattachables_par_programme_client_lot,
       count(*) filter (where division_deduite is null)      as a_arbitrer_avec_le_cabinet
  from cand;

-- 4) Détail pour la reprise (200 pièces les plus récentes) : à exporter en CSV
select p.id, p.data->>'date' as date, p.data->>'ref' as ref, p.data->>'piece' as piece,
       p.data->>'libelle' as libelle, p.data->>'journal' as journal,
       coalesce(nullif(p.data->>'source',''), nullif(p.data->>'_auto','')) as source,
       p.data->>'programme_id' as programme_id, p.data->>'client_id' as client_id, p.data->>'montant' as montant
  from public.pi_ecritures p
 where coalesce(nullif(p.data->>'division',''),'') = ''
   and coalesce(p.data->>'journal','') not in ('CLO','AN') and coalesce(p.data->>'type','') <> 'cloture'
 order by p.data->>'date' desc nulls last
 limit 200;

-- 5) Pièces rattachées à une division qui n'existe plus (fiche supprimée ou identifiant erroné)
select p.data->>'division' as division_inconnue, count(*) as pieces, min(p.data->>'date') as de, max(p.data->>'date') as a
  from public.pi_ecritures p
 where coalesce(nullif(p.data->>'division',''),'') <> ''
   and not exists (select 1 from public.pi_divisions d where d.id = p.data->>'division')
 group by 1 order by pieces desc;

-- 6) Exercices déjà clôturés PAR DIVISION qui contiennent des pièces sans division
--    (ces pièces ne sont couvertes que par la clôture consolidée)
select k.key as verrou, count(e.id) as pieces_sans_division_dans_l_exercice
  from public.pi_params pr
  cross join lateral jsonb_each(pr.data) k
  left join public.pi_ecritures e
         on substr(coalesce(e.data->>'date',''),1,4) = substr(k.key,9,4)
        and coalesce(nullif(e.data->>'division',''),'') = ''
        and coalesce(e.data->>'journal','') not in ('CLO','AN') and coalesce(e.data->>'type','') <> 'cloture'
 where pr.id = 'main' and k.key ~ '^cloture_[0-9]{4}-.+' and k.value = 'true'::jsonb
 group by k.key order by k.key;
