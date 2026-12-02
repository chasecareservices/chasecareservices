-- =============================================================================
-- Documents: preview, edit and replace, with previous versions kept.
--
-- Office staff can rename a document, change its category, edit Word and text
-- documents in the dashboard, or upload a corrected version. Every replaced file
-- is kept as a previous version (still in Google Drive), so nothing is lost.
-- Changes go through the functions below, which check the person's permission.
-- Safe to run more than once.
-- =============================================================================

alter table public.care_documents
  add column if not exists updated_at timestamptz,
  add column if not exists updated_by uuid references auth.users (id) on delete set null;
comment on column public.care_documents.updated_at is 'When the file was last edited or replaced (empty: never).';

create table if not exists public.care_document_versions (
  id             uuid primary key default gen_random_uuid(),
  document_id    uuid not null references public.care_documents (id) on delete cascade,
  drive_file_id  text not null,
  name           text not null check (char_length(name) between 1 and 200),
  mime_type      text not null check (char_length(mime_type) <= 150),
  size_bytes     bigint not null check (size_bytes >= 1),
  saved_by       uuid references auth.users (id) on delete set null,
  saved_at       timestamptz not null default now()
);
comment on table public.care_document_versions is 'Earlier copies of a document, kept when it is edited or replaced.';
create index if not exists care_document_versions_doc_idx on public.care_document_versions (document_id, saved_at desc);

alter table public.care_document_versions enable row level security;
drop policy if exists "care_document_versions: office reads" on public.care_document_versions;
create policy "care_document_versions: office reads" on public.care_document_versions
  for select to authenticated using (
    exists (
      select 1 from public.care_documents d
      where d.id = document_id
        and ((d.client_id is not null and public.has_permission('clients.view'))
          or (d.worker_id is not null and public.has_permission('workforce.view')))
    )
  );
revoke all on public.care_document_versions from anon, authenticated;
grant select on public.care_document_versions to authenticated;
grant all on public.care_document_versions to service_role;

-- May the signed-in person change this document?
create or replace function private.may_edit_document(doc public.care_documents)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (doc.client_id is not null and public.has_permission('clients.edit'))
      or (doc.worker_id is not null and public.has_permission('workforce.edit'));
$$;

-- Rename a document or change its category.
create or replace function public.update_document_details(doc uuid, new_name text, new_category text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.care_documents;
  clean text := left(btrim(coalesce(new_name, '')), 200);
begin
  select * into d from public.care_documents x where x.id = doc for update;
  if not found or not private.may_edit_document(d) then
    raise exception 'You don''t have permission to change this document' using errcode = '42501';
  end if;
  if clean = '' then raise exception 'Give the document a name' using errcode = '22023'; end if;
  update public.care_documents
  set name = clean, category = coalesce(nullif(new_category, ''), d.category),
      updated_at = now(), updated_by = (select auth.uid())
  where id = d.id;
end;
$$;

-- Swap in a new file (an edited or corrected version); the old one becomes a previous version.
create or replace function public.replace_document_file(doc uuid, new_file text, new_name text, new_mime text, new_size bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.care_documents;
begin
  select * into d from public.care_documents x where x.id = doc for update;
  if not found or not private.may_edit_document(d) then
    raise exception 'You don''t have permission to change this document' using errcode = '42501';
  end if;
  if coalesce(new_file, '') = '' or new_size < 1 or new_size > 26214400 then
    raise exception 'The new file is not valid' using errcode = '22023';
  end if;
  insert into public.care_document_versions (document_id, drive_file_id, name, mime_type, size_bytes, saved_by, saved_at)
  values (d.id, d.drive_file_id, d.name, d.mime_type, d.size_bytes, coalesce(d.updated_by, d.uploaded_by), coalesce(d.updated_at, d.created_at));
  update public.care_documents
  set drive_file_id = new_file,
      name = left(btrim(coalesce(nullif(new_name, ''), d.name)), 200),
      mime_type = left(coalesce(nullif(new_mime, ''), d.mime_type), 150),
      size_bytes = new_size,
      updated_at = now(), updated_by = (select auth.uid())
  where id = d.id;
end;
$$;

revoke all on function private.may_edit_document(public.care_documents) from public;
revoke all on function public.update_document_details(uuid, text, text), public.replace_document_file(uuid, text, text, text, bigint) from public;
grant execute on function public.update_document_details(uuid, text, text), public.replace_document_file(uuid, text, text, text, bigint) to authenticated;
