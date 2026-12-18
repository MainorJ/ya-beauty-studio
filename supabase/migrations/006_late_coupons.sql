-- Después de 004. No recarga datos; puede ejecutarse de nuevo.
begin;
alter table appointment_status_history add column if not exists details jsonb not null default '{}';

-- A quote does not consume a use. Final writes are serialized by app_command.
create or replace function coupon_quote_amount(p_service uuid,p_code text,p_subtotal int)
returns jsonb language plpgsql stable as $$
declare c coupon; reduction int;
begin
 if p_subtotal is null or p_subtotal<0 then raise exception 'El precio de la reserva no es válido.'; end if;
 if coalesce(trim(p_code),'')='' then return jsonb_build_object('subtotal',p_subtotal,'discount',0,'total',p_subtotal,'code',''); end if;
 select * into c from coupon where code=upper(trim(p_code));
 if not found then raise exception 'El cupón no es válido.'; end if;
 if not c.active then raise exception 'El cupón está desactivado.'; end if;
 if now()<c.starts_at or now()>=c.ends_at then raise exception 'El cupón no está vigente.'; end if;
 if not exists(select 1 from coupon_service where coupon_id=c.id and service_id=p_service) then raise exception 'Este cupón no aplica a ese servicio.'; end if;
 if c.max_uses is not null and (select count(*) from service_booking where coupon_id=c.id)>=c.max_uses then raise exception 'El cupón agotó sus usos disponibles.'; end if;
 reduction:=least(p_subtotal,case when c.discount_type='fixed' then c.value else floor(p_subtotal::numeric*c.value/100)::int end);
 return jsonb_build_object('subtotal',p_subtotal,'discount',reduction,'total',p_subtotal-reduction,'code',c.code,'coupon_id',c.id);
end $$;

create or replace function coupon_quote(p_service uuid,p_code text) returns jsonb language plpgsql stable as $$
declare s service;
begin
 select * into s from service where id=p_service and active;
 if not found then raise exception 'Ese servicio no está disponible.'; end if;
 return coupon_quote_amount(s.id,p_code,s.price);
end $$;

create or replace function appointment_coupon_eligible(p_id uuid) returns boolean language sql stable as $$
 select exists(
  select 1 from appointment a left join service_booking b on b.id=a.booking_id
  join payment p on p.appointment_id=coalesce(b.first_appointment_id,a.id)
  where a.id=p_id and a.status='confirmed' and a.starts_at>now() and p.status='pending'
   and b.coupon_id is null and coalesce(b.coupon_code,'')='' and coalesce(b.discount,0)=0
   and not exists(select 1 from appointment other where other.booking_id=b.id and other.status<>'cancelled'
    and (other.status<>'confirmed' or other.starts_at<=now()))
 )
$$;

create or replace function appointment_coupon_quote(p_id uuid,p_code text,p_phone text default null,p_admin boolean default false)
returns jsonb language plpgsql stable as $$
declare a appointment; b service_booking;
begin
 select * into a from appointment where id=p_id;
 if not found or (not p_admin and not exists(select 1 from customer where id=a.customer_id and phone=p_phone)) then
  raise exception 'No encontramos esa cita para este teléfono.';
 end if;
 select * into b from service_booking where id=a.booking_id;
 if b.coupon_id is not null or coalesce(b.coupon_code,'')<>'' or coalesce(b.discount,0)>0 then raise exception 'Esta reserva ya tiene un cupón. No se pueden acumular descuentos.'; end if;
 if not appointment_coupon_eligible(a.id) then raise exception 'Solo puedes aplicar un cupón a una cita pendiente de pago y antes de comenzar el servicio o paquete.'; end if;
 if coalesce(trim(p_code),'')='' then raise exception 'Ingresa un código promocional.'; end if;
 return coupon_quote_amount(a.service_id,p_code,coalesce(b.subtotal,a.price));
end $$;

do $$ begin
 if to_regprocedure('app_command_before_late_coupon(text,jsonb,boolean)') is null then
  alter function app_command(text,jsonb,boolean) rename to app_command_before_late_coupon;
 end if;
end $$;

