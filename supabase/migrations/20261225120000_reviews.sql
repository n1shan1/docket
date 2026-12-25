-- Reviews: one request for each finished job, one reminder, and the same choices for every customer.
-- Google forbids asking only happy customers, so nothing here depends on what a customer said.

create function short_code() returns text language sql volatile set search_path = '' as $$ select left(replace(gen_random_uuid()::text, '-', ''), 8) $$;

alter table business
  add column review_url text check (review_url ~ '^https://'), -- From "Get more reviews" in the Google Business Profile. Empty here, because this business is invented.
  add column review_code text not null unique default public.short_code(); -- In the printed code. Short, so its squares stay large.

alter table lead
  add column job_done_at timestamptz,
  add check (job_done_at is null or status = 'won');

create table review_request (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references business on delete cascade,
  lead_id uuid not null unique references lead on delete cascade, -- However often a job is reported as done, it has one request.
  token uuid not null unique default gen_random_uuid(), -- In the address of the customer's page.
  skipped text check (skipped in ('no_consent', 'opted_out', 'asked_before')), -- Why this customer isn't asked.
  opened_at timestamptz, -- The page was open in a browser. Programs that only fetch links don't count.
  google_at timestamptz, -- Google's form was chosen. It doesn't prove that a review was written.
  help_at timestamptz,
  created_at timestamptz not null
);
create index on review_request (business_id, created_at desc);

-- Visits through a printed code. Nobody knows who it was.
create table review_scan (
  id bigint generated always as identity primary key,
  business_id uuid not null references business on delete cascade,
  place text not null check (place in ('door', 'invoice', 'van')),
  google boolean not null, -- False for opening the page, true for choosing Google's form.
  created_at timestamptz not null
);
create index on review_scan (business_id, created_at desc);

alter table review_request enable row level security;
alter table review_scan enable row level security;
revoke all on review_request, review_scan from anon, authenticated;
grant select, insert, update, delete on review_request, review_scan to service_role;
grant select on review_request, review_scan to authenticated;
create policy own on review_request for select to authenticated using (business_id in (select id from business));
create policy own on review_scan for select to authenticated using (business_id in (select id from business));

alter table message drop constraint message_step_check, drop constraint message_channel_check,
  add constraint message_step_check check (step in ('instant', 'follow_up_1', 'follow_up_2', 'follow_up_3', 'ack', 'visit', 'review', 'review_reminder')),
  add constraint message_channel_check check (channel in ('website_form', 'ai_receptionist', 'email', 'whatsapp', 'review_page'));

-- "[review link]" stays in the text, like "[booking link]".
alter function message_text(text, public.customer, public.lead, public.business) rename to enquiry_text;
create function message_text(p_step text, c public.customer, l public.lead, b public.business) returns text language plpgsql stable set search_path = ''
as $$
declare first text := split_part(btrim(c.name), ' ', 1);
begin
  if p_step not in ('review', 'review_reminder') then return public.enquiry_text(p_step, c, l, b); end if;
  first := case when first ~ '^[[:alpha:]][[:alpha:]''’-]{0,29}$' then 'Hi ' || first || ', ' else 'Hello, ' end;
  return first || case p_step
    when 'review' then 'this is ' || b.name || '. Your ' || lower(l.service) || ' is done. Would you write an honest review of our work? [review link] If something isn''t right, you can tell us there too.'
    else 'it''s ' || b.name || ' again. An honest review of your ' || lower(l.service) || ' helps others choose: [review link] We won''t ask again.'
  end || ' Reply STOP for no more messages.';
end $$;

-- A reply stops the follow-ups but not the review request. Otherwise the customers who complain would be the ones nobody asks.
create or replace function stop_follow_ups(p_lead uuid, p_reason text) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.message set delivery_status = 'stopped', stop_reason = p_reason
  where lead_id = p_lead and delivery_status = 'scheduled' and (step not in ('visit', 'review', 'review_reminder') or p_reason = 'opted_out');
  if found then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    select business_id, 'lead', id, 'follow_ups_stopped', 'system', jsonb_build_object('reason', p_reason) from public.lead where id = p_lead;
  end if;
  update public.lead set follow_ups_stopped = case when p_reason = 'opted_out' then p_reason else coalesce(follow_ups_stopped, p_reason) end where id = p_lead;
end $$;

