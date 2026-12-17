-- Tests du pont ONVF → ERP. Ordre : garde_serveur, foncier_valeurs_venales, observatoire_valeurs_foncieres, observatoire_correctifs, observatoire_pont_erp. Transaction annulée.
begin;
create function public.t_as(p_role text, p_sub text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('app_role', p_role, 'sub', p_sub)::text, true) $$;
grant execute on function public.t_as(text,text) to authenticated;
set local role authenticated;

-- Référentiel : 1 publiée m² (2 ans), 1 publiée en ha, 1 sans commune, 1 seulement vérifiée, 1 brouillon.
select public.t_as('comptable','u-saisie');
insert into pi_referentiel_valeurs_foncieres(id,data)
select 'R'||n, jsonb_build_object('code_zone','Z'||n,'nom_zone','Zone '||n,'nature_zone','urbaine','statut','a_verifier','unite',u,'valeur_dgi_m2',v,
  'commune',c,'source','DGI 2024-2026','source_code','DGI','version_source','2024-09-23','date_source','2024-09-23','justificatif','pdf','date_debut',d0,'date_fin',d1)
from (values (1,'m2',25000,'Grand-Lahou','2024-09-23','2025-12-31'),(2,'ha',250000000,'Grand-Lahou','2024-09-23','2025-12-31'),
             (3,'m2',18000,'','2024-09-23','2025-12-31'),(4,'m2',30000,'Jacqueville','2024-09-23','2025-12-31'),(5,'m2',9000,'Dabou','2024-09-23','2025-12-31')) t(n,u,v,c,d0,d1);
select public.t_as('manager','u-valide');
update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"verifie"}' where id in ('R1','R2','R3','R4');
update pi_referentiel_valeurs_foncieres set data = data || '{"statut":"publie"}' where id in ('R1','R2','R3');

do $$
declare r jsonb;
begin
  r := public.onvf_bareme_pour_erp(null);
  if jsonb_array_length(r -> 'lignes') <> 2 then raise exception 'attendu 2 lignes (R1 sur 2024 et 2025) : %', r; end if;
  if (r -> 'lignes' -> 0 ->> 'annee') <> '2024' or (r -> 'lignes' -> 1 ->> 'annee') <> '2025' then raise exception 'années : %', r; end if;
  if (r -> 'lignes' -> 0 ->> 'valeur_m2')::numeric <> 25000 or (r -> 'lignes' -> 0 ->> 'commune') <> 'Grand-Lahou' or (r -> 'lignes' -> 0 ->> 'zone') <> 'Zone 1' then raise exception 'valeurs : %', r; end if;
  if (r -> 'lignes' -> 0 ->> 'reference') <> 'ONVF:R1:2024-09-23' then raise exception 'reference : %', r; end if;
  if (r -> 'lignes' -> 0 ->> 'date_effet') <> '2024-09-23' or (r -> 'lignes' -> 1 ->> 'date_effet') <> '2025-01-01' then raise exception 'date_effet : %', r; end if;
  if exists (select 1 from jsonb_array_elements(r -> 'lignes') l where l ->> 'onvf_id' in ('R4','R5')) then raise exception 'non publié exposé : %', r; end if;
  if not (r -> 'exclus' @> '[{"onvf_id":"R2","motif":"unite_non_m2"},{"onvf_id":"R3","motif":"commune_absente"}]'::jsonb) then raise exception 'exclus : %', r; end if;
  r := public.onvf_bareme_pour_erp(2025);
  if jsonb_array_length(r -> 'lignes') <> 1 or (r -> 'lignes' -> 0 ->> 'annee') <> '2025' then raise exception 'filtre année : %', r; end if;
  if (public.onvf_bareme_pour_erp(1800) ->> 'erreur') <> 'annee_invalide' then raise exception 'année invalide'; end if;
end $$;

-- Aucune écriture dans le barème de l'ERP.
do $$ begin
  if to_regclass('public.pi_valeurs_venales_fonciers') is not null and (select count(*) from public.pi_valeurs_venales_fonciers) <> 0 then raise exception 'le pont a écrit dans le barème ERP'; end if;
end $$;

-- Droits : caissière (aucune lecture), jeton sans rôle, anon.
select public.t_as('caissiere','u-caisse');
do $$ begin if (public.onvf_bareme_pour_erp(null) ->> 'erreur') <> 'acces_personnel_requis' then raise exception 'caissière'; end if; end $$;
select set_config('request.jwt.claims', '{"sub":"x"}', true);
do $$ begin if (public.onvf_bareme_pour_erp(null) ->> 'erreur') <> 'acces_personnel_requis' then raise exception 'sans rôle'; end if; end $$;
reset role; set local role anon;
do $$ begin
  begin perform public.onvf_bareme_pour_erp(null); raise exception 'anon autorisé';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
rollback;
select 'OK pont ONVF' as resultat;
