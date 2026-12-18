-- Aplicar después de 003. No borra ni vuelve a cargar datos. Repetible.
begin;
alter table service add column if not exists session_count int not null default 1 check(session_count between 1 and 12);
alter table service add column if not exists min_interval_days int not null default 15 check(min_interval_days between 1 and 365);
alter table service add column if not exists package_horizon_days int not null default 180 check(package_horizon_days between 1 and 365);
alter table service add column if not exists reschedule_free_hours int not null default 48 check(reschedule_free_hours between 0 and 720);
alter table service add column if not exists late_reschedule_fee int not null default 5000 check(late_reschedule_fee between 0 and 10000000);
alter table service add column if not exists session_policy text not null default '';

create table if not exists coupon (
 id uuid primary key default gen_random_uuid(), code text not null unique check(code ~ '^[A-Z0-9_-]{3,30}$'),
 discount_type text not null check(discount_type in ('percent','fixed')), value int not null check(value>0),
 starts_at timestamptz not null, ends_at timestamptz not null check(ends_at>starts_at),
 max_uses int check(max_uses>0), active boolean not null default true,
 check(discount_type<>'percent' or value<=100)
);
create table if not exists coupon_service (
 coupon_id uuid references coupon(id) on delete cascade, service_id uuid references service(id), primary key(coupon_id,service_id)
);
create table if not exists service_booking (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references customer(id), service_id uuid not null references service(id),
 service_name text not null, session_count int not null check(session_count between 1 and 12),
 min_interval_days int not null, horizon_days int not null, reschedule_free_hours int not null, late_reschedule_fee int not null,
 policy text not null, subtotal int not null check(subtotal>=0), discount int not null check(discount>=0),
 total int not null check(total>=0 and total=subtotal-discount), coupon_id uuid references coupon(id), coupon_code text,
 first_appointment_id uuid references appointment(id), request_key uuid unique, request_data jsonb,
 created_at timestamptz not null default now()
);
alter table appointment add column if not exists booking_id uuid references service_booking(id);
alter table appointment add column if not exists session_number int not null default 1 check(session_number between 1 and 12);
create unique index if not exists appointment_booking_session on appointment(booking_id,session_number) where booking_id is not null;
create index if not exists booking_coupon_uses on service_booking(coupon_id);
create table if not exists session_charge (
 id uuid primary key default gen_random_uuid(), appointment_id uuid not null references appointment(id),
 amount int not null check(amount>0), status text not null default 'pending' check(status in ('pending','paid')),
 method text not null default '', paid_at timestamptz, created_at timestamptz not null default now(),
 check((status='paid')=(paid_at is not null))
);
create table if not exists session_charge_history (
 id uuid primary key default gen_random_uuid(), charge_id uuid not null references session_charge(id),
 old_status text, new_status text not null, amount int not null, method text not null, created_at timestamptz not null default now()
);
create index if not exists session_charge_appointment on session_charge(appointment_id,status);
do $$ begin
 if to_regprocedure('app_command_legacy(text,jsonb,boolean)') is null then
   alter function app_command(text,jsonb,boolean) rename to app_command_legacy;
 end if;
end $$;

create or replace function coupon_quote(p_service uuid,p_code text) returns jsonb language plpgsql stable as $$
declare s service; c coupon; reduction int;
begin
 select * into s from service where id=p_service and active;
 if not found then raise exception 'Ese servicio no está disponible.'; end if;
 if coalesce(trim(p_code),'')='' then return jsonb_build_object('subtotal',s.price,'discount',0,'total',s.price,'code',''); end if;
 select * into c from coupon where code=upper(trim(p_code));
 if not found then raise exception 'El cupón no es válido.'; end if;
 if not c.active then raise exception 'El cupón está desactivado.'; end if;
 if now()<c.starts_at or now()>=c.ends_at then raise exception 'El cupón no está vigente.'; end if;
 if not exists(select 1 from coupon_service where coupon_id=c.id and service_id=s.id) then raise exception 'Este cupón no aplica a ese servicio.'; end if;
 if c.max_uses is not null and (select count(*) from service_booking where coupon_id=c.id)>=c.max_uses then raise exception 'El cupón agotó sus usos disponibles.'; end if;
 reduction:=least(s.price,case when c.discount_type='fixed' then c.value else floor(s.price::numeric*c.value/100)::int end);
 return jsonb_build_object('subtotal',s.price,'discount',reduction,'total',s.price-reduction,'code',c.code,'coupon_id',c.id);
end $$;

