-- ============================================================================
-- BEYOND VIGINTILLION — GLOBAL CROSS-ACCOUNT LEADERBOARD (BACKEND SPEC v1.0)
-- Additive Supabase Migration Specification (REVIEW ONLY — DO NOT RUN DIRECTLY
-- ON PRODUCTION WITHOUT OPERATOR APPROVAL & STAGING VERIFICATION)
--
-- Aligned to existing active Supabase project:
--   Project ref: knqzcuzjfdwyglfdxhxy (eu-west-1, PostgreSQL 17, Free plan)
--   Existing private schema: bv_private (RLS enabled, no direct client access)
--   Existing RPCs:
--     bv_register_device, bv_enqueue_command, bv_pull_sync_events, bv_ack_sync_events
--
-- NON-DESTRUCTIVE GUARANTEES:
--   - Does NOT create a parallel Supabase project, database, or auth system.
--   - Does NOT modify BMA_CAPEX_GENESIS, BMA_OPERATING_ISSUANCE, or monetary ledgers.
--   - Does NOT alter or drop existing bv_private sync tables or player saves.
--   - Does NOT grant INSERT/UPDATE/DELETE to anon or authenticated roles.
--   - Never accepts raw client-submitted scores as authoritative rankings.
--
-- EXECUTION ORDER:
--   1. Deploy schema additions (this file) in staging/preview first.
--   2. Deploy server-side command worker / Edge Function (service role ONLY).
--   3. Verify worker computes scores deterministically from replayed S(t)+A(t)+R(v).
--   4. Enable client flag VITE_GLOBAL_LEADERBOARD_RPC_ENABLED="true" only after
--      end-to-end verification passes.
-- ============================================================================

create schema if not exists bv_private;

-- ----------------------------------------------------------------------------
-- 1. Leaderboard Seasons & Versioned Ranking Rulesets (R(v))
-- ----------------------------------------------------------------------------
create table if not exists bv_private.leaderboard_seasons (
  season_id text primary key,
  algorithm_version text not null check (char_length(algorithm_version) between 1 and 80),
  title text not null check (char_length(title) between 1 and 120),
  status text not null check (status in ('draft', 'active', 'archived')),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  created_at timestamptz not null default now(),
  check (ended_at is null or ended_at > started_at)
);

-- Seed default season aligned to src/engine/rivalLeague.ts
insert into bv_private.leaderboard_seasons (season_id, algorithm_version, title, status)
values ('season-1', 'empire-power-v1', 'Global Founding Season', 'active')
on conflict (season_id) do nothing;