create or replace function app_command(p_action text,p_data jsonb,p_admin boolean default false) returns jsonb language plpgsql as $$
declare a appointment; b service_booking; p payment; q jsonb; old_total int; bid uuid;
begin
 -- Same lock order for booking, coupon limits, payment and cancellations.
 -- Quote endpoints are read-only; every final command rechecks under this lock.
 perform 1 from staff order by id for update;
 if p_action<>'apply_coupon' then return app_command_before_late_coupon(p_action,p_data,p_admin); end if;
 select * into a from appointment where id=(p_data->>'id')::uuid for update;
 if not found or (not p_admin and not exists(select 1 from customer where id=a.customer_id and phone=p_data->>'phone')) then
  raise exception 'No encontramos esa cita para este teléfono.';
 end if;
 select * into b from service_booking where id=a.booking_id for update;
 -- Retrying a successful request never consumes another use or adds history.
 if b.coupon_id is not null and b.coupon_code=upper(trim(p_data->>'coupon_code')) and b.total=(p_data->>'expected_total')::int then
  return jsonb_build_object('id',a.id,'booking_id',b.id,'total',b.total,'coupon_code',b.coupon_code);
 end if;
 select * into p from payment where appointment_id=coalesce(b.first_appointment_id,a.id) for update;
 q:=appointment_coupon_quote(a.id,p_data->>'coupon_code',p_data->>'phone',p_admin);
 if (p_data->>'expected_total')::int is distinct from (q->>'total')::int then raise exception 'El descuento cambió. Revisa el total antes de confirmar.'; end if;
 old_total:=coalesce(b.total,a.price);
 bid:=b.id;
 if bid is null then
  -- Individual appointments created before packages keep their existing payment.
  insert into service_booking(customer_id,service_id,service_name,session_count,min_interval_days,horizon_days,reschedule_free_hours,late_reschedule_fee,policy,subtotal,discount,total,coupon_id,coupon_code,first_appointment_id)
  select a.customer_id,a.service_id,a.service_name,1,0,cfg.horizon_days,0,0,'',a.price,(q->>'discount')::int,(q->>'total')::int,(q->>'coupon_id')::uuid,q->>'code',a.id from salon_settings cfg limit 1
  returning id into bid;
  update appointment set booking_id=bid where id=a.id;
 else
  update service_booking set discount=(q->>'discount')::int,total=(q->>'total')::int,coupon_id=(q->>'coupon_id')::uuid,coupon_code=q->>'code' where id=bid;
 end if;
 update appointment set price=(q->>'total')::int where booking_id=bid;
 update payment set amount=(q->>'total')::int where id=p.id;
 insert into payment_history(payment_id,old_status,new_status,amount,method) values(p.id,p.status,p.status,(q->>'total')::int,p.method);
 insert into appointment_status_history(appointment_id,action,actor,details)
 values(a.id,'coupon_applied',case when p_admin then 'admin' else 'phone' end,
  jsonb_build_object('booking_id',bid,'coupon_code',q->>'code','subtotal',(q->>'subtotal')::int,'discount',(q->>'discount')::int,'old_total',old_total,'total',(q->>'total')::int));
 return jsonb_build_object('id',a.id,'booking_id',bid,'total',(q->>'total')::int,'coupon_code',q->>'code');
end $$;

-- Extend the current projections without dropping fields from 004.
do $$ begin
 if to_regprocedure('app_phone_before_late_coupon(text)') is null then alter function app_phone(text) rename to app_phone_before_late_coupon; end if;
 if to_regprocedure('app_admin_before_late_coupon()') is null then alter function app_admin() rename to app_admin_before_late_coupon; end if;
end $$;
create or replace function app_phone(p_phone text) returns jsonb language sql stable as $$
 select coalesce(jsonb_agg(item||jsonb_build_object(
  'coupon_eligible',appointment_coupon_eligible((item->>'id')::uuid),
  'payment_status',(select p.status from appointment a left join service_booking b on b.id=a.booking_id join payment p on p.appointment_id=coalesce(b.first_appointment_id,a.id) where a.id=(item->>'id')::uuid)
 ) order by item->>'starts_at' desc),'[]'::jsonb)
 from jsonb_array_elements(app_phone_before_late_coupon(p_phone)) item
$$;
create or replace function app_admin() returns jsonb language sql stable as $$
 select data||jsonb_build_object('appointments',(
  select coalesce(jsonb_agg(item||jsonb_build_object('coupon_eligible',appointment_coupon_eligible((item->>'id')::uuid)) order by item->>'starts_at'),'[]'::jsonb)
  from jsonb_array_elements(data->'appointments') item
 )) from (select app_admin_before_late_coupon() data) src
$$;

do $$ declare fn record; begin
 for fn in select oid::regprocedure::text sig from pg_proc where pronamespace='public'::regnamespace and proname in
 ('app_command','app_command_before_late_coupon','coupon_quote','coupon_quote_amount','appointment_coupon_quote','appointment_coupon_eligible','app_phone','app_phone_before_late_coupon','app_admin','app_admin_before_late_coupon') loop
  execute 'revoke all on function '||fn.sig||' from public';
  if exists(select 1 from pg_roles where rolname='anon') then execute 'revoke all on function '||fn.sig||' from anon,authenticated'; end if;
  if exists(select 1 from pg_roles where rolname='service_role') then execute 'grant execute on function '||fn.sig||' to service_role'; end if;
 end loop;
end $$;
commit;
