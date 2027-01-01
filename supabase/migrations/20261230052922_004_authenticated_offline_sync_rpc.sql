
create or replace function public.bv_register_device(
  p_device_id uuid,
  p_device_name text default null,
  p_platform text default 'unknown',
  p_client_version text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_device bv_private.device_registry%rowtype;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_device_id is null then
    raise exception 'device_id_required' using errcode = '22023';
  end if;

  insert into bv_private.device_registry (
    user_id, device_id, device_name, platform, client_version
  )
  values (
    v_user_id, p_device_id, p_device_name, coalesce(p_platform, 'unknown'), p_client_version
  )
  on conflict (user_id, device_id) do update
    set device_name = excluded.device_name,
        platform = excluded.platform,
        client_version = excluded.client_version,
        last_seen_at = now()
    where bv_private.device_registry.revoked_at is null
  returning * into v_device;

  if v_device.user_id is null then
    raise exception 'device_revoked_or_unavailable' using errcode = '42501';
  end if;

  insert into bv_private.sync_cursors (user_id, device_id)
  values (v_user_id, p_device_id)
  on conflict (user_id, device_id) do nothing;

  return jsonb_build_object(
    'deviceId', v_device.device_id,
    'platform', v_device.platform,
    'createdAt', v_device.created_at,
    'lastSeenAt', v_device.last_seen_at
  );
end;
$$;

create or replace function public.bv_enqueue_command(
  p_device_id uuid,
  p_command_id uuid,
  p_command_type text,
  p_schema_version smallint,
  p_payload jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing bv_private.sync_commands%rowtype;
  v_id bigint;
  v_hash text;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_device_id is null or p_command_id is null or p_payload is null then
    raise exception 'command_fields_required' using errcode = '22023';
  end if;
  if p_command_type !~ '^[a-z][a-z0-9_.-]{0,79}$' then
    raise exception 'invalid_command_type' using errcode = '22023';
  end if;
  if p_schema_version is null or p_schema_version <= 0 then
    raise exception 'invalid_schema_version' using errcode = '22023';
  end if;
  if octet_length(p_payload::text) > 65536 then
    raise exception 'command_payload_too_large' using errcode = '22001';
  end if;

  if not exists (
    select 1 from bv_private.device_registry d
    where d.user_id = v_user_id
      and d.device_id = p_device_id
      and d.revoked_at is null
  ) then
    raise exception 'device_not_registered' using errcode = '42501';
  end if;

  v_hash := encode(
    extensions.digest(convert_to(p_payload::text, 'UTF8'), 'sha256'),
    'hex'
  );

  insert into bv_private.sync_commands (
    user_id, device_id, command_id, command_type,
    schema_version, payload, payload_sha256
  )
  values (
    v_user_id, p_device_id, p_command_id, p_command_type,
    p_schema_version, p_payload, v_hash
  )
  on conflict (user_id, command_id) do nothing
  returning id into v_id;

  if v_id is null then
    select * into v_existing
    from bv_private.sync_commands c
    where c.user_id = v_user_id
      and c.command_id = p_command_id;

    if v_existing.command_type <> p_command_type
       or v_existing.schema_version <> p_schema_version
       or v_existing.payload_sha256 <> v_hash then
      raise exception 'idempotency_key_reused_with_different_payload'
        using errcode = '22023';
    end if;

    return jsonb_build_object(
      'commandId', v_existing.command_id,
      'status', v_existing.status,
      'duplicate', true
    );
  end if;

  return jsonb_build_object(
    'commandId', p_command_id,
    'status', 'received',
    'duplicate', false
  );
end;
$$;

create or replace function public.bv_pull_sync_events(
  p_device_id uuid,
  p_after_event_seq bigint default 0,
  p_limit integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_events jsonb;
  v_has_more boolean;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if not exists (
    select 1 from bv_private.device_registry d
    where d.user_id = v_user_id
      and d.device_id = p_device_id
      and d.revoked_at is null
  ) then
    raise exception 'device_not_registered' using errcode = '42501';
  end if;
  if p_after_event_seq is null or p_after_event_seq < 0 then
    raise exception 'invalid_event_cursor' using errcode = '22023';
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'eventSeq', q.event_seq::text,
        'eventType', q.event_type,
        'eventVersion', q.event_version,
        'scope', q.event_scope,
        'worldId', q.world_id,
        'payload', q.payload,
        'createdAt', q.created_at
      ) order by q.event_seq
    ),
    '[]'::jsonb
  )
  into v_events
  from (
    select e.*
    from bv_private.sync_events e
    where e.user_id = v_user_id
      and e.event_seq > p_after_event_seq
    order by e.event_seq
    limit v_limit
  ) q;

  select exists (
    select 1 from bv_private.sync_events e
    where e.user_id = v_user_id
      and e.event_seq > p_after_event_seq
    offset v_limit
    limit 1
  ) into v_has_more;

  return jsonb_build_object(
    'events', v_events,
    'hasMore', v_has_more
  );
end;
$$;

create or replace function public.bv_ack_sync_events(
  p_device_id uuid,
  p_event_seq bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_max_seq bigint;
  v_cursor bigint;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_event_seq is null or p_event_seq < 0 then
    raise exception 'invalid_event_cursor' using errcode = '22023';
  end if;
  if not exists (
    select 1 from bv_private.device_registry d
    where d.user_id = v_user_id
      and d.device_id = p_device_id
      and d.revoked_at is null
  ) then
    raise exception 'device_not_registered' using errcode = '42501';
  end if;

  select coalesce(max(e.event_seq), 0) into v_max_seq
  from bv_private.sync_events e
  where e.user_id = v_user_id;

  if p_event_seq > v_max_seq then
    raise exception 'ack_cursor_ahead_of_server' using errcode = '22023';
  end if;

  insert into bv_private.sync_cursors (
    user_id, device_id, last_acked_event_seq
  )
  values (v_user_id, p_device_id, p_event_seq)
  on conflict (user_id, device_id) do update
    set last_acked_event_seq = greatest(
          bv_private.sync_cursors.last_acked_event_seq,
          excluded.last_acked_event_seq
        ),
        updated_at = now()
  returning last_acked_event_seq into v_cursor;

  return jsonb_build_object(
    'deviceId', p_device_id,
    'lastAckedEventSeq', v_cursor::text
  );
end;
$$;

revoke all on function public.bv_register_device(uuid, text, text, text) from public, anon;
revoke all on function public.bv_enqueue_command(uuid, uuid, text, smallint, jsonb) from public, anon;
revoke all on function public.bv_pull_sync_events(uuid, bigint, integer) from public, anon;
revoke all on function public.bv_ack_sync_events(uuid, bigint) from public, anon;

grant execute on function public.bv_register_device(uuid, text, text, text) to authenticated;
grant execute on function public.bv_enqueue_command(uuid, uuid, text, smallint, jsonb) to authenticated;
grant execute on function public.bv_pull_sync_events(uuid, bigint, integer) to authenticated;
grant execute on function public.bv_ack_sync_events(uuid, bigint) to authenticated;
