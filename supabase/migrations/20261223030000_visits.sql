-- Visits: free times, booking, changing and canceling. One person can't be in two places, and the database makes sure of it.

create extension if not exists btree_gist with schema extensions;

-- New Year's Day, Independence Day, Thanksgiving and Christmas Day, from last year to the year after next.
create function usual_closed_days() returns date[] language sql stable set search_path = ''
as $$
  select array_agg(d order by d) from generate_series(extract(year from now())::int - 1, extract(year from now())::int + 2) y
  cross join lateral (values (make_date(y, 1, 1)), (make_date(y, 7, 4)), (make_date(y, 11, 22) + (11 - extract(isodow from make_date(y, 11, 22))::int) % 7), (make_date(y, 12, 25))) v(d)
$$;
alter table business
  add column closed_on date[] not null default public.usual_closed_days(), -- Whole days off. No visits and no follow-ups.
  add column visit_length interval not null default '90 minutes' check (visit_length > '0'), -- Includes the drive to the next place.
  add column visit_notice interval not null default '2 hours' check (visit_notice >= '0');

-- Whoever has this can book for the lead. It's only ever sent to the customer, never shown to whoever fills in the form.
alter table lead add column booking_token uuid not null unique default gen_random_uuid();

create table appointment (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references business on delete cascade,
  team_member_id uuid not null references team_member on delete cascade,
  lead_id uuid references lead on delete cascade,
  label text, -- For time that is taken by something other than a visit.
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  status text not null default 'booked' check (status in ('booked', 'done', 'canceled')),
  changes int not null default 0,
  created_at timestamptz not null default clock_timestamp(),
  check ((lead_id is null) = (label is not null)),
  -- The rule that prevents double booking, whichever program writes here.
  constraint nobody_in_two_places exclude using gist (team_member_id with =, tstzrange(starts_at, ends_at) with &&) where (status = 'booked')
);
create unique index one_visit_per_lead on appointment (lead_id) where status = 'booked';
create index on appointment (business_id);
create index on appointment (lead_id);
alter table appointment enable row level security;
revoke all on appointment from anon, authenticated;
grant select, insert, update, delete on appointment to service_role;
grant select on appointment to authenticated;
create policy own on appointment for select to authenticated using (business_id in (select id from business));

alter table message drop constraint message_step_check,
  add constraint message_step_check check (step in ('instant', 'follow_up_1', 'follow_up_2', 'follow_up_3', 'ack', 'visit'));

create or replace function next_open(b public.business, p_at timestamptz) returns timestamptz language plpgsql stable set search_path = ''
as $$
declare day date := (p_at at time zone b.time_zone)::date; h jsonb; opens timestamptz;
begin
  for i in 0..30 loop
    h := b.hours -> extract(isodow from day + i)::text;
    if h is not null and day + i <> all (b.closed_on) then
      opens := (day + i + (h ->> 0)::time) at time zone b.time_zone;
      if p_at < opens then return opens; end if;
      if p_at < (day + i + (h ->> 1)::time) at time zone b.time_zone then return p_at; end if;
    end if;
  end loop;
  raise exception 'no opening hours';
end $$;

-- When somebody could visit, and who. In opening hours, with notice, and never where a person is already busy.
create function free_times(p_business uuid, p_days int default 14) returns table (starts_at timestamptz, free uuid[]) language sql stable security definer set search_path = ''
as $$
  select slot.at, array_agg(t.id)
  from (select *, public.business_now(id) as v_now from public.business where id = p_business) b
  cross join generate_series(0, p_days) d
  cross join lateral (select (b.v_now at time zone b.time_zone)::date + d as day) x
  cross join lateral (select b.hours -> extract(isodow from x.day)::int::text as h) y
  cross join lateral generate_series(x.day + (y.h ->> 0)::time, x.day + (y.h ->> 1)::time - b.visit_length, b.visit_length) g(local_time)
  cross join lateral (select g.local_time at time zone b.time_zone as at) slot
  join public.team_member t on t.business_id = b.id
  where slot.at >= b.v_now + b.visit_notice and x.day <> all (b.closed_on) and not exists (
    select 1 from public.appointment a where a.team_member_id = t.id and a.status = 'booked'
      and tstzrange(a.starts_at, a.ends_at) && tstzrange(slot.at, slot.at + b.visit_length))
  group by slot.at order by slot.at