create or replace function record_opt_out(p_customer uuid, p_lead uuid, p_actor text) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.customer set opted_out_at = coalesce(opted_out_at, public.business_now(business_id)), whatsapp_consent = false, email_consent = false where id = p_customer;
  perform public.stop_follow_ups(id, 'opted_out') from public.lead where customer_id = p_customer and (status not in ('won', 'lost') or job_done_at is not null);
  insert into public.activity (business_id, record_type, record_id, action, actor) select business_id, 'lead', p_lead, 'opted_out', p_actor from public.customer where id = p_customer;
end $$;

-- Takes back what "done" started. A request that was already sent stays sent.
create function stop_review(p_lead uuid) returns void language sql security definer set search_path = ''
as $$ update public.message set delivery_status = 'stopped', stop_reason = 'not_done' where lead_id = p_lead and step in ('review', 'review_reminder') and delivery_status in ('scheduled', 'failed') $$;

-- Runs before "lead_changed", because triggers run in the order of their names.
create function job_undone() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.job_done_at is not null and new.status <> 'won' then
    new.job_done_at := null;
    perform public.stop_review(new.id);
  end if;
  return new;
end $$;
create trigger job_undone before update of status on lead for each row execute function job_undone();

-- The one way a job is finished, for the owner now and for a crew's app later.
-- Outcomes: done, already_done, not_agreed (nobody has said yes to this job), visit_ahead.
create function record_job_done(p_lead uuid, p_actor text) returns text language plpgsql security definer set search_path = ''
as $$
declare l public.lead; c public.customer; b public.business; v_now timestamptz; due timestamptz; why text;
begin
  select * into l from public.lead where id = p_lead for update; -- A second report waits here, and then sees the first.
  if l.id is null then raise exception 'not_found'; end if;
  if l.job_done_at is not null then return 'already_done'; end if;
  if l.status not in ('booked', 'quoted', 'won') then return 'not_agreed'; end if;
  select * into b from public.business where id = l.business_id;
  select * into c from public.customer where id = l.customer_id for update; -- Two jobs of one customer finish one after the other.
  v_now := public.business_now(b.id);
  if exists (select 1 from public.appointment where lead_id = l.id and status = 'booked' and starts_at > v_now) then return 'visit_ahead'; end if;

  update public.appointment set status = 'done' where lead_id = l.id and status = 'booked';
  update public.message set delivery_status = 'stopped', stop_reason = 'too_late' where lead_id = l.id and step = 'visit' and delivery_status in ('scheduled', 'failed');
  perform set_config('app.booking', p_actor, true);
  update public.lead set status = 'won', job_done_at = v_now where id = l.id;
  perform set_config('app.booking', '', true);
  insert into public.activity (business_id, record_type, record_id, action, actor) values (b.id, 'lead', l.id, 'job_done', p_actor);

  why := case when c.opted_out_at is not null then 'opted_out' when public.channel_for(c) is null then 'no_consent'
    when exists (select 1 from public.review_request r join public.lead x on x.id = r.lead_id where x.customer_id = c.id and x.id <> l.id and r.skipped is null and r.created_at > v_now - interval '1 year') then 'asked_before' end;
  insert into public.review_request (business_id, lead_id, skipped, created_at) values (b.id, l.id, why, v_now)
  on conflict (lead_id) do update set skipped = excluded.skipped, created_at = excluded.created_at;
  if why is not null then return 'done'; end if;

  due := public.next_open(b, v_now + interval '2 hours');
  update public.message set delivery_status = 'scheduled', due_at = due, stop_reason = null, failure = null
  where send_key = l.id || ':review' and delivery_status = 'stopped' and stop_reason = 'not_done';
  if not found then perform public.schedule_message(l.id, 'review', due, l.id || ':review'); end if;
  return 'done';
end $$;

create function finish_job(p_lead uuid) returns text language plpgsql security definer set search_path = ''
as $$ begin return public.record_job_done((public.own_lead(p_lead)).id, 'owner'); end $$;

