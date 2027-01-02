-- Beyond Vigintillion: authenticated private player profile persistence.
-- Structured metadata only; custom avatar bytes live in private Supabase Storage.

create table if not exists bv_private.player_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  server_revision bigint not null default 0,
  profile_version integer not null default 0,
  profile_snapshot jsonb,
  last_revision_id uuid,
  last_snapshot_sha256 text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint player_profiles_server_revision_nonnegative check (server_revision >= 0),
  constraint player_profiles_version_nonnegative check (profile_version >= 0),
  constraint player_profiles_snapshot_object check (
    profile_snapshot is null or jsonb_typeof(profile_snapshot) = 'object'
  ),
  constraint player_profiles_revision_state check (
    (server_revision = 0 and profile_version = 0 and profile_snapshot is null
      and last_revision_id is null and last_snapshot_sha256 is null)
    or
    (server_revision > 0 and profile_version >= 1 and profile_snapshot is not null
      and last_revision_id is not null
      and last_snapshot_sha256 ~ '^[0-9a-f]{64}$')
  )
);

alter table bv_private.player_profiles enable row level security;
revoke all on table bv_private.player_profiles from public, anon, authenticated;

comment on table bv_private.player_profiles is
  'Private owner-only player profile snapshot. Access only through authenticated profile RPCs.';
comment on column bv_private.player_profiles.server_revision is
  'Monotonic backend revision for optimistic concurrency; separate from client profileVersion.';
comment on column bv_private.player_profiles.profile_snapshot is
  'Validated structured profile metadata only. Avatar binary data is stored separately in private Storage.';

create or replace function public.bv_get_player_profile()
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $function$
declare
  v_user_id uuid := auth.uid();
  v_revision bigint;
  v_snapshot jsonb;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;

  select p.server_revision, p.profile_snapshot
    into v_revision, v_snapshot
  from bv_private.player_profiles p
  where p.user_id = v_user_id;

  if not found or v_revision = 0 then
    return jsonb_build_object(
      'status', 'empty',
      'remoteRevision', 0,
      'remoteRevisionText', '0',
      'profileSnapshot', null
    );
  end if;

  return jsonb_build_object(
    'status', 'found',
    'remoteRevision', v_revision,
    'remoteRevisionText', v_revision::text,
    'profileSnapshot', v_snapshot
  );
end;
$function$;

