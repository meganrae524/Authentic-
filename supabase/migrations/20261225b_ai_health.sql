-- Usage and health summary for the AI engine (service role / SQL editor only).
create or replace view public.ai_health as
select date_trunc('hour', created_at) as hour,
       count(*) as answers,
       count(distinct user_id) as people,
       count(*) filter (where model like 'free:groq%') as groq,
       count(*) filter (where model like 'free:gemini%') as gemini,
       count(*) filter (where model not like 'free:groq%' and model not like 'free:gemini%') as other
from public.usage_log
where created_at > now() - interval '7 days'
group by 1 order by 1 desc;
revoke all on public.ai_health from anon, authenticated;
