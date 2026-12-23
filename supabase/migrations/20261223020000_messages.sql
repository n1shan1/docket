-- Automatic messages: the first reply, three follow-ups, and every rule that stops them.

alter table business
  -- Opening and closing time for each weekday, 1 for Monday to 7 for Sunday. A missing day is closed.
  add column hours jsonb not null default '{"1": ["08:00", "17:00"], "2": ["08:00", "17:00"], "3": ["08:00", "17:00"], "4": ["08:00", "17:00"], "5": ["08:00", "17:00"], "6": ["09:00", "13:00"]}' check (hours <> '{}'),
  -- Only a demo can move its own clock forward, to show what happens tomorrow.
  add column clock_ahead interval not null default '0' check (clock_ahead >= '0'),
  add column clock_ahead_seconds float8 generated always as (extract(epoch from clock_ahead)) stored;

alter table customer add column opted_out_at timestamptz;
alter table customer add check (opted_out_at is null or not (email_consent or whatsapp_consent));

alter table lead
  add column follow_ups_stopped text check (follow_ups_stopped in ('replied', 'asked_again', 'booked', 'closed', 'opted_out', 'owner')),
  add column needs_reply_since timestamptz; -- The customer wrote, and nobody has answered.

alter table message
  alter column sent_at drop not null, alter column sent_at drop default,
  add column step text check (step in ('instant', 'follow_up_1', 'follow_up_2', 'follow_up_3', 'ack')), -- Set on automatic messages only.
  add column send_key text unique, -- One for each message we mean to send. The same one can't be planned twice.
  add column due_at timestamptz,
  add column claimed_until timestamptz, -- Real time, not the demo clock.
  add column attempts int not null default 0,
  add column failure text,
  add column stop_reason text,
  add column external_id text, -- The provider's ID.
  add unique (business_id, external_id),
  drop constraint message_delivery_status_check,
  add constraint message_delivery_status_check check (delivery_status in ('delivered', 'scheduled', 'sending', 'sent', 'failed', 'stopped')),
  add check ((step is null) = (send_key is null) and (step is null) = (due_at is null)),
  add check (delivery_status not in ('delivered', 'sent') or sent_at is not null);
create index on message (due_at) where delivery_status = 'scheduled';
create index on message (claimed_until) where delivery_status = 'sending';

-- What the simulated phone and mailbox received. Stands in for the real world, so tests can count what arrived.
create table simulated_delivery (
  send_key text primary key,
  business_id uuid not null references business on delete cascade,
  lead_id uuid not null references lead on delete cascade,
  channel text not null,
  recipient text not null,
  body text not null,
  received_at timestamptz not null
);
create index on simulated_delivery (lead_id);
alter table simulated_delivery enable row level security;
revoke all on simulated_delivery from anon, authenticated;
grant select, insert on simulated_delivery to service_role;
grant select on simulated_delivery to authenticated;
create policy own on simulated_delivery for select to authenticated using (business_id in (select id from business));

-- Every rule below reads the time from here, so a demo or a test can move one business forward and nobody else.
create function business_now(p_business uuid) returns timestamptz language sql stable security definer set search_path = ''
as $$ select now() + clock_ahead from public.business where id = p_business $$;

alter table activity alter column created_at drop default;
create function activity_time() returns trigger language plpgsql security definer set search_path = ''
as $$ begin new.created_at := coalesce(new.created_at, public.business_now(new.business_id)); return new; end $$;
create trigger activity_time before insert on activity for each row execute function activity_time();

-- The given time if the business is open then, or else the next opening time.
create function next_open(b public.business, p_at timestamptz) returns timestamptz language plpgsql stable set search_path = ''
as $$
declare day date := (p_at at time zone b.time_zone)::date; h jsonb; opens timestamptz;
begin
  for i in 0..7 loop
    h := b.hours -> extract(isodow from day + i)::text;
    if h is not null then
      opens := (day + i + (h ->> 0)::time) at time zone b.time_zone;
      if p_at < opens then return opens; end if;
      if p_at < (day + i + (h ->> 1)::time) at time zone b.time_zone then return p_at; end if;
    end if;
  end loop;
  raise exception 'no opening hours';
end $$;

-- The one channel to use, or null if the customer hasn't agreed to any.
create function channel_for(c public.customer) returns text language sql immutable set search_path = ''
as $$ select case when c.opted_out_at is not null then null when c.whatsapp_consent then 'whatsapp' when c.email_consent and c.email is not null then 'email' end $$;

