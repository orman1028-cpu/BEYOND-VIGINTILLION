
drop function public.bv_pull_sync_events(uuid, bigint, integer);
drop function public.bv_ack_sync_events(uuid, bigint);

create function public.bv_pull_sync_events(
  p_device_id uuid,
  p_after_event_seq text default '0',
  p_limit integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_after bigint;
  v_limit integer := greatest(1, least(coalesce(p_limit, 100), 200));
  v_events jsonb;
  v_has_more boolean;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_device_id is null or not exists (
    select 1 from bv_private.device_registry d
    where d.user_id = v_user_id
      and d.device_id = p_device_id
      and d.revoked_at is null
  ) then
    raise exception 'device_not_registered' using errcode = '42501';
  end if;
  if p_after_event_seq is null or p_after_event_seq !~ '^(0|[1-9][0-9]{0,18})$' then
    raise exception 'invalid_event_cursor' using errcode = '22023';
  end if;

  v_after := p_after_event_seq::bigint;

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
      and e.event_seq > v_after
    order by e.event_seq
    limit v_limit
  ) q;

  select exists (
    select 1 from bv_private.sync_events e
    where e.user_id = v_user_id
      and e.event_seq > v_after
    offset v_limit
    limit 1
  ) into v_has_more;

  return jsonb_build_object('events', v_events, 'hasMore', v_has_more);
end;
$$;

create function public.bv_ack_sync_events(
  p_device_id uuid,
  p_event_seq text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_event_seq bigint;
  v_max_seq bigint;
  v_cursor bigint;
begin
  if v_user_id is null then
    raise exception 'authentication_required' using errcode = '28000';
  end if;
  if p_event_seq is null or p_event_seq !~ '^(0|[1-9][0-9]{0,18})$' then
    raise exception 'invalid_event_cursor' using errcode = '22023';
  end if;
  v_event_seq := p_event_seq::bigint;

  if p_device_id is null or not exists (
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

  if v_event_seq > v_max_seq then
    raise exception 'ack_cursor_ahead_of_server' using errcode = '22023';
  end if;

  insert into bv_private.sync_cursors (
    user_id, device_id, last_acked_event_seq
  )
  values (v_user_id, p_device_id, v_event_seq)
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

revoke all on function public.bv_pull_sync_events(uuid, text, integer) from public, anon;
revoke all on function public.bv_ack_sync_events(uuid, text) from public, anon;
grant execute on function public.bv_pull_sync_events(uuid, text, integer) to authenticated;
grant execute on function public.bv_ack_sync_events(uuid, text) to authenticated;
