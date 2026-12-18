-- Tiempo de preparación o descanso por servicio. Ejecutar UNA VEZ en Supabase.
-- Compatible con la versión anterior de la app: preserva las citas, servicios,
-- pagos y credenciales existentes. Los tiempos ya reservados comienzan en 0.
-- Repetir este archivo es seguro: no carga el catálogo ni reinicia datos.
begin;

alter table public.service add column if not exists buffer_minutes int not null default 0
  check(buffer_minutes between 0 and 720);
alter table public.appointment add column if not exists buffer_minutes int not null default 0
  check(buffer_minutes between 0 and 720);
alter table public.appointment add column if not exists occupied_until timestamptz;
update public.appointment set occupied_until=ends_at+buffer_minutes*interval '1 minute'
  where occupied_until is distinct from ends_at+buffer_minutes*interval '1 minute';
alter table public.appointment alter column occupied_until set not null;
alter table public.appointment drop constraint if exists appointment_occupied_end_check;
alter table public.appointment add constraint appointment_occupied_end_check
  check(occupied_until=ends_at+buffer_minutes*interval '1 minute');
alter table public.appointment drop constraint if exists appointment_no_overlap;
-- Una cita completada que tiene descanso conserva su espacio en la agenda.
-- Las completadas antiguas (sin descanso) mantienen el comportamiento anterior.
alter table public.appointment add constraint appointment_no_overlap exclude using gist
  (staff_id with =, tstzrange(starts_at,occupied_until,'[)') with &&)
  where(status='confirmed' or (status='completed' and buffer_minutes>0));

create or replace function public.guard_schedule() returns trigger language plpgsql as $$
declare local_start timestamp; local_end timestamp;
begin
  perform 1 from staff where id=new.staff_id and active for update;
  if not found then raise exception 'La profesional no está disponible.'; end if;
  if tg_table_name='appointment' then
    new.occupied_until:=new.ends_at+new.buffer_minutes*interval '1 minute';
    if new.status<>'confirmed' then return new; end if;
    local_start:=new.starts_at at time zone 'America/Costa_Rica';
    local_end:=new.occupied_until at time zone 'America/Costa_Rica';
    if not exists(select 1 from business_hours where staff_id=new.staff_id and active and weekday=extract(dow from local_start)
      and local_start::date=local_end::date and local_start::time>=opens and local_end::time<=closes) then
      raise exception 'La cita y su preparación deben caber dentro del horario de atención.';
    end if;
    if exists(select 1 from schedule_block where staff_id=new.staff_id
      and tstzrange(starts_at,ends_at,'[)') && tstzrange(new.starts_at,new.occupied_until,'[)')) then
      raise exception 'Este horario está bloqueado. Elige otro.';
    end if;
  else
    if exists(select 1 from appointment where staff_id=new.staff_id
      and (status='confirmed' or (status='completed' and buffer_minutes>0))
      and tstzrange(starts_at,occupied_until,'[)') && tstzrange(new.starts_at,new.ends_at,'[)')) then
      raise exception 'Hay citas o tiempos de preparación en ese horario. Contacta a las clientas y cancela o reprograma sus citas antes de bloquearlo.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists appointment_guard on public.appointment;
create trigger appointment_guard before insert or update of staff_id,starts_at,ends_at,status,buffer_minutes,occupied_until
  on public.appointment for each row execute function public.guard_schedule();

create or replace function public.available_slots(p_service uuid,p_day date,p_exclude uuid default null,p_admin boolean default false)
returns table(starts_at timestamptz) language plpgsql stable as $$
declare dur int; gap int; total_minutes int; sid uuid; cfg salon_settings;
  local_day date:=(now() at time zone 'America/Costa_Rica')::date;