-- WhatsApp allows only approved templates outside 24 hours of the customer's last message, so each step is one fixed text.
create function message_text(p_step text, c public.customer, l public.lead, b public.business) returns text language plpgsql stable set search_path = ''
as $$
declare
  first text := split_part(btrim(c.name), ' ', 1);
  phone text := regexp_replace(b.phone, '^\+1(\d{3})(\d{3})(\d{4})$', '(\1) \2-\3');
  job text := lower(l.service);
begin
  -- Anyone can type anything as a name, and we send it to a phone. Use it only if it looks like one, so it can't carry a link.
  first := case when first ~ '^[[:alpha:]][[:alpha:]''’-]{0,29}$' then 'Hi ' || first || ', ' else 'Hello, ' end;
  return first || case p_step
    when 'instant' then 'this is ' || b.name || '. We have your enquiry about ' || job || ', and someone will call you. Reply here to add anything.'
      || case when l.urgency = 'emergency' then ' If it can''t wait, call ' || phone || ' now.' else '' end
    when 'follow_up_1' then 'it''s ' || b.name || ' again. Would you like us to come and look? Reply with a day that suits you, or call ' || phone || '.'
    when 'follow_up_2' then 'your enquiry about ' || job || ' is still open with ' || b.name || '. Reply with a day for a visit, or tell us if you no longer need one.'
    when 'follow_up_3' then 'this is our last message about your ' || job || '. If you still want a visit, reply here or call ' || b.name || ' on ' || phone || '.'
    when 'ack' then 'thanks. ' || b.name || ' has added this to your enquiry about ' || job || ', and someone will get back to you.'
  end || ' Reply STOP for no more messages.';
end $$;

create function schedule_message(p_lead uuid, p_step text, p_due timestamptz, p_key text) returns void language plpgsql security definer set search_path = ''
as $$
declare l public.lead; c public.customer; b public.business;
begin
  select * into l from public.lead where id = p_lead;
  select * into c from public.customer where id = l.customer_id;
  select * into b from public.business where id = l.business_id;
  insert into public.message (business_id, lead_id, direction, channel, body, delivery_status, step, due_at, send_key)
  values (b.id, l.id, 'outbound', public.channel_for(c), public.message_text(p_step, c, l, b), 'scheduled', p_step, p_due, p_key)
  on conflict (send_key) do nothing;
end $$;

-- Plans the next follow-up: 1 hour, 1 day and 3 days after the enquiry, in opening hours, and never two on one day.
-- Only one is planned at a time, after the last message was sent. A failed message therefore pauses the rest.
create function schedule_follow_up(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare
  l public.lead; b public.business; n int; last_sent timestamptz; last_follow_up timestamptz; due timestamptz;
  after constant interval[] := array['1 hour', '1 day', '3 days'];
begin
  select * into l from public.lead where id = p_lead;
  select * into b from public.business where id = l.business_id;
  if exists (select 1 from public.message where lead_id = l.id and step <> 'ack' and delivery_status in ('scheduled', 'sending', 'failed')) then return; end if;
  select count(*) filter (where step like 'follow_up%') + 1, max(sent_at), max(sent_at) filter (where step like 'follow_up%')
  into n, last_sent, last_follow_up from public.message where lead_id = l.id and step <> 'ack';
  if n > 3 or (select public.channel_for(c) from public.customer c where c.id = l.customer_id) is null then return; end if;
  due := public.next_open(b, greatest(l.created_at + after[n], last_sent + interval '1 hour'));
  if (due at time zone b.time_zone)::date <= (last_follow_up at time zone b.time_zone)::date then
    due := public.next_open(b, ((last_follow_up at time zone b.time_zone)::date + 1)::timestamp at time zone b.time_zone);
  end if;
  perform public.schedule_message(l.id, 'follow_up_' || n, due, l.id || ':follow_up_' || n);
end $$;

create function stop_follow_ups(p_lead uuid, p_reason text) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.message set delivery_status = 'stopped', stop_reason = p_reason where lead_id = p_lead and delivery_status = 'scheduled';
  if found then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    select business_id, 'lead', id, 'follow_ups_stopped', 'system', jsonb_build_object('reason', p_reason) from public.lead where id = p_lead;
  end if;
  update public.lead set follow_ups_stopped = case when p_reason = 'opted_out' then p_reason else coalesce(follow_ups_stopped, p_reason) end where id = p_lead;
end $$;

create or replace function lead_changed() returns trigger language plpgsql security definer set search_path = ''
as $$
declare reason text := case when new.status in ('won', 'lost') then 'closed' when new.status in ('booked', 'quoted') then 'booked' end;
begin
  if new.status is distinct from old.status then
    if new.status in ('won', 'lost') then new.next_action := null; new.next_action_on := null; end if;
    if new.status = 'contacted' then new.first_reply_at := coalesce(new.first_reply_at, public.business_now(new.business_id)); end if;
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, 'status_changed', 'owner', jsonb_build_object('from', old.status, 'to', new.status));
    new.needs_reply_since := null;
    if reason is not null then -- Like stop_follow_ups, but this row is already being changed.
      new.follow_ups_stopped := coalesce(new.follow_ups_stopped, reason);
      update public.message set delivery_status = 'stopped', stop_reason = reason where lead_id = new.id and delivery_status = 'scheduled';
      if found then
        insert into public.activity (business_id, record_type, record_id, action, actor, detail)
        values (new.business_id, 'lead', new.id, 'follow_ups_stopped', 'system', jsonb_build_object('reason', reason));
      end if;
    end if;
  end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, 'assigned', 'owner', jsonb_build_object('to', (select name from public.team_member where id = new.assigned_to)));
  end if;
  if (new.next_action, new.next_action_on) is distinct from (old.next_action, old.next_action_on) and new.status not in ('won', 'lost') then
    if new.next_action is not null then new.needs_reply_since := null; end if; -- Someone has decided what to do about it.
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, case when new.next_action is null then 'next_action_done' else 'next_action_set' end, 'owner',
      jsonb_build_object('action', coalesce(new.next_action, old.next_action), 'on', new.next_action_on));
  end if;
  return new;