$$;

-- "[free times]" is filled in at the moment of sending. "[booking link]" stays, so each channel can show the link its own way.
create or replace function message_text(p_step text, c public.customer, l public.lead, b public.business) returns text language plpgsql stable set search_path = ''
as $$
declare
  first text := split_part(btrim(c.name), ' ', 1);
  phone text := regexp_replace(b.phone, '^\+1(\d{3})(\d{3})(\d{4})$', '(\1) \2-\3');
  job text := lower(l.service);
  a public.appointment; visit_time text;
begin
  -- Anyone can type anything as a name, and we send it to a phone. Use it only if it looks like one, so it can't carry a link.
  first := case when first ~ '^[[:alpha:]][[:alpha:]''’-]{0,29}$' then 'Hi ' || first || ', ' else 'Hello, ' end;
  if p_step = 'visit' then
    select * into a from public.appointment where lead_id = l.id order by created_at desc limit 1;
    visit_time := to_char(a.starts_at at time zone b.time_zone, 'FMDy, FMMon FMDD" at "FMHH12:MI AM');
  end if;
  return first || case p_step
    when 'instant' then 'this is ' || b.name || '. We have your enquiry about ' || job || '. [free times]Choose a time for a visit: [booking link] Or reply here, and someone will help you.'
      || case when l.urgency = 'emergency' then ' If it can''t wait, call ' || phone || ' now.' else '' end
    when 'follow_up_1' then 'it''s ' || b.name || ' again. Would you like us to come and look? Choose a time: [booking link] Or call ' || phone || '.'
    when 'follow_up_2' then 'your enquiry about ' || job || ' is still open with ' || b.name || '. Choose a time for a visit: [booking link] Or tell us if you no longer need one.'
    when 'follow_up_3' then 'this is our last message about your ' || job || '. If you still want a visit, choose a time: [booking link] Or call ' || phone || '.'
    when 'ack' then 'thanks. ' || b.name || ' has added this to your enquiry about ' || job || ', and someone will get back to you.'
    when 'visit' then case when a.status = 'canceled' then 'your visit from ' || b.name || ' on ' || visit_time || ' is canceled. To choose another time: [booking link]'
      else 'your visit from ' || b.name || ' is booked for ' || visit_time || '. ' || (select name from public.team_member where id = a.team_member_id) || ' will come. To change or cancel it: [booking link]' end
  end || ' Reply STOP for no more messages.';
end $$;

