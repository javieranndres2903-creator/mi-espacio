create table if not exists public.blocked_slots (
  especialista text not null
    check (especialista in ('Especialista 1', 'Especialista 2', 'Especialista 3')),
  fecha date not null,
  hora smallint not null check (hora between 0 and 23),
  created_at timestamptz not null default now(),
  hold_expires_at timestamptz,
  primary key (especialista, fecha, hora)
);

alter table public.blocked_slots
  add column if not exists hold_expires_at timestamptz;
alter table public.blocked_slots
  drop constraint if exists blocked_slots_hora_check;
alter table public.blocked_slots
  add constraint blocked_slots_hora_check check (hora between 0 and 23);

alter table public.blocked_slots enable row level security;
revoke insert, update, delete on public.blocked_slots from anon, authenticated;
grant select on public.blocked_slots to anon, authenticated;
grant delete on public.blocked_slots to authenticated;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.owner_access (
  user_id uuid primary key references auth.users(id) on delete cascade
);
revoke all on private.owner_access from public, anon, authenticated;

create table if not exists private.booking_details (
  especialista text not null,
  fecha date not null,
  hora smallint not null,
  booking_code uuid not null unique default pg_catalog.gen_random_uuid(),
  customer_name text not null,
  customer_phone text,
  service text not null,
  payment_method text not null,
  deposit numeric(10, 2) not null,
  created_at timestamptz not null default pg_catalog.now(),
  primary key (especialista, fecha, hora),
  foreign key (especialista, fecha, hora)
    references public.blocked_slots (especialista, fecha, hora) on delete cascade
);
alter table private.booking_details
  add column if not exists customer_phone text;
alter table private.booking_details
  drop constraint if exists booking_details_customer_phone_check;
alter table private.booking_details
  add constraint booking_details_customer_phone_check
  check (customer_phone is null or customer_phone ~ '^04[0-9]{9}$');
revoke all on private.booking_details from public, anon, authenticated;

create or replace function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.owner_access
    where user_id = auth.uid()
  );
$$;
grant usage on schema private to authenticated;
grant execute on function private.is_owner() to authenticated;

drop policy if exists "public can read blocked slots" on public.blocked_slots;
drop policy if exists "owner can block slots" on public.blocked_slots;
drop policy if exists "owner can release slots" on public.blocked_slots;
drop policy if exists "owner can confirm slots" on public.blocked_slots;

create policy "public can read blocked slots"
on public.blocked_slots for select to anon, authenticated
using (true);

create policy "owner can release slots"
on public.blocked_slots for delete to authenticated
using (private.is_owner());

drop function if exists public.reservar_horario(text, date, smallint);
drop function if exists public.reservar_horario(text, date, smallint, text, text, text);
drop function if exists public.reservar_horario(text, date, smallint, text, text, text, text);

