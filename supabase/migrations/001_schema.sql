create extension if not exists btree_gist;

create table salon (
  id uuid primary key, name text not null, description text not null default '',
  phone text not null, address text not null, instagram text not null default '',
  logo_url text not null default '/images/logo.webp', hero_url text not null default '/images/trabajo-1.webp',
  map_url text not null default '', timezone text not null default 'America/Costa_Rica' check(timezone='America/Costa_Rica')
);
create table salon_settings (
  salon_id uuid primary key references salon(id), min_notice_hours int not null default 3 check(min_notice_hours between 0 and 168),
  horizon_days int not null default 60 check(horizon_days between 1 and 365),
  slot_minutes int not null default 15 check(slot_minutes in (5,10,15,20,30,60)),
  cancellation_hours int not null default 1 check(cancellation_hours between 0 and 168),
  policy text not null default 'Puedes cancelar o reprogramar hasta una hora antes de tu cita.'
);
create table staff (id uuid primary key, salon_id uuid not null references salon(id), name text not null, active boolean not null default true);
create table service_category (id uuid primary key default gen_random_uuid(), salon_id uuid not null references salon(id), name text not null, unique(salon_id,name));
create table service (
  id uuid primary key default gen_random_uuid(), salon_id uuid not null references salon(id), category_id uuid not null references service_category(id),
  name text not null, description text not null default '', price int not null check(price>=0),
  duration_minutes int not null check(duration_minutes between 5 and 720), image_url text not null default '', active boolean not null default true
);
create table business_hours (
  id uuid primary key default gen_random_uuid(), staff_id uuid not null references staff(id), weekday int not null check(weekday between 0 and 6),
  opens time not null, closes time not null, active boolean not null default true, check(opens<closes), unique(staff_id,weekday)
);
create table customer (
  id uuid primary key default gen_random_uuid(), salon_id uuid not null references salon(id), name text not null,
  phone text not null check(phone ~ '^506[2-8][0-9]{7}$'), email text, notes text not null default '',
  created_at timestamptz not null default now(), unique(salon_id,phone)
);
create table appointment (
  id uuid primary key default gen_random_uuid(), staff_id uuid not null references staff(id),
  customer_id uuid not null references customer(id), service_id uuid not null references service(id),
  customer_name text not null, service_name text not null, price int not null check(price>=0),
  duration_minutes int not null check(duration_minutes>0), starts_at timestamptz not null, ends_at timestamptz not null,
  status text not null default 'confirmed' check(status in ('confirmed','completed','cancelled','no_show')),
  notes text not null default '', created_at timestamptz not null default now(), completed_at timestamptz,
  check(ends_at=starts_at+duration_minutes*interval '1 minute'),
  constraint appointment_no_overlap exclude using gist (staff_id with =, tstzrange(starts_at,ends_at,'[)') with &&) where(status='confirmed')
);
create index appointment_dates on appointment(staff_id,starts_at);
create index appointment_customer on appointment(customer_id,starts_at desc);
create index appointment_status on appointment(status);
create table schedule_block (
  id uuid primary key default gen_random_uuid(), staff_id uuid not null references staff(id),
  starts_at timestamptz not null, ends_at timestamptz not null, reason text not null, check(ends_at>starts_at)
);
create index block_dates on schedule_block(staff_id,starts_at,ends_at);
create table appointment_status_history (
  id uuid primary key default gen_random_uuid(), appointment_id uuid not null references appointment(id),
  action text not null, actor text not null, old_starts_at timestamptz, new_starts_at timestamptz,
  created_at timestamptz not null default now()
);
create table payment (
  id uuid primary key default gen_random_uuid(), appointment_id uuid not null unique references appointment(id),
  amount int not null check(amount>=0), status text not null default 'pending' check(status in ('pending','paid')),
  paid_at timestamptz, method text not null default '', check((status='paid')=(paid_at is not null))
);
create index payment_pending on payment(status);
create table payment_history (
  id uuid primary key default gen_random_uuid(), payment_id uuid not null references payment(id),
  old_status text, new_status text not null, amount int not null, method text not null, created_at timestamptz not null default now()
);
create table portfolio_image (
  id uuid primary key default gen_random_uuid(), salon_id uuid not null references salon(id), service_id uuid references service(id),
  category_id uuid references service_category(id), url text not null, title text not null, description text not null default '',
  featured boolean not null default false, active boolean not null default true, consent_confirmed boolean not null default false
);
create table survey_response (
  id uuid primary key default gen_random_uuid(), appointment_id uuid not null unique references appointment(id),
  rating int not null check(rating between 1 and 5), comment text not null default '', public_name text not null,
  created_at timestamptz not null default now()
);
create table admin_user (id uuid primary key default gen_random_uuid(), salon_id uuid not null unique references salon(id), pin_hash text not null, updated_at timestamptz not null default now());
create table admin_session (token_hash text primary key, admin_id uuid not null references admin_user(id), expires_at timestamptz not null);
create table rate_limit (key text primary key, hits int not null default 1, expires_at timestamptz not null);