create function reopen_job(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare l public.lead := public.own_lead(p_lead);
begin
  update public.lead set job_done_at = null where id = l.id and job_done_at is not null;
  if not found then return; end if;
  perform public.stop_review(l.id);
  insert into public.activity (business_id, record_type, record_id, action, actor) values (l.business_id, 'lead', l.id, 'job_reopened', 'owner');
end $$;

create or replace function claim_due_messages(p_limit int default 20, p_business uuid default null)
returns table (id uuid, business_id uuid, lead_id uuid, send_key text, step text, channel text, recipient text, body text, attempt int, at timestamptz, link text, time_zone text)
language plpgsql security definer set search_path = ''
as $$
#variable_conflict use_column
declare m public.message; l public.lead; c public.customer; b public.business; r public.review_request; v_now timestamptz; reason text; opens timestamptz;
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
    select * into r from public.review_request where review_request.lead_id = l.id;
    v_now := now() + b.clock_ahead;
    reason := case
      when m.step in ('review', 'review_reminder') and l.job_done_at is null then 'not_done'
      when l.status in ('won', 'lost') and m.step not in ('visit', 'review', 'review_reminder') then 'closed'
      when c.opted_out_at is not null then 'opted_out'
      when public.channel_for(c) is null then 'no_consent'
      when m.step = 'review_reminder' and r.opened_at is not null then 'opened'
      when m.step = 'visit' and exists (select 1 from public.appointment a where a.lead_id = l.id and a.status <> 'canceled' and a.starts_at <= v_now) and not exists (select 1 from public.appointment a where a.lead_id = l.id and a.starts_at > v_now) then 'too_late'
      when m.step in ('ack', 'visit', 'review', 'review_reminder') then null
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
    return query select m.id, m.business_id, m.lead_id, m.send_key, m.step, m.channel, case m.channel when 'whatsapp' then c.phone else c.email end, m.body, m.attempts, v_now,
      case when m.step in ('review', 'review_reminder') then '/review/' || r.token else '/visit/' || l.booking_token end, b.time_zone;
  end loop;
end $$;

create or replace function finish_message(p_id uuid, p_sent boolean, p_external_id text default null, p_failure text default null, p_body text default null) returns void language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead; b public.business;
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
  if m.id is null or not p_sent or m.step in ('ack', 'visit', 'review_reminder') then return; end if;
  select * into l from public.lead where id = m.lead_id for update;
  if m.step = 'review' then
    -- One reminder, and only for someone who hasn't opened the page.
    if l.job_done_at is not null and not exists (select 1 from public.review_request where lead_id = l.id and opened_at is not null) then
      select * into b from public.business where id = l.business_id;
      perform public.schedule_message(l.id, 'review_reminder', public.next_open(b, m.sent_at + interval '3 days'), l.id || ':review_reminder');
    end if;
    return;
  end if;
  if l.follow_ups_stopped is null and l.status in ('new', 'contacted') then perform public.schedule_follow_up(l.id); end if;
end $$;

create or replace function retry_message(p_message uuid) returns boolean language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead; review boolean;
begin
  select * into m from public.message where id = p_message;
  l := public.own_lead(m.lead_id);
  review := m.step in ('review', 'review_reminder');
  if (l.status in ('won', 'lost') and m.step <> 'visit' and not review) or (review and l.job_done_at is null)
    or (m.step not in ('ack', 'visit') and not review and l.follow_ups_stopped is not null)
    or (select public.channel_for(c) from public.customer c where c.id = l.customer_id) is null then return false; end if;
  update public.message set delivery_status = 'scheduled', due_at = public.business_now(business_id) where id = m.id and delivery_status = 'failed';
  return found;
end $$;

-- What the customer did on their page. "What" is page or google.
create function record_review_open(p_token uuid, p_what text) returns void language plpgsql security definer set search_path = ''
as $$
declare r public.review_request; v_now timestamptz;
begin
  select * into r from public.review_request where token = p_token for update;
  if r.id is null then return; end if;
  v_now := public.business_now(r.business_id);
  if r.opened_at is null then
    insert into public.activity (business_id, record_type, record_id, action, actor) values (r.business_id, 'lead', r.lead_id, 'review_opened', 'customer');
  end if;
  if p_what = 'google' and r.google_at is null then
    insert into public.activity (business_id, record_type, record_id, action, actor) values (r.business_id, 'lead', r.lead_id, 'review_google', 'customer');
  end if;
  update public.review_request set opened_at = coalesce(opened_at, v_now), google_at = case when p_what = 'google' then coalesce(google_at, v_now) else google_at end where id = r.id;
  update public.message set delivery_status = 'stopped', stop_reason = 'opened' where lead_id = r.lead_id and step = 'review_reminder' and delivery_status = 'scheduled';
end $$;

-- Private words from the customer's page. They reach the owner like any other message that waits for an answer.
create function receive_help(p_token uuid, p_submission uuid, p_body text) returns text language plpgsql security definer set search_path = ''
as $$
declare r public.review_request; v_now timestamptz;
begin
  select * into r from public.review_request where token = p_token for update;
  if r.id is null then return 'not_found'; end if;
  v_now := public.business_now(r.business_id);
  insert into public.message (business_id, lead_id, direction, channel, body, submission_id, sent_at) values (r.business_id, r.lead_id, 'inbound', 'review_page', left(p_body, 2000), p_submission, v_now)
  on conflict (business_id, submission_id) do nothing;
  if not found then return 'already_received'; end if;
  perform public.record_review_open(p_token, 'page');
  update public.review_request set help_at = coalesce(help_at, v_now) where id = r.id;
  update public.lead set needs_reply_since = coalesce(needs_reply_since, v_now) where id = r.lead_id;
  return 'saved';
end $$;

-- False if the code is unknown. After 1,000 visits in a day the page still works, but nothing more is counted.
create function record_scan(p_code text, p_place text, p_google boolean) returns boolean language plpgsql security definer set search_path = ''
as $$
declare b public.business; v_now timestamptz;
begin
  select * into b from public.business where review_code = p_code;
  if b.id is null then return false; end if;
  v_now := public.business_now(b.id);
  if (select count(*) from public.review_scan where business_id = b.id and created_at > v_now - interval '24 hours') < 1000 then
    insert into public.review_scan (business_id, place, google, created_at) values (b.id, p_place, p_google, v_now);
  end if;
  return true;
end $$;

-- Moves a demo's clock to the end of this lead's visit, so the job can be finished. Refused for real accounts.
create function skip_past_visit(p_lead uuid) returns boolean language plpgsql security definer set search_path = ''
as $$
declare l public.lead := public.own_lead(p_lead);
begin
  if not exists (select 1 from auth.users where id = auth.uid() and is_anonymous) then raise exception 'not_allowed'; end if;
  update public.business b set clock_ahead = a.ends_at - now() from public.appointment a
  where b.id = l.business_id and a.lead_id = l.id and a.status = 'booked' and a.ends_at > now() + b.clock_ahead and a.ends_at < now() + interval '60 days';
  return found;
end $$;

-- The demo's finished jobs. Dates and rules are the ones above. Only what customers did is invented.
alter function start_demo() rename to seed_visits;
create function start_demo() returns void language plpgsql security definer set search_path = ''
as $$
declare b public.business; x record; r public.review_request; c public.customer; n int := 0; asked int := 0; done timestamptz; due timestamptz; sent timestamptz; opened timestamptz; why text;
begin
  if auth.uid() is null or exists (select 1 from public.business where owner_id = auth.uid()) then return; end if;
  perform public.seed_visits();
  select * into b from public.business where owner_id = auth.uid();

  for x in
    select l.id, l.customer_id, a.created_at as won_at from public.lead l join public.activity a on a.record_id = l.id and a.action = 'status_changed' and a.detail ->> 'to' = 'won'
    where l.business_id = b.id and l.status = 'won' order by a.created_at, l.id
  loop
    n := n + 1;
    done := public.next_open(b, x.won_at + make_interval(days => 4 + n * 5 % 19, hours => n * 3 % 7));
    if done > now() - interval '3 hours' then continue; end if; -- Still to be done.
    if n = 9 then update public.customer set opted_out_at = done - interval '1 day', email_consent = false, whatsapp_consent = false where id = x.customer_id; end if;
    if n = 15 then -- Never agreed to messages, so there were none before either.
      update public.customer set email_consent = false, whatsapp_consent = false where id = x.customer_id;
      delete from public.message where lead_id = x.id and direction = 'outbound';
      delete from public.simulated_delivery where lead_id = x.id;
      delete from public.activity where record_id = x.id and action = 'follow_ups_stopped';
    end if;
    select * into c from public.customer where id = x.customer_id;
    why := case when c.opted_out_at is not null then 'opted_out' when public.channel_for(c) is null then 'no_consent' end;
    update public.lead set job_done_at = done where id = x.id;
    insert into public.activity (business_id, record_type, record_id, action, actor, created_at) values (b.id, 'lead', x.id, 'job_done', 'owner', done);
    insert into public.review_request (business_id, lead_id, skipped, created_at) values (b.id, x.id, why, done) returning * into r;
    if why is not null then continue; end if;
    asked := asked + 1;
    due := public.next_open(b, done + interval '2 hours');
    perform public.schedule_message(x.id, 'review', due, x.id || ':review');
    if due > now() then continue; end if;

    sent := due + interval '6 seconds';
    update public.message set delivery_status = 'sent', attempts = 1, sent_at = sent where send_key = x.id || ':review';
    -- Some open it the same day, some after the reminder, some never.
    opened := case asked % 7 when 1 then sent + interval '18 minutes' when 2 then sent + interval '5 hours' when 4 then sent + interval '27 hours' when 5 then sent + interval '3 days 6 hours' when 6 then sent + interval '51 minutes' end;
    if opened > now() then opened := null; end if;
    due := public.next_open(b, sent + interval '3 days');
    if opened is null or opened > due then
      perform public.schedule_message(x.id, 'review_reminder', due, x.id || ':review_reminder');
      if due <= now() then update public.message set delivery_status = 'sent', attempts = 1, sent_at = due + interval '7 seconds' where send_key = x.id || ':review_reminder'; end if;
    end if;
    if opened is null then continue; end if;
    update public.review_request set opened_at = opened, google_at = case when asked % 7 in (1, 4, 6) then opened + interval '40 seconds' end where id = r.id;
    insert into public.activity (business_id, record_type, record_id, action, actor, created_at) values (b.id, 'lead', x.id, 'review_opened', 'customer', opened);
    if asked % 7 in (1, 4, 6) then insert into public.activity (business_id, record_type, record_id, action, actor, created_at) values (b.id, 'lead', x.id, 'review_google', 'customer', opened + interval '40 seconds'); end if;
    if asked = 9 then -- One customer needed something put right, and was called back.
      insert into public.message (business_id, lead_id, direction, channel, body, sent_at) values (b.id, x.id, 'inbound', 'review_page', 'It looks good, but one downspout still drips at the joint when it rains hard.', opened + interval '3 minutes');
      update public.review_request set help_at = opened + interval '3 minutes' where id = r.id;
      insert into public.activity (business_id, record_type, record_id, action, actor, created_at) values (b.id, 'lead', x.id, 'answered', 'owner', opened + interval '80 minutes');
    end if;
  end loop;

  -- The latest one that was sent and not opened becomes a failure, for the visitor to repair.
  with latest as (
    select m.id, m.lead_id, m.due_at from public.message m join public.review_request q on q.lead_id = m.lead_id
    where m.business_id = b.id and m.step = 'review' and m.delivery_status = 'sent' and m.channel = 'whatsapp' and q.opened_at is null order by m.due_at desc limit 1
  ), gone as (delete from public.message m using latest where m.lead_id = latest.lead_id and m.step = 'review_reminder'), broken as (
    update public.message m set delivery_status = 'failed', sent_at = null, failure = 'WhatsApp didn''t answer.' from latest where m.id = latest.id
  )
  insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at)
  select b.id, 'lead', lead_id, 'message_failed', 'system', '{"step": "review", "failure": "WhatsApp didn''t answer."}', due_at + interval '6 seconds' from latest;

  insert into public.simulated_delivery (send_key, business_id, lead_id, channel, recipient, body, received_at)
  select m.send_key, b.id, m.lead_id, m.channel, case m.channel when 'whatsapp' then cu.phone else cu.email end, m.body, m.sent_at
  from public.message m join public.lead l on l.id = m.lead_id join public.customer cu on cu.id = l.customer_id
  where m.business_id = b.id and m.step in ('review', 'review_reminder') and m.delivery_status = 'sent';

  insert into public.review_scan (business_id, place, google, created_at)
  select b.id, (array['door', 'van', 'door', 'invoice'])[1 + g % 4], false, now() - make_interval(days => 1 + g * 5 % 58, hours => g * 7 % 9) from generate_series(0, 22) g
  union all select b.id, (array['door', 'van', 'door', 'invoice'])[1 + g % 4], true, now() - make_interval(days => 1 + g * 5 % 58, hours => g * 7 % 9) + interval '30 seconds' from generate_series(0, 22, 2) g;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function use_detail(uuid, text), start_demo(), retry_message(uuid), stop_messages(uuid), opt_out_customer(uuid), mark_answered(uuid), skip_ahead(uuid),
  finish_job(uuid), reopen_job(uuid), skip_past_visit(uuid) to authenticated;
grant execute on function record_job_done(uuid, text), record_review_open(uuid, text), receive_help(uuid, uuid, text), record_scan(text, text, boolean), short_code() to service_role;
