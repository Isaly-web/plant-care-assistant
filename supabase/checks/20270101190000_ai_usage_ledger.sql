select exists (
  select 1
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'plant_care' and c.relname = 'ai_usage' and c.relrowsecurity
) and exists (
  select 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'plant_care' and p.proname = 'reserve_ai_call'
) and exists (
  select 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'plant_care' and p.proname = 'get_my_ai_usage'
) and exists (
  select 1
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'plant_care' and p.proname = 'delete_account_app_data'
    and p.prosrc like '%plant_care.ai_usage%'
);
