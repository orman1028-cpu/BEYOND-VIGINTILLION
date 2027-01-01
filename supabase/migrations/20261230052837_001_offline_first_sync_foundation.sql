
begin;

create schema if not exists bv_private;
comment on schema bv_private is
  'Private Beyond Vigintillion backend schema. Not exposed through Supabase Data API.';

revoke all on schema bv_private from public, anon, authenticated;
grant usage on schema bv_private to service_role;

alter default privileges for role postgres in schema bv_private
  revoke all on tables from public, anon, authenticated;
alter default privileges for role postgres in schema bv_private
  revoke all on sequences from public, anon, authenticated;
alter default privileges for role postgres in schema bv_private
  revoke execute on functions from public, anon, authenticated;

alter default privileges for role postgres in schema bv_private
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema bv_private
  grant usage, select, update on sequences to service_role;

create table bv_private.device_registry (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  device_name text,
  platform text not null default 'unknown'
    check (platform in ('web', 'android', 'ios', 'desktop', 'unknown')),
  client_version text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  primary key (user_id, device_id),
  constraint device_name_length check (device_name is null or char_length(device_name) <= 80),
  constraint client_version_length check (client_version is null or char_length(client_version) <= 40)
);
comment on table bv_private.device_registry is
  'Registered player devices used for offline-first synchronization.';

create index device_registry_active_user_idx
  on bv_private.device_registry (user_id, last_seen_at desc)
  where revoked_at is null;

create table bv_private.sync_commands (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  device_id uuid not null,
  command_id uuid not null,
  command_type text not null,
  schema_version smallint not null default 1 check (schema_version > 0),
  payload jsonb not null,
  payload_sha256 text not null
    check (payload_sha256 ~ '^[0-9a-f]{64}$'),
  status text not null default 'received'
    check (status in ('received', 'accepted', 'rejected')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  result jsonb,
  rejection_code text,
  constraint sync_commands_device_fk
    foreign key (user_id, device_id)
    references bv_private.device_registry (user_id, device_id)
    on delete restrict,
  constraint sync_commands_idempotency unique (user_id, command_id),
  constraint sync_commands_type_format
    check (command_type ~ '^[a-z][a-z0-9_.-]{0,79}$'),
  constraint sync_commands_payload_size
    check (octet_length(payload::text) <= 65536),
  constraint sync_commands_result_size
    check (result is null or octet_length(result::text) <= 16384),
  constraint sync_commands_process_state
    check (
      (status = 'received' and processed_at is null)
      or (status in ('accepted', 'rejected') and processed_at is not null)
    ),
  constraint sync_commands_rejection_code_length
    check (rejection_code is null or char_length(rejection_code) <= 120)
);
comment on table bv_private.sync_commands is
  'Offline outbox commands received from clients. Unique user/command ID enforces idempotency.';
comment on column bv_private.sync_commands.payload_sha256 is
  'SHA-256 of canonical command payload; server must recompute before processing.';

create index sync_commands_pending_idx
  on bv_private.sync_commands (received_at, id)
  where status = 'received';

create index sync_commands_user_history_idx
  on bv_private.sync_commands (user_id, received_at desc);

create table bv_private.sync_events (
  event_seq bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid,
  command_id uuid,
  event_scope text not null default 'player'
    check (event_scope in ('player', 'world', 'public')),
  world_id uuid,
  event_type text not null,
  event_version smallint not null default 1 check (event_version > 0),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  constraint sync_events_type_length check (char_length(event_type) between 1 and 100),
  constraint sync_events_payload_size check (octet_length(payload::text) <= 65536),
  constraint sync_events_world_scope check (event_scope <> 'world' or world_id is not null)
);
comment on table bv_private.sync_events is
  'Compact append-only domain events for delta synchronization. Avoid storing full world snapshots here.';

create index sync_events_user_cursor_idx
  on bv_private.sync_events (user_id, event_seq);

create index sync_events_world_cursor_idx
  on bv_private.sync_events (world_id, event_seq)
  where world_id is not null;

create index sync_events_command_idx
  on bv_private.sync_events (user_id, command_id)
  where command_id is not null;

create table bv_private.sync_cursors (
  user_id uuid not null,
  device_id uuid not null,
  last_acked_event_seq bigint not null default 0 check (last_acked_event_seq >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, device_id),
  constraint sync_cursors_device_fk
    foreign key (user_id, device_id)
    references bv_private.device_registry (user_id, device_id)
    on delete cascade
);
comment on table bv_private.sync_cursors is
  'Per-device acknowledged event cursor. Enables delta sync instead of full-state downloads.';

create table bv_private.save_snapshot_manifests (
  snapshot_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid not null,
  world_id uuid,
  snapshot_kind text not null default 'checkpoint'
    check (snapshot_kind in ('checkpoint', 'manual', 'recovery')),
  schema_version integer not null check (schema_version > 0),
  engine_version text not null,
  ruleset_version text not null,
  last_event_seq bigint not null default 0 check (last_event_seq >= 0),
  storage_bucket text not null default 'bv-private-snapshots',
  object_path text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  compressed_size_bytes bigint not null
    check (compressed_size_bytes > 0 and compressed_size_bytes <= 67108864),
  created_at timestamptz not null default now(),
  constraint save_snapshot_device_fk
    foreign key (user_id, device_id)
    references bv_private.device_registry (user_id, device_id)
    on delete restrict,
  constraint save_snapshot_user_path
    check (object_path like user_id::text || '/%'),
  constraint save_snapshot_object_unique unique (storage_bucket, object_path),
  constraint save_snapshot_engine_version_length
    check (char_length(engine_version) between 1 and 80),
  constraint save_snapshot_ruleset_version_length
    check (char_length(ruleset_version) between 1 and 80)
);
comment on table bv_private.save_snapshot_manifests is
  'Small metadata records for compressed snapshots stored in a private Supabase Storage bucket. Snapshot bytes are not stored in database rows.';

alter table bv_private.device_registry enable row level security;
alter table bv_private.sync_commands enable row level security;
alter table bv_private.sync_events enable row level security;
alter table bv_private.sync_cursors enable row level security;
alter table bv_private.save_snapshot_manifests enable row level security;

revoke all on all tables in schema bv_private from public, anon, authenticated;
revoke all on all sequences in schema bv_private from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema bv_private to service_role;
grant usage, select, update on all sequences in schema bv_private to service_role;

commit;