create or replace function guard_package_session() returns trigger language plpgsql as $$
declare b service_booking; d date;
begin
 if new.booking_id is null then return new; end if;
 select * into b from service_booking where id=new.booking_id;
 if new.customer_id<>b.customer_id or new.service_id<>b.service_id then raise exception 'La sesión debe corresponder a la clienta y al servicio del paquete.'; end if;
 if new.session_number>b.session_count then raise exception 'Número de sesión inválido.'; end if;
 if new.status<>'confirmed' then return new; end if;
 d:=(new.starts_at at time zone 'America/Costa_Rica')::date;
 if exists(select 1 from appointment a where a.booking_id=b.id and a.id<>new.id and a.status<>'cancelled' and
   ((a.session_number<new.session_number and (a.starts_at at time zone 'America/Costa_Rica')::date>d-b.min_interval_days)
    or (a.session_number>new.session_number and (a.starts_at at time zone 'America/Costa_Rica')::date<d+b.min_interval_days))) then
   raise exception 'Respeta la separación mínima entre sesiones. Revisa la sesión anterior y la siguiente.';
 end if;
 return new;
end $$;
drop trigger if exists package_session_guard on appointment;
create trigger package_session_guard before insert or update of starts_at,status,booking_id,session_number on appointment
 for each row execute function guard_package_session();

create or replace function available_slots(p_service uuid,p_day date,p_exclude uuid default null,p_admin boolean default false)
returns table(starts_at timestamptz) language plpgsql stable as $$
declare dur int; gap int; sid uuid; cfg salon_settings; s service; a appointment; b service_booking; horizon int;
 local_day date:=(now() at time zone 'America/Costa_Rica')::date;
begin
 select * into cfg from salon_settings limit 1;
 select * into s from service where id=p_service and active;
 dur:=s.duration_minutes; gap:=s.buffer_minutes;
 horizon:=case when s.session_count>1 then s.package_horizon_days else cfg.horizon_days end;
 if p_exclude is not null then
  select * into a from appointment where id=p_exclude and service_id=p_service and status='confirmed';
  dur:=a.duration_minutes; gap:=a.buffer_minutes;
  select * into b from service_booking where id=a.booking_id;
  if b.session_count>1 then horizon:=b.horizon_days; end if;
  if b.session_count>1 and exists(select 1 from appointment other where other.booking_id=b.id and other.id<>a.id and other.status<>'cancelled' and
   ((other.session_number<a.session_number and (other.starts_at at time zone 'America/Costa_Rica')::date>p_day-b.min_interval_days)
    or (other.session_number>a.session_number and (other.starts_at at time zone 'America/Costa_Rica')::date<p_day+b.min_interval_days))) then return; end if;
 end if;
 if dur is null or p_day<local_day or p_day>local_day+horizon then return; end if;
 select id into sid from staff where active order by id limit 1;
 return query select t.slot from business_hours h cross join lateral generate_series(
  (p_day+h.opens) at time zone 'America/Costa_Rica',((p_day+h.closes) at time zone 'America/Costa_Rica')-(dur+gap)*interval '1 minute',cfg.slot_minutes*interval '1 minute') t(slot)
 where h.staff_id=sid and h.active and h.weekday=extract(dow from p_day)
 and t.slot>=now()+case when p_admin then interval '0 hours' else cfg.min_notice_hours*interval '1 hour' end
 and not exists(select 1 from appointment x where x.staff_id=sid and (x.status='confirmed' or (x.status='completed' and x.buffer_minutes>0))
  and (p_exclude is null or x.id<>p_exclude) and tstzrange(x.starts_at,x.occupied_until,'[)') && tstzrange(t.slot,t.slot+(dur+gap)*interval '1 minute','[)'))
 and not exists(select 1 from schedule_block x where x.staff_id=sid and tstzrange(x.starts_at,x.ends_at,'[)') && tstzrange(t.slot,t.slot+(dur+gap)*interval '1 minute','[)'));
end $$;

create or replace function app_command(p_action text,p_data jsonb,p_admin boolean default false) returns jsonb language plpgsql as $$
declare s service; a appointment; b service_booking; c customer; cfg salon_settings; sid uuid; bid uuid; aid uuid; first_id uuid;
 times jsonb; item jsonb; q jsonb; previous_t timestamptz; t timestamptz; idx int:=0; ids jsonb:='[]'; cid uuid; charge session_charge; old_t timestamptz;
