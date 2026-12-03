-- ═════════════════════════════════════════════════════════════════
-- Intégrité comptable — P2 (script PRÉPARÉ, NON APPLIQUÉ). Complète compta_integrite.sql et compta_integrite_p1.sql.
--
--  A. Diagnostics en lecture seule (à jouer d'abord) : lignes invalides, références en double.
--  B. P2-7 : trigger de contrôle des LIGNES (montant, sens, compte), indépendant de chk_ecriture.
--  C. Recette et retour arrière.
--
-- Index unique sur la référence (P2-4) : NON posé ici. Une référence dupliquée par deux postes hors ligne ferait
-- rejeter la seconde pièce à la synchronisation, et l'outbox la rejouerait sans fin. À traiter avec la gestion des
-- conflits de l'outbox. En attendant : requête A2 + contrôle « Doublons » de l'application.
-- ═════════════════════════════════════════════════════════════════

-- ── A1. Pièces dont une ligne est invalide (montant non numérique, ≤ 0, sens ≠ D/C, compte vide) ────────────────
select e.id, e.data->>'date' as date, e.data->>'journal' as journal, e.data->>'ref' as ref, l.ord as ligne, l.v as ligne_json
from public.pi_ecritures e
cross join lateral jsonb_array_elements(case when jsonb_typeof(e.data->'lignes') = 'array' then e.data->'lignes' else '[]'::jsonb end)
     with ordinality as l(v, ord)
where coalesce(e.data->>'journal','') not in ('CLO','AN')
  and ( coalesce(l.v->>'montant','') !~ '^-?[0-9]+(\.[0-9]+)?$'
        or (case when coalesce(l.v->>'montant','') ~ '^-?[0-9]+(\.[0-9]+)?$' then (l.v->>'montant')::numeric <= 0 else false end)
        or coalesce(l.v->>'sens','') not in ('D','C')
        or coalesce(trim(l.v->>'compte'),'') = '' )
order by e.data->>'date' desc
limit 200;

-- ── A2. Références (JL-…, etc.) portées par plusieurs pièces ─────────────────────────────────────────────────────
select data->>'ref' as ref, count(*) as nb, array_agg(id order by id) as ids, array_agg(distinct data->>'division') as divisions
from public.pi_ecritures
where coalesce(data->>'ref','') <> ''
group by data->>'ref'
having count(*) > 1
order by nb desc, ref
limit 200;

begin;

-- ── B. Contrôle des lignes ─────────────────────────────────────────────────────────────────────────────────────
create or replace function public.chk_ecriture_lignes() returns trigger
language plpgsql as $$
declare l jsonb; spec boolean; m text;
begin
  if jsonb_typeof(new.data->'lignes') <> 'array' then return new; end if;               -- ancien format compte_debit/compte_credit : non contrôlé
  if TG_OP = 'UPDATE' and new.data->'lignes' is not distinct from old.data->'lignes' then return new; end if;   -- seules les lignes modifiées sont jugées
  spec := coalesce(new.data->>'journal','') in ('CLO','AN') or coalesce(new.data->>'type','') = 'cloture';
  for l in select * from jsonb_array_elements(new.data->'lignes') loop
    m := l->>'montant';
    if m is null or m !~ '^-?[0-9]+(\.[0-9]+)?$' then
      raise exception 'Ligne invalide : montant non numérique (%)', coalesce(m, 'vide') using errcode = 'P0001'; end if;
    if m::numeric < 0 or (m::numeric = 0 and not spec) then
      raise exception 'Ligne invalide : montant % (strictement positif attendu)', m using errcode = 'P0001'; end if;
    if coalesce(l->>'sens','') not in ('D','C') then
      raise exception 'Ligne invalide : sens % (D ou C attendu)', coalesce(l->>'sens', 'vide') using errcode = 'P0001'; end if;
    if coalesce(trim(l->>'compte'),'') = '' then
      raise exception 'Ligne invalide : compte vide' using errcode = 'P0001'; end if;
  end loop;
  return new;
end $$;

drop trigger if exists t_chk_ecriture_lignes on public.pi_ecritures;
create trigger t_chk_ecriture_lignes before insert or update on public.pi_ecritures
  for each row execute function public.chk_ecriture_lignes();

commit;

-- ── C. Recette (sur une COPIE) ───────────────────────────────────────────────────────────────────────────────────
--  1) insert … lignes: [{"compte":"601","sens":"D","montant":-5},…]                → ⛔ montant strictement positif
--  2) insert … lignes: [{"compte":"601","sens":"X","montant":5},…]                  → ⛔ sens
--  3) insert … lignes: [{"compte":"","sens":"D","montant":5},…]                     → ⛔ compte vide
--  4) insert … lignes: [{"compte":"601","sens":"D","montant":"abc"},…]              → ⛔ non numérique (et non plus une erreur de cast brute)
--  5) update d'une pièce ancienne sans toucher aux lignes (lettrage, libellé)       → ✔
-- Retour arrière : drop trigger t_chk_ecriture_lignes on public.pi_ecritures; drop function public.chk_ecriture_lignes();
-- Non traité : existence du compte (le plan comptable n'est pas côté serveur) ; ancien format sans tableau « lignes ».
