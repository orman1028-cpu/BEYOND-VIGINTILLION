
insert into storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values (
  'bv-private-snapshots',
  'bv-private-snapshots',
  false,
  67108864,
  array['application/octet-stream', 'application/gzip', 'application/zip']
)
on conflict (id) do nothing;

create policy "BV users can read own snapshots"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'bv-private-snapshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "BV users can upload own snapshots"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'bv-private-snapshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "BV users can update own snapshots"
on storage.objects
for update
to authenticated
using (
  bucket_id = 'bv-private-snapshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'bv-private-snapshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "BV users can delete own snapshots"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'bv-private-snapshots'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
