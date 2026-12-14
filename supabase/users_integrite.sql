-- Utilisateurs : garde-fous serveur sur pi_users (U7, U8, U10).
-- Retour arrière : drop trigger zz_chk_user on public.pi_users; drop function public.chk_user();
-- Le JWT staff-login porte app_role (rôle ERP) et sub (id utilisateur).
-- Le rôle SQL courant (anon / authenticated / service_role) vient de current_setting('role').
-- Hors anon/authenticated (service_role, postgres) : seules les règles U7/U8 s'appliquent.
create or replace function public.chk_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  rsql text := coalesce(nullif(current_setting('role', true), 'none'), 'x');
  jwt  jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  r_app text := jwt->>'app_role';
  sub text := jwt->>'sub';
  est_admin boolean;
  o_adm boolean; n_adm boolean;
  garde_expl boolean;
begin
  -- U8 : identifiant unique sans tenir compte de la casse (à l'insertion ou au changement de login)
  if TG_OP <> 'DELETE' and (TG_OP = 'INSERT' or NEW.login is distinct from OLD.login) then
    if coalesce(NEW.login,'') = '' then
      raise exception 'Utilisateur : identifiant obligatoire' using errcode='P0001';
    end if;
    if exists (select 1 from public.pi_users x where lower(x.login) = lower(NEW.login) and x.id <> NEW.id) then
      raise exception 'Utilisateur : identifiant déjà utilisé' using errcode='P0001';
    end if;
  end if;

  -- U7 : le dernier administrateur actif ne peut être ni supprimé, ni désactivé, ni rétrogradé
  if TG_OP in ('UPDATE','DELETE') then
    o_adm := OLD.role = 'admin' and coalesce(OLD.actif, true) and coalesce(OLD.statut,'actif') <> 'inactif';
    n_adm := TG_OP = 'UPDATE' and NEW.role = 'admin' and coalesce(NEW.actif, true) and coalesce(NEW.statut,'actif') <> 'inactif';
    if o_adm and not n_adm and not exists (
         select 1 from public.pi_users x where x.id <> OLD.id and x.role = 'admin'
           and coalesce(x.actif, true) and coalesce(x.statut,'actif') <> 'inactif') then
      raise exception 'Utilisateur : dernier administrateur actif' using errcode='P0001';
    end if;
  end if;

  -- U10 : seuls anon / authenticated sont contrôlés ci-dessous
  if rsql not in ('anon','authenticated') then return coalesce(NEW, OLD); end if;
  est_admin := rsql = 'authenticated' and r_app = 'admin';
  if est_admin then return coalesce(NEW, OLD); end if;

  if TG_OP = 'INSERT' then
    if exists (select 1 from public.pi_users) then
      raise exception 'Utilisateur : création réservée aux administrateurs' using errcode='P0001';
    end if;
    return NEW;  -- tout premier compte (installation)
  end if;
  if TG_OP = 'DELETE' then
    raise exception 'Utilisateur : suppression réservée aux administrateurs' using errcode='P0001';
  end if;

  -- UPDATE par un non-admin : champs de droits figés
  if NEW.role is distinct from OLD.role or NEW.actif is distinct from OLD.actif
     or NEW.statut is distinct from OLD.statut or NEW.login is distinct from OLD.login
     or NEW.division_id is distinct from OLD.division_id or NEW.scope_id is distinct from OLD.scope_id
     or NEW.data->'role' is distinct from OLD.data->'role' or NEW.data->'actif' is distinct from OLD.data->'actif'
     or NEW.data->'statut' is distinct from OLD.data->'statut' then
    raise exception 'Utilisateur : modification des droits réservée aux administrateurs' using errcode='P0001';
  end if;
  -- Identifiants (mot de passe, PIN, obligation de changement) : uniquement sur son propre compte
  if (NEW.password_hash is distinct from OLD.password_hash or NEW.salt is distinct from OLD.salt
      or NEW.password is distinct from OLD.password or NEW.pwd_algo is distinct from OLD.pwd_algo
      or NEW.pwd_iter is distinct from OLD.pwd_iter or NEW.caisse_pin_hash is distinct from OLD.caisse_pin_hash
      or NEW.caisse_pin_salt is distinct from OLD.caisse_pin_salt
      or (NEW.must_change is distinct from OLD.must_change and coalesce(NEW.must_change,false)))
     and not (rsql = 'authenticated' and sub is not null and sub = OLD.id) then
    raise exception 'Utilisateur : identifiants modifiables uniquement par leur titulaire ou un administrateur' using errcode='P0001';
  end if;
  return NEW;
end $$;
revoke all on function public.chk_user() from public, anon, authenticated;
drop trigger if exists zz_chk_user on public.pi_users;
create trigger zz_chk_user before insert or update or delete on public.pi_users
  for each row execute function public.chk_user();
