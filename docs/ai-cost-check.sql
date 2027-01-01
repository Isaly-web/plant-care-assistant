-- Read-only: are the AI limits right (AI_MONTHLY_LIMITS in src/lib/ai-plan.ts)? Run it a month after
-- launch and then now and then. One row per calendar month (UTC), plan and feature: how many people
-- used it, how much, and what it cost. No user ids and no content.
--
-- The prices are the list prices for gemini-3.5-flash in @isaly/app-foundation/ai (dollars per
-- million tokens, not confirmed there) and an assumed rate of 10.50 kr. Check them against Google's
-- price list and the invoice first, and change them if another model is used. Thinking tokens are
-- billed as output. Failed calls cost money too but use none of the person's limit.
with prices as (
  select 1.50 as usd_in, 9.00 as usd_out, 10.50 as sek_per_usd
), calls as (
  select date_trunc('month', u.created_at at time zone 'UTC')::date as month,
    u.plan, u.feature, u.user_id, u.status,
    (coalesce(u.input_tokens, 0) * p.usd_in + (coalesce(u.output_tokens, 0) + coalesce(u.thinking_tokens, 0)) * p.usd_out)
      / 1000000 * p.sek_per_usd as sek
  from plant_care.ai_usage u cross join prices p
), per_user as (
  select month, plan, feature, user_id,
    count(*) filter (where status = 'succeeded') as used,
    count(*) filter (where status = 'failed') as failed,
    sum(sek) as sek
  from calls group by month, plan, feature, user_id
)
select month, plan, feature,
  count(*) as users,
  sum(used) as calls,
  sum(failed) as failed_calls,
  round(avg(used), 1) as avg_per_user,
  percentile_cont(0.9) within group (order by used) as p90_per_user,
  max(used) as max_per_user,
  round(sum(sek), 2) as cost_sek,
  round(sum(sek) / nullif(sum(used), 0), 3) as sek_per_call,
  round(max(sek), 2) as dearest_user_sek
from per_user
group by month, plan, feature
order by month desc, plan, feature;