end $$;

create or replace function receive_enquiry(
  p_form uuid, p_submission uuid, p_source text, p_name text, p_phone text, p_service text, p_urgency text,
  p_email text default null, p_address text default null, p_note text default '',
  p_email_consent boolean default false, p_whatsapp_consent boolean default false, p_day_limit int default 200
) returns table (outcome text, lead_id uuid) language plpgsql security definer set search_path = ''
as $$
declare
  b public.business; c public.customer; l public.lead; v_lead uuid; v_now timestamptz; v_message uuid; v_channel text;
  rank constant jsonb := '{"flexible": 0, "soon": 1, "emergency": 2}';
begin
  select * into b from public.business where form_id = p_form;
  if b.id is null then return query select 'unknown_form', null::uuid; return; end if;

  v_now := public.business_now(b.id);
  -- One enquiry at a time for each business. Two that arrive together can't both see "no open lead yet".
  perform pg_advisory_xact_lock(hashtext('enquiry ' || b.id));

  select m.lead_id into v_lead from public.message m where m.business_id = b.id and m.submission_id = p_submission;
  if found then return query select 'already_received', v_lead; return; end if;
  if (select count(*) from public.message m where m.business_id = b.id and m.submission_id is not null and m.sent_at > v_now - interval '24 hours') >= p_day_limit then
    return query select 'day_limit', null::uuid; return;
  end if;

  -- A saved detail is never replaced from here. Anyone can type someone else's phone number into a public form,
  -- and could otherwise point that customer's replies at their own email. Only blanks are filled.
  insert into public.customer as known (business_id, name, phone, email, address, email_consent, whatsapp_consent, created_at)
  values (b.id, p_name, p_phone, p_email, p_address, p_email_consent and p_email is not null, p_whatsapp_consent, v_now)
  on conflict (business_id, phone) do update set
    email = coalesce(known.email, excluded.email),
    address = coalesce(known.address, excluded.address),
    -- After someone opts out, a form can't opt them back in. Only a message from them can.
    email_consent = known.email_consent or (known.opted_out_at is null and excluded.email_consent and coalesce(known.email, excluded.email) = excluded.email),
    whatsapp_consent = known.whatsapp_consent or (known.opted_out_at is null and excluded.whatsapp_consent)
  returning * into c;

  -- Waits if the owner is closing this lead right now, and then sees that it's closed.
  select * into l from public.lead where customer_id = c.id and status not in ('won', 'lost') for update;
  if l.id is null then
    insert into public.lead (business_id, customer_id, source, service, urgency, created_at, last_enquiry_at) values (b.id, c.id, p_source, p_service, p_urgency, v_now, v_now) returning * into l;
    outcome := 'created';
  else
    update public.lead set enquiries = enquiries + 1, last_enquiry_at = v_now, needs_reply_since = coalesce(needs_reply_since, v_now),
      urgency = case when (rank->>p_urgency)::int > (rank->>urgency)::int then p_urgency else urgency end -- Goes up, never down.
    where id = l.id;
    outcome := 'joined';
  end if;

  insert into public.message (business_id, lead_id, direction, channel, body, submission_id, sent_at, details)
  values (b.id, l.id, 'inbound', p_source, coalesce(p_note, ''), p_submission, v_now, jsonb_strip_nulls(jsonb_build_object(
    'name', p_name, 'email', p_email, 'address', p_address, 'service', p_service, 'urgency', p_urgency,
    'email_consent', p_email_consent, 'whatsapp_consent', p_whatsapp_consent))) returning id into v_message;
  insert into public.activity (business_id, record_type, record_id, action, actor)
  values (b.id, 'lead', l.id, case outcome when 'created' then 'created' else 'enquired_again' end, 'customer');

  v_channel := public.channel_for(c);
  if outcome = 'created' then
    if v_channel is not null then perform public.schedule_message(l.id, 'instant', v_now, l.id || ':instant'); end if;
  else
    -- Asking again is a reply, so the follow-ups stop and a person takes over.
    perform public.stop_follow_ups(l.id, 'asked_again');
    -- One automatic answer a day at most. Otherwise anyone could flood a phone by sending the form with its number.
    if v_channel is not null and not exists (select 1 from public.message m join public.lead x on x.id = m.lead_id
        where x.customer_id = c.id and m.step is not null and m.delivery_status in ('scheduled', 'sending', 'sent') and coalesce(m.sent_at, m.due_at) > v_now - interval '24 hours') then
      perform public.schedule_message(l.id, 'ack', public.next_open(b, v_now), v_message || ':ack');
    end if;
  end if;
  lead_id := l.id;
  return next;