begin
 select * into cfg from salon_settings limit 1;
 select id into sid from staff where active order by id limit 1;
 perform 1 from staff where id=sid for update;
 if p_action='book' then
  if p_data ? 'request_key' then
   select * into b from service_booking where request_key=(p_data->>'request_key')::uuid;
   if found then
    if b.request_data is distinct from p_data then raise exception 'Esta solicitud ya fue utilizada. Revisa Mis citas antes de volver a reservar.'; end if;
    return jsonb_build_object('id',b.first_appointment_id,'booking_id',b.id,'total',b.total);
   end if;
  end if;
  select * into s from service where id=(p_data->>'service_id')::uuid and active;
  if not found then raise exception 'Ese servicio ya no está disponible.'; end if;
  if not p_admin and ((p_data->>'expected_price')::int is distinct from s.price or (p_data->>'expected_duration')::int is distinct from s.duration_minutes) then
   raise exception 'El precio o la duración cambiaron. Actualiza el servicio y revisa tu reserva antes de confirmar.'; end if;
  if p_data ? 'expected_sessions' and (p_data->>'expected_sessions')::int<>s.session_count then raise exception 'La cantidad de sesiones cambió. Revisa el servicio.'; end if;
  if s.session_count>1 and not p_admin and (not coalesce((p_data->>'package_consent')::boolean,false) or p_data->>'expected_policy' is distinct from s.session_policy
     or (p_data->>'expected_interval')::int is distinct from s.min_interval_days or (p_data->>'expected_free_hours')::int is distinct from s.reschedule_free_hours
     or (p_data->>'expected_late_fee')::int is distinct from s.late_reschedule_fee) then raise exception 'Revisa y acepta las condiciones actuales del paquete.'; end if;
  times:=coalesce(p_data->'starts_at_list',jsonb_build_array(p_data->>'starts_at'));
  if jsonb_typeof(times)<>'array' or jsonb_array_length(times)<>s.session_count then raise exception 'Elige una fecha para cada sesión del paquete.'; end if;
  q:=coupon_quote(s.id,coalesce(p_data->>'coupon_code',''));
  if coalesce(p_data->>'coupon_code','')<>'' and (p_data->>'expected_total')::int is distinct from (q->>'total')::int then raise exception 'El descuento cambió. Revisa el total antes de confirmar.'; end if;
  select * into c from customer where salon_id=s.salon_id and phone=p_data->>'phone';
  if c.id is null then insert into customer(salon_id,name,phone,email) values(s.salon_id,p_data->>'name',p_data->>'phone',nullif(p_data->>'email','')) returning * into c; end if;
  insert into service_booking(customer_id,service_id,service_name,session_count,min_interval_days,horizon_days,reschedule_free_hours,late_reschedule_fee,policy,subtotal,discount,total,coupon_id,coupon_code,request_key,request_data)
  values(c.id,s.id,s.name,s.session_count,s.min_interval_days,case when s.session_count>1 then s.package_horizon_days else cfg.horizon_days end,s.reschedule_free_hours,s.late_reschedule_fee,s.session_policy,s.price,(q->>'discount')::int,(q->>'total')::int,(q->>'coupon_id')::uuid,nullif(q->>'code',''),(p_data->>'request_key')::uuid,p_data) returning id into bid;
  for item in select value from jsonb_array_elements(times) loop
   idx:=idx+1; t:=(item#>>'{}')::timestamptz;
   if idx=1 and (t at time zone 'America/Costa_Rica')::date>(now() at time zone 'America/Costa_Rica')::date+cfg.horizon_days then raise exception 'La primera sesión no está disponible dentro del plazo de reserva.'; end if;
   if previous_t is not null and (t at time zone 'America/Costa_Rica')::date<(previous_t at time zone 'America/Costa_Rica')::date+s.min_interval_days then raise exception 'Respeta la separación mínima entre sesiones.'; end if;
   if not exists(select 1 from available_slots(s.id,(t at time zone 'America/Costa_Rica')::date,null,p_admin) z where z.starts_at=t) then raise exception 'Una fecha ya no está disponible. Revisa tus sesiones; no se guardó una reserva parcial.'; end if;
   insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,buffer_minutes,starts_at,ends_at,booking_id,session_number)
   values(sid,c.id,s.id,p_data->>'name',s.name,(q->>'total')::int,s.duration_minutes,s.buffer_minutes,t,t+s.duration_minutes*interval '1 minute',bid,idx) returning id into aid;
   if idx=1 then first_id:=aid; end if;
   ids:=ids||jsonb_build_array(aid); previous_t:=t;
   insert into appointment_status_history(appointment_id,action,actor,new_starts_at) values(aid,'confirmed',case when p_admin then 'admin' else 'phone' end,t);
  end loop;
  update service_booking set first_appointment_id=first_id where id=bid;
  insert into payment(appointment_id,amount) values(first_id,(q->>'total')::int);
  return jsonb_build_object('id',first_id,'booking_id',bid,'appointment_ids',ids,'total',(q->>'total')::int);
 end if;
 if p_action='coupon' then
  if not p_admin then raise exception 'Acceso privado.'; end if;
  if jsonb_array_length(p_data->'service_ids')=0 then raise exception 'Selecciona al menos un servicio.'; end if;
  cid:=coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid());
  insert into coupon(id,code,discount_type,value,starts_at,ends_at,max_uses,active)
   values(cid,upper(trim(p_data->>'code')),p_data->>'discount_type',(p_data->>'value')::int,(p_data->>'starts_at')::timestamptz,(p_data->>'ends_at')::timestamptz,(p_data->>'max_uses')::int,(p_data->>'active')::boolean)
   on conflict(id) do update set code=excluded.code,discount_type=excluded.discount_type,value=excluded.value,starts_at=excluded.starts_at,ends_at=excluded.ends_at,max_uses=excluded.max_uses,active=excluded.active;
  delete from coupon_service where coupon_id=cid;
  insert into coupon_service(coupon_id,service_id) select distinct cid,(value#>>'{}')::uuid from jsonb_array_elements(p_data->'service_ids');
  return jsonb_build_object('id',cid);
 end if;
 if p_action='charge_payment' then
  if not p_admin then raise exception 'Acceso privado.'; end if;
  select * into charge from session_charge where id=(p_data->>'id')::uuid for update;
  if not found then raise exception 'Cargo no encontrado.'; end if;
  insert into session_charge_history(charge_id,old_status,new_status,amount,method) values(charge.id,charge.status,p_data->>'status',charge.amount,coalesce(p_data->>'method',''));
  update session_charge set status=p_data->>'status',method=coalesce(p_data->>'method',''),paid_at=case when p_data->>'status'='paid' then coalesce(paid_at,now()) else null end where id=charge.id;
  return jsonb_build_object('ok',true);
 end if;
 if p_action='service' then
  if not p_admin then raise exception 'Acceso privado.'; end if;
  if coalesce((p_data->>'session_count')::int,1)>1 and ((p_data->>'session_count')::int-1)*coalesce((p_data->>'min_interval_days')::int,15)>=coalesce((p_data->>'package_horizon_days')::int,180) then raise exception 'Amplía el plazo de planificación para que quepan todas las sesiones.'; end if;
  p_data:=p_data||jsonb_build_object('id',coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid()));
  perform app_command_legacy(p_action,p_data,p_admin);
  update service set session_count=coalesce((p_data->>'session_count')::int,session_count),min_interval_days=coalesce((p_data->>'min_interval_days')::int,min_interval_days),
   package_horizon_days=coalesce((p_data->>'package_horizon_days')::int,package_horizon_days),reschedule_free_hours=coalesce((p_data->>'reschedule_free_hours')::int,reschedule_free_hours),
   late_reschedule_fee=coalesce((p_data->>'late_reschedule_fee')::int,late_reschedule_fee),session_policy=coalesce(p_data->>'session_policy',session_policy)
  where id=(p_data->>'id')::uuid;
  return jsonb_build_object('ok',true);
 end if;
 if p_action in ('reschedule','payment') then
  select * into a from appointment where id=(p_data->>'id')::uuid for update;
  select * into b from service_booking where id=a.booking_id;
  if p_action='payment' and b.id is not null then
   return app_command_legacy(p_action,p_data||jsonb_build_object('id',b.first_appointment_id),p_admin);
  end if;
  if p_action='reschedule' and b.session_count>1 then
   if not p_admin and not exists(select 1 from customer where id=a.customer_id and phone=p_data->>'phone') then raise exception 'No encontramos esa cita para este teléfono.'; end if;
   if a.status<>'confirmed' or a.starts_at<=now() then raise exception 'Esta sesión ya no se puede reprogramar.'; end if;
   t:=(p_data->>'starts_at')::timestamptz; old_t:=a.starts_at;
   if t=old_t then return jsonb_build_object('id',a.id); end if;
   if not p_admin and old_t<now()+b.reschedule_free_hours*interval '1 hour' and b.late_reschedule_fee>0
    and not coalesce((p_data->>'accept_late_fee')::boolean,false) then raise exception 'Acepta el cargo por reprogramación antes de continuar.'; end if;
   if not exists(select 1 from available_slots(a.service_id,(t at time zone 'America/Costa_Rica')::date,a.id,p_admin) z where z.starts_at=t) then raise exception 'La fecha no está disponible o no respeta la separación entre sesiones.'; end if;
   update appointment set starts_at=t,ends_at=t+a.duration_minutes*interval '1 minute' where id=a.id;
   insert into appointment_status_history(appointment_id,action,actor,old_starts_at,new_starts_at) values(a.id,'reschedule',case when p_admin then 'admin' else 'phone' end,old_t,t);
   if not p_admin and old_t<now()+b.reschedule_free_hours*interval '1 hour' and b.late_reschedule_fee>0 then
    insert into session_charge(appointment_id,amount) values(a.id,b.late_reschedule_fee);
   end if;
   return jsonb_build_object('id',a.id);
  end if;
 end if;
 return app_command_legacy(p_action,p_data,p_admin);