create or replace function public.bv_upsert_player_profile(
  p_revision_id uuid,
  p_expected_revision bigint,
  p_snapshot jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user_id uuid := auth.uid();
  v_server_revision bigint;
  v_stored_profile_version integer;
  v_existing_snapshot jsonb;
  v_last_revision_id uuid;
  v_last_snapshot_sha256 text;
  v_snapshot_sha256 text;
  v_avatar_kind text;
  v_avatar_media_id text;
  v_incoming_profile_version integer;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_revision_id is null then
    raise exception 'profile_revision_id_required' using errcode = '22023';
  end if;
  if p_expected_revision is null or p_expected_revision < 0 then
    raise exception 'invalid_expected_profile_revision' using errcode = '22023';
  end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) is distinct from 'object' then
    raise exception 'invalid_profile_snapshot' using errcode = '22023';
  end if;
  if pg_catalog.octet_length(p_snapshot::text) > 16384 then
    raise exception 'profile_snapshot_too_large' using errcode = '22001';
  end if;

  if not (p_snapshot ?& array[
    'displayName', 'customHeadline', 'motto', 'location', 'biography',
    'expertiseTags', 'emblem', 'profileVisibility', 'leaderboardOptIn',
    'companyPublicName', 'avatarKind', 'avatarMediaId', 'avatarCrop',
    'profileVersion'
  ]::text[]) then
    raise exception 'profile_snapshot_missing_required_fields' using errcode = '22023';
  end if;

  if exists (
    select 1
    from jsonb_object_keys(p_snapshot) as supplied(key)
    where supplied.key <> all (array[
      'displayName', 'customHeadline', 'motto', 'location', 'biography',
      'expertiseTags', 'emblem', 'profileVisibility', 'leaderboardOptIn',
      'companyPublicName', 'avatarKind', 'avatarMediaId', 'avatarCrop',
      'profileVersion'
    ]::text[])
  ) then
    raise exception 'profile_snapshot_contains_unknown_fields' using errcode = '22023';
  end if;

  if jsonb_typeof(p_snapshot->'displayName') is distinct from 'string'
     or pg_catalog.char_length(pg_catalog.btrim(p_snapshot->>'displayName')) not between 2 and 48 then
    raise exception 'invalid_profile_display_name' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'customHeadline') is distinct from 'string'
     or pg_catalog.char_length(p_snapshot->>'customHeadline') > 100 then
    raise exception 'invalid_profile_custom_headline' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'motto') is distinct from 'string'
     or pg_catalog.char_length(p_snapshot->>'motto') > 120 then
    raise exception 'invalid_profile_motto' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'location') is distinct from 'string'
     or pg_catalog.char_length(p_snapshot->>'location') > 80 then
    raise exception 'invalid_profile_location' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'biography') is distinct from 'string'
     or pg_catalog.char_length(p_snapshot->>'biography') > 1200 then
    raise exception 'invalid_profile_biography' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'companyPublicName') is distinct from 'string'
     or pg_catalog.char_length(p_snapshot->>'companyPublicName') > 48 then
    raise exception 'invalid_profile_company_public_name' using errcode = '22023';
  end if;

  if jsonb_typeof(p_snapshot->'expertiseTags') is distinct from 'array' then
    raise exception 'invalid_profile_expertise_tags' using errcode = '22023';
  end if;
  if jsonb_array_length(p_snapshot->'expertiseTags') > 6 then
    raise exception 'too_many_profile_expertise_tags' using errcode = '22023';
  end if;
  if exists (
    select 1
    from jsonb_array_elements(p_snapshot->'expertiseTags') as tag(value)
    where jsonb_typeof(tag.value) is distinct from 'string'
       or pg_catalog.char_length(pg_catalog.btrim(tag.value #>> '{}')) not between 1 and 28
  ) then
    raise exception 'invalid_profile_expertise_tag' using errcode = '22023';
  end if;
  if exists (
    select 1
    from (
      select pg_catalog.lower(pg_catalog.btrim(tag.value #>> '{}')) as normalized_tag
      from jsonb_array_elements(p_snapshot->'expertiseTags') as tag(value)
    ) tags
    group by normalized_tag
    having pg_catalog.count(*) > 1
  ) then
    raise exception 'duplicate_profile_expertise_tag' using errcode = '22023';
  end if;

  if jsonb_typeof(p_snapshot->'emblem') is distinct from 'string'
     or p_snapshot->>'emblem' not in (
       'crown', 'landmark', 'shield', 'globe', 'star', 'briefcase', 'signature_crest'
     ) then
    raise exception 'invalid_profile_emblem' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'profileVisibility') is distinct from 'string'
     or p_snapshot->>'profileVisibility' not in ('private', 'public') then
    raise exception 'invalid_profile_visibility' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'leaderboardOptIn') is distinct from 'boolean' then
    raise exception 'invalid_profile_leaderboard_opt_in' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'profileVersion') is distinct from 'number'
     or (p_snapshot->>'profileVersion') !~ '^[1-9][0-9]{0,8}$' then
    raise exception 'invalid_profile_version' using errcode = '22023';
  end if;

  if jsonb_typeof(p_snapshot->'avatarCrop') is distinct from 'object'
     or not ((p_snapshot->'avatarCrop') ?& array['x','y','zoom']::text[])
     or exists (
       select 1
       from jsonb_object_keys(p_snapshot->'avatarCrop') as supplied(key)
       where supplied.key <> all (array['x','y','zoom']::text[])
     )
     or jsonb_typeof(p_snapshot->'avatarCrop'->'x') is distinct from 'number'
     or jsonb_typeof(p_snapshot->'avatarCrop'->'y') is distinct from 'number'
     or jsonb_typeof(p_snapshot->'avatarCrop'->'zoom') is distinct from 'number' then
    raise exception 'invalid_profile_avatar_crop' using errcode = '22023';
  end if;
  if (p_snapshot->'avatarCrop'->>'x')::numeric not between -100 and 100
     or (p_snapshot->'avatarCrop'->>'y')::numeric not between -100 and 100
     or (p_snapshot->'avatarCrop'->>'zoom')::numeric not between 1 and 3 then
    raise exception 'profile_avatar_crop_out_of_range' using errcode = '22023';
  end if;

  v_avatar_kind := p_snapshot->>'avatarKind';
  v_avatar_media_id := p_snapshot->>'avatarMediaId';
  if v_avatar_kind not in ('default', 'custom') then
    raise exception 'invalid_profile_avatar_kind' using errcode = '22023';
  end if;
  if jsonb_typeof(p_snapshot->'avatarMediaId') not in ('null', 'string') then
    raise exception 'invalid_profile_avatar_media_id' using errcode = '22023';
  end if;
  if v_avatar_kind = 'default' and v_avatar_media_id is not null then
    raise exception 'default_profile_avatar_must_not_reference_media' using errcode = '22023';
  end if;
  if v_avatar_kind = 'custom' then
    if v_avatar_media_id is null or v_avatar_media_id !~ '^[A-Za-z0-9_-]{4,128}$' then
      raise exception 'custom_profile_avatar_requires_valid_media_id' using errcode = '22023';
    end if;
    if not exists (
      select 1
      from storage.objects o
      where o.bucket_id = 'bv-private-profile-avatars'
        and o.name in (
          v_user_id::text || '/' || v_avatar_media_id || '.png',
          v_user_id::text || '/' || v_avatar_media_id || '.jpg',
          v_user_id::text || '/' || v_avatar_media_id || '.webp'
        )
    ) then
      raise exception 'profile_avatar_not_uploaded' using errcode = '23503';
    end if;
  end if;

  v_incoming_profile_version := (p_snapshot->>'profileVersion')::integer;
  v_snapshot_sha256 := pg_catalog.encode(
    extensions.digest(pg_catalog.convert_to(p_snapshot::text, 'UTF8'), 'sha256'),
    'hex'
  );

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(v_user_id::text, 0)
  );

  insert into bv_private.player_profiles (user_id)
  values (v_user_id)
  on conflict (user_id) do nothing;

  select p.server_revision, p.profile_version, p.profile_snapshot,
         p.last_revision_id, p.last_snapshot_sha256
    into v_server_revision, v_stored_profile_version, v_existing_snapshot,
         v_last_revision_id, v_last_snapshot_sha256
  from bv_private.player_profiles p
  where p.user_id = v_user_id
  for update;

  if v_last_revision_id = p_revision_id then
    if v_last_snapshot_sha256 is distinct from v_snapshot_sha256 then
      raise exception 'profile_revision_id_reused_with_different_payload' using errcode = '22023';
    end if;
    return jsonb_build_object(
      'status', 'synced',
      'duplicate', true,
      'remoteRevision', v_server_revision,
      'remoteRevisionText', v_server_revision::text,
      'profileSnapshot', v_existing_snapshot
    );
  end if;

  if v_server_revision <> p_expected_revision then
    return jsonb_build_object(
      'status', 'conflict',
      'remoteRevision', v_server_revision,
      'remoteRevisionText', v_server_revision::text,
      'remoteSnapshot', v_existing_snapshot
    );
  end if;

  if v_incoming_profile_version <= v_stored_profile_version then
    raise exception 'profile_version_must_increase' using errcode = '22023';
  end if;

  update bv_private.player_profiles p
  set server_revision = p.server_revision + 1,
      profile_version = v_incoming_profile_version,
      profile_snapshot = p_snapshot,
      last_revision_id = p_revision_id,
      last_snapshot_sha256 = v_snapshot_sha256,
      updated_at = now()
  where p.user_id = v_user_id
  returning p.server_revision into v_server_revision;

  return jsonb_build_object(
    'status', 'synced',
    'duplicate', false,
    'remoteRevision', v_server_revision,
    'remoteRevisionText', v_server_revision::text,
    'profileSnapshot', p_snapshot
  );
end;
$function$;

revoke all on function public.bv_get_player_profile() from public, anon, authenticated;
revoke all on function public.bv_upsert_player_profile(uuid, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.bv_get_player_profile() to authenticated;
grant execute on function public.bv_upsert_player_profile(uuid, bigint, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'bv-private-profile-avatars',
  'bv-private-profile-avatars',
  false,
  2097152,
  array['image/png', 'image/jpeg', 'image/webp']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = 2097152,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "BV profile avatars: owner can read" on storage.objects;
create policy "BV profile avatars: owner can read"
on storage.objects for select to authenticated
using (
  bucket_id = 'bv-private-profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "BV profile avatars: owner can upload" on storage.objects;
create policy "BV profile avatars: owner can upload"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'bv-private-profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "BV profile avatars: owner can update" on storage.objects;
create policy "BV profile avatars: owner can update"
on storage.objects for update to authenticated
using (
  bucket_id = 'bv-private-profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'bv-private-profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "BV profile avatars: owner can delete" on storage.objects;
create policy "BV profile avatars: owner can delete"
on storage.objects for delete to authenticated
using (
  bucket_id = 'bv-private-profile-avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