create or replace function schedule_follow_up(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare
  l public.lead; b public.business; n int; last_sent timestamptz; last_follow_up timestamptz; due timestamptz;
  after constant interval[] := array['1 hour', '1 day', '3 days'];
begin
  select * into l from public.lead where id = p_lead;
  select * into b from public.business where id = l.business_id;
  if exists (select 1 from public.message where lead_id = l.id and step not in ('ack', 'visit') and delivery_status in ('scheduled', 'sending', 'failed')) then return; end if;
  select count(*) filter (where step like 'follow_up%') + 1, max(sent_at), max(sent_at) filter (where step like 'follow_up%')
  into n, last_sent, last_follow_up from public.message where lead_id = l.id and step not in ('ack', 'visit');
  if n > 3 or (select public.channel_for(c) from public.customer c where c.id = l.customer_id) is null then return; end if;
  due := public.next_open(b, greatest(l.created_at + after[n], last_sent + interval '1 hour'));
  if (due at time zone b.time_zone)::date <= (last_follow_up at time zone b.time_zone)::date then
    due := public.next_open(b, ((last_follow_up at time zone b.time_zone)::date + 1)::timestamp at time zone b.time_zone);
  end if;
  perform public.schedule_message(l.id, 'follow_up_' || n, due, l.id || ':follow_up_' || n);
end $$;

-- News about a visit isn't a follow-up, so only opting out stops it.
create or replace function stop_follow_ups(p_lead uuid, p_reason text) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.message set delivery_status = 'stopped', stop_reason = p_reason where lead_id = p_lead and delivery_status = 'scheduled' and (step <> 'visit' or p_reason = 'opted_out');
  if found then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    select business_id, 'lead', id, 'follow_ups_stopped', 'system', jsonb_build_object('reason', p_reason) from public.lead where id = p_lead;
  end if;
  update public.lead set follow_ups_stopped = case when p_reason = 'opted_out' then p_reason else coalesce(follow_ups_stopped, p_reason) end where id = p_lead;
end $$;

create or replace function lead_changed() returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  -- When a visit is booked, its own entry in the history says everything.
  booking boolean := coalesce(current_setting('app.booking', true), '') <> '';
  reason text := case when new.status in ('won', 'lost') then 'closed' when new.status in ('booked', 'quoted') then 'booked' end;
begin
  if new.status is distinct from old.status then
    if new.status = 'lost' and exists (select 1 from public.appointment where lead_id = new.id and status = 'booked' and starts_at > public.business_now(new.business_id)) then
      raise exception 'visit_booked'; -- Otherwise the customer would wait for a visit that nobody makes.
    end if;
    if new.status in ('won', 'lost') then new.next_action := null; new.next_action_on := null; end if;
    if new.status = 'contacted' then new.first_reply_at := coalesce(new.first_reply_at, public.business_now(new.business_id)); end if;
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, 'status_changed', case when booking then current_setting('app.booking') else 'owner' end, jsonb_build_object('from', old.status, 'to', new.status));
    new.needs_reply_since := null;
    if reason is not null then -- Like stop_follow_ups, but this row is already being changed.
      new.follow_ups_stopped := coalesce(new.follow_ups_stopped, reason);
      update public.message set delivery_status = 'stopped', stop_reason = reason where lead_id = new.id and delivery_status = 'scheduled' and step <> 'visit';
      if found then
        insert into public.activity (business_id, record_type, record_id, action, actor, detail)
        values (new.business_id, 'lead', new.id, 'follow_ups_stopped', 'system', jsonb_build_object('reason', reason));
      end if;
    end if;
  end if;
  if new.assigned_to is distinct from old.assigned_to and not booking then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, 'assigned', 'owner', jsonb_build_object('to', (select name from public.team_member where id = new.assigned_to)));
  end if;
  if (new.next_action, new.next_action_on) is distinct from (old.next_action, old.next_action_on) and new.status not in ('won', 'lost') then
    if new.next_action is not null then new.needs_reply_since := null; end if; -- Someone has decided what to do about it.
    if booking then return new; end if;
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, case when new.next_action is null then 'next_action_done' else 'next_action_set' end, 'owner',
      jsonb_build_object('action', coalesce(new.next_action, old.next_action), 'on', new.next_action_on));
  end if;
  return new;
end $$;

