-- ════════════════════════════════════════════════════════════════════════════
-- Foncier Connect — GARDE des demandes d'information écrites depuis le portail (souscripteur). PRÉPARÉ, NON EXÉCUTÉ.
-- À exécuter sur le projet Supabase de Zahara ET sur celui de Menco, APRÈS foncier_connect_complement.sql et foncier_depot_fichiers_portail.sql
-- (fonction fc__dossier_du_client). Idempotent.
--
-- CONSTAT (revue L15 : « souscripteur pouvant réécrire sa demande »)
--   Les politiques pi_demandes_fonciers_souscripteur_insert / _update ne contrôlent qu'une chose : data.client_id = client_id du jeton.
--   Avec son jeton, un souscripteur pouvait donc, par l'API directe :
--     · RÉÉCRIRE ou EFFACER les messages d'une demande déjà traitée, dont les RÉPONSES DU PROMOTEUR, ou en fabriquer une fausse (de = 'promoteur') ;
--     · changer le statut (rouvrir une demande clôturée, ou la marquer « répondue ») ;
--     · rattacher sa demande au DOSSIER D'UN AUTRE (dossier_id), changer le responsable ou la référence ;
--     · créer des demandes en nombre illimité et de taille illimitée.
-- RÈGLE POSÉE (déclencheur BEFORE INSERT OR UPDATE, uniquement pour un jeton portail « souscripteur » ; personnel et service_role inchangés) :
--   INSERT : client_id = le sien ; statut « nouvelle » ; dossier lui appartenant et non annulé ; sujet 1–200 caractères ; UN seul message,
--            de = « souscripteur », 1–2 000 caractères ; référence DI-AAAA-nnn ; 10 demandes ouvertes au plus ; responsable repris du dossier ; champs connus seulement.
--   UPDATE : demande clôturée = figée ; id, référence, client, dossier, date, sujet et responsable immuables ; statut inchangé, sauf
--            « en attente du souscripteur » → « en cours » (il a répondu) ; messages existants INTACTS, au plus UN message ajouté (de = « souscripteur »,
--            1–2 000 caractères, 100 messages au plus) ; aucun autre champ modifiable.
-- ════════════════════════════════════════════════════════════════════════════
do $c$
begin
  if to_regprocedure('public.fc__dossier_du_client(jsonb, text, jsonb)') is null then
    raise exception 'Fonction fc__dossier_du_client absente : exécuter d''abord foncier_depot_fichiers_portail.sql';
  end if;
end
$c$;

create or replace function public.pi_demandes_fonciers_garde_portail()
returns trigger
language plpgsql
security definer
set search_path = ''
as $fn$
declare
  v_cid    text := auth.jwt() ->> 'client_id';
  v_n      jsonb := new.data;
  v_o      jsonb;
  v_c      jsonb;
  v_d      jsonb;
  v_cles   constant text[] := array['id','reference','client_id','dossier_id','date','sujet','statut','responsable_id','messages','created_at','updated_at','_modifie'];
  v_k      text;
  v_nb_old int;
  v_nb_new int;
  v_msg    jsonb;
  v_ouvertes int;