-- The same staff row serializes bookings, blocks, and schedule edits.
create function guard_schedule() returns trigger language plpgsql as $$
declare local_start timestamp; local_end timestamp;
begin
  perform 1 from staff where id=new.staff_id and active for update;
  if not found then raise exception 'La profesional no está disponible.'; end if;
  if tg_table_name='appointment' then
    if new.status<>'confirmed' then return new; end if;
    local_start:=new.starts_at at time zone 'America/Costa_Rica'; local_end:=new.ends_at at time zone 'America/Costa_Rica';
    if not exists(select 1 from business_hours where staff_id=new.staff_id and active and weekday=extract(dow from local_start)
      and local_start::date=local_end::date and local_start::time>=opens and local_end::time<=closes) then
      raise exception 'La cita debe caber dentro del horario de atención.';
    end if;
    if exists(select 1 from schedule_block where staff_id=new.staff_id and tstzrange(starts_at,ends_at,'[)') && tstzrange(new.starts_at,new.ends_at,'[)')) then
      raise exception 'Este horario está bloqueado. Elige otro.';
    end if;
  else
    if exists(select 1 from appointment where staff_id=new.staff_id and status='confirmed'
      and tstzrange(starts_at,ends_at,'[)') && tstzrange(new.starts_at,new.ends_at,'[)')) then
      raise exception 'Hay citas en ese horario. Contacta a las clientas y cancela o reprograma sus citas antes de bloquearlo.';
    end if;
  end if;
  return new;
end $$;
create trigger appointment_guard before insert or update of starts_at,ends_at,status on appointment for each row execute function guard_schedule();
create trigger block_guard before insert or update on schedule_block for each row execute function guard_schedule();

create function available_slots(p_service uuid,p_day date,p_exclude uuid default null,p_admin boolean default false)
returns table(starts_at timestamptz) language plpgsql stable as $$
declare dur int; sid uuid; cfg salon_settings; local_day date:=(now() at time zone 'America/Costa_Rica')::date;
begin
  select duration_minutes into dur from service where id=p_service and active;
  if p_exclude is not null then select duration_minutes into dur from appointment where id=p_exclude and service_id=p_service and status='confirmed'; end if;
  if dur is null then return; end if;
  select id into sid from staff where active order by id limit 1;
  select * into cfg from salon_settings limit 1;
  if p_day<local_day or p_day>local_day+cfg.horizon_days then return; end if;
  return query
    select t.slot from business_hours h cross join lateral generate_series(
      (p_day+h.opens) at time zone 'America/Costa_Rica',
      ((p_day+h.closes) at time zone 'America/Costa_Rica')-dur*interval '1 minute',
      cfg.slot_minutes*interval '1 minute') as t(slot)
    where h.staff_id=sid and h.active and h.weekday=extract(dow from p_day)
    and t.slot>=now()+case when p_admin then interval '0 hours' else cfg.min_notice_hours*interval '1 hour' end
    and not exists(select 1 from appointment a where a.staff_id=sid and a.status='confirmed' and (p_exclude is null or a.id<>p_exclude)
      and tstzrange(a.starts_at,a.ends_at,'[)') && tstzrange(t.slot,t.slot+dur*interval '1 minute','[)'))
    and not exists(select 1 from schedule_block b where b.staff_id=sid
      and tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(t.slot,t.slot+dur*interval '1 minute','[)'));
end $$;

