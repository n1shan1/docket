-- Demo data: 90 days of invented leads. The same for every visitor, with dates counted back from today.

create function start_demo() returns void language plpgsql security definer set search_path = ''
as $$
declare
  me uuid := auth.uid(); b uuid; team uuid[]; c uuid; l uuid; n int; j jsonb; again jsonb;
  made timestamptz; replied timestamptz; closed timestamptz; won boolean; svc text; urg text; who text; mail text; place text; note text;
  zone constant text := 'America/New_York';
  today date := (now() at time zone zone)::date;
  services constant text[] := array['Leak repair', 'Storm damage repair', 'Roof inspection', 'Roof replacement', 'Gutter repair'];
  firsts constant text[] := array['Alma','Bram','Celia','Desmond','Edie','Farah','Gil','Hana','Ivo','Joan','Kofi','Lena','Milo','Noor','Otis','Petra','Quinn','Rosa','Silas','Tess','Umar','Vera','Wes'];
  lasts constant text[] := array['Abbott','Barlow','Chau','Delgado','Eastman','Fisk','Grady','Haddad','Ingram','Jansen','Kessler','Lowry','Mbeki','Novak','Osborne','Pruitt','Reyes','Sandhu','Tolbert'];
  streets constant text[] := array['Larkhill Dr','Quarry Bend','Fennel Ct','Old Mill Rd','Alder Pl','Tanager Way','Brindle Ln','Hollis Ave','Copperfield St','Wren Hollow'];
  towns constant text[] := array['Columbus','Dublin','Westerville','Worthington','Upper Arlington','Grove City'];
  notes constant jsonb := '{
    "Leak repair": ["Water stain on the bedroom ceiling. It grows when it rains.", "Drip in the attic near the vent pipe.", "Leak around the skylight."],
    "Storm damage repair": ["Shingles in the yard after the wind last night.", "A branch came down on the back of the roof.", "Hail dents on the vents. I need someone to look."],
    "Roof inspection": ["We are selling in spring and want a report.", "The roof is about 18 years old. Is it still OK?", "Just bought the house and want it checked."],
    "Roof replacement": ["Two layers of old shingles. I want a price for a full replacement.", "The roof is near the end of its life. What would a new one cost?", "Garage and house together, please."],
    "Gutter repair": ["The front gutter overflows in heavy rain.", "A downspout came off the wall.", "Gutters are pulling away at the back."]
  }';
  -- Open leads. "h" is hours since the enquiry, "due" is days from today, "who" is a team member, "p" is the end of the phone number.
  open_leads constant jsonb := '[
    {"p":157,"name":"Dorothy Vance","status":"new","h":0.4,"service":"Leak repair","urgency":"emergency","address":"84 Alder Pl, Westerville, OH","note":"Water is coming through the kitchen ceiling right now."},
    {"p":158,"name":"Hector Ruiz","status":"new","h":2.2,"service":"Roof inspection","urgency":"flexible","address":"1210 Hollis Ave, Columbus, OH","note":"Our insurer wants a roof report before renewal."},
    {"p":159,"name":"Maeve Collins","status":"new","h":5,"service":"Storm damage repair","urgency":"soon","address":"37 Fennel Ct, Dublin, OH","note":"Six or seven shingles missing on the west side.","next":"Call back","due":0,"who":1,"source":"ai_receptionist"},
    {"p":160,"name":"Andre Whitlock","status":"new","h":21,"service":"Gutter repair","urgency":"flexible","address":"509 Quarry Bend, Grove City, OH","note":"Back gutter has come loose."},
    {"p":161,"name":"Priscilla Yoon","status":"contacted","h":27,"service":"Leak repair","urgency":"soon","address":"66 Tanager Way, Columbus, OH","note":"Damp patch by the chimney.","next":"Text two visit times","due":0,"who":1,
     "again":{"h":3,"service":"Leak repair","urgency":"soon","address":"66 Tanager Way, Unit B, Columbus, OH","note":"Any news? It rained again last night."}},
    {"p":162,"name":"Leon Marchetti","status":"contacted","h":50,"service":"Roof replacement","urgency":"flexible","address":"2301 Old Mill Rd, Dublin, OH","note":"Comparing three companies. Metal or shingle?","next":"Send shingle and metal options","due":1,"who":2},
    {"p":163,"name":"Ruth Abernathy","status":"contacted","h":76,"service":"Roof inspection","urgency":"soon","address":"18 Brindle Ln, Worthington, OH","note":"Buyer''s survey found cracked flashing.","next":"Call back","due":-1,"who":0},
    {"p":164,"name":"Jamal Pettway","status":"contacted","h":98,"service":"Gutter repair","urgency":"flexible","address":"745 Copperfield St, Columbus, OH","note":"Want guards fitted too if the price is fair.","source":"ai_receptionist"},
    {"p":165,"name":"Ingrid Solberg","status":"booked","h":70,"service":"Storm damage repair","urgency":"soon","address":"402 Wren Hollow, Upper Arlington, OH","note":"Ridge cap blew off.","next":"Visit","due":0,"who":2},
    {"p":166,"name":"Curtis Boyle","status":"booked","h":120,"service":"Roof inspection","urgency":"flexible","address":"93 Larkhill Dr, Grove City, OH","note":"Moss on the north side.","next":"Visit","due":1,"who":1},
    {"p":167,"name":"Fatima Rahal","status":"booked","h":145,"service":"Roof replacement","urgency":"flexible","address":"1177 Alder Pl, Westerville, OH","note":"Roof is from 1999. Time for a new one.","next":"Visit and measure","due":2,"who":2},
    {"p":168,"name":"Neil Stratton","status":"quoted","h":190,"service":"Roof replacement","urgency":"flexible","address":"260 Quarry Bend, Columbus, OH","note":"Need a price for the house only.","next":"Ask if they have questions","due":0,"who":0},
    {"p":169,"name":"Bettina Crowe","status":"quoted","h":240,"service":"Leak repair","urgency":"soon","address":"15 Fennel Ct, Dublin, OH","note":"Leak comes back every winter.","next":"Call about the quote","due":-2,"who":1},
    {"p":170,"name":"Samuel Adeyemi","status":"quoted","h":290,"service":"Gutter repair","urgency":"flexible","address":"830 Hollis Ave, Columbus, OH","note":"All four sides, about 180 feet.","next":"Follow up on the quote","due":3,"who":0}
  ]';