begin
  select duration_minutes,buffer_minutes into dur,gap from service where id=p_service and active;
  if p_exclude is not null then
    select duration_minutes,buffer_minutes into dur,gap from appointment
      where id=p_exclude and service_id=p_service and status='confirmed';
  end if;
  if dur is null then return; end if;
  total_minutes:=dur+gap;
  select id into sid from staff where active order by id limit 1;
  select * into cfg from salon_settings limit 1;
  if p_day<local_day or p_day>local_day+cfg.horizon_days then return; end if;
  return query
    select t.slot from business_hours h cross join lateral generate_series(
      (p_day+h.opens) at time zone 'America/Costa_Rica',
      ((p_day+h.closes) at time zone 'America/Costa_Rica')-total_minutes*interval '1 minute',
      cfg.slot_minutes*interval '1 minute') as t(slot)
    where h.staff_id=sid and h.active and h.weekday=extract(dow from p_day)
    and t.slot>=now()+case when p_admin then interval '0 hours' else cfg.min_notice_hours*interval '1 hour' end
    and not exists(select 1 from appointment a where a.staff_id=sid
      and (a.status='confirmed' or (a.status='completed' and a.buffer_minutes>0))
      and (p_exclude is null or a.id<>p_exclude)
      and tstzrange(a.starts_at,a.occupied_until,'[)') && tstzrange(t.slot,t.slot+total_minutes*interval '1 minute','[)'))
    and not exists(select 1 from schedule_block b where b.staff_id=sid
      and tstzrange(b.starts_at,b.ends_at,'[)') && tstzrange(t.slot,t.slot+total_minutes*interval '1 minute','[)'));
end $$;

create or replace function app_command(p_action text,p_data jsonb,p_admin boolean default false) returns jsonb language plpgsql as $$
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
   insert into appointment(staff_id,customer_id,service_id,customer_name,service_name,price,duration_minutes,buffer_minutes,starts_at,ends_at)
    values(sid,c.id,s.id,p_data->>'name',s.name,s.price,s.duration_minutes,s.buffer_minutes,t,t+s.duration_minutes*interval '1 minute') returning id into aid;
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
   insert into service(id,salon_id,category_id,name,description,price,duration_minutes,buffer_minutes,image_url,active)
   values(coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid()),cfg.salon_id,(p_data->>'category_id')::uuid,p_data->>'name',p_data->>'description',(p_data->>'price')::int,(p_data->>'duration_minutes')::int,coalesce((p_data->>'buffer_minutes')::int,0),coalesce(p_data->>'image_url',''),(p_data->>'active')::boolean)
   on conflict(id) do update set category_id=excluded.category_id,name=excluded.name,description=excluded.description,price=excluded.price,duration_minutes=excluded.duration_minutes,buffer_minutes=case when p_data ? 'buffer_minutes' then excluded.buffer_minutes else service.buffer_minutes end,image_url=excluded.image_url,active=excluded.active;
 elsif p_action='category' then
   insert into service_category(id,salon_id,name) values(coalesce(nullif(p_data->>'id','')::uuid,gen_random_uuid()),cfg.salon_id,p_data->>'name') on conflict(id) do update set name=excluded.name;
 elsif p_action='block' then
   insert into schedule_block(staff_id,starts_at,ends_at,reason) values(sid,(p_data->>'starts_at')::timestamptz,(p_data->>'ends_at')::timestamptz,p_data->>'reason');
 elsif p_action='unblock' then delete from schedule_block where id=(p_data->>'id')::uuid;
 elsif p_action='hours' then
   -- Prevent schedule edits from invalidating existing future appointments.
   if exists(select 1 from appointment where staff_id=sid and (status='confirmed' or (status='completed' and buffer_minutes>0)) and occupied_until>now()
      and extract(dow from starts_at at time zone 'America/Costa_Rica')=(p_data->>'weekday')::int
      and (not (p_data->>'active')::boolean or (starts_at at time zone 'America/Costa_Rica')::time<(p_data->>'opens')::time or (occupied_until at time zone 'America/Costa_Rica')::time>(p_data->>'closes')::time)) then
      raise exception 'El cambio deja citas o su preparación fuera de horario. Reprográmalas o cancélalas primero.';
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


-- CREATE OR REPLACE conserva los permisos existentes. Se explicitan de nuevo
-- para que ninguna de estas operaciones pueda ejecutarse por visitantes.
do $$ declare fn record; begin
  for fn in select oid::regprocedure::text sig from pg_proc
    where pronamespace='public'::regnamespace and proname in ('app_command','available_slots','guard_schedule') loop
    execute 'revoke all on function '||fn.sig||' from public';
    if exists(select 1 from pg_roles where rolname='service_role') then
      execute 'grant execute on function '||fn.sig||' to service_role';
    end if;
  end loop;
end $$;
commit;