end $$;

create or replace function app_phone(p_phone text) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(x order by starts_at desc),'[]'::jsonb) from (
 select a.id,a.service_id,a.service_name,a.price,a.duration_minutes,a.starts_at,a.ends_at,a.status,a.booking_id,a.session_number,
  coalesce(b.session_count,1) session_count,b.min_interval_days,b.horizon_days,b.reschedule_free_hours,b.late_reschedule_fee,b.policy package_policy,
  b.subtotal,b.discount,b.coupon_code,coalesce(b.total,a.price) package_total,
  coalesce((select sum(amount) from session_charge where appointment_id=a.id and status='pending'),0)::int pending_charges,
  exists(select 1 from survey_response r where r.appointment_id=a.id) reviewed
 from appointment a join customer c on c.id=a.customer_id left join service_booking b on b.id=a.booking_id where c.phone=p_phone
 ) x
$$;
create or replace function app_admin() returns jsonb language sql stable as $$
 select app_public(true)||jsonb_build_object(
 'appointments',coalesce((select jsonb_agg(x order by starts_at) from (
  select a.*,c.phone,c.email,coalesce(b.session_count,1) session_count,b.min_interval_days,b.horizon_days,b.reschedule_free_hours,b.late_reschedule_fee,b.policy package_policy,
   b.subtotal,b.discount,b.coupon_code,coalesce(b.total,a.price) package_total,p.id payment_id,p.amount payment_amount,p.status payment_status,p.method payment_method,p.paid_at,
   exists(select 1 from appointment other where other.booking_id=b.id and other.status<>'cancelled') booking_has_active_sessions
  from appointment a join customer c on c.id=a.customer_id left join service_booking b on b.id=a.booking_id
   left join payment p on p.appointment_id=coalesce(b.first_appointment_id,a.id)) x),'[]'::jsonb),
 'customers',coalesce((select jsonb_agg(x order by name) from customer x),'[]'::jsonb),
 'services',coalesce((select jsonb_agg(x order by name) from service x),'[]'::jsonb),
 'portfolio',coalesce((select jsonb_agg(x order by title) from portfolio_image x),'[]'::jsonb),
 'blocks',coalesce((select jsonb_agg(x order by starts_at) from schedule_block x),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(x order by created_at desc) from appointment_status_history x),'[]'::jsonb),
 'payment_history',coalesce((select jsonb_agg(x order by created_at desc) from payment_history x),'[]'::jsonb),
 'charges',coalesce((select jsonb_agg(x order by created_at desc) from (select f.*,a.customer_name,a.service_name,a.session_number from session_charge f join appointment a on a.id=f.appointment_id) x),'[]'::jsonb),
 'coupons',coalesce((select jsonb_agg(x order by code) from (select c.*,coalesce((select jsonb_agg(service_id) from coupon_service where coupon_id=c.id),'[]'::jsonb) service_ids,(select count(*) from service_booking where coupon_id=c.id) used_count from coupon c) x),'[]'::jsonb))
$$;

do $$ declare tab text; fn record; begin
 foreach tab in array array['coupon','coupon_service','service_booking','session_charge','session_charge_history'] loop
  execute format('alter table %I enable row level security',tab);
  execute format('revoke all on %I from public',tab);
  if exists(select 1 from pg_roles where rolname='anon') then execute format('revoke all on %I from anon,authenticated',tab); end if;
  if exists(select 1 from pg_roles where rolname='service_role') then execute format('grant all on %I to service_role',tab); end if;
 end loop;
 for fn in select oid::regprocedure::text sig from pg_proc where pronamespace='public'::regnamespace and proname in ('app_command','app_command_legacy','app_admin','app_phone','available_slots','coupon_quote','guard_package_session') loop
  execute 'revoke all on function '||fn.sig||' from public';
  if exists(select 1 from pg_roles where rolname='service_role') then execute 'grant execute on function '||fn.sig||' to service_role'; end if;
 end loop;
end $$;
commit;