create function app_limit(p_key text,p_max int,p_seconds int) returns boolean language plpgsql as $$
declare n int;
begin
  insert into rate_limit(key,hits,expires_at) values(p_key,1,now()+p_seconds*interval '1 second')
    on conflict(key) do update set hits=case when rate_limit.expires_at<now() then 1 else rate_limit.hits+1 end,
      expires_at=case when rate_limit.expires_at<now() then now()+p_seconds*interval '1 second' else rate_limit.expires_at end returning hits into n;
  return n<=p_max;
end $$;

create function app_public(p_demo boolean default false) returns jsonb language sql stable as $$
 select jsonb_build_object(
  'salon',(select to_jsonb(x) from salon x limit 1),'settings',(select to_jsonb(x) from salon_settings x limit 1),
  'staff',(select to_jsonb(x) from staff x where active limit 1),
  'hours',coalesce((select jsonb_agg(x order by weekday) from business_hours x),'[]'::jsonb),
  'categories',coalesce((select jsonb_agg(x order by name) from service_category x),'[]'::jsonb),
  'services',coalesce((select jsonb_agg(x order by name) from service x where active),'[]'::jsonb),
  'portfolio',coalesce((select jsonb_agg(x order by featured desc,title) from portfolio_image x where active and (consent_confirmed or p_demo)),'[]'::jsonb),
  'reviews',coalesce((select jsonb_agg(x order by created_at desc) from (select r.id,r.rating,r.comment,r.public_name,r.created_at,a.service_name from survey_response r join appointment a on a.id=r.appointment_id) x),'[]'::jsonb)
 )
$$;
create function app_phone(p_phone text) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(x order by starts_at desc),'[]'::jsonb) from (
  select a.id,a.service_id,a.service_name,a.price,a.duration_minutes,a.starts_at,a.ends_at,a.status,
    exists(select 1 from survey_response r where r.appointment_id=a.id) as reviewed
  from appointment a join customer c on c.id=a.customer_id where c.phone=p_phone
 ) x
$$;
create function app_admin() returns jsonb language sql stable as $$
 select app_public(true)||jsonb_build_object(
 'appointments',coalesce((select jsonb_agg(x order by starts_at) from (select a.*,c.phone,c.email,p.status as payment_status,p.method as payment_method,p.paid_at
   from appointment a join customer c on c.id=a.customer_id join payment p on p.appointment_id=a.id) x),'[]'::jsonb),
 'customers',coalesce((select jsonb_agg(x order by name) from customer x),'[]'::jsonb),
 'services',coalesce((select jsonb_agg(x order by name) from service x),'[]'::jsonb),
 'portfolio',coalesce((select jsonb_agg(x order by title) from portfolio_image x),'[]'::jsonb),
 'blocks',coalesce((select jsonb_agg(x order by starts_at) from schedule_block x),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(x order by created_at desc) from appointment_status_history x),'[]'::jsonb),
 'payment_history',coalesce((select jsonb_agg(x order by created_at desc) from payment_history x),'[]'::jsonb))
$$;