end $$;

-- A message from the customer. Outcomes: saved, opted_out, opted_in, already_received, unknown_sender.
create function receive_reply(p_business uuid, p_channel text, p_from text, p_body text, p_external_id text) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  c public.customer; l public.lead; v_now timestamptz := public.business_now(p_business);
  word text := btrim(regexp_replace(regexp_replace(lower(p_body), '[^a-z ]', '', 'g'), ' +', ' ', 'g'));
begin
  perform pg_advisory_xact_lock(hashtext('enquiry ' || p_business));
  if exists (select 1 from public.message where business_id = p_business and external_id = p_external_id) then return 'already_received'; end if;
  -- Two customers may share an email address. The one who enquired last is the likely sender.
  select cu.* into c from public.customer cu join public.lead le on le.customer_id = cu.id
  where cu.business_id = p_business and case p_channel when 'whatsapp' then cu.phone = p_from when 'email' then lower(cu.email) = lower(p_from) end
  order by le.last_enquiry_at desc limit 1;
  if c.id is null then return 'unknown_sender'; end if;
  select * into l from public.lead where customer_id = c.id order by status in ('won', 'lost'), created_at desc limit 1 for update;
  insert into public.message (business_id, lead_id, direction, channel, body, external_id, sent_at) values (p_business, l.id, 'inbound', p_channel, left(p_body, 2000), p_external_id, v_now);

  if word in ('stop', 'stop all', 'stopall', 'unsubscribe', 'end', 'quit', 'opt out', 'optout') then
    perform public.record_opt_out(c.id, l.id, 'customer');
    return 'opted_out';
  elsif word in ('start', 'unstop') and c.opted_out_at is not null then
    update public.customer set opted_out_at = null, whatsapp_consent = p_channel = 'whatsapp', email_consent = p_channel = 'email' where id = c.id;
    insert into public.activity (business_id, record_type, record_id, action, actor) values (p_business, 'lead', l.id, 'opted_in', 'customer');
    return 'opted_in';
  end if;
  perform public.stop_follow_ups(l.id, 'replied');
  update public.lead set needs_reply_since = coalesce(needs_reply_since, v_now) where id = l.id;
  return 'saved';
end $$;

