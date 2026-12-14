-- P4/P5/P8 : limiteur persistant, pré-filtre des fiches, journal du portail.
-- Réservé à la fonction portal-login (service_role).
create index if not exists idx_logs_portail_cles
  on public.pi_logs_connexion using gin ((data->'cles'))
  where data->>'src' = 'srv-portail';

-- P5 : fiches pouvant correspondre à l'identifiant saisi (jamais la table entière).
create or replace function public.portail_candidats(p_table text, p_texte text, p_chiffres text)
returns table(id text, data jsonb)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
begin
  if p_table not in ('pi_clients','pi_apporteurs','pi_cessions_foncieres','pi_proprietaires_bailleurs',
    'pi_lots_copro','pi_partenaires_lot','pi_amenageurs','pi_af_financiers','pi_af_operations',
    'pi_intervenants_fonciers') then
    raise exception 'table non autorisée';
  end if;
  return query execute format(
    'select t.id::text, t.data from public.%I t where
       ($1 <> '''' and strpos(replace(replace(lower(t.data::text),'' '',''''),''-'','''') , $1) > 0)
    or ($2 <> '''' and strpos(regexp_replace(t.data::text,''\D'','''',''g''), $2) > 0) limit 200', p_table)
  using coalesce(p_texte,''), coalesce(p_chiffres,'');
end $$;

-- P4 : échecs récents par clé (ip, identifiant, fiche).
create or replace function public.portail_echecs(p_cles text[], p_depuis timestamptz)
returns table(cle text, n bigint)
language sql stable security definer
set search_path = public, pg_temp as $$
  select k, count(*) from unnest(p_cles) k
  join public.pi_logs_connexion l on l.data->'cles' ? k
  where l.data->>'src' = 'srv-portail' and l.data->>'ok' = 'false' and l.updated_at >= p_depuis
  group by k
$$;

revoke execute on function public.portail_candidats(text,text,text) from public, anon, authenticated;
revoke execute on function public.portail_echecs(text[],timestamptz) from public, anon, authenticated;
grant execute on function public.portail_candidats(text,text,text), public.portail_echecs(text[],timestamptz) to service_role;
