-- The shared customer, lead, message and activity tables, and the rules that turn enquiries into leads.

create table business (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users on delete cascade,
  form_id uuid not null unique default gen_random_uuid(), -- Public. It's in the address of the enquiry form.
  name text not null,
  phone text not null,
  time_zone text not null,
  services text[] not null check (cardinality(services) > 0),
  created_at timestamptz not null default now()
);

create table team_member (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references business on delete cascade,
  name text not null,
  unique (business_id, id)
);

create table customer (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references business on delete cascade,
  name text not null check (length(name) between 1 and 100),
  phone text not null check (phone ~ '^\+1[2-9]\d{9}$'),
  email text check (length(email) <= 200),
  address text check (length(address) <= 200),
  email_consent boolean not null default false,
  whatsapp_consent boolean not null default false,
  created_at timestamptz not null default now(),
  unique (business_id, phone), -- One customer for each phone number.
  unique (business_id, id)
);

create table lead (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references business on delete cascade,
  customer_id uuid not null,
  source text not null check (source in ('website_form', 'ai_receptionist')),
  service text not null,
  urgency text not null check (urgency in ('emergency', 'soon', 'flexible')),
  status text not null default 'new' check (status in ('new', 'contacted', 'booked', 'quoted', 'won', 'lost')),
  assigned_to uuid,
  next_action text check (length(next_action) between 1 and 120),
  next_action_on date,
  created_at timestamptz not null default now(),
  first_reply_at timestamptz, -- The first reply from a person.
  enquiries int not null default 1,
  last_enquiry_at timestamptz not null default now(),
  foreign key (business_id, customer_id) references customer (business_id, id) on delete cascade,
  foreign key (business_id, assigned_to) references team_member (business_id, id) on delete set null (assigned_to),
  check ((next_action is null) = (next_action_on is null)),
  check (status not in ('won', 'lost') or next_action is null)
);
create index on lead (business_id, created_at desc);
-- The database itself refuses a second open lead for a customer.
create unique index one_open_lead on lead (customer_id) where status not in ('won', 'lost');

create table message (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references business on delete cascade,
  lead_id uuid not null references lead on delete cascade,
  direction text not null check (direction in ('inbound', 'outbound')),
  channel text not null check (channel in ('website_form', 'ai_receptionist', 'email', 'whatsapp')),
  body text not null default '' check (length(body) <= 2000),
  details jsonb not null default '{}', -- Exactly what an enquiry said, even where it differs from the saved customer.
  submission_id uuid,
  sent_at timestamptz not null default now(),
  delivery_status text not null default 'delivered' check (delivery_status in ('pending', 'delivered', 'failed')),
  unique (business_id, submission_id) -- Sending the same form again changes nothing.
);
create index on message (lead_id, sent_at);

create table activity (
  id bigint generated always as identity primary key,
  business_id uuid not null references business on delete cascade,
  record_type text not null,
  record_id uuid not null,
  action text not null,
  actor text not null,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on activity (record_id, created_at);

create table recent_use (
  client text not null, -- A hash. The address itself is never stored.
  created_at timestamptz not null default now()
);
create index on recent_use (client, created_at);

-- Everything starts closed. Owners can read their own business and change four things about a lead.
alter table business enable row level security;
alter table team_member enable row level security;
alter table customer enable row level security;
alter table lead enable row level security;
alter table message enable row level security;
alter table activity enable row level security;
alter table recent_use enable row level security;
revoke all on business, team_member, customer, lead, message, activity, recent_use from anon, authenticated;
grant select, insert, update, delete on business, team_member, customer, lead, message, activity, recent_use to service_role;
grant select on business, team_member, customer, lead, message, activity to authenticated;
grant update (status, assigned_to, next_action, next_action_on) on lead to authenticated;

create policy own on business for select to authenticated using (owner_id = (select auth.uid()));
-- These look the business up through the policy above, so they find only the visitor's own.
create policy own on team_member for select to authenticated using (business_id in (select id from business));
create policy own on customer for select to authenticated using (business_id in (select id from business));
create policy own on lead for select to authenticated using (business_id in (select id from business));
create policy change_own on lead for update to authenticated using (business_id in (select id from business)) with check (business_id in (select id from business));
create policy own on message for select to authenticated using (business_id in (select id from business));
create policy own on activity for select to authenticated using (business_id in (select id from business));

create function lead_changed() returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.status in ('won', 'lost') then new.next_action := null; new.next_action_on := null; end if;
    if new.status = 'contacted' then new.first_reply_at := coalesce(new.first_reply_at, now()); end if;
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, 'status_changed', 'owner', jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  if new.assigned_to is distinct from old.assigned_to then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, 'assigned', 'owner', jsonb_build_object('to', (select name from public.team_member where id = new.assigned_to)));
  end if;
  if (new.next_action, new.next_action_on) is distinct from (old.next_action, old.next_action_on) and new.status not in ('won', 'lost') then
    insert into public.activity (business_id, record_type, record_id, action, actor, detail)
    values (new.business_id, 'lead', new.id, case when new.next_action is null then 'next_action_done' else 'next_action_set' end, 'owner',
      jsonb_build_object('action', coalesce(new.next_action, old.next_action), 'on', new.next_action_on));
  end if;
  return new;
end $$;
create trigger lead_changed before update of status, assigned_to, next_action, next_action_on on lead for each row execute function lead_changed();

