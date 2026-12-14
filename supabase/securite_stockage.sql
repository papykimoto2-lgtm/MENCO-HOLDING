-- P1/P2 : stockage réservé au PERSONNEL pour l'écriture (et la lecture des pièces privées).
-- Avant : les politiques testaient seulement bucket_id (rôle authenticated) ou auth.role()='authenticated'.
-- Or les jetons du portail (souscripteur, apporteur, propriétaire…) ont aussi role=authenticated :
-- ils pouvaient lire/écraser/supprimer messagerie-pj et documents, et modifier le bucket public portail-medias.
-- Désormais : portail_rls.est_personnel() (claim app_role posée par staff-login, aucune claim de portail).
-- La lecture publique de portail-medias est conservée (pm_public_read). Idempotent.

do $$ declare p text; begin
  foreach p in array array['doc_delete_authenticated','doc_insert_authenticated','doc_select_authenticated','doc_update_authenticated',
    'mpj_insert_authenticated','mpj_select_authenticated','pm_staff_delete','pm_staff_update','pm_staff_write'] loop
    execute format('drop policy if exists %I on storage.objects', p);
  end loop;
end $$;

create policy doc_select_personnel on storage.objects for select to authenticated
  using (bucket_id = 'documents' and portail_rls.est_personnel());
create policy doc_insert_personnel on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and portail_rls.est_personnel());
create policy doc_update_personnel on storage.objects for update to authenticated
  using (bucket_id = 'documents' and portail_rls.est_personnel());
create policy doc_delete_personnel on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and portail_rls.est_personnel());

create policy mpj_select_personnel on storage.objects for select to authenticated
  using (bucket_id = 'messagerie-pj' and portail_rls.est_personnel());
create policy mpj_insert_personnel on storage.objects for insert to authenticated
  with check (bucket_id = 'messagerie-pj' and portail_rls.est_personnel());

create policy pm_write_personnel on storage.objects for insert to authenticated
  with check (bucket_id = 'portail-medias' and portail_rls.est_personnel());
create policy pm_update_personnel on storage.objects for update to authenticated
  using (bucket_id = 'portail-medias' and portail_rls.est_personnel());
create policy pm_delete_personnel on storage.objects for delete to authenticated
  using (bucket_id = 'portail-medias' and portail_rls.est_personnel());
