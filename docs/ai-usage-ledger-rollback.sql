-- ROLLBACK for supabase/migrations/20270101190000_ai_usage_ledger.sql. Run as role postgres.
-- Deploy the code from before the change FIRST: the newer code fails closed without
-- reserve_ai_call() and would refuse every AI request. Deletes the usage history.
begin;

-- The version from 20261105120000_delete_account_app_data.sql, without ai_usage.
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

drop function if exists plant_care.get_my_ai_usage(timestamptz);
drop function if exists plant_care.reserve_ai_call(uuid, uuid, text, text, integer, integer);
drop table if exists plant_care.ai_usage;
commit;