create function record_opt_out(p_customer uuid, p_lead uuid, p_actor text) returns void language plpgsql security definer set search_path = ''
as $$
begin
  update public.customer set opted_out_at = coalesce(opted_out_at, public.business_now(business_id)), whatsapp_consent = false, email_consent = false where id = p_customer;
  perform public.stop_follow_ups(id, 'opted_out') from public.lead where customer_id = p_customer and status not in ('won', 'lost');
  insert into public.activity (business_id, record_type, record_id, action, actor) select business_id, 'lead', p_lead, 'opted_out', p_actor from public.customer where id = p_customer;
end $$;

-- Hands due messages to one sender. Two senders running at once never get the same message.
-- Every rule is checked again here, because things change between planning and sending.
create function claim_due_messages(p_limit int default 20, p_business uuid default null)
returns table (id uuid, business_id uuid, lead_id uuid, send_key text, step text, channel text, recipient text, body text, attempt int, at timestamptz)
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
      when l.status in ('won', 'lost') then 'closed'
      when c.opted_out_at is not null then 'opted_out'
      when public.channel_for(c) is null then 'no_consent'
      when m.step = 'ack' then null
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
    return query select m.id, m.business_id, m.lead_id, m.send_key, m.step, m.channel, case m.channel when 'whatsapp' then c.phone else c.email end, m.body, m.attempts, v_now;
  end loop;
end $$;

create function finish_message(p_id uuid, p_sent boolean, p_external_id text default null, p_failure text default null) returns void language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead;
begin
  -- A late "it was sent" is still the truth, even after we gave up waiting for it.
  update public.message set
    delivery_status = case when p_sent then 'sent' else 'failed' end, claimed_until = null, external_id = p_external_id,
    sent_at = case when p_sent then public.business_now(business_id) end, failure = case when p_sent then null else left(p_failure, 300) end
  where id = p_id and (delivery_status = 'sending' or (delivery_status = 'failed' and p_sent)) returning * into m;
  if m.id is not null and not p_sent then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (m.business_id, 'lead', m.lead_id, 'message_failed', 'system', jsonb_build_object('step', m.step, 'failure', m.failure));
  end if;
  if m.id is null or not p_sent or m.step = 'ack' then return; end if;
  select * into l from public.lead where id = m.lead_id for update;
  if l.follow_ups_stopped is null and l.status in ('new', 'contacted') then perform public.schedule_follow_up(l.id); end if;
end $$;

-- What the owner can do. Each finds the lead through the owner's own business.
create function own_lead(p_lead uuid) returns public.lead language plpgsql stable security definer set search_path = ''
as $$
declare l public.lead;
begin
  select le.* into l from public.lead le join public.business b on b.id = le.business_id where le.id = p_lead and b.owner_id = auth.uid();
  if l.id is null then raise exception 'not_found'; end if;
  return l;
end $$;

-- True if the message will be tried again. Choosing it twice tries once.
create function retry_message(p_message uuid) returns boolean language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead;
begin
  select * into m from public.message where id = p_message;
  l := public.own_lead(m.lead_id);
  if l.status in ('won', 'lost') or (m.step <> 'ack' and l.follow_ups_stopped is not null)
    or (select public.channel_for(c) from public.customer c where c.id = l.customer_id) is null then return false; end if;
  update public.message set delivery_status = 'scheduled', due_at = public.business_now(business_id) where id = m.id and delivery_status = 'failed';
  return found;
end $$;