drop function claim_due_messages(int, uuid);
create function claim_due_messages(p_limit int default 20, p_business uuid default null)
returns table (id uuid, business_id uuid, lead_id uuid, send_key text, step text, channel text, recipient text, body text, attempt int, at timestamptz, link text, time_zone text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare m public.message; l public.lead; c public.customer; b public.business; v_now timestamptz; reason text; opens timestamptz;
begin
  -- The sender stopped before saying how it went. Sending again could deliver twice, so a person decides.
  with lost as (
    update public.message set delivery_status = 'failed', claimed_until = null, failure = 'We don''t know if this arrived. The connection was lost while sending.'
    where delivery_status = 'sending' and claimed_until < now() returning *
  )
  insert into public.activity (business_id, record_type, record_id, action, actor, detail)
  select business_id, 'lead', lead_id, 'message_failed', 'system', jsonb_build_object('step', step, 'failure', failure) from lost;

  for m in
    select msg.* from public.message msg join public.business biz on biz.id = msg.business_id
    where msg.delivery_status = 'scheduled' and msg.due_at <= now() + biz.clock_ahead and (p_business is null or biz.id = p_business)
    order by msg.due_at limit p_limit for update of msg skip locked
  loop
    select * into l from public.lead where lead.id = m.lead_id;
    select * into c from public.customer where customer.id = l.customer_id;
    select * into b from public.business where business.id = l.business_id;
    v_now := now() + b.clock_ahead;
    reason := case
      when l.status in ('won', 'lost') and m.step <> 'visit' then 'closed'
      when c.opted_out_at is not null then 'opted_out'
      when public.channel_for(c) is null then 'no_consent'
      when m.step = 'visit' and exists (select 1 from public.appointment a where a.lead_id = l.id and a.status = 'booked' and a.starts_at <= v_now) then 'too_late'
      when m.step in ('ack', 'visit') then null
      when l.status in ('booked', 'quoted') then 'booked'
      else l.follow_ups_stopped end;
    if reason is not null then
      update public.message set delivery_status = 'stopped', stop_reason = reason where message.id = m.id;
      continue;
    end if;
    opens := public.next_open(b, v_now);
    if m.step <> 'instant' and opens > v_now then -- Only the first reply may arrive outside opening hours.
      update public.message set due_at = opens where message.id = m.id;
      continue;
    end if;
    update public.message set delivery_status = 'sending', claimed_until = now() + interval '2 minutes', attempts = attempts + 1, failure = null,
      channel = public.channel_for(c), body = public.message_text(m.step, c, l, b)
    where message.id = m.id returning * into m;
    return query select m.id, m.business_id, m.lead_id, m.send_key, m.step, m.channel, case m.channel when 'whatsapp' then c.phone else c.email end, m.body, m.attempts, v_now, '/visit/' || l.booking_token, b.time_zone;
  end loop;
end $$;

drop function finish_message(uuid, boolean, text, text);
create function finish_message(p_id uuid, p_sent boolean, p_external_id text default null, p_failure text default null, p_body text default null) returns void language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead;
begin
  -- A late "it was sent" is still the truth, even after we gave up waiting for it.
  update public.message set
    delivery_status = case when p_sent then 'sent' else 'failed' end, claimed_until = null, body = coalesce(p_body, body), external_id = p_external_id,
    sent_at = case when p_sent then public.business_now(business_id) end, failure = case when p_sent then null else left(p_failure, 300) end
  where id = p_id and (delivery_status = 'sending' or (delivery_status = 'failed' and p_sent)) returning * into m;
  if m.id is not null and not p_sent then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (m.business_id, 'lead', m.lead_id, 'message_failed', 'system', jsonb_build_object('step', m.step, 'failure', m.failure));
  end if;
  if m.id is null or not p_sent or m.step in ('ack', 'visit') then return; end if;
  select * into l from public.lead where id = m.lead_id for update;
  if l.follow_ups_stopped is null and l.status in ('new', 'contacted') then perform public.schedule_follow_up(l.id); end if;
end $$;

create or replace function retry_message(p_message uuid) returns boolean language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead;
begin
  select * into m from public.message where id = p_message;
  l := public.own_lead(m.lead_id);
  if (l.status in ('won', 'lost') and m.step <> 'visit') or (m.step not in ('ack', 'visit') and l.follow_ups_stopped is not null)
    or (select public.channel_for(c) from public.customer c where c.id = l.customer_id) is null then return false; end if;
  update public.message set delivery_status = 'scheduled', due_at = public.business_now(business_id) where id = m.id and delivery_status = 'failed';
  return found;
end $$;

-- Tells the customer about a booked, changed or canceled visit. An older message that hasn't gone out would now be wrong, so it's dropped.
create function plan_visit_message(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare a public.appointment; b public.business; c public.customer; due timestamptz;
begin
  update public.message set delivery_status = 'stopped', stop_reason = 'replaced' where lead_id = p_lead and step = 'visit' and delivery_status in ('scheduled', 'failed');
  select * into a from public.appointment where lead_id = p_lead order by created_at desc limit 1;
  select * into b from public.business where id = a.business_id;
  select cu.* into c from public.customer cu join public.lead l on l.customer_id = cu.id where l.id = p_lead;
  due := public.next_open(b, public.business_now(b.id));
  if public.channel_for(c) is null or (a.status = 'booked' and due >= a.starts_at) then return; end if;
  perform public.schedule_message(p_lead, 'visit', due, a.id || ':visit:' || a.changes);
end $$;

-- Books a visit, or moves it if p_from is the time it has now.
-- Outcomes: booked, moved, taken, already_booked (at another time), changed (it isn't at p_from any more), closed.
create function book_visit(p_lead uuid, p_start timestamptz, p_actor text, p_from timestamptz default null) returns text language plpgsql security definer set search_path = ''
as $$
declare l public.lead; a public.appointment; b public.business; v_now timestamptz; people uuid[]; person uuid; who text; visit_day date;
begin
  -- One booking at a time for each business. The constraint on the table holds even without this.
  perform pg_advisory_xact_lock(hashtext('visits ' || (select business_id from public.lead where id = p_lead)));
  select * into l from public.lead where id = p_lead for update;
  if l.id is null then raise exception 'not_found'; end if;
  select * into b from public.business where id = l.business_id;
  v_now := public.business_now(b.id);
  if l.status in ('won', 'lost') then return 'closed'; end if;

  update public.appointment set status = 'done' where lead_id = l.id and status = 'booked' and starts_at <= v_now;
  select * into a from public.appointment where lead_id = l.id and status = 'booked';
  if a.starts_at = p_start then return 'booked'; end if; -- The same choice sent twice.
  if a.id is not null and p_from is null then return 'already_booked'; end if;
  if a.starts_at is distinct from p_from then return 'changed'; end if;

  select f.free into people from public.free_times(b.id) f where f.starts_at = p_start;
  if people is null then return 'taken'; end if;
  visit_day := (p_start at time zone b.time_zone)::date;
  -- The person who already knows the customer, or else whoever has the fewest appointments that day.
  select t.id, t.name into person, who from public.team_member t where t.id = any (people)
  order by t.id = a.team_member_id desc nulls last, t.id = l.assigned_to desc nulls last,
    (select count(*) from public.appointment x where x.team_member_id = t.id and x.status = 'booked' and (x.starts_at at time zone b.time_zone)::date = visit_day), t.name limit 1;
  begin
    if a.id is null then
      insert into public.appointment (business_id, team_member_id, lead_id, starts_at, ends_at) values (b.id, person, l.id, p_start, p_start + b.visit_length);
    else
      update public.appointment set team_member_id = person, starts_at = p_start, ends_at = p_start + b.visit_length, changes = changes + 1 where id = a.id;
    end if;
  exception when exclusion_violation then return 'taken';
  end;

  perform set_config('app.booking', p_actor, true);
  update public.lead set status = case when status in ('new', 'contacted') then 'booked' else status end,
    assigned_to = coalesce(assigned_to, person), next_action = 'Visit', next_action_on = visit_day, needs_reply_since = null where id = l.id;
  perform set_config('app.booking', '', true);
  perform public.stop_follow_ups(l.id, 'booked');
  insert into public.activity (business_id, record_type, record_id, action, actor, detail)
  values (b.id, 'lead', l.id, case when a.id is null then 'visit_booked' else 'visit_moved' end, p_actor, jsonb_build_object('at', p_start, 'who', who));
  perform public.plan_visit_message(l.id);
  return case when a.id is null then 'booked' else 'moved' end;
end $$;

-- Outcomes: canceled, changed (it's at another time now, or has begun).
create function cancel_visit(p_lead uuid, p_start timestamptz, p_actor text) returns text language plpgsql security definer set search_path = ''
as $$
declare l public.lead; a public.appointment;
begin
  perform pg_advisory_xact_lock(hashtext('visits ' || (select business_id from public.lead where id = p_lead)));
  select * into l from public.lead where id = p_lead for update;
  if l.id is null then raise exception 'not_found'; end if;
  select * into a from public.appointment where lead_id = l.id order by created_at desc limit 1;
  if a.status = 'canceled' and a.starts_at = p_start then return 'canceled'; end if;
  if a.status is distinct from 'booked' or a.starts_at <> p_start or a.starts_at <= public.business_now(l.business_id) then return 'changed'; end if;
  update public.appointment set status = 'canceled', changes = changes + 1 where id = a.id;
  -- Without a next action, the board warns the owner that this lead needs one.
  perform set_config('app.booking', p_actor, true);
  update public.lead set status = case when status = 'booked' then 'contacted' else status end,
    next_action = case when next_action like 'Visit%' then null else next_action end, next_action_on = case when next_action like 'Visit%' then null else next_action_on end where id = l.id;
  perform set_config('app.booking', '', true);
  insert into public.activity (business_id, record_type, record_id, action, actor, detail) values (l.business_id, 'lead', l.id, 'visit_canceled', p_actor, jsonb_build_object('at', a.starts_at));
  perform public.plan_visit_message(l.id);
  return 'canceled';
end $$;

-- The demo's calendar: visits for the booked and quoted leads, and other work that fills part of everyone's week.
alter function start_demo() rename to seed_messages;
create function start_demo() returns void language plpgsql security definer set search_path = ''
as $$
declare b public.business; l public.lead; at timestamptz; n int := 0;
begin
  if auth.uid() is null or exists (select 1 from public.business where owner_id = auth.uid()) then return; end if;
  perform public.seed_messages();
  select * into b from public.business where owner_id = auth.uid();
  update public.message set body = replace(body, '[free times]', '') where business_id = b.id and delivery_status = 'sent';
  update public.simulated_delivery set body = replace(body, '[free times]', '') where business_id = b.id;

  for l in select * from public.lead where business_id = b.id and status in ('booked', 'quoted') order by status, next_action_on, created_at loop
    if l.status = 'quoted' then
      at := public.next_open(b, date_trunc('hour', l.created_at) + interval '50 hours');
    else
      n := n + 1;
      select f.starts_at into at from (
        select starts_at, dense_rank() over (order by (starts_at at time zone b.time_zone)::date) as d, row_number() over (partition by (starts_at at time zone b.time_zone)::date order by starts_at) as r from public.free_times(b.id)
      ) f where f.d = n and f.r <= n order by f.r desc limit 1;
      perform set_config('app.booking', 'system', true);
      update public.lead set next_action_on = (at at time zone b.time_zone)::date where id = l.id;
      perform set_config('app.booking', '', true);
    end if;
    insert into public.appointment (business_id, team_member_id, lead_id, starts_at, ends_at, status) values (b.id, l.assigned_to, l.id, at, at + b.visit_length, case l.status when 'quoted' then 'done' else 'booked' end);
    insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at)
    select b.id, 'lead', l.id, 'visit_booked', 'customer', jsonb_build_object('at', at, 'who', t.name), l.created_at + interval '26 hours' from public.team_member t where t.id = l.assigned_to;
  end loop;

  insert into public.appointment (business_id, team_member_id, label, starts_at, ends_at)
  select b.id, t.id, 'Roof job', f.starts_at, f.starts_at + b.visit_length
  from (select *, extract(doy from starts_at at time zone b.time_zone)::int as d, extract(epoch from (starts_at at time zone b.time_zone)::time)::int / 1800 as s from public.free_times(b.id, 60)) f
  join (select id, row_number() over (order by name) as k from public.team_member where business_id = b.id) t on t.id = any (f.free)
  where (f.d * 5 + f.s * 3 + t.k * t.k * 2) % 7 < 5;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function use_detail(uuid, text), start_demo(), retry_message(uuid), stop_messages(uuid), opt_out_customer(uuid), mark_answered(uuid), skip_ahead(uuid) to authenticated;
grant execute on function claim_due_messages(int, uuid), finish_message(uuid, boolean, text, text, text), free_times(uuid, int), book_visit(uuid, timestamptz, text, timestamptz), cancel_visit(uuid, timestamptz, text) to service_role;
