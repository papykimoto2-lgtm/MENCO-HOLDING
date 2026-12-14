-- Budget : séparation des tâches, garde SERVEUR (doublonne le contrôle du navigateur).
-- Testé sur branche Supabase le 2026-12-14 : 10 cas OK (auto-validation refusée, autre valideur, contre-validation, acteur inconnu, mise à jour neutre, rejet, brouillon, fiche).
-- NON APPLIQUÉ en production.
-- Constat production 2026-12-14 : les 2 budgets validés et les 2 fiches d'engagement validées l'ont été par la personne qui les avait soumis.
-- Règle (passage à « valide » pour un budget, à « validee » pour une fiche d'engagement) :
--   · valide_par différent de soumis_par (comparaison insensible à la casse), sauf si l'un des deux est vide ou « — ».
-- Jamais bloqué : les lignes déjà validées (mises à jour neutres), la contre-validation, le rejet, toute autre transition.
-- Les 4 lignes existantes restent valides ; elles sont listées dans Budget › Contrôles pour contre-validation.
-- Erreur : P0001. Aucune donnée modifiée. Idempotent.
-- Retour arrière : drop trigger zz_chk_budget_sod on public.pi_caisse_budgets; drop trigger zz_chk_fiche_sod on public.pi_fiches_engagement_depense; drop function public.chk_budget_sod();

create or replace function public.chk_budget_sod() returns trigger
language plpgsql set search_path = public as $$
declare st text := coalesce(new.data->>'statut',''); ancien text := case when TG_OP='UPDATE' then coalesce(old.data->>'statut','') else '' end;
        s text := lower(btrim(coalesce(new.data->>'soumis_par',''))); v text := lower(btrim(coalesce(new.data->>'valide_par','')));
begin
  if st in ('valide','validee') and st is distinct from ancien then
    if s not in ('','—') and v not in ('','—') and s = v and coalesce(new.data->>'contre_valide_par','') = '' then
      raise exception 'Séparation des tâches : % ne peut pas valider ce qu''il a soumis', new.data->>'valide_par' using errcode = 'P0001';
    end if;
  end if;
  return new;
end $$;
revoke execute on function public.chk_budget_sod() from public, anon, authenticated;

drop trigger if exists zz_chk_budget_sod on public.pi_caisse_budgets;
create trigger zz_chk_budget_sod before insert or update on public.pi_caisse_budgets for each row execute function public.chk_budget_sod();
drop trigger if exists zz_chk_fiche_sod on public.pi_fiches_engagement_depense;
create trigger zz_chk_fiche_sod before insert or update on public.pi_fiches_engagement_depense for each row execute function public.chk_budget_sod();