create function stop_messages(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$ begin perform public.stop_follow_ups((public.own_lead(p_lead)).id, 'owner'); end $$;

-- For a customer who asks on the phone.
create function opt_out_customer(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$ declare l public.lead := public.own_lead(p_lead); begin perform public.record_opt_out(l.customer_id, l.id, 'owner'); end $$;

create function mark_answered(p_lead uuid) returns void language plpgsql security definer set search_path = ''
as $$
declare l public.lead := public.own_lead(p_lead);
begin
  if l.needs_reply_since is null then return; end if;
  update public.lead set needs_reply_since = null, first_reply_at = coalesce(first_reply_at, public.business_now(business_id)) where id = l.id;
  insert into public.activity (business_id, record_type, record_id, action, actor) values (l.business_id, 'lead', l.id, 'answered', 'owner');
end $$;

-- Moves a demo's clock to this lead's next message. Refused for real accounts.
create function skip_ahead(p_lead uuid) returns boolean language plpgsql security definer set search_path = ''
as $$
declare l public.lead := public.own_lead(p_lead);
begin
  if not exists (select 1 from auth.users where id = auth.uid() and is_anonymous) then raise exception 'not_allowed'; end if;
  update public.business b set clock_ahead = m.due_at - now()
  from (select min(due_at) as due_at from public.message where lead_id = l.id and delivery_status = 'scheduled') m
  where b.id = l.business_id and m.due_at > now() + b.clock_ahead and m.due_at < now() + interval '60 days';
  return found;
end $$;

-- The demo's message history follows the same rules as everything else.
alter function start_demo() rename to seed_leads;
create function start_demo() returns void language plpgsql security definer set search_path = ''
as $$
declare b public.business; l public.lead; c public.customer; m public.message; stop_at timestamptz; reason text;
begin
  if auth.uid() is null or exists (select 1 from public.business where owner_id = auth.uid()) then return; end if;
  perform public.seed_leads();
  select * into b from public.business where owner_id = auth.uid();
  -- One customer has answered a follow-up.
  insert into public.message (business_id, lead_id, direction, channel, body, sent_at)
  select b.id, le.id, 'inbound', 'email', 'Shingle, I think. What colors do you have?', public.next_open(b, le.created_at + interval '30 hours')
  from public.lead le join public.customer cu on cu.id = le.customer_id where le.business_id = b.id and cu.name = 'Leon Marchetti';

  for l in select * from public.lead where business_id = b.id loop
    select * into c from public.customer where id = l.customer_id;
    if public.channel_for(c) is null then continue; end if;
    perform public.schedule_message(l.id, 'instant', l.created_at, l.id || ':instant');
    if c.name = 'Andre Whitlock' then
      update public.message set delivery_status = 'failed', attempts = 1, failure = 'The email server didn''t answer.' where lead_id = l.id and step = 'instant';
      insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at)
      values (b.id, 'lead', l.id, 'message_failed', 'system', '{"step": "instant", "failure": "The email server didn''t answer."}', l.created_at + interval '4 seconds');
      continue;
    end if;
    update public.message set delivery_status = 'sent', attempts = 1, sent_at = due_at + interval '4 seconds' where lead_id = l.id and step = 'instant';

    -- What stopped the follow-ups, and when.
    select x.at, x.why into stop_at, reason from (
      select created_at as at, case when detail ->> 'to' = 'booked' then 'booked' else 'closed' end as why from public.activity where record_id = l.id and action = 'status_changed' and detail ->> 'to' in ('booked', 'won', 'lost')
      union all select sent_at, case when channel = 'website_form' then 'asked_again' else 'replied' end from public.message where lead_id = l.id and direction = 'inbound' and sent_at > l.created_at
    ) x order by x.at limit 1;
    loop
      m := null;
      perform public.schedule_follow_up(l.id);
      select * into m from public.message where lead_id = l.id and delivery_status = 'scheduled';
      exit when m.id is null or m.due_at >= least(stop_at, now());
      update public.message set delivery_status = 'sent', attempts = 1, sent_at = due_at + interval '9 seconds' where id = m.id;
    end loop;
    if stop_at is not null then
      delete from public.message where id = m.id;
      update public.lead set follow_ups_stopped = reason where id = l.id;
      if m.id is not null then
        insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at) values (b.id, 'lead', l.id, 'follow_ups_stopped', 'system', jsonb_build_object('reason', reason), stop_at);
      end if;
    end if;
    if reason = 'asked_again' then update public.lead set needs_reply_since = stop_at where id = l.id; end if;
  end loop;

  insert into public.simulated_delivery (send_key, business_id, lead_id, channel, recipient, body, received_at)
  select msg.send_key, b.id, msg.lead_id, msg.channel, case msg.channel when 'whatsapp' then cu.phone else cu.email end, msg.body, msg.sent_at
  from public.message msg join public.lead le on le.id = msg.lead_id join public.customer cu on cu.id = le.customer_id
  where msg.business_id = b.id and msg.delivery_status = 'sent';
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function use_detail(uuid, text), start_demo(), retry_message(uuid), stop_messages(uuid), opt_out_customer(uuid), mark_answered(uuid), skip_ahead(uuid) to authenticated;
grant execute on function receive_enquiry(uuid, uuid, text, text, text, text, text, text, text, text, boolean, boolean, int), allow_use(text, int), clear_old_demos(),
  receive_reply(uuid, text, text, text, text), claim_due_messages(int, uuid), finish_message(uuid, boolean, text, text) to service_role;