-- ----------------------------------------------------------------------------
-- 2. Opt-in Public Company Profile Projection (minimal non-PII fields only)
-- ----------------------------------------------------------------------------
create table if not exists bv_private.leaderboard_company_profiles (
  player_id uuid primary key references auth.users(id) on delete cascade,
  public_handle text not null check (char_length(public_handle) between 2 and 60),
  company_subtitle text not null default 'Founder & Chairperson' check (char_length(company_subtitle) between 1 and 100),
  has_registered_company boolean not null default false,
  opted_in boolean not null default false,
  moderation_status text not null default 'eligible' check (moderation_status in ('eligible', 'under_review', 'excluded')),
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 3. Processed Command Receipts (idempotency guard against replay/double-count)
-- ----------------------------------------------------------------------------
create table if not exists bv_private.leaderboard_command_receipts (
  command_id text not null,
  player_id uuid not null references auth.users(id) on delete cascade,
  payload_sha256 text not null check (char_length(payload_sha256) = 64),
  source_event_seq bigint not null check (source_event_seq >= 0),
  algorithm_version text not null check (char_length(algorithm_version) between 1 and 80),
  processed_at timestamptz not null default now(),
  primary key (player_id, command_id)
);

create index if not exists idx_lb_receipts_event_seq
  on bv_private.leaderboard_command_receipts (player_id, source_event_seq desc);

-- ----------------------------------------------------------------------------
-- 4. Server-Computed Score Snapshots (written ONLY by trusted backend worker)
--    Matches EmpireScoreComponents (0..1000 bounded) from rivalLeague.ts
-- ----------------------------------------------------------------------------
create table if not exists bv_private.leaderboard_score_snapshots (
  season_id text not null references bv_private.leaderboard_seasons(season_id),
  player_id uuid not null references auth.users(id) on delete cascade,
  algorithm_version text not null check (char_length(algorithm_version) between 1 and 80),
  source_event_seq bigint not null check (source_event_seq >= 0),
  snapshot_bucket bigint not null check (snapshot_bucket >= 0),
  overall_score numeric(7,3) not null check (overall_score >= 0 and overall_score <= 1000),
  financial_score numeric(7,3) not null check (financial_score >= 0 and financial_score <= 1000),
  profitability_score numeric(7,3) not null check (profitability_score >= 0 and profitability_score <= 1000),
  industrial_score numeric(7,3) not null check (industrial_score >= 0 and industrial_score <= 1000),
  scale_score numeric(7,3) not null check (scale_score >= 0 and scale_score <= 1000),
  population_score numeric(7,3) not null check (population_score >= 0 and population_score <= 1000),
  innovation_score numeric(7,3) not null check (innovation_score >= 0 and innovation_score <= 1000),
  prestige_score numeric(7,3) not null check (prestige_score >= 0 and prestige_score <= 1000),
  mastery_score numeric(7,3) not null check (mastery_score >= 0 and mastery_score <= 1000),
  -- Optional summary fields encoded as base-10 log strings to avoid int8 overflow for 10^63+ values
  net_equity_log10 numeric(10,4),
  computed_at timestamptz not null default now(),
  primary key (season_id, player_id, snapshot_bucket)
);

-- ----------------------------------------------------------------------------
-- 5. Current Read-Optimized Public Ranking Projection (low-egress reads)
--    Contains ZERO email, auth tokens, raw save blobs, or private ledger data.
-- ----------------------------------------------------------------------------
create table if not exists bv_private.leaderboard_global_rankings (
  season_id text not null references bv_private.leaderboard_seasons(season_id),
  category text not null check (
    category in (
      'overall', 'wealth', 'profitability', 'industrial',
      'scale', 'population', 'innovation', 'prestige', 'mastery'
    )
  ),
  player_id uuid not null references auth.users(id) on delete cascade,
  public_handle text not null check (char_length(public_handle) between 2 and 60),
  company_subtitle text not null check (char_length(company_subtitle) between 1 and 100),
  score numeric(7,3) not null check (score >= 0 and score <= 1000),
  rank integer not null check (rank >= 1),
  algorithm_version text not null check (char_length(algorithm_version) between 1 and 80),
  source_event_seq bigint not null check (source_event_seq >= 0),
  updated_at timestamptz not null default now(),
  primary key (season_id, category, player_id)
);

-- Deterministic ranking index: score DESC, source_event_seq ASC, player_id ASC
create index if not exists idx_lb_global_rankings_page
  on bv_private.leaderboard_global_rankings (season_id, category, score desc, source_event_seq asc, player_id asc);

-- ----------------------------------------------------------------------------
-- 6. Strict RLS & Zero Direct Client Access (fail-closed)
-- ----------------------------------------------------------------------------
alter table bv_private.leaderboard_seasons enable row level security;
alter table bv_private.leaderboard_company_profiles enable row level security;
alter table bv_private.leaderboard_command_receipts enable row level security;
alter table bv_private.leaderboard_score_snapshots enable row level security;
alter table bv_private.leaderboard_global_rankings enable row level security;

revoke all on table bv_private.leaderboard_seasons from public, anon, authenticated;
revoke all on table bv_private.leaderboard_company_profiles from public, anon, authenticated;
revoke all on table bv_private.leaderboard_command_receipts from public, anon, authenticated;
revoke all on table bv_private.leaderboard_score_snapshots from public, anon, authenticated;
revoke all on table bv_private.leaderboard_global_rankings from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. Read-Only Bounded SECURITY DEFINER RPC: public global standings page
--    - Hard cap p_limit <= 100 and p_offset >= 0 to protect egress budget.
--    - Never exposes player_id UUID; returns opaque short hash key for tie display.
--    - Always returns algorithm_version + updated_at for cache/ETag validation.
-- ----------------------------------------------------------------------------
create or replace function public.bv_get_global_leaderboard(
  p_category text default 'overall',
  p_season_id text default 'season-1',
  p_limit integer default 25,
  p_offset integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_limit integer := greatest(1, least(coalesce(p_limit, 25), 100));
  v_offset integer := greatest(0, least(coalesce(p_offset, 0), 10000));
  v_season record;
  v_total integer := 0;
  v_updated_at timestamptz;
  v_entries jsonb := '[]'::jsonb;
begin
  if p_category not in (
    'overall', 'wealth', 'profitability', 'industrial',
    'scale', 'population', 'innovation', 'prestige', 'mastery'
  ) then
    raise exception 'Invalid leaderboard category: %', p_category using errcode = '22023';
  end if;

  select season_id, algorithm_version, status
    into v_season
    from bv_private.leaderboard_seasons
   where season_id = coalesce(p_season_id, 'season-1');

  if not found then
    return jsonb_build_object(
      'seasonId', coalesce(p_season_id, 'season-1'),
      'category', p_category,
      'algorithmVersion', 'empire-power-v1',
      'totalEntries', 0,
      'updatedAt', null,
      'entries', '[]'::jsonb
    );
  end if;

  select count(*), max(updated_at)
    into v_total, v_updated_at
    from bv_private.leaderboard_global_rankings r
   where r.season_id = v_season.season_id
     and r.category = p_category;

  select coalesce(jsonb_agg(row_json order by row_rank asc, row_tie asc), '[]'::jsonb)
    into v_entries
    from (
      select
        r.rank as row_rank,
        encode(extensions.digest(r.player_id::text || ':' || v_season.season_id, 'sha256'), 'hex') as row_tie,
        jsonb_build_object(
          'entryKey', substring(encode(extensions.digest(r.player_id::text || ':' || v_season.season_id, 'sha256'), 'hex') from 1 for 20),
          'displayName', r.public_handle,
          'subtitle', r.company_subtitle,
          'rank', r.rank,
          'score', r.score,
          'algorithmVersion', r.algorithm_version,
          'updatedAt', r.updated_at
        ) as row_json
      from bv_private.leaderboard_global_rankings r
      where r.season_id = v_season.season_id
        and r.category = p_category
      order by r.score desc, r.source_event_seq asc, r.player_id asc
      limit v_limit
      offset v_offset
    ) paged;

  return jsonb_build_object(
    'seasonId', v_season.season_id,
    'category', p_category,
    'algorithmVersion', v_season.algorithm_version,
    'totalEntries', v_total,
    'updatedAt', v_updated_at,
    'entries', v_entries
  );
end;
$$;

revoke all on function public.bv_get_global_leaderboard(text, text, integer, integer) from public;
grant execute on function public.bv_get_global_leaderboard(text, text, integer, integer) to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Read-Only Authenticated RPC: caller's own verified ranking across 9 categories
-- ----------------------------------------------------------------------------
create or replace function public.bv_get_global_leaderboard_self(
  p_season_id text default 'season-1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
stable
as $$
declare
  v_uid uuid := auth.uid();
  v_rows jsonb := '{}'::jsonb;
begin
  if v_uid is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select coalesce(jsonb_object_agg(r.category, jsonb_build_object(
    'rank', r.rank,
    'score', r.score,
    'algorithmVersion', r.algorithm_version,
    'sourceEventSeq', r.source_event_seq::text,
    'updatedAt', r.updated_at
  )), '{}'::jsonb)
    into v_rows
    from bv_private.leaderboard_global_rankings r
   where r.season_id = coalesce(p_season_id, 'season-1')
     and r.player_id = v_uid;

  return jsonb_build_object(
    'seasonId', coalesce(p_season_id, 'season-1'),
    'rankings', v_rows
  );
end;
$$;

revoke all on function public.bv_get_global_leaderboard_self(text) from public, anon;
grant execute on function public.bv_get_global_leaderboard_self(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 9. Verification Queries (run after applying in staging)
-- ----------------------------------------------------------------------------
-- select * from bv_private.leaderboard_seasons;
-- select proname, prosecdef, proconfig from pg_proc
--  where proname in ('bv_get_global_leaderboard', 'bv_get_global_leaderboard_self');
-- select tablename, rowsecurity from pg_tables
--  where schemaname = 'bv_private' and tablename like 'leaderboard_%';

-- ----------------------------------------------------------------------------
-- 10. Non-Destructive Rollback Notes
-- ----------------------------------------------------------------------------
-- To disable reads immediately without deleting any data:
--   revoke execute on function public.bv_get_global_leaderboard(text, text, integer, integer) from authenticated;
--   revoke execute on function public.bv_get_global_leaderboard_self(text) from authenticated;
--   (Keep VITE_GLOBAL_LEADERBOARD_RPC_ENABLED="false" on the client.)
