-- Écritures au format simple (compte_debit / compte_credit / montant) : garde SERVEUR.
-- Testé sur branche Supabase le 2026-12-14 : 19 cas OK (montant, comptes, mises à jour neutres, multi-lignes, exercice clos, journal AN, pièce visée au format simple).
-- NON APPLIQUÉ en production. Complète chk_ecriture() (exercice clos, équilibre, pièce visée) sans rien retirer.
-- Constat production 2026-12-14 : 3 512 écritures au format simple sur 3 793, dont aucune n'était contrôlée.
-- Règle (insertion, ou mise à jour qui change montant / compte_debit / compte_credit) :
--   · montant numérique > 0 ;
--   · compte_debit et compte_credit renseignés, composés de chiffres, et différents.
-- Corrige aussi : une pièce visée au format simple restait modifiable (la signature d'immuabilité ne lisait que les lignes) ; elle inclut maintenant date, comptes et montant.
-- Jamais bloqué : écritures multi-lignes (déjà contrôlées), journaux AN et CLO, mises à jour neutres, suppression.
-- Contrôle préalable (production) : 0 montant ≤ 0, 0 compte vide, 0 compte identique, 0 compte non numérique.
-- Erreur : P0001. Aucune donnée modifiée. Idempotent.
-- Retour arrière : recréer chk_ecriture() sans le bloc « format simple ».

create or replace function public.chk_ecriture() returns trigger
language plpgsql set search_path = public as $$
declare
  d numeric := 0; c numeric := 0; sig_old text; sig_new text; an text; div text; clos boolean;
  row_ record; m numeric; cd text; cc text;
begin
  row_ := case when TG_OP = 'DELETE' then old else new end;
  if coalesce(row_.data->>'journal','') in ('CLO','AN') or coalesce(row_.data->>'type','') = 'cloture' then
    return row_;
  end if;

  an  := substr(coalesce(row_.data->>'date',''), 1, 4);
  div := coalesce(row_.data->>'division','');
  if an ~ '^[0-9]{4}$' then
    select coalesce((p.data->>('cloture_'||an))='true', false)
        or (div <> '' and coalesce((p.data->>('cloture_'||an||'-'||div))='true', false))
      into clos from public.pi_params p where p.id = 'main';
    if coalesce(clos,false) then
      raise exception 'Exercice % clôturé : écriture verrouillée', an using errcode = 'P0001';
    end if;
  end if;

  if TG_OP = 'DELETE' then
    if old.data->>'valide_le' is not null then
      raise exception 'Pièce visée : suppression interdite (contre-passer)' using errcode = 'P0001';
    end if;
    return old;
  end if;

  if jsonb_typeof(new.data->'lignes') = 'array' then
    select coalesce(sum((l->>'montant')::numeric) filter (where l->>'sens' = 'D'), 0),
           coalesce(sum((l->>'montant')::numeric) filter (where l->>'sens' = 'C'), 0)
      into d, c from jsonb_array_elements(new.data->'lignes') l;
    if abs(d - c) >= 1 then
      raise exception 'Écriture déséquilibrée : débit % ≠ crédit %', d, c using errcode = 'P0001';
    end if;
  elsif TG_OP = 'INSERT'
     or coalesce(old.data->>'montant','') is distinct from coalesce(new.data->>'montant','')
     or coalesce(old.data->>'compte_debit','') is distinct from coalesce(new.data->>'compte_debit','')
     or coalesce(old.data->>'compte_credit','') is distinct from coalesce(new.data->>'compte_credit','') then
    begin m := nullif(new.data->>'montant','')::numeric; exception when others then m := null; end;
    cd := coalesce(new.data->>'compte_debit',''); cc := coalesce(new.data->>'compte_credit','');
    if m is null or m <= 0 then
      raise exception 'Écriture refusée : montant invalide (doit être > 0)' using errcode = 'P0001';
    end if;
    if cd !~ '^[0-9]+$' or cc !~ '^[0-9]+$' then
      raise exception 'Écriture refusée : compte débit ou crédit absent ou invalide' using errcode = 'P0001';
    end if;
    if cd = cc then
      raise exception 'Écriture refusée : comptes débit et crédit identiques (%)', cd using errcode = 'P0001';
    end if;
  end if;

  if TG_OP = 'UPDATE' and old.data->>'valide_le' is not null then
    select coalesce(old.data->>'date','') || '|' || coalesce(old.data->>'compte_debit','') || '>' || coalesce(old.data->>'compte_credit','') || '|' || coalesce(old.data->>'montant','') || '|' || coalesce(string_agg((l->>'compte')||':'||(l->>'sens')||':'||round(coalesce((l->>'montant')::numeric,0)), ';' order by ord),'')
      into sig_old from jsonb_array_elements(coalesce(old.data->'lignes','[]'::jsonb)) with ordinality as t(l, ord);
    select coalesce(new.data->>'date','') || '|' || coalesce(new.data->>'compte_debit','') || '>' || coalesce(new.data->>'compte_credit','') || '|' || coalesce(new.data->>'montant','') || '|' || coalesce(string_agg((l->>'compte')||':'||(l->>'sens')||':'||round(coalesce((l->>'montant')::numeric,0)), ';' order by ord),'')
      into sig_new from jsonb_array_elements(coalesce(new.data->'lignes','[]'::jsonb)) with ordinality as t(l, ord);
    if new.data->>'valide_le' is null or sig_old is distinct from sig_new then
      raise exception 'Pièce visée : modification interdite (contre-passer)' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