begin
  if coalesce(auth.jwt() ->> 'kind', '') <> 'souscripteur' then return new; end if;   -- personnel et service_role : hors de ce garde
  if coalesce(v_cid, '') = '' or v_n ->> 'client_id' is distinct from v_cid then
    raise exception 'Demande : client invalide' using errcode = '42501';
  end if;
  if jsonb_typeof(v_n) <> 'object' then raise exception 'Demande invalide' using errcode = '22023'; end if;
  for v_k in select jsonb_object_keys(v_n) loop
    if not (v_k = any (v_cles)) then raise exception 'Demande : champ non autorisé (%)', v_k using errcode = '42501'; end if;
  end loop;
  if jsonb_typeof(coalesce(v_n -> 'messages', '[]'::jsonb)) <> 'array' then raise exception 'Demande : messages invalides' using errcode = '22023'; end if;
  v_nb_new := jsonb_array_length(coalesce(v_n -> 'messages', '[]'::jsonb));

  if tg_op = 'INSERT' then
    if coalesce(v_n ->> 'id', '') !~ '^[A-Za-z0-9_-]{1,64}$' then raise exception 'Demande : identifiant invalide' using errcode = '22023'; end if;
    if coalesce(v_n ->> 'statut', '') <> 'nouvelle' then raise exception 'Demande : une nouvelle demande est « nouvelle »' using errcode = '42501'; end if;
    if coalesce(v_n ->> 'reference', '') !~ '^DI-[0-9]{4}-[0-9]{3,}$' then raise exception 'Demande : référence invalide' using errcode = '22023'; end if;
    if coalesce(v_n ->> 'date', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Demande : date invalide' using errcode = '22023'; end if;
    if length(btrim(coalesce(v_n ->> 'sujet', ''))) not between 1 and 200 then raise exception 'Demande : sujet de 1 à 200 caractères' using errcode = '22023'; end if;
    if v_nb_new <> 1 then raise exception 'Demande : un seul message à la création' using errcode = '42501'; end if;
    v_msg := v_n -> 'messages' -> 0;
    if coalesce(v_msg ->> 'de', '') <> 'souscripteur' or length(btrim(coalesce(v_msg ->> 'texte', ''))) not between 1 and 2000 or length(coalesce(v_msg ->> 'auteur', '')) > 120 then
      raise exception 'Demande : message invalide' using errcode = '42501';
    end if;
    v_c := (select data from public.pi_clients where id = v_cid and coalesce(data ->> '_deleted', '') <> 'true');
    v_d := (select data from public.pi_dossiers_fonciers where id = v_n ->> 'dossier_id');
    if v_c is null or v_d is null or coalesce(v_d ->> 'statut', '') = 'annule' or not public.fc__dossier_du_client(v_d, v_cid, v_c) then
      raise exception 'Demande : dossier non rattaché à ce souscripteur' using errcode = '42501';
    end if;
    v_ouvertes := (select count(*) from public.pi_demandes_fonciers x where x.data ->> 'client_id' = v_cid and coalesce(x.data ->> 'statut', '') <> 'cloturee');
    if v_ouvertes >= 10 then raise exception 'Demande : 10 demandes ouvertes au plus' using errcode = '42501'; end if;
    new.data := jsonb_set(v_n, '{responsable_id}', coalesce(v_d -> 'responsable_id', to_jsonb(''::text)));
    return new;
  end if;

  -- UPDATE
  v_o := old.data;
  if coalesce(v_o ->> 'statut', '') = 'cloturee' then raise exception 'Demande clôturée : elle ne se modifie plus' using errcode = '42501'; end if;
  foreach v_k in array array['id','reference','client_id','dossier_id','date','sujet','responsable_id'] loop
    if v_n -> v_k is distinct from v_o -> v_k then raise exception 'Demande : le champ % ne se modifie pas', v_k using errcode = '42501'; end if;
  end loop;
  if v_n ->> 'statut' is distinct from v_o ->> 'statut'
     and not (v_o ->> 'statut' = 'attente_souscripteur' and v_n ->> 'statut' = 'en_cours') then
    raise exception 'Demande : le statut ne se modifie pas depuis le portail' using errcode = '42501';
  end if;
  v_nb_old := jsonb_array_length(coalesce(v_o -> 'messages', '[]'::jsonb));
  if v_nb_new not in (v_nb_old, v_nb_old + 1) or v_nb_new > 100 then raise exception 'Demande : au plus un message ajouté' using errcode = '42501'; end if;
  if coalesce((select jsonb_agg(e.val order by e.ord) from jsonb_array_elements(coalesce(v_n -> 'messages', '[]'::jsonb)) with ordinality as e(val, ord) where e.ord <= v_nb_old), '[]'::jsonb)
     is distinct from coalesce(v_o -> 'messages', '[]'::jsonb) then
    raise exception 'Demande : les messages existants ne se modifient pas' using errcode = '42501';
  end if;
  if v_nb_new = v_nb_old + 1 then
    v_msg := v_n -> 'messages' -> v_nb_old;
    if coalesce(v_msg ->> 'de', '') <> 'souscripteur' or length(btrim(coalesce(v_msg ->> 'texte', ''))) not between 1 and 2000 or length(coalesce(v_msg ->> 'auteur', '')) > 120 then
      raise exception 'Demande : message invalide' using errcode = '42501';
    end if;
  end if;
  if (v_n - 'messages' - 'statut' - '_modifie' - 'updated_at') is distinct from (v_o - 'messages' - 'statut' - '_modifie' - 'updated_at') then
    raise exception 'Demande : champ non modifiable' using errcode = '42501';
  end if;
  return new;
end
$fn$;

revoke all on function public.pi_demandes_fonciers_garde_portail() from public, anon, authenticated;

drop trigger if exists pi_demandes_fonciers_garde_portail on public.pi_demandes_fonciers;
create trigger pi_demandes_fonciers_garde_portail
  before insert or update on public.pi_demandes_fonciers
  for each row execute function public.pi_demandes_fonciers_garde_portail();

-- Vérification : 1 ligne, tgenabled = 'O'
select tgname, tgenabled from pg_trigger where tgrelid = 'public.pi_demandes_fonciers'::regclass and tgname = 'pi_demandes_fonciers_garde_portail';
-- RETOUR ARRIÈRE : drop trigger pi_demandes_fonciers_garde_portail on public.pi_demandes_fonciers; drop function public.pi_demandes_fonciers_garde_portail();