create function app_command(p_action text,p_data jsonb,p_admin boolean default false) returns jsonb language plpgsql as $$
declare s service; a appointment; c customer; cfg salon_settings; sid uuid; aid uuid; t timestamptz; old_t timestamptz; p payment; v_phone text;
begin
 select * into cfg from salon_settings limit 1;
 select id into sid from staff where active order by id limit 1;
 perform 1 from staff where id=sid for update;
 if p_action='book' then
   select * into s from service where id=(p_data->>'service_id')::uuid and active;
   if not found then raise exception 'Ese servicio ya no está disponible.'; end if;
   if not p_admin and ((p_data->>'expected_price')::int is distinct from s.price or (p_data->>'expected_duration')::int is distinct from s.duration_minutes) then
     raise exception 'El precio o la duración cambiaron. Actualiza el servicio y revisa tu reserva antes de confirmar.';
   end if;
   t:=(p_data->>'starts_at')::timestamptz;
   if not exists(select 1 from available_slots(s.id,(t at time zone 'America/Costa_Rica')::date,null,p_admin) z where z.starts_at=t) then
     raise exception 'El horario ya no está disponible. Elige otro.'; end if;
   v_phone:=p_data->>'phone';
   select * into c from customer where salon_id=s.salon_id and phone=v_phone;
   if c.id is null then
     insert into customer(salon_id,name,phone,email) values(s.salon_id,p_data->>'name',v_phone,nullif(p_data->>'email','')) returning * into c;
   end if;
   insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,starts_at,ends_at)
    values(sid,c.id,s.id,p_data->>'name',s.name,s.price,s.duration_minutes,t,t+s.duration_minutes*interval '1 minute') returning id into aid;
   insert into payment(appointment_id,amount) values(aid,s.price);
   insert into appointment_status_history(appointment_id,action,actor,new_starts_at) values(aid,'confirmed',case when p_admin then 'admin' else 'phone' end,t);
   return jsonb_build_object('id',aid);
 end if;
 if p_action in ('cancel','reschedule','review','status','payment','notes') then
   select * into a from appointment where id=(p_data->>'id')::uuid for update;
   if a.id is null then raise exception 'No encontramos esa cita.'; end if;
   if not p_admin and not exists(select 1 from customer where id=a.customer_id and phone=p_data->>'phone') then
     raise exception 'No encontramos esa cita para este teléfono.'; end if;
   if p_action in ('cancel','reschedule') then
     if a.status<>'confirmed' then raise exception 'La cita ya no está confirmada.'; end if;
     if not p_admin and a.starts_at<now()+cfg.cancellation_hours*interval '1 hour' then raise exception 'El plazo para cambiar tu cita venció. Contacta al salón por WhatsApp.'; end if;
     old_t:=a.starts_at;
     if p_action='cancel' then update appointment set status='cancelled' where id=a.id;
     else
       t:=(p_data->>'starts_at')::timestamptz;
       if not exists(select 1 from available_slots(a.service_id,(t at time zone 'America/Costa_Rica')::date,a.id,p_admin) z where z.starts_at=t) then
         raise exception 'El horario ya no está disponible. Elige otro.'; end if;
       update appointment set starts_at=t,ends_at=t+a.duration_minutes*interval '1 minute' where id=a.id;
     end if;
     insert into appointment_status_history(appointment_id,action,actor,old_starts_at,new_starts_at)
       values(a.id,p_action,case when p_admin then 'admin' else 'phone' end,old_t,case when p_action='reschedule' then t else null end);
   elsif p_action='review' then
     if a.status<>'completed' then raise exception 'Puedes calificar cuando la cita esté completada.'; end if;
     insert into survey_response(appointment_id,rating,comment,public_name) values(a.id,(p_data->>'rating')::int,coalesce(p_data->>'comment',''),p_data->>'public_name');
   elsif not p_admin then raise exception 'Acceso privado.';
   elsif p_action='status' then
     if a.status<>'confirmed' then raise exception 'Esta cita ya tiene un estado final.'; end if;
     update appointment set status=p_data->>'status',completed_at=case when p_data->>'status'='completed' then now() else null end where id=a.id;
     insert into appointment_status_history(appointment_id,action,actor) values(a.id,p_data->>'status','admin');
   elsif p_action='payment' then
     select * into p from payment where appointment_id=a.id for update;
     insert into payment_history(payment_id,old_status,new_status,amount,method) values(p.id,p.status,p_data->>'status',p.amount,coalesce(p_data->>'method',''));
     update payment set status=p_data->>'status',method=coalesce(p_data->>'method',''),paid_at=case when p_data->>'status'='paid' then coalesce(p.paid_at,now()) else null end where id=p.id;
   elsif p_action='notes' then update appointment set notes=p_data->>'notes' where id=a.id;
   end if;
   return jsonb_build_object('id',a.id);
 end if;
 if not p_admin then raise exception 'Acceso privado.'; end if;
 if p_action='service' then
   insert into service(id,salon_id,category_id,name,description,price,duration_minutes,image_url,active)
   values(coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid()),cfg.salon_id,(p_data->>'category_id')::uuid,p_data->>'name',p_data->>'description',(p_data->>'price')::int,(p_data->>'duration_minutes')::int,coalesce(p_data->>'image_url',''),(p_data->>'active')::boolean)
   on conflict(id) do update set category_id=excluded.category_id,name=excluded.name,description=excluded.description,price=excluded.price,duration_minutes=excluded.duration_minutes,image_url=excluded.image_url,active=excluded.active;
 elsif p_action='category' then
   insert into service_category(id,salon_id,name) values(coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid()),cfg.salon_id,p_data->>'name') on conflict(id) do update set name=excluded.name;
 elsif p_action='block' then
   insert into schedule_block(staff_id,starts_at,ends_at,reason) values(sid,(p_data->>'starts_at')::timestamptz,(p_data->>'ends_at')::timestamptz,p_data->>'reason');
 elsif p_action='unblock' then delete from schedule_block where id=(p_data->>'id')::uuid;
 elsif p_action='hours' then
   -- Prevent schedule edits from invalidating existing future appointments.
   if exists(select 1 from appointment where staff_id=sid and status='confirmed' and starts_at>now()
      and extract(dow from starts_at at time zone 'America/Costa_Rica')=(p_data->>'weekday')::int
      and (not (p_data->>'active')::boolean or (starts_at at time zone 'America/Costa_Rica')::time<(p_data->>'opens')::time or (ends_at at time zone 'America/Costa_Rica')::time>(p_data->>'closes')::time)) then
      raise exception 'El cambio deja citas fuera de horario. Reprográmalas o cancélalas primero.';
   end if;
   update business_hours set opens=(p_data->>'opens')::time,closes=(p_data->>'closes')::time,active=(p_data->>'active')::boolean where staff_id=sid and weekday=(p_data->>'weekday')::int;
 elsif p_action='settings' then
   update salon_settings set min_notice_hours=(p_data->>'min_notice_hours')::int,horizon_days=(p_data->>'horizon_days')::int,slot_minutes=(p_data->>'slot_minutes')::int,cancellation_hours=(p_data->>'cancellation_hours')::int,policy=p_data->>'policy' where salon_id=cfg.salon_id;
   update salon set name=p_data->>'name',description=p_data->>'description',phone=p_data->>'phone',address=p_data->>'address',instagram=p_data->>'instagram',logo_url=p_data->>'logo_url',hero_url=p_data->>'hero_url',map_url=p_data->>'map_url' where id=cfg.salon_id;
 elsif p_action='portfolio' then
   insert into portfolio_image(id,salon_id,service_id,category_id,url,title,description,featured,active,consent_confirmed)
   values(coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid()),cfg.salon_id,nullif(p_data->>'service_id','')::uuid,nullif(p_data->>'category_id','')::uuid,p_data->>'url',p_data->>'title',p_data->>'description',(p_data->>'featured')::boolean,(p_data->>'active')::boolean,(p_data->>'consent_confirmed')::boolean)
   on conflict(id) do update set service_id=excluded.service_id,category_id=excluded.category_id,url=excluded.url,title=excluded.title,description=excluded.description,featured=excluded.featured,active=excluded.active,consent_confirmed=excluded.consent_confirmed;
 elsif p_action='delete_image' then delete from portfolio_image where id=(p_data->>'id')::uuid;
 elsif p_action='customer' then update customer set name=p_data->>'name',email=nullif(p_data->>'email',''),notes=p_data->>'notes' where id=(p_data->>'id')::uuid;
 else raise exception 'Acción no disponible.';
 end if;
 return jsonb_build_object('ok',true);
end $$;

-- Public visitors cannot query private tables or invoke privileged functions directly.
do $$ declare tab text; fn record; begin
 foreach tab in array array['salon','salon_settings','staff','service_category','service','business_hours','customer','appointment','schedule_block','appointment_status_history','payment','payment_history','portfolio_image','survey_response','admin_user','admin_session','rate_limit'] loop
   execute format('alter table %I enable row level security',tab);
 end loop;
 for fn in select oid::regprocedure::text sig from pg_proc where pronamespace='public'::regnamespace and proname in ('app_public','app_phone','app_admin','app_command','app_limit','available_slots','guard_schedule') loop
   execute 'revoke all on function '||fn.sig||' from public';
   if exists(select 1 from pg_roles where rolname='service_role') then execute 'grant execute on function '||fn.sig||' to service_role'; end if;
 end loop;
 if exists(select 1 from pg_roles where rolname='service_role') then grant all on all tables in schema public to service_role; end if;
end $$;