begin
  if me is null or exists (select 1 from public.business where owner_id = me) then return; end if;
  insert into public.business (owner_id, name, phone, time_zone, services) values (me, 'Harrow & Pike Roofing', '+16145550142', zone, services) returning id into b;
  insert into public.team_member (business_id, name) values (b, 'Nora Pike') returning array[id] into team;
  insert into public.team_member (business_id, name) values (b, 'Caleb Harrow') returning team || id into team;
  insert into public.team_member (business_id, name) values (b, 'Inez Moreno') returning team || id into team;

  -- Closed leads, spread over days 13 to 90. The steps share no factor with the list lengths, so names don't repeat.
  for n in 0..55 loop
    who := firsts[1 + n * 5 % 23] || ' ' || lasts[1 + n * 7 % 19];
    mail := lower(replace(who, ' ', '.')) || '@example.com';
    place := (112 + n * 137 % 1900) || ' ' || streets[1 + n * 3 % 10] || ', ' || towns[1 + n * 5 % 6] || ', OH';
    svc := services[1 + (n * 3 + n / 5) % 5];
    urg := case when n % 11 = 4 then 'emergency' when n % 3 = 0 then 'soon' else 'flexible' end;
    note := notes -> svc ->> (n % 3);
    made := (today - (90 - n * 77 / 55) + make_time(7 + n * 5 % 13, n * 17 % 60, 0)) at time zone zone;
    replied := made + make_interval(mins => 6 + n * 47 % 600);
    closed := made + make_interval(days => 3 + n * 5 % 9, hours => n % 5);
    won := n * 7 % 12 < 7;
    insert into public.customer (business_id, name, phone, email, address, email_consent, whatsapp_consent, created_at)
    values (b, who, '+1614555' || lpad((100 + n + (n >= 42)::int)::text, 4, '0'), mail, place, n % 4 <> 1, n % 3 <> 2, made) returning id into c;
    insert into public.lead (business_id, customer_id, source, service, urgency, status, assigned_to, created_at, first_reply_at, last_enquiry_at)
    values (b, c, case when n % 4 = 3 then 'ai_receptionist' else 'website_form' end, svc, urg, case when won then 'won' else 'lost' end, team[1 + n % 3], made, replied, made) returning id into l;
    insert into public.message (business_id, lead_id, direction, channel, body, sent_at, details)
    values (b, l, 'inbound', case when n % 4 = 3 then 'ai_receptionist' else 'website_form' end, note, made, jsonb_build_object('name', who, 'email', mail, 'address', place, 'service', svc, 'urgency', urg));
    insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at) values
      (b, 'lead', l, 'created', 'customer', '{}', made),
      (b, 'lead', l, 'status_changed', 'owner', '{"from": "new", "to": "contacted"}', replied),
      (b, 'lead', l, 'status_changed', 'owner', jsonb_build_object('from', 'contacted', 'to', case when won then 'won' else 'lost' end), closed);
  end loop;

  for j in select * from jsonb_array_elements(open_leads) loop
    made := now() - make_interval(secs => (j ->> 'h')::float * 3600);
    replied := case when j ->> 'status' <> 'new' then made + interval '40 minutes' end;
    mail := lower(replace(j ->> 'name', ' ', '.')) || '@example.com';
    again := j -> 'again';
    insert into public.customer (business_id, name, phone, email, address, email_consent, whatsapp_consent, created_at)
    values (b, j ->> 'name', '+16145550' || (j ->> 'p'), mail, j ->> 'address', true, (j ->> 'p')::int % 2 = 1, made) returning id into c;
    insert into public.lead (business_id, customer_id, source, service, urgency, status, assigned_to, next_action, next_action_on, created_at, first_reply_at, last_enquiry_at, enquiries)
    values (b, c, coalesce(j ->> 'source', 'website_form'), j ->> 'service', j ->> 'urgency', j ->> 'status', team[1 + (j ->> 'who')::int], j ->> 'next', today + (j ->> 'due')::int,
      made, replied, case when again is null then made else now() - make_interval(secs => (again ->> 'h')::float * 3600) end, case when again is null then 1 else 2 end) returning id into l;
    insert into public.message (business_id, lead_id, direction, channel, body, sent_at, details)
    values (b, l, 'inbound', coalesce(j ->> 'source', 'website_form'), j ->> 'note', made, jsonb_build_object('name', j -> 'name', 'email', mail, 'address', j -> 'address', 'service', j -> 'service', 'urgency', j -> 'urgency'));
    insert into public.activity (business_id, record_type, record_id, action, actor, created_at) values (b, 'lead', l, 'created', 'customer', made);
    if replied is not null then
      insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at) values (b, 'lead', l, 'status_changed', 'owner', '{"from": "new", "to": "contacted"}', replied);
    end if;
    if j ->> 'status' in ('booked', 'quoted') then
      insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at)
      values (b, 'lead', l, 'status_changed', 'owner', '{"from": "contacted", "to": "booked"}', made + interval '26 hours');
    end if;
    if j ->> 'status' = 'quoted' then
      insert into public.activity (business_id, record_type, record_id, action, actor, detail, created_at)
      values (b, 'lead', l, 'status_changed', 'owner', '{"from": "booked", "to": "quoted"}', made + interval '96 hours');
    end if;
    if again is not null then
      insert into public.message (business_id, lead_id, direction, channel, body, sent_at, details)
      values (b, l, 'inbound', 'website_form', again ->> 'note', now() - make_interval(secs => (again ->> 'h')::float * 3600), jsonb_build_object('name', j -> 'name', 'email', mail, 'address', again -> 'address', 'service', again -> 'service', 'urgency', again -> 'urgency'));
      insert into public.activity (business_id, record_type, record_id, action, actor, created_at) values (b, 'lead', l, 'enquired_again', 'customer', now() - make_interval(secs => (again ->> 'h')::float * 3600));
    end if;
  end loop;
end $$;

revoke execute on function start_demo() from public, anon, authenticated;
grant execute on function start_demo() to authenticated;