-- Turns one enquiry into one clear lead. The server has already checked the format of every value.
-- Outcomes: created, joined, already_received, unknown_form, day_limit.
create function receive_enquiry(
  p_form uuid, p_submission uuid, p_source text, p_name text, p_phone text, p_service text, p_urgency text,
  p_email text default null, p_address text default null, p_note text default '',
  p_email_consent boolean default false, p_whatsapp_consent boolean default false, p_day_limit int default 200
) returns table (outcome text, lead_id uuid) language plpgsql security definer set search_path = ''
as $$
declare
  b public.business; c public.customer; l public.lead; v_lead uuid;
  rank constant jsonb := '{"flexible": 0, "soon": 1, "emergency": 2}';
begin
  select * into b from public.business where form_id = p_form;
  if b.id is null then return query select 'unknown_form', null::uuid; return; end if;

  -- One enquiry at a time for each business. Two that arrive together can't both see "no open lead yet".
  perform pg_advisory_xact_lock(hashtext('enquiry ' || b.id));

  select m.lead_id into v_lead from public.message m where m.business_id = b.id and m.submission_id = p_submission;
  if found then return query select 'already_received', v_lead; return; end if;
  if (select count(*) from public.message m where m.business_id = b.id and m.submission_id is not null and m.sent_at > now() - interval '24 hours') >= p_day_limit then
    return query select 'day_limit', null::uuid; return;
  end if;

  -- A saved detail is never replaced from here. Anyone can type someone else's phone number into a public form,
  -- and could otherwise point that customer's replies at their own email. Only blanks are filled.
  insert into public.customer as known (business_id, name, phone, email, address, email_consent, whatsapp_consent)
  values (b.id, p_name, p_phone, p_email, p_address, p_email_consent and p_email is not null, p_whatsapp_consent)
  on conflict (business_id, phone) do update set
    email = coalesce(known.email, excluded.email),
    address = coalesce(known.address, excluded.address),
    email_consent = known.email_consent or (excluded.email_consent and coalesce(known.email, excluded.email) = excluded.email),
    whatsapp_consent = known.whatsapp_consent or excluded.whatsapp_consent
  returning * into c;

  -- Waits if the owner is closing this lead right now, and then sees that it's closed.
  select * into l from public.lead where customer_id = c.id and status not in ('won', 'lost') for update;
  if l.id is null then
    insert into public.lead (business_id, customer_id, source, service, urgency) values (b.id, c.id, p_source, p_service, p_urgency) returning * into l;
    outcome := 'created';
  else
    update public.lead set enquiries = enquiries + 1, last_enquiry_at = now(),
      urgency = case when (rank->>p_urgency)::int > (rank->>urgency)::int then p_urgency else urgency end -- Goes up, never down.
    where id = l.id;
    outcome := 'joined';
  end if;

  insert into public.message (business_id, lead_id, direction, channel, body, submission_id, details)
  values (b.id, l.id, 'inbound', p_source, coalesce(p_note, ''), p_submission, jsonb_strip_nulls(jsonb_build_object(
    'name', p_name, 'email', p_email, 'address', p_address, 'service', p_service, 'urgency', p_urgency,
    'email_consent', p_email_consent, 'whatsapp_consent', p_whatsapp_consent)));
  insert into public.activity (business_id, record_type, record_id, action, actor)
  values (b.id, 'lead', l.id, case outcome when 'created' then 'created' else 'enquired_again' end, 'customer');
  lead_id := l.id;
  return next;
end $$;

-- Lets the owner accept a detail that a later enquiry gave differently.
create function use_detail(p_message uuid, p_field text) returns void language plpgsql security definer set search_path = ''
as $$
declare m public.message; l public.lead; v text;
begin
  select msg.* into m from public.message msg join public.business b on b.id = msg.business_id where msg.id = p_message and b.owner_id = auth.uid();
  v := m.details ->> p_field;
  if v is null or p_field not in ('name', 'email', 'address', 'service') then raise exception 'not_found'; end if;
  select * into l from public.lead where id = m.lead_id;
  if p_field = 'service' then
    update public.lead set service = v where id = l.id;
  else
    update public.customer set
      name = case when p_field = 'name' then v else name end,
      address = case when p_field = 'address' then v else address end,
      email = case when p_field = 'email' then v else email end,
      -- Agreeing to email covers the address it was given with, so it doesn't carry over to a new one.
      email_consent = case when p_field = 'email' then coalesce((m.details ->> 'email_consent')::boolean, false) else email_consent end
    where id = l.customer_id;
  end if;
  insert into public.activity (business_id, record_type, record_id, action, actor, detail)
  values (m.business_id, 'lead', l.id, 'detail_changed', 'owner', jsonb_build_object('field', p_field, 'to', v));
end $$;

create function allow_use(p_client text, p_limit int) returns boolean language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext(p_client));
  delete from public.recent_use where created_at < now() - interval '1 hour';
  if (select count(*) from public.recent_use where client = p_client) >= p_limit then return false; end if;
  insert into public.recent_use (client) values (p_client);
  return true;
end $$;

-- Deleting a visitor deletes their business and everything in it.
create function clear_old_demos() returns void language sql security definer set search_path = ''
as $$ delete from auth.users where is_anonymous and created_at < now() - interval '24 hours' $$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function receive_enquiry(uuid, uuid, text, text, text, text, text, text, text, text, boolean, boolean, int), allow_use(text, int), clear_old_demos() to service_role;
grant execute on function use_detail(uuid, text) to authenticated;

create extension if not exists pg_cron;
select cron.schedule('clear-old-demos', '41 * * * *', 'select public.clear_old_demos()');
