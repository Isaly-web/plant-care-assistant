-- AI usage ledger (Isaly App Foundation, "AI usage and quotas"), read and written by the app's own
-- server (src/server/ai/shared/ai-quota.ts) with the service role. Users read only their own totals,
-- through get_my_ai_usage(). Same design as Isaly Food (plant_care.ai_usage).
--
-- Apply it BEFORE deploying the code that calls reserve_ai_call(): that code fails closed, so until
-- this exists every AI feature answers "AI unavailable" (the rest of the app is unaffected). The
-- code deployed before this change does not use it. Apply by hand against the shared project (never
-- `supabase db push`). Drift check: supabase/checks/20270101190000_ai_usage_ledger.sql.
-- Rollback: docs/ai-usage-ledger-rollback.sql.
--
-- 1. plant_care.ai_usage: one row per AI call, with its outcome.
--      status        reserved (being sent) | succeeded (counts) | failed (never counts)
--      request_id    one id per call; a second reservation with the same id is refused
--      model         the model that actually answered
--      *_tokens      as the provider reported them
--      attempts      requests sent to the provider for this call
--      error_reason  a short category for a failed call, never provider text
--    No prompt, image or answer is stored.
-- 2. reserve_ai_call(): decides atomically (advisory locks) whether one more call fits in the
--    user's monthly allowance for the feature and in the app-wide monthly budget, and records it as
--    'reserved'. Reservations older than 5 minutes are marked failed (abandoned). Months are
--    calendar months in UTC. The app-wide budget counts every request sent, also for failed calls.
-- 3. get_my_ai_usage(): the signed-in user's own totals since a date.
-- 4. delete_account_app_data() also deletes the user's rows here ("Radera mina uppgifter").
begin;

create table if not exists plant_care.ai_usage (
  id bigint generated always as identity primary key,
  request_id uuid not null unique,
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (length(feature) between 1 and 64),
  plan text not null check (length(plan) between 1 and 32),
  status text not null default 'reserved' check (status in ('reserved', 'succeeded', 'failed')),
  model text check (length(model) <= 64),
  input_tokens integer check (input_tokens >= 0),
  output_tokens integer check (output_tokens >= 0),
  thinking_tokens integer check (thinking_tokens >= 0),
  total_tokens integer check (total_tokens >= 0),
  attempts smallint check (attempts >= 0),
  error_reason text check (length(error_reason) <= 64),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists ai_usage_user_feature_created_idx
  on plant_care.ai_usage (user_id, feature, created_at);
create index if not exists ai_usage_created_idx on plant_care.ai_usage (created_at);

-- Server-only: RLS on with no policies, and no privileges for the API roles.
alter table plant_care.ai_usage enable row level security;
revoke all on plant_care.ai_usage from public, anon, authenticated;
grant all on plant_care.ai_usage to service_role;

create or replace function plant_care.reserve_ai_call(
  p_request_id uuid,
  p_user_id uuid,
  p_feature text,
  p_plan text,
  p_limit integer,
  p_global_limit integer
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := pg_catalog.clock_timestamp();
  v_month timestamptz := pg_catalog.date_trunc('month', v_now, 'UTC');
  v_used integer;
  v_global integer;
begin
  if p_request_id is null or p_user_id is null then
    raise exception 'invalid request';
  end if;
  if p_feature is null or length(p_feature) = 0 or length(p_feature) > 64 then
    raise exception 'invalid feature';
  end if;

  -- Expire abandoned reservations (the function stopped before recording the outcome).
  update plant_care.ai_usage
     set status = 'failed', error_reason = 'abandoned', finished_at = v_now
   where status = 'reserved'
     and created_at < v_now - interval '5 minutes';

  -- The app-wide budget first (one lock for everyone), then the user's own allowance.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('plant_care.ai_call:global', 0)
  );
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(
      'plant_care.ai_call:' || p_user_id::text || ':' || p_feature, 0
    )
  );

  if exists (select 1 from plant_care.ai_usage where request_id = p_request_id) then
    return pg_catalog.jsonb_build_object('result', 'duplicate');
  end if;

  -- Every request sent to the provider this month, whatever came of it. A reservation that is
  -- still running or was abandoned has no attempts yet and counts as one request.
  select coalesce(sum(coalesce(attempts, 1)), 0) into v_global
    from plant_care.ai_usage
   where created_at >= v_month
     and error_reason is distinct from 'missing_api_key';
  if p_global_limit is null or v_global >= p_global_limit then
    return pg_catalog.jsonb_build_object('result', 'global_budget');
  end if;

  select count(*) into v_used
    from plant_care.ai_usage
   where user_id = p_user_id
     and feature = p_feature
     and created_at >= v_month
     and status in ('reserved', 'succeeded');
  if p_limit is null or v_used >= p_limit then
    return pg_catalog.jsonb_build_object('result', 'used_up', 'used', v_used, 'limit', p_limit);
  end if;

  insert into plant_care.ai_usage (request_id, user_id, feature, plan, status, created_at)
  values (p_request_id, p_user_id, p_feature, p_plan, 'reserved', v_now);

  return pg_catalog.jsonb_build_object('result', 'ok', 'used', v_used + 1, 'limit', p_limit);
end;
$$;

revoke all on function plant_care.reserve_ai_call(uuid, uuid, text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function plant_care.reserve_ai_call(uuid, uuid, text, text, integer, integer)
  to service_role;

create or replace function plant_care.get_my_ai_usage(p_since timestamptz)
returns table (
  feature text,
  model text,
  status text,
  calls bigint,
  input_tokens bigint,
  output_tokens bigint,
  thinking_tokens bigint,
  total_tokens bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select u.feature,
         u.model,
         u.status,
         count(*),
         coalesce(sum(u.input_tokens), 0),
         coalesce(sum(u.output_tokens), 0),
         coalesce(sum(u.thinking_tokens), 0),
         coalesce(sum(u.total_tokens), 0)
    from plant_care.ai_usage u
   where u.user_id = (select auth.uid())
     and u.created_at >= p_since
   group by u.feature, u.model, u.status;
$$;

revoke all on function plant_care.get_my_ai_usage(timestamptz) from public, anon;
grant execute on function plant_care.get_my_ai_usage(timestamptz) to authenticated;

create or replace function plant_care.delete_account_app_data()
returns void
language plpgsql
security definer
set search_path = plant_care, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  delete from plant_care.ai_usage where user_id = v_uid;
  delete from plant_care.ai_identification_log where user_id = v_uid;
  delete from plant_care.ai_diagnosis_log where user_id = v_uid;
  delete from plant_care.plant_identifications where user_id = v_uid;
  delete from plant_care.plant_diagnoses where user_id = v_uid;
  delete from plant_care.notifications where user_id = v_uid;
  delete from plant_care.weather_snapshots where user_id = v_uid;
  delete from plant_care.harvests where user_id = v_uid;
  delete from plant_care.care_tasks where user_id = v_uid;
  delete from plant_care.plants where user_id = v_uid;
end;
$$;

revoke all on function plant_care.delete_account_app_data() from public, anon;
grant execute on function plant_care.delete_account_app_data() to authenticated;

commit;