create function public.reservar_horario(
  p_especialista text,
  p_fecha date,
  p_hora smallint,
  p_nombre text,
  p_telefono text,
  p_servicio text,
  p_metodo_pago text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_expira timestamptz := pg_catalog.clock_timestamp() + interval '15 minutes';
  v_codigo uuid := pg_catalog.gen_random_uuid();
  v_anticipo numeric(10, 2);
begin
  if p_especialista not in ('Especialista 1', 'Especialista 2', 'Especialista 3')
    or p_fecha is null
    or p_hora not between 9 and 18
    or p_nombre is null
    or pg_catalog.length(pg_catalog.btrim(p_nombre)) not between 2 and 120
    or p_telefono is null
    or pg_catalog.btrim(p_telefono) !~ '^04[0-9]{9}$'
    or p_metodo_pago not in ('Pago móvil', 'Cashea') then
    raise exception using errcode = '22023', message = 'invalid_slot';
  end if;

  v_anticipo := case p_servicio
    when 'Tratamiento facial' then 10
    when 'Extensiones de pestañas' then 12.5
    when 'Micropigmentación' then 40
    when 'Masajes' then 12.5
    when 'Manicura' then 5
    else null
  end;
  if v_anticipo is null then
    raise exception using errcode = '22023', message = 'invalid_service';
  end if;

  if p_fecha < (pg_catalog.clock_timestamp() at time zone 'America/Caracas')::date
    or p_fecha > ((pg_catalog.clock_timestamp() at time zone 'America/Caracas')::date + interval '12 months')::date
    or extract(dow from p_fecha) = 1
    or (p_fecha = (pg_catalog.clock_timestamp() at time zone 'America/Caracas')::date
      and p_hora <= extract(hour from pg_catalog.clock_timestamp() at time zone 'America/Caracas')) then
    raise exception using errcode = '22023', message = 'slot_not_available';
  end if;

  insert into public.blocked_slots (especialista, fecha, hora, hold_expires_at)
  values (p_especialista, p_fecha, p_hora, v_expira)
  on conflict (especialista, fecha, hora) do update
    set created_at = pg_catalog.now(),
        hold_expires_at = excluded.hold_expires_at
    where public.blocked_slots.hold_expires_at is not null
      and public.blocked_slots.hold_expires_at <= pg_catalog.now()
  returning hold_expires_at into v_expira;

  if not found then
    raise exception using errcode = '23505', message = 'slot_unavailable';
  end if;

  insert into private.booking_details (
    especialista, fecha, hora, booking_code, customer_name, customer_phone, service, payment_method, deposit
  ) values (
    p_especialista, p_fecha, p_hora, v_codigo, pg_catalog.btrim(p_nombre), pg_catalog.btrim(p_telefono), p_servicio, p_metodo_pago, v_anticipo
  )
  on conflict (especialista, fecha, hora) do update
    set booking_code = excluded.booking_code,
        customer_name = excluded.customer_name,
        customer_phone = excluded.customer_phone,
        service = excluded.service,
        payment_method = excluded.payment_method,
        deposit = excluded.deposit,
        created_at = pg_catalog.now();

  return pg_catalog.jsonb_build_object(
    'booking_code', v_codigo,
    'hold_expires_at', v_expira,
    'deposit', v_anticipo
  );
end;
$$;
revoke all on function public.reservar_horario(text, date, smallint, text, text, text, text) from public;
grant execute on function public.reservar_horario(text, date, smallint, text, text, text, text) to anon, authenticated;

drop function if exists public.listar_reservas_duena(date);
create or replace function public.listar_reservas_duena(p_fecha date)
returns table (
  booking_code uuid,
  customer_name text,
  customer_phone text,
  service text,
  payment_method text,
  deposit numeric,
  especialista text,
  fecha date,
  hora smallint,
  hold_expires_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception using errcode = '42501', message = 'not_authorized';
  end if;

  return query
  select d.booking_code, d.customer_name, d.customer_phone, d.service, d.payment_method, d.deposit,
         s.especialista, s.fecha, s.hora, s.hold_expires_at
  from private.booking_details d
  join public.blocked_slots s using (especialista, fecha, hora)
  where p_fecha is null or s.fecha = p_fecha
  order by s.fecha, s.hora, s.especialista;
end;
$$;
revoke all on function public.listar_reservas_duena(date) from public;
grant execute on function public.listar_reservas_duena(date) to authenticated;

create or replace function public.confirmar_reserva(
  p_especialista text,
  p_fecha date,
  p_hora smallint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_owner() then
    raise exception using errcode = '42501', message = 'not_authorized';
  end if;

  update public.blocked_slots
  set hold_expires_at = null
  where especialista = p_especialista
    and fecha = p_fecha
    and hora = p_hora
    and hold_expires_at > pg_catalog.now();

  if not found then
    raise exception using errcode = 'P0002', message = 'hold_expired_or_missing';
  end if;
end;
$$;
revoke all on function public.confirmar_reserva(text, date, smallint) from public;
grant execute on function public.confirmar_reserva(text, date, smallint) to authenticated;

insert into private.owner_access (user_id)
select id from auth.users
where pg_catalog.lower(email) = 'miespacio@gmail.com'
on conflict (user_id) do nothing;

create index if not exists blocked_slots_hold_expires_at_idx
  on public.blocked_slots (hold_expires_at)
  where hold_expires_at is not null;

create extension if not exists pg_cron with schema pg_catalog;
do $$
declare
  v_job_id bigint;
begin
  for v_job_id in
    select jobid from cron.job where jobname = 'expire-booking-holds'
  loop
    perform cron.unschedule(v_job_id);
  end loop;
  perform cron.schedule(
    'expire-booking-holds',
    '* * * * *',
    'delete from public.blocked_slots where (hold_expires_at is not null and hold_expires_at <= now()) or fecha < (now() at time zone ''America/Caracas'')::date'
  );
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.blocked_slots;
exception
  when duplicate_object then null;
end;
$$;
